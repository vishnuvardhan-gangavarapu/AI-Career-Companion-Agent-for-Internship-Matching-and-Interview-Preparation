import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import (
    get_current_user_media,
    get_user_storage_dir,
    require_active_account,
)
from app.models.models import ProfileSection, Resume, ResumeAnalysis, User, UserProfile, UserSkill
from app.routers.auth import build_user_session_state
from app.routers.profile import _purge_stale_resume_profile_data, recalculate_profile_completion
from app.services.notification_service import create_notification
from app.services.resume_pipeline import (
    PIPELINE_STEPS,
    initial_step_logs,
    run_resume_analysis_pipeline,
)

router = APIRouter(prefix="/api/resumes", tags=["Resumes & Live 5-Step Analysis"])

ALLOWED_RESUME_EXTS = {".pdf", ".docx", ".txt"}
MAX_RESUME_BYTES = 10 * 1024 * 1024  # 10 MB


def _serialize_resume(r: Resume, latest_analysis: ResumeAnalysis | None = None) -> dict:
    return {
        "id": r.id,
        "resume_name": r.resume_name,
        "origin": r.origin,
        "analysis_status": r.analysis_status,
        "is_active": r.is_active,
        "version_number": r.version_number,
        "uploaded_at": r.uploaded_at,
        "analyzed_at": r.analyzed_at,
        "error_message": latest_analysis.error_message if latest_analysis else None,
        "failed_step": latest_analysis.failed_step if latest_analysis else None,
    }


@router.get("")
def list_resumes(
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    resumes = (
        db.query(Resume)
        .filter(Resume.user_id == current_user.id)
        .order_by(Resume.uploaded_at.desc(), Resume.id.desc())
        .all()
    )
    items = []
    for r in resumes:
        latest = (
            db.query(ResumeAnalysis)
            .filter(ResumeAnalysis.resume_id == r.id)
            .order_by(ResumeAnalysis.attempt_number.desc())
            .first()
        )
        items.append(_serialize_resume(r, latest))

    return {
        "pipeline_steps": PIPELINE_STEPS,
        "resumes": items,
    }


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_resume(
    file: UploadFile = File(...),
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    orig_name = file.filename or "resume.pdf"
    suffix = Path(orig_name).suffix.lower()
    if suffix not in ALLOWED_RESUME_EXTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported resume file type. Please upload PDF, DOCX, or TXT.",
        )

    raw_bytes = await file.read()
    if len(raw_bytes) > MAX_RESUME_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_LARGE,
            detail="Resume file must be under 10 MB.",
        )

    max_ver = (
        db.query(func.max(Resume.version_number))
        .filter(Resume.user_id == current_user.id)
        .scalar()
        or 0
    )

    user_resumes_dir = get_user_storage_dir(current_user.id, "resumes")
    stored_path = user_resumes_dir / f"resume_{uuid.uuid4().hex}{suffix}"
    stored_path.write_bytes(raw_bytes)

    resume = Resume(
        user_id=current_user.id,
        resume_name=orig_name[:255],
        file_path=str(stored_path),
        origin="upload",
        analysis_status="uploaded",
        is_active=False,
        version_number=max_ver + 1,
    )
    db.add(resume)
    db.flush()

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="resume_uploaded",
        title="Resume Uploaded",
        message=f"'{resume.resume_name}' (v{resume.version_number}) uploaded. Click Analyze to extract your profile.",
        related_entity_type="resume",
        related_entity_id=resume.id,
    )
    db.commit()
    db.refresh(resume)

    return {
        "message": "Resume uploaded successfully.",
        "resume": _serialize_resume(resume),
    }


@router.post("/{resume_id}/analyze")
def start_resume_analysis(
    resume_id: int,
    background_tasks: BackgroundTasks,
    sync: bool = Query(default=False, description="Set true to wait until all 5 steps finish"),
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_id == current_user.id)
        .first()
    )
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")

    if resume.analysis_status == "analyzing":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Analysis is already running for this resume.",
        )

    max_attempt = (
        db.query(func.max(ResumeAnalysis.attempt_number))
        .filter(ResumeAnalysis.resume_id == resume.id)
        .scalar()
        or 0
    )

    steps = initial_step_logs()
    analysis = ResumeAnalysis(
        resume_id=resume.id,
        attempt_number=max_attempt + 1,
        status="processing",
        current_step=steps[0]["key"],
        step_logs=steps,
    )
    resume.analysis_status = "analyzing"
    resume.is_active = False
    db.add(analysis)
    db.commit()
    db.refresh(analysis)

    if sync:
        run_resume_analysis_pipeline(resume.id, current_user.id, analysis.id)
        db.expire_all()
        return get_resume_analysis_status(resume.id, current_user, db)

    background_tasks.add_task(run_resume_analysis_pipeline, resume.id, current_user.id, analysis.id)
    return {
        "message": "Resume analysis started.",
        "resume_id": resume.id,
        "analysis_id": analysis.id,
        "attempt_number": analysis.attempt_number,
        "status": "processing",
        "progress_percent": 5,
        "steps": steps,
    }


