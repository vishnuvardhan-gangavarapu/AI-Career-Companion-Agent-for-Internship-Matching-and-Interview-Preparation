import uuid
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.dependencies import get_user_storage_dir
from app.models.models import (
    ProfileSection,
    Resume,
    ResumeAnalysis,
    Skill,
    User,
    UserProfile,
    UserSkill,
)
from app.routers.profile import recalculate_profile_completion
from app.services.groq_client import chat_completion_json
from app.services.notification_service import create_notification
from app.services.regex_extractor import (
    extract_embedded_photo_bytes,
    extract_hyperlinks_from_file,
    extract_text_from_file,
    is_soft_skill,
    normalize_skill_name,
    regex_scan_resume,
    sanitize_text,
)

PIPELINE_STEPS = [
    {"key": "file_validation", "label": "File Validation & Text Extraction", "percent": 20},
    {"key": "media_regex_scan", "label": "Regex Contact, Links & Photo Scan", "percent": 40},
    {"key": "ai_structured_parsing", "label": "AI Resume Structuring & Skill Extraction", "percent": 65},
    {"key": "profile_skill_sync", "label": "Profile & Skill Database Sync", "percent": 85},
    {"key": "workspace_unlock", "label": "Unlocking Main Workspace & Matches", "percent": 100},
]


def initial_step_logs() -> List[Dict[str, Any]]:
    return [
        {
            "step_number": idx + 1,
            "key": s["key"],
            "label": s["label"],
            "status": "pending",
            "detail": "",
        }
        for idx, s in enumerate(PIPELINE_STEPS)
    ]


def _format_friendly_pipeline_error(exc: Exception, step_key: str) -> str:
    """Translates raw technical or API errors into clear, human-friendly messages."""
    raw = str(exc or "").strip()
    lower = raw.lower()

    if "not found on server storage" in lower:
        return "We could not find your uploaded resume file on the server. Please upload your resume again and retry."
    if "not extract enough readable text" in lower:
        return "We could not read enough text from this file. It may be a scanned image PDF—please upload a standard text-based PDF, DOCX, or TXT resume."
    if "rate_limit" in lower or "429" in lower or "too many requests" in lower:
        return "Our AI engine is handling high traffic right now. Please wait 15–30 seconds and click Analyze again."
    if "json_validate_failed" in lower or "could not be structured" in lower or "json" in lower:
        return "The AI had trouble organizing a section of this resume layout. Please click Analyze again to retry."
    if "timeout" in lower or "timed out" in lower or "connection" in lower:
        return "Connection to the AI service timed out. Please check your internet connection and click Analyze again."
    if "api_key" in lower or "not configured" in lower or "401" in lower:
        return "AI analysis service is temporarily unavailable. Please try again in a few moments."
    if step_key == "profile_skill_sync":
        return "We extracted your resume, but hit a temporary issue saving it to your profile. Please click Analyze again."

    return "Something went wrong while analyzing your resume. Please click Analyze again or try uploading a clean PDF/DOCX file."


def _update_step(
    db: Session,
    analysis: ResumeAnalysis,
    step_logs: List[Dict[str, Any]],
    step_idx: int,
    status: str,
    detail: str = "",
):
    updated = deepcopy(step_logs)
    updated[step_idx]["status"] = status
    if detail:
        updated[step_idx]["detail"] = detail
    analysis.current_step = updated[step_idx]["key"]
    analysis.step_logs = updated
    db.commit()
    return updated


def _clean_string_list(items: Any) -> List[str]:
    if not isinstance(items, list):
        return []
    result = []
    for item in items:
        if isinstance(item, str) and item.strip():
            result.append(sanitize_text(item))
        elif isinstance(item, dict):
            joined = " — ".join(sanitize_text(str(v)) for v in item.values() if v)
            if joined:
                result.append(joined)
    return list(dict.fromkeys(result))


def _dedupe_skills(raw_skills: List[str]) -> List[str]:
    seen_norms = set()
    cleaned: List[str] = []
    for raw in raw_skills:
        s = sanitize_text(str(raw)).strip()
        if not s:
            continue
        norm = normalize_skill_name(s)
        if not norm or norm in seen_norms:
            continue
        seen_norms.add(norm)
        cleaned.append(s)
    return cleaned


