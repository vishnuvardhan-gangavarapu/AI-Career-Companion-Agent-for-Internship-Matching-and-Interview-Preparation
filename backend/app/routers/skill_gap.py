from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_analyzed_resume
from app.models.models import (
    Internship,
    InternshipSkill,
    LearningProgress,
    LearningTask,
    ProfileSection,
    Skill,
    User,
    UserProfile,
    UserSkill,
)
from app.routers.profile import recalculate_profile_completion
from app.schemas.preparation import ToggleLearningTaskRequest
from app.services.notification_service import create_notification
from app.services.prep_service import generate_skill_learning_tasks
from app.services.regex_extractor import normalize_skill_name

router = APIRouter(prefix="/api/skill-gap", tags=["Skill Gap & Learning Loop"])


def compute_user_skill_gap(user_id: int, db: Session, target_role_override: Optional[str] = None) -> dict:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user_id).first()
    target_role = (
        target_role_override.strip()
        if target_role_override and target_role_override.strip()
        else (profile.target_role if profile and profile.target_role else None)
    )

    user_skill_rows = (
        db.query(UserSkill, Skill)
        .join(Skill, UserSkill.skill_id == Skill.id)
        .filter(UserSkill.user_id == user_id)
        .all()
    )
    user_skill_ids = {us.skill_id for us, _ in user_skill_rows}
    user_skills_list = [
        {
            "skill_id": sk.id,
            "name": sk.name,
            "category": sk.category,
            "source": us.source,
            "is_verified": us.is_verified,
        }
        for us, sk in user_skill_rows
    ]

    # Find relevant internships based on target role or overlapping user skills
    relevant_internship_ids: List[int] = []
    if target_role:
        tokens = [t for t in target_role.lower().split() if len(t) > 2 and t not in {"intern", "engineer", "developer", "associate"}]
        if tokens:
            q = db.query(Internship.id).filter(Internship.is_available.is_(True))
            for tok in tokens[:2]:
                q = q.filter(Internship.title.ilike(f"%{tok}%"))
            relevant_internship_ids = [r[0] for r in q.limit(60).all()]

    if not relevant_internship_ids and user_skill_ids:
        relevant_internship_ids = [
            r[0]
            for r in db.query(InternshipSkill.internship_id)
            .filter(InternshipSkill.skill_id.in_(user_skill_ids))
            .group_by(InternshipSkill.internship_id)
            .order_by(func.count(InternshipSkill.skill_id).desc())
            .limit(60)
            .all()
        ]

    if not relevant_internship_ids:
        relevant_internship_ids = [
            r[0] for r in db.query(Internship.id).filter(Internship.is_available.is_(True)).limit(50).all()
        ]

    # Aggregate demanded skills across relevant opportunities
    demanded_rows = (
        db.query(Skill, func.count(InternshipSkill.internship_id).label("demand_count"))
        .join(InternshipSkill, InternshipSkill.skill_id == Skill.id)
        .filter(InternshipSkill.internship_id.in_(relevant_internship_ids))
        .group_by(Skill.id)
        .order_by(func.count(InternshipSkill.internship_id).desc())
        .limit(25)
        .all()
    )

    matched_demanded = []
    missed_skills = []
    for sk, demand_count in demanded_rows:
        if sk.id in user_skill_ids:
            matched_demanded.append({"skill_id": sk.id, "name": sk.name, "demand_count": demand_count})
        else:
            tasks_total = db.query(func.count(LearningTask.id)).filter(LearningTask.skill_id == sk.id).scalar() or 0
            tasks_done = 0
            if tasks_total > 0:
                tasks_done = (
                    db.query(func.count(LearningProgress.id))
                    .join(LearningTask, LearningProgress.learning_task_id == LearningTask.id)
                    .filter(
                        LearningProgress.user_id == user_id,
                        LearningProgress.is_completed.is_(True),
                        LearningTask.skill_id == sk.id,
                    )
                    .scalar()
                    or 0
                )
            learning_pct = round((tasks_done / tasks_total) * 100) if tasks_total > 0 else 0
            missed_skills.append(
                {
                    "skill_id": sk.id,
                    "name": sk.name,
                    "category": sk.category,
                    "demand_count": demand_count,
                    "learning_percentage": learning_pct,
                    "ready_for_exam": tasks_total > 0 and tasks_done >= tasks_total,
                }
            )

    total_benchmark = len(matched_demanded) + len(missed_skills)
    readiness_pct = round((len(matched_demanded) / total_benchmark) * 100) if total_benchmark > 0 else 100
    gap_pct = 100 - readiness_pct

    return {
        "target_role": target_role,
        "readiness_percentage": readiness_pct,
        "skill_gap_percentage": gap_pct,
        "matched_count": len(matched_demanded),
        "missed_count": len(missed_skills),
        "user_skills": user_skills_list,
        "matched_demanded_skills": matched_demanded,
        "missed_skills": missed_skills,
    }


