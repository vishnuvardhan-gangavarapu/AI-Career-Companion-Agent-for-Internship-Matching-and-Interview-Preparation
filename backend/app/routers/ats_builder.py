import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import (
    get_current_user_media,
    get_user_storage_dir,
    require_active_account,
)
from app.models.models import (
    AtsResult,
    AtsSuggestion,
    ProfileSection,
    Resume,
    ResumeVersion,
    Skill,
    User,
    UserProfile,
    UserSkill,
)
from app.schemas.resume import (
    BuilderVersionAtsRequest,
    ExistingResumeAtsRequest,
    ResumeBuilderSaveRequest,
)
from app.services.ats_builder_service import (
    ATS_TEMPLATES,
    evaluate_resume_ats,
    render_resume_docx_bytes,
    render_resume_pdf_bytes,
)
from app.services.notification_service import create_notification
from app.services.regex_extractor import extract_text_from_file, is_soft_skill

router = APIRouter(prefix="/api/ats-builder", tags=["ATS Checker & Resume Builder"])


def _serialize_ats_result(res: AtsResult, suggestions: list[AtsSuggestion]) -> dict:
    return {
        "id": res.id,
        "resume_id": res.resume_id,
        "resume_version_id": res.resume_version_id,
        "is_direct_upload": res.is_direct_upload,
        "uploaded_file_name": res.uploaded_file_name,
        "target_role": res.target_role,
        "job_description": res.job_description,
        "score": float(res.score) if res.score is not None else 0.0,
        "strengths": res.strengths or [],
        "weaknesses": res.weaknesses or [],
        "missing_keywords": res.missing_keywords or [],
        "suggestions": [
            {"id": s.id, "category": s.category, "suggestion": s.suggestion}
            for s in suggestions
        ],
        "created_at": res.created_at,
    }


def _resume_json_to_plain_text(content: dict) -> str:
    lines = [
        content.get("full_name", ""),
        content.get("headline", ""),
        content.get("summary", ""),
        "Technical Skills: " + ", ".join(str(s) for s in (content.get("skills") or [])),
        "Soft Skills: " + ", ".join(str(s) for s in (content.get("soft_skills") or [])),
    ]
    for exp in content.get("experience") or []:
        lines.append(
            f"{exp.get('role', '')} at {exp.get('company', '')}: "
            + " ".join(exp.get("highlights") or [])
        )
    for proj in content.get("projects") or []:
        lines.append(f"Project {proj.get('name', '')}: {proj.get('description', '')}")
    for edu in content.get("education") or []:
        lines.append(f"{edu.get('degree', '')} - {edu.get('institution', '')}")
    for cert in content.get("certifications") or []:
        lines.append(f"Certification {cert.get('name', '')} - {cert.get('issuer', '')}")
    for csec in content.get("custom_sections") or []:
        sec_title = csec.get("title", "")
        if sec_title:
            lines.append(sec_title)
        for item in csec.get("items") or []:
            if isinstance(item, dict):
                lines.append(
                    f"{item.get('title', '')} {item.get('subtitle', '')} {item.get('description', '')}"
                )
            else:
                lines.append(str(item))
    return "\n".join(line for line in lines if line.strip())


def _split_user_skills(user_skills_rows: list) -> tuple[list[str], list[str]]:
    tech_skills: list[str] = []
    soft_skills: list[str] = []
    for row in user_skills_rows:
        name = row[0]
        cat = (row[1] or "").lower() if len(row) > 1 else ""
        if is_soft_skill(name) or cat in {"soft", "soft skill", "soft skills"}:
            soft_skills.append(name)
        else:
            tech_skills.append(name)
    return tech_skills, soft_skills


