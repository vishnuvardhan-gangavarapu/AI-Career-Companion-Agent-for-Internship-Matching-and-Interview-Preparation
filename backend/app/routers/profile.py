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
    """
    Dynamically computes profile completion (0-100%) strictly from verified,
    present database fields and existing files—with zero hardcoded floors.
    """
    overrides = profile.profile_overrides or {}
    effective_name = (overrides.get("full_name") or user.full_name or "").strip()
    effective_email = (overrides.get("email") or user.email or "").strip()
    effective_phone = (overrides.get("phone") or user.phone or "").strip()

    score = 0
    if effective_name:
        score += 10
    if effective_email:
        score += 10
    if effective_phone:
        score += 5

    # Only award photo points if the file path exists on disk
    if profile.profile_photo_path and Path(profile.profile_photo_path).exists():
        score += 10
    elif profile.profile_photo_path:
        # Clean up stale pointer if ephemeral disk wiped the file
        profile.profile_photo_path = None

    if (profile.headline or "").strip():
        score += 10
    if (profile.target_role or "").strip():
        score += 10
    if (profile.location or "").strip():
        score += 5
    if (profile.summary or "").strip():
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
    if skills_count >= 5:
        score += 10
    elif skills_count >= 1:
        score += 5

    profile.completion_percentage = min(100, score)
    return profile.completion_percentage


def _purge_stale_resume_profile_data(user: User, profile: UserProfile, db: Session) -> None:
    """
    Removes any lingering resume-derived profile data, sections, skills, or resume avatar
    when the user has no active analyzed resume.
    """
    db.query(ProfileSection).filter(
        ProfileSection.user_id == user.id,
        ProfileSection.section_source == "resume",
    ).delete(synchronize_session=False)

    db.query(UserSkill).filter(
        UserSkill.user_id == user.id,
        UserSkill.source == "resume",
    ).delete(synchronize_session=False)

    overrides = dict(profile.profile_overrides or {})
    had_resume_identity = bool(overrides.get("resume_identity"))

    if had_resume_identity:
        profile.headline = None
        profile.target_role = None
        profile.location = None
        profile.summary = None

        for key in (
            "resume_identity",
            "full_name",
            "email",
            "phone",
            "linkedin_url",
            "github_url",
            "portfolio_url",
            "all_links",
        ):
            overrides.pop(key, None)
        profile.profile_overrides = overrides

    if profile.profile_photo_path and "resume_avatar_" in Path(profile.profile_photo_path).name:
        Path(profile.profile_photo_path).unlink(missing_ok=True)
        profile.profile_photo_path = None


def _get_or_create_profile(user: User, db: Session) -> UserProfile:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    if not profile:
        profile = UserProfile(user_id=user.id, profile_overrides={}, completion_percentage=0)
        db.add(profile)
        db.flush()
        recalculate_profile_completion(user, profile, db)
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

    if not active_resume:
        # Self-heal any leftover resume-synced data if the active resume was deleted
        _purge_stale_resume_profile_data(current_user, profile, db)

    # Backfill resume-extracted identity into profile_overrides if missing while active_resume exists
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
            resume_identity = {
                "full_name": ed.get("full_name") or current_user.full_name,
                "email": ed.get("email") or (contacts.get("emails")[0] if contacts.get("emails") else current_user.email),
                "phone": ed.get("phone") or (contacts.get("phones")[0] if contacts.get("phones") else current_user.phone or ""),
                "linkedin_url": ed.get("linkedin_url") or contacts.get("linkedin") or "",
                "github_url": ed.get("github_url") or contacts.get("github") or "",
                "portfolio_url": ed.get("portfolio_url") or contacts.get("portfolio") or "",
            }
            overrides.update(resume_identity)
            overrides["resume_identity"] = resume_identity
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
        if profile.profile_photo_path and Path(profile.profile_photo_path).exists()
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
            status_code=status.HTTP_413_REQUEST_ENTITY_LARGE,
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
        message=f"Your Profile details were saved ({pct}% complete).",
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