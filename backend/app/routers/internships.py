from typing import List, Optional, Set

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_active_account, require_analyzed_resume
from app.models.models import (
    Application,
    Internship,
    ProfileSection,
    Resume,
    SavedInternship,
    Skill,
    User,
    UserProfile,
    UserSkill,
)
from app.schemas.internship import (
    CoverLetterDownloadRequest,
    CoverLetterGenerateRequest,
)
from app.services.cover_letter_service import (
    generate_fresh_cover_letter,
    render_cover_letter_docx,
    render_cover_letter_pdf,
)
from app.services.notification_service import create_notification
from app.services.regex_extractor import normalize_skill_name

router = APIRouter(prefix="/api", tags=["Internships, Saved & Cover Letter"])


def _get_user_skill_set(user_id: int, db: Session) -> tuple[bool, Set[str], Optional[str]]:
    active_resume = (
        db.query(Resume)
        .filter(
            Resume.user_id == user_id,
            Resume.is_active.is_(True),
            Resume.analysis_status == "analyzed",
        )
        .first()
    )
    if not active_resume:
        return False, set(), None

    rows = (
        db.query(Skill.normalized_name)
        .join(UserSkill, UserSkill.skill_id == Skill.id)
        .filter(UserSkill.user_id == user_id)
        .all()
    )
    user_norm_skills = {r[0] for r in rows if r[0]}
    profile = db.query(UserProfile).filter(UserProfile.user_id == user_id).first()
    target_role = profile.target_role if profile and profile.target_role else None
    return True, user_norm_skills, target_role


def _compute_skill_match(
    required_skills: List[str],
    has_analyzed_resume: bool,
    user_norm_skills: Set[str],
) -> dict:
    if not has_analyzed_resume:
        return {
            "matched_skills": [],
            "missed_skills": [],
            "match_percentage": None,
        }

    matched = []
    missed = []
    for sk in required_skills or []:
        norm = normalize_skill_name(sk)
        if norm in user_norm_skills:
            matched.append(sk)
        else:
            missed.append(sk)

    total = len(matched) + len(missed)
    pct = round((len(matched) / total) * 100) if total > 0 else 100
    return {
        "matched_skills": matched,
        "missed_skills": missed,
        "match_percentage": pct,
    }


def _serialize_listing(
    item: Internship,
    saved_ids: Set[int],
    applied_map: dict[int, str],
    has_analyzed_resume: bool,
    user_norm_skills: Set[str],
    include_full_details: bool = False,
) -> dict:
    req_skills = item.required_skills or []
    match_info = _compute_skill_match(req_skills, has_analyzed_resume, user_norm_skills)

    data = {
        "id": item.id,
        "external_id": item.external_id,
        "title": item.title,
        "company_name": item.company_name,
        "company_image_url": item.company_image_url,
        "category": item.category,
        "department": item.department,
        "location": item.location,
        "work_mode": item.work_mode,
        "internship_type": item.internship_type,
        "education_level": item.education_level,
        "stipend": item.stipend,
        "stipend_min_inr": item.stipend_min_inr,
        "stipend_max_inr": item.stipend_max_inr,
        "is_paid": item.is_paid,
        "duration": item.duration,
        "experience_level": item.experience_level,
        "required_skills": req_skills,
        "matched_skills": match_info["matched_skills"],
        "missed_skills": match_info["missed_skills"],
        "match_percentage": match_info["match_percentage"],
        "is_saved": item.id in saved_ids,
        "application_status": applied_map.get(item.id),
        "openings": item.openings,
        "deadline": item.deadline,
    }
    if include_full_details:
        data.update(
            {
                "description": item.description,
                "eligibility": item.eligibility,
                "education_requirements": item.education_requirements,
                "work_authorization": item.work_authorization,
                "application_url": item.application_url,
                "application_method": item.application_method,
                "posted_at": item.posted_at,
                "start_date": item.start_date,
                "source_verified": item.source_verified,
            }
        )
    return data