def _build_profile_prefill_dict(
    current_user: User,
    profile: Optional[UserProfile],
    sections: list[ProfileSection],
    user_skills: list,
    snapshot: Optional[dict] = None,
) -> dict:
    snap = dict(snapshot or {})
    overrides = (profile.profile_overrides or {}) if profile else {}

    if user_skills:
        tech_skills, soft_skills = _split_user_skills(user_skills)
    else:
        snap_skills = snap.get("skills") or []
        snap_soft = snap.get("soft_skills") or []
        tech_skills = [s for s in snap_skills if not is_soft_skill(s)]
        soft_skills = list(
            dict.fromkeys(snap_soft + [s for s in snap_skills if is_soft_skill(s)])
        )

    builder_data = {
        "full_name": (
            overrides.get("full_name")
            or snap.get("full_name")
            or current_user.full_name
        ),
        "email": (
            overrides.get("email")
            or snap.get("email")
            or current_user.email
        ),
        "phone": (
            overrides.get("phone")
            or snap.get("phone")
            or current_user.phone
            or ""
        ),
        "location": (
            (profile.location if profile and profile.location else None)
            or snap.get("location")
            or ""
        ),
        "linkedin": (
            overrides.get("linkedin_url")
            or overrides.get("linkedin")
            or snap.get("linkedin")
            or ""
        ),
        "github": (
            overrides.get("github_url")
            or overrides.get("github")
            or snap.get("github")
            or ""
        ),
        "portfolio": (
            overrides.get("portfolio_url")
            or overrides.get("portfolio")
            or snap.get("portfolio")
            or ""
        ),
        "headline": (
            (profile.headline if profile and profile.headline else None)
            or snap.get("headline")
            or ""
        ),
        "summary": (
            (profile.summary if profile and profile.summary else None)
            or snap.get("summary")
            or ""
        ),
        "skills": tech_skills,
        "soft_skills": soft_skills,
        "education": snap.get("education") or [],
        "experience": snap.get("experience") or [],
        "projects": snap.get("projects") or [],
        "certifications": snap.get("certifications") or [],
        "custom_sections": [],
    }

    for sec in sections:
        key = sec.section_title.strip().lower()
        items = (sec.section_content or {}).get("items", [])
        if key in {"education", "experience", "projects", "certifications"}:
            if items:
                builder_data[key] = items
        else:
            builder_data["custom_sections"].append(
                {
                    "title": sec.section_title,
                    "items": items if isinstance(items, list) else [str(sec.section_content)],
                }
            )

    return builder_data


# =========================================================================
# ATS CHECKER ENDPOINTS
# =========================================================================
@router.post("/ats/analyze-upload")
async def ats_analyze_direct_upload(
    file: UploadFile = File(...),
    target_role: Optional[str] = Form(default=None),
    job_description: Optional[str] = Form(default=None),
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    orig_name = file.filename or "ats_check.pdf"
    suffix = Path(orig_name).suffix.lower()
    if suffix not in {".pdf", ".docx", ".txt"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a PDF, DOCX, or TXT resume.",
        )

    temp_dir = get_user_storage_dir(current_user.id, "temp_ats")
    temp_path = temp_dir / f"ats_{uuid.uuid4().hex}{suffix}"
    temp_path.write_bytes(await file.read())

    try:
        resume_text = extract_text_from_file(temp_path)
    finally:
        temp_path.unlink(missing_ok=True)

    if len(resume_text.strip()) < 40:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not extract readable text from the uploaded file.",
        )

    eval_data = evaluate_resume_ats(resume_text, target_role, job_description)

    ats_row = AtsResult(
        user_id=current_user.id,
        is_direct_upload=True,
        uploaded_file_name=orig_name[:255],
        extracted_resume_snapshot=eval_data["structured_resume"],
        target_role=target_role.strip() if target_role else None,
        job_description=job_description.strip() if job_description else None,
        score=eval_data["score"],
        strengths=eval_data["strengths"],
        weaknesses=eval_data["weaknesses"],
        missing_keywords=eval_data["missing_keywords"],
    )
    db.add(ats_row)
    db.flush()

    sug_rows = []
    for item in eval_data["suggestions"]:
        s_row = AtsSuggestion(
            ats_result_id=ats_row.id,
            category=str(item.get("category") or "General")[:100],
            suggestion=str(item.get("suggestion") or ""),
        )
        db.add(s_row)
        sug_rows.append(s_row)

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="ats_scored",
        title=f"ATS Score: {eval_data['score']}%",
        message=f"ATS evaluation completed for '{orig_name}'.",
        related_entity_type="ats_result",
        related_entity_id=ats_row.id,
    )
    db.commit()
    db.refresh(ats_row)

    return _serialize_ats_result(ats_row, sug_rows)


