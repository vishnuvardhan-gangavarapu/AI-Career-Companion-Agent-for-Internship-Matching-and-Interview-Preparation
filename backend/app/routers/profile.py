import io
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from PIL import Image
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import (
    get_current_user_media,
    get_user_storage_dir,
    require_active_account,
)
from app.models.models import (
    ProfileSection,
    Resume,
    ResumeAnalysis,
    Skill,
    User,
    UserProfile,
    UserSkill,
)
from app.routers.auth import build_user_session_state
from app.schemas.profile import (
    ProfileSectionCreateRequest,
    ProfileSectionUpdateRequest,
    ProfileSummaryUpdateRequest,
)
from app.services.notification_service import create_notification
from app.services.regex_extractor import is_soft_skill, normalize_skill_name

router = APIRouter(prefix="/api/profile", tags=["Profile (Default & Main)"])

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
MAX_PHOTO_BYTES = 5 * 1024 * 1024  # 5 MB


class AddProfileSkillRequest(BaseModel):
    skill_name: str = Field(..., min_length=1, max_length=150)
    category: Optional[str] = Field(default=None, max_length=100)


def _resolve_skill_category(skill_name: str, explicit_category: Optional[str]) -> str:
    if explicit_category and explicit_category.strip():
        clean_cat = explicit_category.strip()
        if clean_cat.lower() in {"soft", "soft skill", "soft skills", "soft_skill"}:
            return "Soft Skill"
        return clean_cat
    return "Soft Skill" if is_soft_skill(skill_name) else "Manual"


def recalculate_profile_completion(user: User, profile: UserProfile, db: Session) -> int:
    overrides = profile.profile_overrides or {}
    effective_phone = overrides.get("phone") or user.phone

    score = 15  # Base account registration
    if effective_phone:
        score += 5
    if profile.profile_photo_path:
        score += 15
    if profile.headline:
        score += 10
    if profile.target_role:
        score += 10
    if profile.location:
        score += 5
    if profile.summary:
        score += 10

    sections_count = (
        db.query(ProfileSection)
        .filter(ProfileSection.user_id == user.id)
        .count()
    )
    score += min(20, sections_count * 5)

    skills_count = (
        db.query(UserSkill)
        .filter(UserSkill.user_id == user.id)
        .count()
    )
    if skills_count > 0:
        score += 10

    profile.completion_percentage = min(100, score)
    return profile.completion_percentage


def _get_or_create_profile(user: User, db: Session) -> UserProfile:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    if not profile:
        profile = UserProfile(user_id=user.id, profile_overrides={}, completion_percentage=15)
        db.add(profile)
        db.flush()
    return profile