def run_resume_analysis_pipeline(resume_id: int, user_id: int, analysis_id: int):
    db = SessionLocal()
    step_logs = initial_step_logs()
    current_step_idx = 0

    try:
        resume = db.query(Resume).filter(Resume.id == resume_id, Resume.user_id == user_id).first()
        analysis = db.query(ResumeAnalysis).filter(ResumeAnalysis.id == analysis_id).first()
        user = db.query(User).filter(User.id == user_id).first()
        if not resume or not analysis or not user:
            return

        step_logs = analysis.step_logs or initial_step_logs()
        file_path = Path(resume.file_path)

        # STEP 1: File Validation & Text Extraction
        current_step_idx = 0
        step_logs = _update_step(db, analysis, step_logs, 0, "running", "Reading document layout, text & links...")
        if not file_path.exists():
            raise RuntimeError("Uploaded resume file not found on server storage.")

        raw_text = extract_text_from_file(file_path)
        embedded_urls = extract_hyperlinks_from_file(file_path)
        if len(raw_text.strip()) < 35:
            raise RuntimeError(
                "Could not extract enough readable text from this file. Please upload a text-based PDF, DOCX, or TXT."
            )
        step_logs = _update_step(
            db,
            analysis,
            step_logs,
            0,
            "completed",
            f"Extracted {len(raw_text)} chars & {len(embedded_urls)} links.",
        )

        # STEP 2: Regex Contact, Links & Embedded Photo Scan
        current_step_idx = 1
        step_logs = _update_step(db, analysis, step_logs, 1, "running", "Scanning contacts, links & photo...")
        all_skills = db.query(Skill).all()
        known_skill_map = {s.normalized_name: s.name for s in all_skills}

        regex_data = regex_scan_resume(raw_text, known_skill_map, embedded_urls)
        photo_bytes = extract_embedded_photo_bytes(file_path)

        photo_detail = "Embedded profile photo extracted." if photo_bytes else "No embedded photo found."
        step_logs = _update_step(
            db,
            analysis,
            step_logs,
            1,
            "completed",
            f"Found {len(regex_data['regex_matched_skills'])} matched skills. {photo_detail}",
        )

        # STEP 3: AI Structured Parsing via Groq
        current_step_idx = 2
        step_logs = _update_step(db, analysis, step_logs, 2, "running", "Structuring all resume sections & skills...")

        has_dedicated = regex_data.get("has_dedicated_skill_sections", False)
        if has_dedicated:
            skill_instruction = (
                "CRITICAL RULE FOR SKILLS EXTRACTION:\n"
                "1. Extract `skills` (technical skills) ONLY from the resume's dedicated Technical Skills / Skills / Core Competencies section(s). "
                "Do NOT infer or pull extra technologies from Projects, Work Experience bullets, Education/Coursework, Summary, or Achievements.\n"
                "2. Extract `soft_skills` ONLY from the resume's dedicated Soft Skills / Interpersonal Skills section(s). "
                "Do NOT infer soft skills from summary prose or project descriptions.\n"
                "3. Keep each skill concise and canonical without duplicates like HTML and HTML5.\n\n"
            )
        else:
            skill_instruction = (
                "CRITICAL RULE FOR SKILLS EXTRACTION:\n"
                "This resume does not have a dedicated Skills heading. Extract canonical technical skills (`skills`) "
                "and soft skills (`soft_skills`) clearly demonstrated in the resume without duplicates.\n\n"
            )

        system_prompt = (
            "You are an expert ATS resume parser. Extract EVERY single detail accurately from any resume format "
            "(single-column, two-column, fresher, student, graduate, or experienced).\n\n"
            "STRICT JSON RULES:\n"
            "- Output strictly valid RFC-8259 JSON with plain string values only. Never write JavaScript expressions like .replace() or comments inside JSON.\n"
            "- Extract EVERY single certification listed in the Certifications section as its own object in `certifications` "
            "(do not skip lines that lack bullet symbols).\n"
            "- Extract EVERY project, job/internship, degree, achievement, and custom section in full without truncating arrays.\n\n"
            f"{skill_instruction}"
            "Return ONLY valid JSON with these exact keys:\n"
            "{\n"
            '  "full_name": "candidate full name printed on the resume",\n'
            '  "email": "candidate email address on the resume",\n'
            '  "phone": "candidate phone number with country code if present",\n'
            '  "linkedin_url": "full LinkedIn URL if present or empty string",\n'
            '  "github_url": "full GitHub URL if present or empty string",\n'
            '  "portfolio_url": "full Portfolio/website URL if present or empty string",\n'
            '  "headline": "concise professional headline",\n'
            '  "target_role": "best matching primary job/internship role title",\n'
            '  "location": "city, state/country or empty string",\n'
            '  "summary": "2-3 sentence professional summary",\n'
            '  "skills": ["unique canonical technical skills"],\n'
            '  "soft_skills": ["unique canonical soft skills"],\n'
            '  "education": [{"degree": "", "institution": "", "location": "", "year": "", "score": ""}],\n'
            '  "experience": [{"role": "", "company": "", "duration": "", "highlights": [""]}],\n'
            '  "projects": [{"name": "", "link": "", "tech_stack": [""], "description": ""}],\n'
            '  "certifications": [{"name": "", "issuer": "", "year": "", "link": ""}],\n'
            '  "achievements": ["awards, hackathons, rankings"],\n'
            '  "extra_sections": [{"title": "Publications / Volunteering / Languages / Additional Information", "items": ["detail"]}]\n'
            "}"
        )
        user_prompt = (
            f"Contact & Link Hints: emails={regex_data['emails']}, phones={regex_data['phones']}, "
            f"linkedin={regex_data.get('linkedin')}, github={regex_data.get('github')}, "
            f"portfolio={regex_data.get('portfolio')}, all_urls={regex_data.get('urls')}\n\n"
            f"Full Resume Text:\n{raw_text[:16000]}"
        )
        ai_parsed = chat_completion_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            use_reasoning_model=True,
            temperature=0.05,
        )

        extracted_name = sanitize_text(str(ai_parsed.get("full_name") or ""))
        if not extracted_name:
            first_lines = [ln.strip().lstrip("#").strip() for ln in raw_text.splitlines() if ln.strip()]
            if first_lines and len(first_lines[0]) <= 60 and "@" not in first_lines[0]:
                extracted_name = sanitize_text(first_lines[0])

        extracted_email = sanitize_text(str(ai_parsed.get("email") or "")) or (
            regex_data["emails"][0] if regex_data["emails"] else ""
        )
        extracted_phone = sanitize_text(str(ai_parsed.get("phone") or "")) or (
            regex_data["phones"][0] if regex_data["phones"] else ""
        )
        extracted_linkedin = sanitize_text(str(ai_parsed.get("linkedin_url") or "")) or (
            regex_data.get("linkedin") or ""
        )
        extracted_github = sanitize_text(str(ai_parsed.get("github_url") or "")) or (
            regex_data.get("github") or ""
        )
        extracted_portfolio = sanitize_text(str(ai_parsed.get("portfolio_url") or "")) or (
            regex_data.get("portfolio") or ""
        )

        raw_ai_hard = _clean_string_list(ai_parsed.get("skills"))
        raw_ai_soft = _clean_string_list(ai_parsed.get("soft_skills"))

        regex_hard = [s for s in regex_data.get("regex_tech_skills", []) if not is_soft_skill(s)]
        regex_soft = [s for s in regex_data.get("regex_soft_skills", []) if is_soft_skill(s)]

        merged_tech_skills = _dedupe_skills(
            [s for s in raw_ai_hard if not is_soft_skill(s)]
            + [s for s in raw_ai_soft if not is_soft_skill(s)]
            + regex_hard
        )
        merged_soft_skills = _dedupe_skills(
            [s for s in raw_ai_soft if is_soft_skill(s)]
            + [s for s in raw_ai_hard if is_soft_skill(s)]
            + regex_soft
        )

        extracted_payload = {
            "raw_text_preview": raw_text[:2500],
            "full_name": extracted_name,
            "email": extracted_email,
            "phone": extracted_phone,
            "linkedin_url": extracted_linkedin,
            "github_url": extracted_github,
            "portfolio_url": extracted_portfolio,
            "contacts": {
                "emails": regex_data["emails"],
                "phones": regex_data["phones"],
                "linkedin": extracted_linkedin or None,
                "github": extracted_github or None,
                "portfolio": extracted_portfolio or None,
                "urls": regex_data["urls"],
            },
            "headline": sanitize_text(str(ai_parsed.get("headline") or "")),
            "target_role": sanitize_text(str(ai_parsed.get("target_role") or "")),
            "location": sanitize_text(str(ai_parsed.get("location") or "")),
            "summary": sanitize_text(str(ai_parsed.get("summary") or "")),
            "skills": merged_tech_skills,
            "soft_skills": merged_soft_skills,
            "education": ai_parsed.get("education") if isinstance(ai_parsed.get("education"), list) else [],
            "experience": ai_parsed.get("experience") if isinstance(ai_parsed.get("experience"), list) else [],
            "projects": ai_parsed.get("projects") if isinstance(ai_parsed.get("projects"), list) else [],
            "certifications": ai_parsed.get("certifications") if isinstance(ai_parsed.get("certifications"), list) else [],
            "achievements": _clean_string_list(ai_parsed.get("achievements")),
            "extra_sections": ai_parsed.get("extra_sections") if isinstance(ai_parsed.get("extra_sections"), list) else [],
        }
        analysis.extracted_data = extracted_payload
        step_logs = _update_step(
            db,
            analysis,
            step_logs,
            2,
            "completed",
            f"Structured {len(merged_tech_skills)} technical & {len(merged_soft_skills)} soft skills.",
        )

        # STEP 4: Profile & Normalized Skill Database Sync
        current_step_idx = 3
        step_logs = _update_step(db, analysis, step_logs, 3, "running", "Syncing separate Main Profile & skills...")

        profile = db.query(UserProfile).filter(UserProfile.user_id == user_id).first()
        if not profile:
            profile = UserProfile(user_id=user_id, profile_overrides={})
            db.add(profile)
            db.flush()

        existing_overrides = dict(profile.profile_overrides or {})
        resume_identity = {
            "full_name": extracted_name or existing_overrides.get("full_name") or user.full_name,
            "email": extracted_email or existing_overrides.get("email") or user.email,
            "phone": extracted_phone or existing_overrides.get("phone") or user.phone or "",
            "linkedin_url": extracted_linkedin,
            "github_url": extracted_github,
            "portfolio_url": extracted_portfolio,
            "all_links": regex_data["urls"],
        }
        existing_overrides.update(resume_identity)
        existing_overrides["resume_identity"] = resume_identity
        profile.profile_overrides = existing_overrides

        if extracted_payload["headline"]:
            profile.headline = extracted_payload["headline"][:255]
        if extracted_payload["target_role"]:
            profile.target_role = extracted_payload["target_role"][:255]
        if extracted_payload["location"]:
            profile.location = extracted_payload["location"][:255]
        if extracted_payload["summary"]:
            profile.summary = extracted_payload["summary"]

        if photo_bytes:
            if profile.profile_photo_path:
                Path(profile.profile_photo_path).unlink(missing_ok=True)
            avatars_dir = get_user_storage_dir(user_id, "avatars")
            avatar_file = avatars_dir / f"resume_avatar_{uuid.uuid4().hex}.webp"
            avatar_file.write_bytes(photo_bytes)
            profile.profile_photo_path = str(avatar_file)
            profile.updated_at = datetime.now(timezone.utc)

        db.query(ProfileSection).filter(
            ProfileSection.user_id == user_id,
            ProfileSection.section_source == "resume",
        ).delete(synchronize_session=False)

        section_candidates = [
            ("Education", {"items": extracted_payload["education"]}, 1),
            ("Experience", {"items": extracted_payload["experience"]}, 2),
            ("Projects", {"items": extracted_payload["projects"]}, 3),
            ("Certifications", {"items": extracted_payload["certifications"]}, 4),
            ("Achievements", {"items": extracted_payload["achievements"]}, 5),
        ]
        order_cursor = 6
        seen_titles = {t.lower() for t, _, _ in section_candidates}
        for extra in extracted_payload["extra_sections"]:
            if isinstance(extra, dict) and extra.get("title") and extra.get("items"):
                clean_title = sanitize_text(str(extra["title"]))[:150]
                if clean_title and clean_title.lower() not in seen_titles:
                    seen_titles.add(clean_title.lower())
                    section_candidates.append((clean_title, {"items": extra["items"]}, order_cursor))
                    order_cursor += 1

        for title, content, order in section_candidates:
            if content["items"]:
                db.add(
                    ProfileSection(
                        user_id=user_id,
                        section_title=title,
                        section_content=content,
                        display_order=order,
                        section_source="resume",
                        source_resume_id=resume.id,
                    )
                )

        db.query(UserSkill).filter(
            UserSkill.user_id == user_id,
            UserSkill.source == "resume",
        ).delete(synchronize_session=False)

        existing_manual_norms = {
            normalize_skill_name(sk.name)
            for _, sk in db.query(UserSkill, Skill)
            .join(Skill, UserSkill.skill_id == Skill.id)
            .filter(UserSkill.user_id == user_id)
            .all()
        }

        skill_lookup = {s.normalized_name: s for s in db.query(Skill).all()}
        seen_norms = set(existing_manual_norms)

        tagged_skill_stream = [(sk, "Extracted") for sk in merged_tech_skills] + [
            (sk, "Soft Skill") for sk in merged_soft_skills
        ]

        for raw_sk, cat_label in tagged_skill_stream:
            norm = normalize_skill_name(raw_sk)
            if not norm or norm in seen_norms:
                continue
            seen_norms.add(norm)

            skill_obj = skill_lookup.get(norm)
            if not skill_obj:
                skill_obj = Skill(
                    name=raw_sk.strip()[:150],
                    normalized_name=norm[:150],
                    category=cat_label,
                )
                db.add(skill_obj)
                db.flush()
                skill_lookup[norm] = skill_obj
            elif cat_label == "Soft Skill" and (skill_obj.category or "").lower() not in {
                "soft",
                "soft skill",
                "soft skills",
            }:
                skill_obj.category = "Soft Skill"

            db.add(
                UserSkill(
                    user_id=user_id,
                    skill_id=skill_obj.id,
                    source="resume",
                    source_resume_id=resume.id,
                    is_verified=False,
                )
            )

        recalculate_profile_completion(user, profile, db)
        step_logs = _update_step(db, analysis, step_logs, 3, "completed", "Separate Main Profile & skills synced.")

        # STEP 5: Activate Resume & Unlock Main Workspace
        current_step_idx = 4
        step_logs = _update_step(db, analysis, step_logs, 4, "running", "Activating Main Dashboard & Sidebar...")

        db.query(Resume).filter(
            Resume.user_id == user_id,
            Resume.id != resume.id,
            Resume.is_active.is_(True),
        ).update({"is_active": False}, synchronize_session=False)

        now = datetime.now(timezone.utc)
        resume.analysis_status = "analyzed"
        resume.is_active = True
        resume.analyzed_at = now

        analysis.status = "succeeded"
        analysis.completed_at = now
        step_logs = _update_step(
            db, analysis, step_logs, 4, "completed", "All 11 features unlocked!"
        )

        create_notification(
            db=db,
            user_id=user_id,
            notification_type="resume_analyzed",
            title="Resume Analyzed Successfully",
            message=f"'{resume.resume_name}' is now active. Main Profile updated separately from your registered account.",
            related_entity_type="resume",
            related_entity_id=resume.id,
        )
        db.commit()

    except Exception as exc:
        db.rollback()
        failed_key = PIPELINE_STEPS[current_step_idx]["key"]
        friendly_msg = _format_friendly_pipeline_error(exc, failed_key)

        resume = db.query(Resume).filter(Resume.id == resume_id).first()
        analysis = db.query(ResumeAnalysis).filter(ResumeAnalysis.id == analysis_id).first()
        if analysis:
            failed_logs = deepcopy(analysis.step_logs or initial_step_logs())
            failed_logs[current_step_idx]["status"] = "failed"
            failed_logs[current_step_idx]["detail"] = friendly_msg
            analysis.status = "failed"
            analysis.failed_step = failed_key
            analysis.step_logs = failed_logs
            analysis.error_message = friendly_msg
            analysis.completed_at = datetime.now(timezone.utc)
        if resume:
            resume.analysis_status = "failed"
            resume.is_active = False

        create_notification(
            db=db,
            user_id=user_id,
            notification_type="resume_analysis_failed",
            title="Resume Analysis Needs Retry",
            message=f"Could not complete '{PIPELINE_STEPS[current_step_idx]['label']}': {friendly_msg}",
            related_entity_type="resume",
            related_entity_id=resume_id,
        )
        db.commit()
    finally:
        db.close()