@router.post("/ats/analyze-existing")
def ats_analyze_existing_resume(
    payload: ExistingResumeAtsRequest,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    resume = (
        db.query(Resume)
        .filter(Resume.id == payload.resume_id, Resume.user_id == current_user.id)
        .first()
    )
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")

    path = Path(resume.file_path)
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume file missing.")

    resume_text = extract_text_from_file(path)
    eval_data = evaluate_resume_ats(resume_text, payload.target_role, payload.job_description)

    ats_row = AtsResult(
        user_id=current_user.id,
        resume_id=resume.id,
        is_direct_upload=False,
        uploaded_file_name=resume.resume_name,
        extracted_resume_snapshot=eval_data["structured_resume"],
        target_role=payload.target_role.strip() if payload.target_role else None,
        job_description=payload.job_description.strip() if payload.job_description else None,
        score=eval_data["score"],
        strengths=eval_data["strengths"],
        weaknesses=eval_data["weaknesses"],
        missing_keywords=eval_data["missing_keywords"],
    )
    db.add(ats_row)
    db.flush()

    sug_rows = []
    for item in eval_data["suggestions"]:
        s_row = AtsSuggestion(
            ats_result_id=ats_row.id,
            category=str(item.get("category") or "General")[:100],
            suggestion=str(item.get("suggestion") or ""),
        )
        db.add(s_row)
        sug_rows.append(s_row)

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="ats_scored",
        title=f"ATS Score: {eval_data['score']}%",
        message=f"ATS analysis completed for '{resume.resume_name}'.",
        related_entity_type="ats_result",
        related_entity_id=ats_row.id,
    )
    db.commit()
    db.refresh(ats_row)

    return _serialize_ats_result(ats_row, sug_rows)