@router.get("")
def get_profile(
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(current_user, db)
    active_resume = (
        db.query(Resume)
        .filter(
            Resume.user_id == current_user.id,
            Resume.is_active.is_(True),
            Resume.analysis_status == "analyzed",
        )
        .first()
    )

    # Backfill resume-extracted identity into profile_overrides if missing
    overrides = dict(profile.profile_overrides or {})
    if active_resume and not overrides.get("email"):
        latest_analysis = (
            db.query(ResumeAnalysis)
            .filter(
                ResumeAnalysis.resume_id == active_resume.id,
                ResumeAnalysis.status == "succeeded",
            )
            .order_by(ResumeAnalysis.attempt_number.desc())
            .first()
        )
        if latest_analysis and isinstance(latest_analysis.extracted_data, dict):
            ed = latest_analysis.extracted_data
            contacts = ed.get("contacts") or {}
            overrides.setdefault("full_name", ed.get("full_name") or current_user.full_name)
            overrides.setdefault(
                "email",
                ed.get("email") or (contacts.get("emails")[0] if contacts.get("emails") else current_user.email),
            )
            overrides.setdefault(
                "phone",
                ed.get("phone") or (contacts.get("phones")[0] if contacts.get("phones") else current_user.phone or ""),
            )
            overrides.setdefault("linkedin_url", ed.get("linkedin_url") or contacts.get("linkedin") or "")
            overrides.setdefault("github_url", ed.get("github_url") or contacts.get("github") or "")
            overrides.setdefault("portfolio_url", ed.get("portfolio_url") or contacts.get("portfolio") or "")
            profile.profile_overrides = overrides

    sections = (
        db.query(ProfileSection)
        .filter(ProfileSection.user_id == current_user.id)
        .order_by(ProfileSection.display_order.asc(), ProfileSection.id.asc())
        .all()
    )

    # Fetch and auto-deduplicate skills by canonical normalized name
    raw_skill_rows = (
        db.query(UserSkill, Skill)
        .join(Skill, UserSkill.skill_id == Skill.id)
        .filter(UserSkill.user_id == current_user.id)
        .order_by(UserSkill.is_verified.desc(), UserSkill.id.asc())
        .all()
    )
    seen_canonical = set()
    deduped_skills = []
    for us, sk in raw_skill_rows:
        canonical = normalize_skill_name(sk.name)
        if canonical in seen_canonical:
            db.delete(us)
            continue
        seen_canonical.add(canonical)
        if not sk.category and is_soft_skill(sk.name):
            sk.category = "Soft Skill"
        deduped_skills.append((us, sk))

    recalculate_profile_completion(current_user, profile, db)
    db.commit()

    photo_url = (
        f"/api/profile/photo?v={int(profile.updated_at.timestamp())}"
        if profile.profile_photo_path
        else None
    )

    main_identity = {
        "full_name": overrides.get("full_name") or current_user.full_name,
        "email": overrides.get("email") or current_user.email,
        "phone": overrides.get("phone") if overrides.get("phone") is not None else (current_user.phone or ""),
        "linkedin_url": overrides.get("linkedin_url") or "",
        "github_url": overrides.get("github_url") or "",
        "portfolio_url": overrides.get("portfolio_url") or "",
    }

    return {
        "profile_mode": "main" if active_resume else "default",
        "user": {
            "id": current_user.id,
            "full_name": current_user.full_name,
            "email": current_user.email,
            "phone": current_user.phone,
        },
        "main_identity": main_identity,
        "profile_photo_url": photo_url,
        "headline": profile.headline,
        "target_role": profile.target_role,
        "location": profile.location,
        "summary": profile.summary,
        "profile_overrides": overrides,
        "completion_percentage": profile.completion_percentage,
        "active_resume": (
            {
                "id": active_resume.id,
                "resume_name": active_resume.resume_name,
                "analyzed_at": active_resume.analyzed_at,
            }
            if active_resume
            else None
        ),
        "sections": [
            {
                "id": s.id,
                "section_title": s.section_title,
                "section_content": s.section_content,
                "display_order": s.display_order,
                "section_source": s.section_source,
                "source_resume_id": s.source_resume_id,
                "updated_at": s.updated_at,
            }
            for s in sections
        ],
        "skills": [
            {
                "user_skill_id": us.id,
                "skill_id": sk.id,
                "name": sk.name,
                "category": sk.category,
                "is_soft_skill": is_soft_skill(sk.name)
                or (sk.category or "").lower() in {"soft", "soft skill", "soft skills"},
                "source": us.source,
                "is_verified": us.is_verified,
            }
            for us, sk in deduped_skills
        ],
    }


@router.post("/photo")
async def upload_profile_photo(
    file: UploadFile = File(...),
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PNG, JPG, JPEG, or WEBP images are supported.",
        )

    raw_bytes = await file.read()
    if len(raw_bytes) > MAX_PHOTO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Profile photo must be under 5 MB.",
        )

    try:
        img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        img.thumbnail((512, 512))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file.",
        )

    profile = _get_or_create_profile(current_user, db)

    if profile.profile_photo_path:
        old_path = Path(profile.profile_photo_path)
        if old_path.exists():
            old_path.unlink(missing_ok=True)

    avatars_dir = get_user_storage_dir(current_user.id, "avatars")
    new_path = avatars_dir / f"avatar_{uuid.uuid4().hex}.webp"
    img.save(new_path, format="WEBP", quality=88)

    profile.profile_photo_path = str(new_path)
    profile.updated_at = datetime.now(timezone.utc)
    recalculate_profile_completion(current_user, profile, db)

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="profile_photo_updated",
        title="Profile Photo Updated",
        message="Your new profile photo is now synced across your profile and navigation bar.",
    )
    db.commit()
    db.refresh(profile)

    return {
        "message": "Profile photo updated across Default Profile, Main Profile, and Navbar.",
        "user": build_user_session_state(current_user, db).model_dump(),
    }


