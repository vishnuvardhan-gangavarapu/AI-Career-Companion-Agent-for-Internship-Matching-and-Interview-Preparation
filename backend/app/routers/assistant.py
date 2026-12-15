from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.models import (
    Application,
    AssistantConversation,
    AssistantMessage,
    AtsResult,
    ChatSession,
    Internship,
    Notification,
    PreparationSession,
    ProfileSection,
    Resume,
    ResumeVersion,
    SavedInternship,
    Skill,
    User,
    UserProfile,
    UserSkill,
)
from app.routers.skill_gap import compute_user_skill_gap
from app.schemas.assistant import (
    AssistantConversationCreateRequest,
    AssistantMessageSendRequest,
)
from app.services.chat_service import generate_assistant_reply

router = APIRouter(prefix="/api/assistant", tags=["Floating AI Assistant"])


class AssistantConversationRenameRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)


def _get_owned_conversation(conversation_id: int, user_id: int, db: Session) -> AssistantConversation:
    conv = (
        db.query(AssistantConversation)
        .filter(
            AssistantConversation.id == conversation_id,
            AssistantConversation.user_id == user_id,
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    return conv


def _gather_live_user_stats(user: User, db: Session) -> dict:
    """Aggregates strictly user-scoped live snapshots across all 11 pages of InternMatch AI."""
    is_deactivated = (user.account_status or "").lower() == "deactivated"
    reactivation_note = (
        "Account is currently DEACTIVATED. All workspace features except Dashboard, Settings, and this AI Assistant are locked. "
        "To reactivate, go to Settings (/settings), enter your account password under Reactivate Account, and click Reactivate Account."
        if is_deactivated
        else None
    )

    active_resume = (
        db.query(Resume)
        .filter(
            Resume.user_id == user.id,
            Resume.is_active.is_(True),
            Resume.analysis_status == "analyzed",
        )
        .first()
    )
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    sections = (
        db.query(ProfileSection.section_title)
        .filter(ProfileSection.user_id == user.id)
        .all()
    )
    user_skills = [
        r[0]
        for r in db.query(Skill.name)
        .join(UserSkill, UserSkill.skill_id == Skill.id)
        .filter(UserSkill.user_id == user.id)
        .all()
    ]

    catalog_total = db.query(func.count(Internship.id)).filter(Internship.is_available.is_(True)).scalar() or 0
    all_resumes = (
        db.query(Resume)
        .filter(Resume.user_id == user.id)
        .order_by(Resume.uploaded_at.desc())
        .all()
    )
    recent_notifs = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(15)
        .all()
    )
    unread_notifs = sum(1 for n in recent_notifs if not n.is_read)
    notifications_summary = [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "is_read": n.is_read,
            "created_at": n.created_at.strftime("%Y-%m-%d %H:%M") if n.created_at else "",
        }
        for n in recent_notifs
    ]

    resumes_summary = [
        {
            "name": r.resume_name,
            "version": r.version_number,
            "status": r.analysis_status,
            "is_active": r.is_active,
        }
        for r in all_resumes[:10]
    ]

    if not active_resume:
        return {
            "full_name": user.full_name,
            "email": user.email,
            "account_status": user.account_status,
            "is_deactivated": is_deactivated,
            "reactivation_instructions": reactivation_note,
            "has_active_analyzed_resume": False,
            "resumes_list": resumes_summary,
            "target_role": profile.target_role if profile else None,
            "headline": profile.headline if profile else None,
            "location": profile.location if profile else None,
            "completion_percentage": profile.completion_percentage if profile else 0,
            "profile_sections": [s[0] for s in sections],
            "skills": user_skills,
            "skills_count": len(user_skills),
            "total_notifications": len(recent_notifs),
            "unread_notifications": unread_notifs,
            "notifications_list": notifications_summary,
            "catalog_total": catalog_total,
        }

    user_apps = (
        db.query(Application)
        .filter(Application.user_id == user.id)
        .order_by(Application.applied_at.desc())
        .all()
    )
    app_counts = {"pending": 0, "accepted": 0, "rejected": 0, "withdrawn": 0}
    app_items = []
    for a in user_apps:
        if a.status in app_counts:
            app_counts[a.status] += 1
        app_items.append(
            {
                "title": a.internship_title_snapshot,
                "company": a.company_name_snapshot,
                "status": a.status,
                "applied_at": a.applied_at.strftime("%Y-%m-%d") if a.applied_at else "",
            }
        )

    saved_rows = (
        db.query(Internship.title, Internship.company_name, Internship.internship_type, Internship.location)
        .join(SavedInternship, SavedInternship.internship_id == Internship.id)
        .filter(SavedInternship.user_id == user.id)
        .order_by(SavedInternship.saved_at.desc())
        .all()
    )
    saved_items = [
        {"title": r[0], "company": r[1], "type": r[2], "location": r[3]}
        for r in saved_rows
    ]

    latest_ats = (
        db.query(AtsResult)
        .filter(AtsResult.user_id == user.id)
        .order_by(AtsResult.created_at.desc())
        .first()
    )
    builder_versions = (
        db.query(ResumeVersion.version_name, ResumeVersion.template_id)
        .filter(ResumeVersion.user_id == user.id)
        .order_by(ResumeVersion.version_number.desc())
        .all()
    )

    gap_info = compute_user_skill_gap(user.id, db)

    prep_sessions = (
        db.query(PreparationSession)
        .filter(PreparationSession.user_id == user.id, PreparationSession.status == "completed")
        .order_by(PreparationSession.completed_at.desc())
        .limit(5)
        .all()
    )
    prep_chat_count = (
        db.query(func.count(ChatSession.id))
        .filter(ChatSession.user_id == user.id)
        .scalar()
        or 0
    )

    return {
        "full_name": user.full_name,
        "email": user.email,
        "account_status": user.account_status,
        "is_deactivated": is_deactivated,
        "reactivation_instructions": reactivation_note,
        "has_active_analyzed_resume": True,
        "active_resume_name": active_resume.resume_name,
        "resumes_list": resumes_summary,
        "target_role": profile.target_role if profile else None,
        "headline": profile.headline if profile else None,
        "location": profile.location if profile else None,
        "completion_percentage": profile.completion_percentage if profile else 0,
        "profile_sections": [s[0] for s in sections],
        "skills": user_skills,
        "skills_count": len(user_skills),
        "applications_total": len(user_apps),
        "applications_pending": app_counts["pending"],
        "applications_accepted": app_counts["accepted"],
        "applications_rejected": app_counts["rejected"],
        "applications_withdrawn": app_counts["withdrawn"],
        "applications_list": app_items[:25],
        "saved_count": len(saved_items),
        "saved_list": saved_items[:25],
        "latest_ats_score": f"{float(latest_ats.score)}%" if latest_ats and latest_ats.score is not None else "Not checked yet",
        "latest_ats_missing_keywords": (latest_ats.missing_keywords or [])[:10] if latest_ats else [],
        "builder_versions": [f"{v[0]} ({v[1]})" for v in builder_versions[:10]],
        "skill_readiness_percentage": gap_info["readiness_percentage"],
        "top_missed_skills": [m["name"] for m in gap_info["missed_skills"][:10]],
        "recent_prep_scores": [
            {
                "type": p.session_type,
                "role_or_skill": p.target_role,
                "score": f"{float(p.score)}%" if p.score is not None else "N/A",
            }
            for p in prep_sessions
        ],
        "prep_chat_sessions_count": prep_chat_count,
        "total_notifications": len(recent_notifs),
        "unread_notifications": unread_notifs,
        "notifications_list": notifications_summary,
        "catalog_total": catalog_total,
    }


