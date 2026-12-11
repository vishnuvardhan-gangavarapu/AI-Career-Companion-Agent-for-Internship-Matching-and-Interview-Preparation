from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import jwt
from fastapi import Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import STORAGE_ROOT
from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.models import Resume, RevokedToken, User

bearer_scheme = HTTPBearer(auto_error=False)
TupleUserAndPayload = tuple[User, dict]

INACTIVITY_TIMEOUT_MINUTES = 60


def _revoke_token_permanently(
    db: Session,
    user_id: int,
    token_id: str,
    exp_ts: Optional[int],
) -> None:
    """Permanently blacklists an expired/idle JWT so it can never be reused."""
    already = db.query(RevokedToken).filter(RevokedToken.token_id == token_id).first()
    if not already:
        expires_dt = (
            datetime.fromtimestamp(exp_ts, tz=timezone.utc)
            if exp_ts
            else datetime.now(timezone.utc) + timedelta(hours=24)
        )
        db.add(
            RevokedToken(
                user_id=user_id,
                token_id=token_id,
                expires_at=expires_dt,
            )
        )
        db.commit()


def _resolve_user_from_token(token: str, db: Session) -> TupleUserAndPayload:
    try:
        payload = decode_access_token(token)
        user_id = int(payload.get("sub", 0))
        token_id = payload.get("jti")
        if not user_id or not token_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication token.",
            )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired due to inactivity. Please log in again.",
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        )

    is_revoked = (
        db.query(RevokedToken)
        .filter(RevokedToken.token_id == token_id)
        .first()
        is not None
    )
    if is_revoked:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or logged out. Please log in again.",
        )

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account no longer exists.",
        )

    now = datetime.now(timezone.utc)
    iat_ts = payload.get("iat")
    issued_at = datetime.fromtimestamp(iat_ts, tz=timezone.utc) if iat_ts else now

    reference_time = issued_at
    if user.last_active_at is not None:
        last_act = (
            user.last_active_at
            if user.last_active_at.tzinfo is not None
            else user.last_active_at.replace(tzinfo=timezone.utc)
        )
        if last_act > reference_time:
            reference_time = last_act

    # Enforce strict 1-hour (60-minute) inactivity limit
    if (now - reference_time) > timedelta(minutes=INACTIVITY_TIMEOUT_MINUTES):
        _revoke_token_permanently(db, user.id, token_id, payload.get("exp"))
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired after 1 hour of inactivity. Please log in again.",
        )

    # Refresh sliding last_active_at timestamp (debounced to once per 60s)
    if user.last_active_at is None or (now - reference_time) >= timedelta(seconds=60):
        user.last_active_at = now
        db.commit()

    return user, payload


def get_current_user_with_token(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> TupleUserAndPayload:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    return _resolve_user_from_token(credentials.credentials, db)


def get_current_user(
    auth: TupleUserAndPayload = Depends(get_current_user_with_token),
) -> User:
    return auth[0]


def get_current_user_media(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    token: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> User:
    raw_token = credentials.credentials if credentials else token
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to access this file.",
        )
    user, _ = _resolve_user_from_token(raw_token, db)
    return user


def require_active_account(current_user: User = Depends(get_current_user)) -> User:
    if current_user.account_status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="ACCOUNT_DEACTIVATED: Reactivate your account in Settings to access this feature.",
        )
    return current_user


def require_analyzed_resume(
    current_user: User = Depends(require_active_account),
    db: Session = Depends(get_db),
) -> User:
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
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="RESUME_ANALYSIS_REQUIRED: Please upload and analyze your resume to unlock this feature.",
        )
    return current_user


def get_user_storage_dir(user_id: int, subfolder: str) -> Path:
    path = STORAGE_ROOT / str(user_id) / subfolder
    path.mkdir(parents=True, exist_ok=True)
    return path