@router.get("/photo")
def get_profile_photo(
    current_user: User = Depends(get_current_user_media),
    db: Session = Depends(get_db),
):
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if not profile or not profile.profile_photo_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No profile photo uploaded.")

    photo_path = Path(profile.profile_photo_path)
    if not photo_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile photo file missing.")

    return FileResponse(path=str(photo_path), media_type="image/webp")


@router.delete("/photo")
def remove_profile_photo(
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(current_user, db)
    if profile.profile_photo_path:
        Path(profile.profile_photo_path).unlink(missing_ok=True)
        profile.profile_photo_path = None
        profile.updated_at = datetime.now(timezone.utc)
        recalculate_profile_completion(current_user, profile, db)
        db.commit()

    return {
        "message": "Profile photo removed.",
        "user": build_user_session_state(current_user, db).model_dump(),
    }


@router.put("/summary")
def update_profile_summary(
    payload: ProfileSummaryUpdateRequest,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(current_user, db)

    if payload.headline is not None:
        profile.headline = payload.headline.strip() or None
    if payload.target_role is not None:
        profile.target_role = payload.target_role.strip() or None
    if payload.location is not None:
        profile.location = payload.location.strip() or None
    if payload.summary is not None:
        profile.summary = payload.summary.strip() or None
    if payload.profile_overrides is not None:
        merged_overrides = dict(profile.profile_overrides or {})
        merged_overrides.update(payload.profile_overrides)
        profile.profile_overrides = merged_overrides

    profile.updated_at = datetime.now(timezone.utc)
    pct = recalculate_profile_completion(current_user, profile, db)

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="profile_updated",
        title="Profile Updated",
        message=f"Your Main Profile details were saved ({pct}% complete).",
    )
    db.commit()

    return {
        "message": "Profile details saved separately from your registered account.",
        "completion_percentage": pct,
        "profile_overrides": profile.profile_overrides or {},
    }


@router.post("/sections", status_code=status.HTTP_201_CREATED)
def add_custom_profile_section(
    payload: ProfileSectionCreateRequest,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(current_user, db)
    section = ProfileSection(
        user_id=current_user.id,
        section_title=payload.section_title.strip(),
        section_content=payload.section_content,
        display_order=payload.display_order,
        section_source="custom",
        source_resume_id=None,
    )
    db.add(section)
    db.flush()

    pct = recalculate_profile_completion(current_user, profile, db)
    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="profile_section_added",
        title="Custom Section Added",
        message=f"Added '{section.section_title}' to your profile ({pct}% complete).",
        related_entity_type="profile_section",
        related_entity_id=section.id,
    )
    db.commit()
    db.refresh(section)

    return {
        "message": "Custom section added.",
        "completion_percentage": pct,
        "section": {
            "id": section.id,
            "section_title": section.section_title,
            "section_content": section.section_content,
            "display_order": section.display_order,
            "section_source": section.section_source,
        },
    }


@router.put("/sections/{section_id}")
def update_profile_section(
    section_id: int,
    payload: ProfileSectionUpdateRequest,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    section = (
        db.query(ProfileSection)
        .filter(
            ProfileSection.id == section_id,
            ProfileSection.user_id == current_user.id,
        )
        .first()
    )
    if not section:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile section not found.")

    if payload.section_title is not None:
        section.section_title = payload.section_title.strip()
    if payload.section_content is not None:
        section.section_content = payload.section_content
    if payload.display_order is not None:
        section.display_order = payload.display_order

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="profile_section_updated",
        title="Profile Section Saved",
        message=f"Updated section '{section.section_title}'.",
        related_entity_type="profile_section",
        related_entity_id=section.id,
    )
    db.commit()
    db.refresh(section)

    return {
        "message": "Section updated.",
        "section": {
            "id": section.id,
            "section_title": section.section_title,
            "section_content": section.section_content,
            "display_order": section.display_order,
            "section_source": section.section_source,
        },
    }


@router.delete("/sections/{section_id}")
def delete_profile_section(
    section_id: int,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    section = (
        db.query(ProfileSection)
        .filter(
            ProfileSection.id == section_id,
            ProfileSection.user_id == current_user.id,
        )
        .first()
    )
    if not section:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile section not found.")

    title = section.section_title
    db.delete(section)
    db.flush()

    profile = _get_or_create_profile(current_user, db)
    pct = recalculate_profile_completion(current_user, profile, db)

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="profile_section_deleted",
        title="Profile Section Removed",
        message=f"Removed '{title}' from your profile ({pct}% complete).",
    )
    db.commit()

    return {
        "message": "Section deleted.",
        "completion_percentage": pct,
    }


@router.post("/skills", status_code=status.HTTP_201_CREATED)
def add_profile_skill(
    payload: AddProfileSkillRequest,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    clean_name = payload.skill_name.strip()
    norm = normalize_skill_name(clean_name)
    if not norm:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Skill name cannot be empty.")

    resolved_cat = _resolve_skill_category(clean_name, payload.category)

    # Check if user already has any skill with the same canonical normalized name
    user_skills = (
        db.query(UserSkill, Skill)
        .join(Skill, UserSkill.skill_id == Skill.id)
        .filter(UserSkill.user_id == current_user.id)
        .all()
    )
    for us, sk in user_skills:
        if normalize_skill_name(sk.name) == norm:
            if payload.category and payload.category.strip():
                sk.category = resolved_cat
                db.commit()
            return {
                "message": f"Skill '{sk.name}' is already on your profile.",
                "skill": {
                    "user_skill_id": us.id,
                    "skill_id": sk.id,
                    "name": sk.name,
                    "category": sk.category,
                    "is_soft_skill": is_soft_skill(sk.name)
                    or (sk.category or "").lower() in {"soft", "soft skill", "soft skills"},
                    "source": us.source,
                    "is_verified": us.is_verified,
                },
            }

    skill_obj = db.query(Skill).filter(Skill.normalized_name == norm).first()
    if not skill_obj:
        skill_obj = Skill(
            name=clean_name[:150],
            normalized_name=norm[:150],
            category=resolved_cat[:100],
        )
        db.add(skill_obj)
        db.flush()
    elif payload.category and payload.category.strip():
        skill_obj.category = resolved_cat[:100]

    us = UserSkill(
        user_id=current_user.id,
        skill_id=skill_obj.id,
        source="manual",
        source_resume_id=None,
        is_verified=True,
    )
    db.add(us)
    db.flush()
    profile = _get_or_create_profile(current_user, db)
    pct = recalculate_profile_completion(current_user, profile, db)
    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="profile_skill_added",
        title="Skill Added to Profile",
        message=f"Added '{skill_obj.name}' ({skill_obj.category}) to your skills ({pct}% complete).",
        related_entity_type="skill",
        related_entity_id=skill_obj.id,
    )
    db.commit()
    db.refresh(us)
    return {
        "message": f"Skill '{skill_obj.name}' saved to profile.",
        "completion_percentage": pct,
        "skill": {
            "user_skill_id": us.id,
            "skill_id": skill_obj.id,
            "name": skill_obj.name,
            "category": skill_obj.category,
            "is_soft_skill": is_soft_skill(skill_obj.name)
            or (skill_obj.category or "").lower() in {"soft", "soft skill", "soft skills"},
            "source": us.source,
            "is_verified": us.is_verified,
        },
    }


@router.delete("/skills/{user_skill_id}")
def delete_profile_skill(
    user_skill_id: int,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    row = (
        db.query(UserSkill)
        .filter(UserSkill.id == user_skill_id, UserSkill.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found on your profile.")

    db.delete(row)
    db.flush()
    profile = _get_or_create_profile(current_user, db)
    pct = recalculate_profile_completion(current_user, profile, db)
    db.commit()
    return {
        "message": "Skill removed from profile.",
        "completion_percentage": pct,
    }