@router.get("/internships")
def list_internships(
    search: Optional[str] = Query(default=None, description="Search by role, company, or skill"),
    internship_type: Optional[str] = Query(default=None, description="Internship | Graduate Job | Post-Graduate Role"),
    education_level: Optional[str] = Query(default=None, description="Undergraduate | Graduate | Post-Graduate | All"),
    work_mode: Optional[str] = Query(default=None, description="Remote | Hybrid | On-site"),
    is_paid: Optional[str] = Query(default=None, description="Paid | Unpaid"),
    category: Optional[str] = Query(default=None),
    location: Optional[str] = Query(default=None),
    matched_only: bool = Query(default=False, description="Only show listings matching user resume skills"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    has_analyzed, user_norm_skills, target_role = _get_user_skill_set(current_user.id, db)

    query = db.query(Internship).filter(Internship.is_available.is_(True))

    if internship_type:
        query = query.filter(Internship.internship_type == internship_type)
    if education_level:
        query = query.filter(Internship.education_level == education_level)
    if work_mode:
        query = query.filter(Internship.work_mode == work_mode)
    if is_paid:
        query = query.filter(Internship.is_paid == is_paid)
    if category:
        query = query.filter(Internship.category.ilike(f"%{category.strip()}%"))
    if location:
        query = query.filter(Internship.location.ilike(f"%{location.strip()}%"))
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Internship.title.ilike(term),
                Internship.company_name.ilike(term),
                Internship.category.ilike(term),
                Internship.description.ilike(term),
                Internship.required_skills.cast(str).ilike(term),
            )
        )

    all_matching_rows = query.order_by(Internship.id.asc()).all()

    saved_ids = {
        r[0]
        for r in db.query(SavedInternship.internship_id)
        .filter(SavedInternship.user_id == current_user.id)
        .all()
    }
    applied_rows = (
        db.query(Application.internship_id, Application.status)
        .filter(
            Application.user_id == current_user.id,
            Application.internship_id.is_not(None),
        )
        .all()
    )
    applied_map = {r[0]: r[1] for r in applied_rows}

    serialized = [
        _serialize_listing(item, saved_ids, applied_map, has_analyzed, user_norm_skills, False)
        for item in all_matching_rows
    ]

    # For Main users (resume analyzed), prioritize role & skill matches automatically
    if has_analyzed:
        role_tokens = set((target_role or "").lower().split()) - {"intern", "engineer", "developer", "associate"}
        for s in serialized:
            title_lower = s["title"].lower()
            role_bonus = 15 if any(tok in title_lower for tok in role_tokens if len(tok) > 2) else 0
            s["_rank_score"] = (s["match_percentage"] or 0) + role_bonus

        if matched_only:
            serialized = [s for s in serialized if len(s["matched_skills"]) > 0]

        serialized.sort(key=lambda x: (-x["_rank_score"], x["id"]))
        for s in serialized:
            s.pop("_rank_score", None)

    total = len(serialized)
    start = (page - 1) * page_size
    end = start + page_size

    return {
        "mode": "personalized_main" if has_analyzed else "browse_all_default",
        "target_role": target_role,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
        "items": serialized[start:end],
    }