@router.get("/ats/{ats_result_id}/prefill-builder")
def prefill_builder_from_ats(
    ats_result_id: int,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    ats_row = (
        db.query(AtsResult)
        .filter(AtsResult.id == ats_result_id, AtsResult.user_id == current_user.id)
        .first()
    )
    if not ats_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ATS result not found.")

    suggestions = (
        db.query(AtsSuggestion)
        .filter(AtsSuggestion.ats_result_id == ats_row.id)
        .all()
    )
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    sections = (
        db.query(ProfileSection)
        .filter(ProfileSection.user_id == current_user.id)
        .order_by(ProfileSection.display_order.asc())
        .all()
    )
    user_skills = (
        db.query(Skill.name, Skill.category)
        .join(UserSkill, UserSkill.skill_id == Skill.id)
        .filter(UserSkill.user_id == current_user.id)
        .all()
    )

    builder_data = _build_profile_prefill_dict(
        current_user=current_user,
        profile=profile,
        sections=sections,
        user_skills=user_skills,
        snapshot=ats_row.extracted_resume_snapshot or {},
    )

    return {
        "ats_result_id": ats_row.id,
        "ats_score": float(ats_row.score or 0),
        "missing_keywords": ats_row.missing_keywords or [],
        "improvements": [
            {"category": s.category, "suggestion": s.suggestion} for s in suggestions
        ],
        "builder_data": builder_data,
    }


# =========================================================================
# RESUME BUILDER ENDPOINTS
# =========================================================================
@router.get("/builder/init-from-profile")
def init_builder_from_profile(
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    sections = (
        db.query(ProfileSection)
        .filter(ProfileSection.user_id == current_user.id)
        .order_by(ProfileSection.display_order.asc())
        .all()
    )
    user_skills = (
        db.query(Skill.name, Skill.category)
        .join(UserSkill, UserSkill.skill_id == Skill.id)
        .filter(UserSkill.user_id == current_user.id)
        .all()
    )

    builder_data = _build_profile_prefill_dict(
        current_user=current_user,
        profile=profile,
        sections=sections,
        user_skills=user_skills,
        snapshot=None,
    )
    return {"builder_data": builder_data}


@router.get("/builder/templates")
def list_builder_templates(current_user: User = Depends(require_active_account)):
    return {"templates": ATS_TEMPLATES}


@router.get("/builder/versions")
def list_builder_versions(
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    versions = (
        db.query(ResumeVersion)
        .filter(ResumeVersion.user_id == current_user.id)
        .order_by(ResumeVersion.version_number.desc())
        .all()
    )
    return {
        "versions": [
            {
                "id": v.id,
                "version_number": v.version_number,
                "version_name": v.version_name,
                "template_id": v.template_id,
                "resume_content": v.resume_content,
                "created_at": v.created_at,
            }
            for v in versions
        ]
    }


@router.post("/builder/versions", status_code=status.HTTP_201_CREATED)
def save_builder_version(
    payload: ResumeBuilderSaveRequest,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    max_ver = (
        db.query(func.max(ResumeVersion.version_number))
        .filter(ResumeVersion.user_id == current_user.id)
        .scalar()
        or 0
    )
    next_ver = max_ver + 1

    version = ResumeVersion(
        user_id=current_user.id,
        source_resume_id=payload.source_resume_id,
        version_number=next_ver,
        version_name=f"{payload.version_name.strip()} (v{next_ver})",
        template_id=payload.template_id,
        resume_content=payload.resume_content,
    )
    db.add(version)
    db.commit()
    db.refresh(version)

    return {
        "message": f"Saved resume draft v{next_ver}.",
        "version": {
            "id": version.id,
            "version_number": version.version_number,
            "version_name": version.version_name,
            "template_id": version.template_id,
            "resume_content": version.resume_content,
            "created_at": version.created_at,
        },
    }


@router.put("/builder/versions/{version_id}")
def update_builder_version(
    version_id: int,
    payload: ResumeBuilderSaveRequest,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    version = (
        db.query(ResumeVersion)
        .filter(ResumeVersion.id == version_id, ResumeVersion.user_id == current_user.id)
        .first()
    )
    if not version:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume version not found.")

    version.template_id = payload.template_id
    version.resume_content = payload.resume_content
    db.commit()
    db.refresh(version)

    return {
        "message": f"Updated {version.version_name}.",
        "version": {
            "id": version.id,
            "version_number": version.version_number,
            "version_name": version.version_name,
            "template_id": version.template_id,
            "resume_content": version.resume_content,
            "created_at": version.created_at,
        },
    }


@router.delete("/builder/versions/{version_id}")
def delete_builder_version(
    version_id: int,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    version = (
        db.query(ResumeVersion)
        .filter(ResumeVersion.id == version_id, ResumeVersion.user_id == current_user.id)
        .first()
    )
    if not version:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved resume draft not found.")

    if version.file_path:
        Path(version.file_path).unlink(missing_ok=True)

    deleted_name = version.version_name
    db.delete(version)
    db.commit()

    return {
        "message": f"Deleted saved draft '{deleted_name}'.",
        "deleted_id": version_id,
    }


@router.get("/builder/versions/{version_id}/download")
def download_built_resume(
    version_id: int,
    format: str = Query(default="pdf", pattern="^(pdf|docx)$"),
    current_user: User = Depends(get_current_user_media),
    db: Session = Depends(get_db),
):
    version = (
        db.query(ResumeVersion)
        .filter(ResumeVersion.id == version_id, ResumeVersion.user_id == current_user.id)
        .first()
    )
    if not version:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume version not found.")

    safe_name = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in version.version_name)
    if format == "docx":
        docx_bytes = render_resume_docx_bytes(version.resume_content or {})
        return Response(
            content=docx_bytes,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="{safe_name}.docx"'},
        )

    pdf_bytes = render_resume_pdf_bytes(version.resume_content or {}, version.template_id)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.pdf"'},
    )


@router.post("/builder/versions/{version_id}/use", status_code=status.HTTP_201_CREATED)
def use_built_resume_in_resumes_page(
    version_id: int,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    version = (
        db.query(ResumeVersion)
        .filter(ResumeVersion.id == version_id, ResumeVersion.user_id == current_user.id)
        .first()
    )
    if not version:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume version not found.")

    pdf_bytes = render_resume_pdf_bytes(version.resume_content or {}, version.template_id)
    resumes_dir = get_user_storage_dir(current_user.id, "resumes")
    pdf_path = resumes_dir / f"builder_v{version.version_number}_{uuid.uuid4().hex}.pdf"
    pdf_path.write_bytes(pdf_bytes)
    version.file_path = str(pdf_path)

    max_resume_ver = (
        db.query(func.max(Resume.version_number))
        .filter(Resume.user_id == current_user.id)
        .scalar()
        or 0
    )

    new_resume = Resume(
        user_id=current_user.id,
        resume_name=f"{version.version_name}.pdf",
        file_path=str(pdf_path),
        origin="builder",
        analysis_status="uploaded",
        is_active=False,
        version_number=max_resume_ver + 1,
    )
    db.add(new_resume)
    db.flush()

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="builder_resume_added",
        title="Built Resume Ready for Analysis",
        message=f"'{new_resume.resume_name}' was added to your Resumes list. Click Analyze to activate it.",
        related_entity_type="resume",
        related_entity_id=new_resume.id,
    )
    db.commit()
    db.refresh(new_resume)

    return {
        "message": "Built resume added to Resumes page as uploaded.",
        "resume": {
            "id": new_resume.id,
            "resume_name": new_resume.resume_name,
            "version_number": new_resume.version_number,
            "analysis_status": new_resume.analysis_status,
            "origin": new_resume.origin,
        },
    }


@router.post("/builder/versions/{version_id}/check-ats")
def check_ats_for_built_resume(
    version_id: int,
    payload: BuilderVersionAtsRequest,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    version = (
        db.query(ResumeVersion)
        .filter(ResumeVersion.id == version_id, ResumeVersion.user_id == current_user.id)
        .first()
    )
    if not version:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume version not found.")

    plain_text = _resume_json_to_plain_text(version.resume_content or {})
    eval_data = evaluate_resume_ats(plain_text, payload.target_role, payload.job_description)

    ats_row = AtsResult(
        user_id=current_user.id,
        resume_version_id=version.id,
        is_direct_upload=False,
        uploaded_file_name=version.version_name,
        extracted_resume_snapshot=version.resume_content or {},
        target_role=payload.target_role.strip() if payload.target_role else None,
        job_description=payload.job_description.strip() if payload.job_description else None,
        score=eval_data["score"],
        strengths=eval_data["strengths"],
        weaknesses=eval_data["weaknesses"],
        missing_keywords=eval_data["missing_keywords"],
    )
    db.add(ats_row)
    db.flush()

    sug_rows = []
    for item in eval_data["suggestions"]:
        s_row = AtsSuggestion(
            ats_result_id=ats_row.id,
            category=str(item.get("category") or "General")[:100],
            suggestion=str(item.get("suggestion") or ""),
        )
        db.add(s_row)
        sug_rows.append(s_row)

    db.commit()
    db.refresh(ats_row)
    return _serialize_ats_result(ats_row, sug_rows)