@router.get("/{resume_id}/analysis-status")
def get_resume_analysis_status(
    resume_id: int,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_id == current_user.id)
        .first()
    )
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")

    analysis = (
        db.query(ResumeAnalysis)
        .filter(ResumeAnalysis.resume_id == resume.id)
        .order_by(ResumeAnalysis.attempt_number.desc())
        .first()
    )
    if not analysis:
        return {
            "resume_id": resume.id,
            "status": resume.analysis_status,
            "progress_percent": 0,
            "steps": initial_step_logs(),
            "session_state": build_user_session_state(current_user, db).model_dump(),
        }

    steps = analysis.step_logs or initial_step_logs()
    completed_count = sum(1 for s in steps if s.get("status") == "completed")
    running_bonus = 10 if any(s.get("status") == "running" for s in steps) else 0
    progress_percent = min(100, completed_count * 20 + running_bonus)

    return {
        "resume_id": resume.id,
        "analysis_id": analysis.id,
        "attempt_number": analysis.attempt_number,
        "status": analysis.status,
        "current_step": analysis.current_step,
        "failed_step": analysis.failed_step,
        "error_message": analysis.error_message,
        "progress_percent": 100 if analysis.status == "succeeded" else progress_percent,
        "steps": steps,
        "extracted_data": analysis.extracted_data if analysis.status == "succeeded" else {},
        "session_state": build_user_session_state(current_user, db).model_dump(),
    }


@router.get("/{resume_id}/details")
def get_resume_details(
    resume_id: int,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_id == current_user.id)
        .first()
    )
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")

    latest = (
        db.query(ResumeAnalysis)
        .filter(ResumeAnalysis.resume_id == resume.id)
        .order_by(ResumeAnalysis.attempt_number.desc())
        .first()
    )

    return {
        "id": resume.id,
        "resume_name": resume.resume_name,
        "origin": resume.origin,
        "version_number": resume.version_number,
        "analysis_status": resume.analysis_status,
        "is_active": resume.is_active,
        "uploaded_at": resume.uploaded_at,
        "analyzed_at": resume.analyzed_at,
        "error_message": latest.error_message if latest else None,
        "step_logs": latest.step_logs if latest else [],
        "extracted_data": latest.extracted_data if latest else {},
    }


@router.get("/{resume_id}/view")
def view_resume_inline(
    resume_id: int,
    current_user: User = Depends(get_current_user_media),
    db: Session = Depends(get_db),
):
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_id == current_user.id)
        .first()
    )
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")

    path = Path(resume.file_path)
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume file missing on disk.")

    media = (
        "application/pdf"
        if path.suffix.lower() == ".pdf"
        else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    return FileResponse(
        path=str(path),
        media_type=media,
        headers={"Content-Disposition": f'inline; filename="{resume.resume_name}"'},
    )


@router.get("/{resume_id}/download")
def download_resume_file(
    resume_id: int,
    current_user: User = Depends(get_current_user_media),
    db: Session = Depends(get_db),
):
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_id == current_user.id)
        .first()
    )
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")

    path = Path(resume.file_path)
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume file missing on disk.")

    return FileResponse(
        path=str(path),
        filename=resume.resume_name,
        media_type="application/octet-stream",
    )


@router.delete("/{resume_id}")
def delete_resume(
    resume_id: int,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_id == current_user.id)
        .first()
    )
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")

    was_active = resume.is_active
    resume_name = resume.resume_name
    deleted_resume_id = resume.id
    Path(resume.file_path).unlink(missing_ok=True)

    # Explicitly purge any resume-derived profile sections and skills linked to this resume
    db.query(ProfileSection).filter(
        ProfileSection.user_id == current_user.id,
        (ProfileSection.source_resume_id == deleted_resume_id) | (ProfileSection.section_source == "resume"),
    ).delete(synchronize_session=False)

    db.query(UserSkill).filter(
        UserSkill.user_id == current_user.id,
        (UserSkill.source_resume_id == deleted_resume_id) | (UserSkill.source == "resume"),
    ).delete(synchronize_session=False)

    db.delete(resume)
    db.flush()

    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if profile:
        remaining_active = (
            db.query(Resume)
            .filter(
                Resume.user_id == current_user.id,
                Resume.is_active.is_(True),
                Resume.analysis_status == "analyzed",
            )
            .first()
        )
        if was_active and not remaining_active:
            _purge_stale_resume_profile_data(current_user, profile, db)
            profile.updated_at = datetime.now(timezone.utc)

        recalculate_profile_completion(current_user, profile, db)

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="resume_deleted",
        title="Resume Deleted",
        message=(
            f"Deleted active analyzed resume '{resume_name}'. Resume-synced profile data cleared and workspace switched to Default Mode."
            if was_active
            else f"Deleted resume '{resume_name}'."
        ),
    )
    db.commit()

    return {
        "message": "Resume deleted successfully.",
        "was_active_analyzed": was_active,
        "session_state": build_user_session_state(current_user, db).model_dump(),
    }