@router.get("")
def get_skill_gap_overview(
    target_role: Optional[str] = Query(default=None),
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    return compute_user_skill_gap(current_user.id, db, target_role)


@router.get("/skills/{skill_id}/learning")
def get_skill_learning_plan(
    skill_id: int,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    skill = db.query(Skill).filter(Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found.")

    tasks = (
        db.query(LearningTask)
        .filter(LearningTask.skill_id == skill.id)
        .order_by(LearningTask.display_order.asc(), LearningTask.id.asc())
        .all()
    )
    if not tasks:
        generated = generate_skill_learning_tasks(skill.name, skill.category)
        for idx, item in enumerate(generated, start=1):
            t = LearningTask(
                skill_id=skill.id,
                title=item["title"][:255],
                description=item.get("description") or "",
                resource_url=item.get("resource_url") or "",
                display_order=idx,
            )
            db.add(t)
        db.commit()
        tasks = (
            db.query(LearningTask)
            .filter(LearningTask.skill_id == skill.id)
            .order_by(LearningTask.display_order.asc(), LearningTask.id.asc())
            .all()
        )

    progress_rows = (
        db.query(LearningProgress)
        .filter(
            LearningProgress.user_id == current_user.id,
            LearningProgress.learning_task_id.in_([t.id for t in tasks]),
        )
        .all()
    )
    completed_map = {p.learning_task_id: p.is_completed for p in progress_rows}

    task_items = []
    done_count = 0
    for t in tasks:
        is_done = bool(completed_map.get(t.id, False))
        if is_done:
            done_count += 1
        task_items.append(
            {
                "task_id": t.id,
                "title": t.title,
                "description": t.description,
                "resource_url": t.resource_url,
                "display_order": t.display_order,
                "is_completed": is_done,
            }
        )

    total_tasks = len(task_items)
    completion_pct = round((done_count / total_tasks) * 100) if total_tasks > 0 else 0

    return {
        "skill_id": skill.id,
        "skill_name": skill.name,
        "category": skill.category,
        "completed_tasks": done_count,
        "total_tasks": total_tasks,
        "completion_percentage": completion_pct,
        "exam_unlocked": total_tasks > 0 and done_count == total_tasks,
        "tasks": task_items,
    }


@router.patch("/tasks/{task_id}")
def toggle_learning_task_completion(
    task_id: int,
    payload: ToggleLearningTaskRequest,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    task = db.query(LearningTask).filter(LearningTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learning task not found.")

    progress = (
        db.query(LearningProgress)
        .filter(
            LearningProgress.user_id == current_user.id,
            LearningProgress.learning_task_id == task.id,
        )
        .first()
    )
    now = datetime.now(timezone.utc)
    if not progress:
        progress = LearningProgress(
            user_id=current_user.id,
            learning_task_id=task.id,
            is_completed=payload.is_completed,
            completed_at=now if payload.is_completed else None,
        )
        db.add(progress)
    else:
        progress.is_completed = payload.is_completed
        progress.completed_at = now if payload.is_completed else None

    db.commit()
    return get_skill_learning_plan(task.skill_id, current_user, db)


@router.post("/skills/{skill_id}/sync-to-profile")
def add_verified_skill_to_profile(
    skill_id: int,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    """Adds a verified/learned skill into user_skills & updates profile completion."""
    skill = db.query(Skill).filter(Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found.")

    existing = (
        db.query(UserSkill)
        .filter(
            UserSkill.user_id == current_user.id,
            UserSkill.skill_id == skill.id,
        )
        .first()
    )
    if not existing:
        db.add(
            UserSkill(
                user_id=current_user.id,
                skill_id=skill.id,
                source="learning_exam",
                source_resume_id=None,
                is_verified=True,
            )
        )
    else:
        existing.is_verified = True

    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if profile:
        recalculate_profile_completion(current_user, profile, db)

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="skill_verified",
        title=f"Skill Added: {skill.name}",
        message=f"'{skill.name}' is now verified on your Main Profile and unlocked in Internship Matching!",
        related_entity_type="skill",
        related_entity_id=skill.id,
    )
    db.commit()

    return {
        "message": f"'{skill.name}' added to your profile skills.",
        "skill_gap": compute_user_skill_gap(current_user.id, db),
    }