@router.get("/conversations")
def list_assistant_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = (
        db.query(AssistantConversation)
        .filter(AssistantConversation.user_id == current_user.id)
        .order_by(AssistantConversation.updated_at.desc(), AssistantConversation.id.desc())
        .all()
    )
    return {
        "conversations": [
            {
                "id": c.id,
                "title": c.title,
                "created_at": c.created_at,
                "updated_at": c.updated_at,
            }
            for c in items
        ]
    }


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
def create_assistant_conversation(
    payload: AssistantConversationCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = AssistantConversation(
        user_id=current_user.id,
        title=(payload.title or "New Conversation").strip()[:255],
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return {
        "id": conv.id,
        "title": conv.title,
        "created_at": conv.created_at,
        "updated_at": conv.updated_at,
    }


@router.patch("/conversations/{conversation_id}")
def rename_assistant_conversation(
    conversation_id: int,
    payload: AssistantConversationRenameRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = _get_owned_conversation(conversation_id, current_user.id, db)
    conv.title = payload.title.strip()[:255]
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(conv)
    return {
        "id": conv.id,
        "title": conv.title,
        "updated_at": conv.updated_at,
    }


@router.get("/conversations/{conversation_id}")
def get_assistant_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = _get_owned_conversation(conversation_id, current_user.id, db)
    messages = (
        db.query(AssistantMessage)
        .filter(AssistantMessage.conversation_id == conv.id)
        .order_by(AssistantMessage.created_at.asc(), AssistantMessage.id.asc())
        .all()
    )
    return {
        "id": conv.id,
        "title": conv.title,
        "created_at": conv.created_at,
        "updated_at": conv.updated_at,
        "messages": [
            {
                "id": m.id,
                "sender": m.sender,
                "message_text": m.message_text,
                "created_at": m.created_at,
            }
            for m in messages
        ],
    }


@router.post("/conversations/{conversation_id}/messages")
def send_assistant_message(
    conversation_id: int,
    payload: AssistantMessageSendRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = _get_owned_conversation(conversation_id, current_user.id, db)

    user_msg = AssistantMessage(
        conversation_id=conv.id,
        sender="user",
        message_text=payload.message.strip(),
    )
    db.add(user_msg)
    db.flush()

    if conv.title in ("New Conversation", "Career Assistant Chat"):
        conv.title = payload.message.strip()[:60]

    history_rows = (
        db.query(AssistantMessage)
        .filter(AssistantMessage.conversation_id == conv.id, AssistantMessage.id != user_msg.id)
        .order_by(AssistantMessage.created_at.asc(), AssistantMessage.id.asc())
        .all()
    )
    history = [{"sender": m.sender, "message_text": m.message_text} for m in history_rows]
    user_stats = _gather_live_user_stats(current_user, db)

    reply_text = generate_assistant_reply(
        user_message=user_msg.message_text,
        recent_history=history,
        user_stats=user_stats,
    )

    ai_msg = AssistantMessage(
        conversation_id=conv.id,
        sender="assistant",
        message_text=reply_text,
    )
    db.add(ai_msg)
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user_msg)
    db.refresh(ai_msg)

    return {
        "conversation_id": conv.id,
        "conversation_title": conv.title,
        "user_message": {
            "id": user_msg.id,
            "sender": user_msg.sender,
            "message_text": user_msg.message_text,
            "created_at": user_msg.created_at,
        },
        "assistant_message": {
            "id": ai_msg.id,
            "sender": ai_msg.sender,
            "message_text": ai_msg.message_text,
            "created_at": ai_msg.created_at,
        },
    }


@router.delete("/conversations/{conversation_id}")
def delete_assistant_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = _get_owned_conversation(conversation_id, current_user.id, db)
    db.delete(conv)
    db.commit()
    return {"message": "Assistant conversation deleted permanently.", "deleted_id": conversation_id}