@router.get("/internships/filters/meta")
def get_internship_filter_options(
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    categories = [
        r[0]
        for r in db.query(Internship.category)
        .filter(Internship.category.is_not(None))
        .distinct()
        .order_by(Internship.category.asc())
        .all()
    ]
    locations = [
        r[0]
        for r in db.query(Internship.location)
        .filter(Internship.location.is_not(None))
        .distinct()
        .order_by(Internship.location.asc())
        .all()
    ]
    return {
        "internship_types": ["Internship", "Graduate Job", "Post-Graduate Role"],
        "education_levels": ["Undergraduate", "Graduate", "Post-Graduate", "All"],
        "work_modes": ["Remote", "Hybrid", "On-site"],
        "payment_types": ["Paid", "Unpaid"],
        "categories": categories,
        "locations": locations,
    }


@router.get("/internships/{internship_id}")
def get_internship_details(
    internship_id: int,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    item = db.query(Internship).filter(Internship.id == internship_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found.")

    has_analyzed, user_norm_skills, _ = _get_user_skill_set(current_user.id, db)

    is_saved = (
        db.query(SavedInternship)
        .filter(
            SavedInternship.user_id == current_user.id,
            SavedInternship.internship_id == item.id,
        )
        .first()
        is not None
    )
    active_app = (
        db.query(Application)
        .filter(
            Application.user_id == current_user.id,
            Application.internship_id == item.id,
        )
        .order_by(Application.applied_at.desc())
        .first()
    )

    saved_ids = {item.id} if is_saved else set()
    applied_map = {item.id: active_app.status} if active_app else {}

    details = _serialize_listing(
        item, saved_ids, applied_map, has_analyzed, user_norm_skills, include_full_details=True
    )
    details["can_apply_directly"] = has_analyzed and (
        not active_app or active_app.status in ("withdrawn", "rejected")
    )
    return details


# =========================================================================
# SAVED INTERNSHIPS (Synced with Internship Cards & Details Page)
# =========================================================================
@router.post("/internships/{internship_id}/save")
def toggle_save_internship(
    internship_id: int,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    item = db.query(Internship).filter(Internship.id == internship_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found.")

    existing = (
        db.query(SavedInternship)
        .filter(
            SavedInternship.user_id == current_user.id,
            SavedInternship.internship_id == internship_id,
        )
        .first()
    )
    if existing:
        db.delete(existing)
        db.commit()
        return {
            "internship_id": internship_id,
            "is_saved": False,
            "message": "Removed from Saved Internships.",
        }

    saved = SavedInternship(user_id=current_user.id, internship_id=internship_id)
    db.add(saved)
    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="internship_saved",
        title="Opportunity Saved",
        message=f"Saved '{item.title}' at {item.company_name}.",
        related_entity_type="internship",
        related_entity_id=item.id,
    )
    db.commit()
    return {
        "internship_id": internship_id,
        "is_saved": True,
        "message": "Saved to Saved Internships.",
    }


@router.get("/saved-internships")
def list_saved_internships(
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    has_analyzed, user_norm_skills, _ = _get_user_skill_set(current_user.id, db)

    saved_rows = (
        db.query(SavedInternship, Internship)
        .join(Internship, SavedInternship.internship_id == Internship.id)
        .filter(SavedInternship.user_id == current_user.id)
        .order_by(SavedInternship.saved_at.desc())
        .all()
    )
    applied_rows = (
        db.query(Application.internship_id, Application.status)
        .filter(
            Application.user_id == current_user.id,
            Application.internship_id.is_not(None),
        )
        .all()
    )
    applied_map = {r[0]: r[1] for r in applied_rows}
    saved_ids = {s.internship_id for s, _ in saved_rows}

    items = []
    for saved_obj, internship_obj in saved_rows:
        serialized = _serialize_listing(
            internship_obj, saved_ids, applied_map, has_analyzed, user_norm_skills, False
        )
        serialized["saved_at"] = saved_obj.saved_at
        items.append(serialized)

    return {
        "total": len(items),
        "items": items,
    }


@router.delete("/saved-internships/{internship_id}")
def remove_saved_internship(
    internship_id: int,
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(SavedInternship)
        .filter(
            SavedInternship.user_id == current_user.id,
            SavedInternship.internship_id == internship_id,
        )
        .first()
    )
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved opportunity not found.")

    db.delete(existing)
    db.commit()
    return {"message": "Removed from Saved Internships.", "internship_id": internship_id}


# =========================================================================
# EPHEMERAL COVER LETTER GENERATION & EXPORT (Not Stored Until Applied)
# =========================================================================
@router.post("/internships/{internship_id}/cover-letter/generate")
def generate_cover_letter_for_opportunity(
    internship_id: int,
    payload: CoverLetterGenerateRequest,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    item = db.query(Internship).filter(Internship.id == internship_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found.")

    _, user_norm_skills, _ = _get_user_skill_set(current_user.id, db)
    match_info = _compute_skill_match(item.required_skills or [], True, user_norm_skills)

    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    overrides = (profile.profile_overrides or {}) if profile else {}

    sections = (
        db.query(ProfileSection)
        .filter(ProfileSection.user_id == current_user.id)
        .all()
    )
    all_user_skills = [
        r[0]
        for r in db.query(Skill.name)
        .join(UserSkill, UserSkill.skill_id == Skill.id)
        .filter(UserSkill.user_id == current_user.id)
        .all()
    ]

    sec_map = {s.section_title.strip().lower(): (s.section_content or {}).get("items", []) for s in sections}

    user_info = {
        "full_name": overrides.get("full_name") or current_user.full_name,
        "email": overrides.get("email") or current_user.email,
        "phone": overrides.get("phone") or current_user.phone,
        "linkedin_url": overrides.get("linkedin_url"),
        "github_url": overrides.get("github_url"),
        "portfolio_url": overrides.get("portfolio_url"),
        "location": profile.location if profile else None,
        "headline": profile.headline if profile else None,
        "summary": profile.summary if profile else None,
        "skills": all_user_skills,
        "projects": sec_map.get("projects", []),
        "experience": sec_map.get("experience", []),
        "education": sec_map.get("education", []),
    }
    internship_info = {
        "title": item.title,
        "company_name": item.company_name,
        "internship_type": item.internship_type,
        "department": item.department,
        "category": item.category,
        "location": item.location,
        "work_mode": item.work_mode,
        "required_skills": item.required_skills or [],
        "description": item.description,
    }

    letter_text = generate_fresh_cover_letter(
        user_info=user_info,
        internship_info=internship_info,
        matched_skills=match_info["matched_skills"],
        regeneration_count=payload.regeneration_count,
        custom_focus=payload.custom_focus,
    )

    return {
        "internship_id": item.id,
        "company_name": item.company_name,
        "title": item.title,
        "regeneration_count": payload.regeneration_count,
        "cover_letter": letter_text,
        "stored_in_db": False,
    }


@router.post("/internships/{internship_id}/cover-letter/download")
def download_cover_letter_file(
    internship_id: int,
    payload: CoverLetterDownloadRequest,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    item = db.query(Internship).filter(Internship.id == internship_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found.")

    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    overrides = (profile.profile_overrides or {}) if profile else {}
    candidate_name = overrides.get("full_name") or current_user.full_name

    safe_company = "".join(ch if ch.isalnum() else "_" for ch in item.company_name)
    if payload.format == "docx":
        raw = render_cover_letter_docx(payload.cover_letter_text)
        return Response(
            content=raw,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="Cover_Letter_{safe_company}.docx"'},
        )

    raw = render_cover_letter_pdf(payload.cover_letter_text, candidate_name, item.company_name)
    return Response(
        content=raw,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="Cover_Letter_{safe_company}.pdf"'},
    )