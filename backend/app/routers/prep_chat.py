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
    require_analyzed_resume,
)
from app.models.models import (
    ChatDocument,
    ChatMessage,
    ChatSession,
    ProfileSection,
    Skill,
    User,
    UserProfile,
    UserSkill,
)
from app.schemas.preparation import ChatMessageSendRequest, ChatSessionCreateRequest
from app.services.chat_service import generate_prep_chat_reply
from app.services.regex_extractor import extract_text_from_file

router = APIRouter(prefix="/api/prep-chat", tags=["Preparation Chat (Isolated Sessions & Docs)"])

ALLOWED_DOC_EXTS = {".pdf", ".docx", ".txt"}
ALLOWED_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
ALLOWED_CHAT_EXTS = ALLOWED_DOC_EXTS | ALLOWED_IMAGE_EXTS
MAX_CHAT_DOC_BYTES = 12 * 1024 * 1024  # 12 MB


class ChatSessionRenameRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)


def _get_owned_chat_session(session_id: int, user_id: int, db: Session) -> ChatSession:
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == user_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")
    return session


def _is_image_filename(filename: str) -> bool:
    return Path(filename or "").suffix.lower() in ALLOWED_IMAGE_EXTS


@router.get("/sessions")
def list_chat_sessions(
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    sessions = (
        db.query(ChatSession)
        .filter(ChatSession.user_id == current_user.id)
        .order_by(ChatSession.updated_at.desc(), ChatSession.id.desc())
        .all()
    )
    return {
        "sessions": [
            {
                "id": s.id,
                "title": s.title,
                "created_at": s.created_at,
                "updated_at": s.updated_at,
            }
            for s in sessions
        ]
    }


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
def create_chat_session(
    payload: ChatSessionCreateRequest,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    session = ChatSession(
        user_id=current_user.id,
        title=(payload.title or "New Chat").strip()[:255],
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return {
        "id": session.id,
        "title": session.title,
        "created_at": session.created_at,
        "updated_at": session.updated_at,
    }


@router.patch("/sessions/{session_id}")
def rename_chat_session(
    session_id: int,
    payload: ChatSessionRenameRequest,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    session = _get_owned_chat_session(session_id, current_user.id, db)
    session.title = payload.title.strip()[:255]
    session.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(session)
    return {
        "id": session.id,
        "title": session.title,
        "updated_at": session.updated_at,
    }


@router.get("/sessions/{session_id}")
def get_chat_session_detail(
    session_id: int,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    session = _get_owned_chat_session(session_id, current_user.id, db)

    docs = (
        db.query(ChatDocument)
        .filter(ChatDocument.chat_session_id == session.id)
        .order_by(ChatDocument.uploaded_at.asc())
        .all()
    )
    messages = (
        db.query(ChatMessage)
        .filter(ChatMessage.chat_session_id == session.id)
        .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
        .all()
    )

    return {
        "id": session.id,
        "title": session.title,
        "created_at": session.created_at,
        "updated_at": session.updated_at,
        "documents": [
            {
                "id": d.id,
                "file_name": d.file_name,
                "is_image": _is_image_filename(d.file_name),
                "uploaded_at": d.uploaded_at,
                "view_url": f"/api/prep-chat/sessions/{session.id}/documents/{d.id}/view",
            }
            for d in docs
        ],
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


@router.post("/sessions/{session_id}/documents", status_code=status.HTTP_201_CREATED)
async def upload_session_document(
    session_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    """Attaches a document (PDF/DOCX/TXT) or image (PNG/JPG/WEBP) strictly to this chat_session_id."""
    session = _get_owned_chat_session(session_id, current_user.id, db)

    orig_name = file.filename or "attachment.pdf"
    suffix = Path(orig_name).suffix.lower()
    if suffix not in ALLOWED_CHAT_EXTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Supported formats: PDF, DOCX, TXT, PNG, JPG, JPEG, or WEBP.",
        )

    raw_bytes = await file.read()
    if len(raw_bytes) > MAX_CHAT_DOC_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Attachment must be under 12 MB.",
        )

    session_dir = get_user_storage_dir(current_user.id, f"chat_docs/{session.id}")
    stored_path = session_dir / f"att_{uuid.uuid4().hex}{suffix}"
    stored_path.write_bytes(raw_bytes)

    extracted_text = ""
    is_img = suffix in ALLOWED_IMAGE_EXTS
    try:
        if is_img:
            with Image.open(stored_path) as img:
                w, h = img.size
                fmt = img.format or suffix.lstrip(".").upper()
            extracted_text = (
                f"[Attached Image: {orig_name} | Format: {fmt} | Resolution: {w}x{h}px. "
                f"The user attached this image inside the study chat box for visual/conceptual discussion.]"
            )
        else:
            extracted_text = extract_text_from_file(stored_path)
    except Exception as exc:
        stored_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to read attachment: {exc}",
        )

    doc_row = ChatDocument(
        chat_session_id=session.id,
        file_name=orig_name[:255],
        file_path=str(stored_path),
        extracted_text=extracted_text,
    )
    db.add(doc_row)
    session.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(doc_row)

    return {
        "message": "Attachment added to chat composer.",
        "document": {
            "id": doc_row.id,
            "file_name": doc_row.file_name,
            "is_image": is_img,
            "uploaded_at": doc_row.uploaded_at,
            "view_url": f"/api/prep-chat/sessions/{session.id}/documents/{doc_row.id}/view",
        },
    }


@router.get("/sessions/{session_id}/documents/{doc_id}/view")
def view_session_document(
    session_id: int,
    doc_id: int,
    current_user: User = Depends(get_current_user_media),
    db: Session = Depends(get_db),
):
    session = _get_owned_chat_session(session_id, current_user.id, db)
    doc_row = (
        db.query(ChatDocument)
        .filter(ChatDocument.id == doc_id, ChatDocument.chat_session_id == session.id)
        .first()
    )
    if not doc_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found.")

    path = Path(doc_row.file_path)
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File missing on disk.")

    suffix = path.suffix.lower()
    media_map = {
        ".pdf": "application/pdf",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".webp": "image/webp",
    }
    media = media_map.get(suffix, "application/octet-stream")
    return FileResponse(
        path=str(path),
        media_type=media,
        headers={"Content-Disposition": f'inline; filename="{doc_row.file_name}"'},
    )


@router.post("/sessions/{session_id}/messages")
def send_prep_chat_message(
    session_id: int,
    payload: ChatMessageSendRequest,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    session = _get_owned_chat_session(session_id, current_user.id, db)

    user_msg = ChatMessage(
        chat_session_id=session.id,
        sender="user",
        message_text=payload.message.strip(),
    )
    db.add(user_msg)
    db.flush()

    # Auto-title new chat from its first prompt
    if session.title in ("New Chat", "New Study Chat"):
        session.title = payload.message.strip()[:60]

    # Fetch documents & images bound strictly to THIS chat_session_id
    docs = (
        db.query(ChatDocument)
        .filter(ChatDocument.chat_session_id == session.id)
        .all()
    )
    doc_payloads = [
        {"file_name": d.file_name, "extracted_text": d.extracted_text or ""}
        for d in docs
    ]

    # Build rich Profile Context (used automatically when no documents are uploaded in this session)
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    overrides = (profile.profile_overrides or {}) if profile else {}
    skill_rows = (
        db.query(Skill.name, Skill.category)
        .join(UserSkill, UserSkill.skill_id == Skill.id)
        .filter(UserSkill.user_id == current_user.id)
        .all()
    )
    skills = [r[0] for r in skill_rows]
    sections = [
        {"title": s.section_title, "content": s.section_content}
        for s in db.query(ProfileSection).filter(ProfileSection.user_id == current_user.id).all()
    ]
    profile_ctx = {
        "full_name": overrides.get("full_name") or current_user.full_name,
        "email": overrides.get("email") or current_user.email,
        "location": profile.location if profile else None,
        "linkedin": overrides.get("linkedin_url") or "",
        "github": overrides.get("github_url") or "",
        "portfolio": overrides.get("portfolio_url") or "",
        "target_role": profile.target_role if profile else None,
        "headline": profile.headline if profile else None,
        "summary": profile.summary if profile else None,
        "skills": skills,
        "sections": sections,
    }

    history_rows = (
        db.query(ChatMessage)
        .filter(ChatMessage.chat_session_id == session.id, ChatMessage.id != user_msg.id)
        .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
        .all()
    )
    history = [{"sender": m.sender, "message_text": m.message_text} for m in history_rows]

    reply_text = generate_prep_chat_reply(
        user_message=user_msg.message_text,
        recent_history=history,
        session_documents=doc_payloads,
        profile_context=profile_ctx,
    )

    ai_msg = ChatMessage(
        chat_session_id=session.id,
        sender="assistant",
        message_text=reply_text,
    )
    db.add(ai_msg)
    session.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user_msg)
    db.refresh(ai_msg)

    return {
        "session_id": session.id,
        "session_title": session.title,
        "grounded_on": "session_documents" if doc_payloads else "user_profile",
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


@router.delete("/sessions/{session_id}")
def delete_chat_session(
    session_id: int,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    session = _get_owned_chat_session(session_id, current_user.id, db)

    docs = db.query(ChatDocument).filter(ChatDocument.chat_session_id == session.id).all()
    for d in docs:
        Path(d.file_path).unlink(missing_ok=True)

    db.delete(session)
    db.commit()
    return {"message": "Preparation chat session deleted permanently.", "deleted_id": session_id}