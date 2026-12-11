from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, get_current_user_with_token
from app.core.security import (
    create_access_token,
    generate_demo_otp,
    generate_reset_session_token,
    hash_password,
    hash_secret_token,
    verify_password,
)
from app.models.models import (
    Notification,
    PasswordResetOTP,
    Resume,
    RevokedToken,
    User,
    UserProfile,
)
from app.schemas.auth import (
    ForgotPasswordResendOTPRequest,
    ForgotPasswordResetRequest,
    ForgotPasswordSendOTPRequest,
    ForgotPasswordValidateOTPRequest,
    LoginRequest,
    RegisterRequest,
    UserSessionState,
)
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

DEFAULT_FEATURES = [
    "dashboard",
    "profile",
    "resume",
    "ats_builder",
    "internships",
    "settings",
]
MAIN_ONLY_FEATURES = [
    "applications",
    "saved_internships",
    "skill_gap",
    "preparation_agent",
    "preparation_chat",
]
DEACTIVATED_FEATURES = ["dashboard", "settings"]
ALL_FEATURES = DEFAULT_FEATURES + MAIN_ONLY_FEATURES


def build_user_session_state(user: User, db: Session) -> UserSessionState:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    active_resume = (
        db.query(Resume)
        .filter(
            Resume.user_id == user.id,
            Resume.is_active.is_(True),
            Resume.analysis_status == "analyzed",
        )
        .first()
    )
    unread_count = (
        db.query(func.count(Notification.id))
        .filter(Notification.user_id == user.id, Notification.is_read.is_(False))
        .scalar()
        or 0
    )

    has_analyzed = active_resume is not None
    if user.account_status == "deactivated":
        workspace_mode = "deactivated"
        unlocked = DEACTIVATED_FEATURES
        locked = [f for f in ALL_FEATURES if f not in DEACTIVATED_FEATURES]
    elif has_analyzed:
        workspace_mode = "main"
        unlocked = ALL_FEATURES
        locked = []
    else:
        workspace_mode = "default"
        unlocked = DEFAULT_FEATURES
        locked = MAIN_ONLY_FEATURES

    photo_url = (
        f"/api/profile/photo?v={int(profile.updated_at.timestamp())}"
        if profile and profile.profile_photo_path
        else None
    )

    return UserSessionState(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        account_status=user.account_status,
        workspace_mode=workspace_mode,
        has_active_analyzed_resume=has_analyzed,
        active_resume_id=active_resume.id if active_resume else None,
        profile_photo_url=photo_url,
        completion_percentage=profile.completion_percentage if profile else 15,
        unread_notifications=unread_count,
        unlocked_features=unlocked,
        locked_features=locked,
    )


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if payload.password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match.",
        )

    normalized_email = payload.email.strip().lower()
    existing_email = (
        db.query(User).filter(func.lower(User.email) == normalized_email).first()
    )
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    if payload.phone:
        existing_phone = db.query(User).filter(User.phone == payload.phone).first()
        if existing_phone:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this phone number already exists.",
            )

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        account_status="active",
    )
    db.add(user)
    db.flush()

    profile = UserProfile(
        user_id=user.id,
        completion_percentage=20 if payload.phone else 15,
    )
    db.add(profile)

    create_notification(
        db=db,
        user_id=user.id,
        notification_type="account_created",
        title="Welcome to InternMatch AI",
        message="Your account is ready! Upload and analyze your resume to unlock all personalized features.",
    )
    db.commit()

    return {
        "message": "Account created successfully. Please log in.",
        "email": user.email,
    }


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == normalized_email).first()

    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    access_token, _, expires_at = create_access_token(user.id)
    session_state = build_user_session_state(user, db)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "expires_at": expires_at.isoformat(),
        "user": session_state.model_dump(),
    }


@router.post("/logout")
def logout(
    auth=Depends(get_current_user_with_token),
    db: Session = Depends(get_db),
):
    user, token_payload = auth
    token_id = token_payload.get("jti")
    exp_ts = token_payload.get("exp")
    expires_at = datetime.fromtimestamp(exp_ts, tz=timezone.utc)

    exists = db.query(RevokedToken).filter(RevokedToken.token_id == token_id).first()
    if not exists:
        db.add(
            RevokedToken(
                user_id=user.id,
                token_id=token_id,
                expires_at=expires_at,
            )
        )
        db.commit()

    return {"message": "Logged out successfully."}


@router.get("/me", response_model=UserSessionState)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return build_user_session_state(current_user, db)


# =========================================================================
# SINGLE-PAGE 3-STEP FORGOT PASSWORD FLOW (10-SECOND RESEND COOLDOWN)
# =========================================================================
@router.post("/forgot-password/send-otp")
def forgot_password_send_otp(
    payload: ForgotPasswordSendOTPRequest,
    db: Session = Depends(get_db),
):
    raw_identifier = payload.identifier.strip()
    user = (
        db.query(User)
        .filter(func.lower(User.email) == raw_identifier.lower())
        .first()
    )
    if not user:
        cleaned_phone = "".join(ch for ch in raw_identifier if ch.isdigit() or ch == "+")
        if cleaned_phone:
            user = db.query(User).filter(User.phone == cleaned_phone).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found with that email or mobile number.",
        )

    otp = generate_demo_otp()
    now = datetime.now(timezone.utc)
    record = PasswordResetOTP(
        user_id=user.id,
        identifier_used=raw_identifier,
        otp_code_hash=hash_secret_token(otp),
        demo_otp_plain=otp,
        last_sent_at=now,
        expires_at=now + timedelta(minutes=10),
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return {
        "reset_id": record.id,
        "demo_otp": otp,
        "resend_cooldown_seconds": 10,
        "message": "Demo OTP generated. Enter it below to continue.",
    }


@router.post("/forgot-password/resend-otp")
def forgot_password_resend_otp(
    payload: ForgotPasswordResendOTPRequest,
    db: Session = Depends(get_db),
):
    record = (
        db.query(PasswordResetOTP)
        .filter(PasswordResetOTP.id == payload.reset_id, PasswordResetOTP.used_at.is_(None))
        .first()
    )
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reset session not found or already used.",
        )

    now = datetime.now(timezone.utc)
    elapsed = (now - record.last_sent_at).total_seconds()
    if elapsed < 10:
        remaining = max(1, int(10 - elapsed + 0.99))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Please wait {remaining} second(s) before requesting a new OTP.",
        )

    new_otp = generate_demo_otp()
    record.otp_code_hash = hash_secret_token(new_otp)
    record.demo_otp_plain = new_otp
    record.last_sent_at = now
    record.expires_at = now + timedelta(minutes=10)
    record.attempts = 0
    db.commit()

    return {
        "reset_id": record.id,
        "demo_otp": new_otp,
        "resend_cooldown_seconds": 10,
        "message": "Fresh demo OTP generated.",
    }


@router.post("/forgot-password/validate-otp")
def forgot_password_validate_otp(
    payload: ForgotPasswordValidateOTPRequest,
    db: Session = Depends(get_db),
):
    record = (
        db.query(PasswordResetOTP)
        .filter(PasswordResetOTP.id == payload.reset_id, PasswordResetOTP.used_at.is_(None))
        .first()
    )
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reset session not found or already used.",
        )

    now = datetime.now(timezone.utc)
    if now > record.expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP has expired. Please click Resend OTP.",
        )

    if record.attempts >= 5:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed attempts. Please click Resend OTP.",
        )

    if hash_secret_token(payload.otp_code.strip()) != record.otp_code_hash:
        record.attempts += 1
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect OTP. Please verify and try again.",
        )

    raw_session_token = generate_reset_session_token()
    record.verified_at = now
    record.reset_session_token_hash = hash_secret_token(raw_session_token)
    db.commit()

    return {
        "reset_id": record.id,
        "reset_session_token": raw_session_token,
        "message": "OTP verified successfully. You may now set a new password.",
    }


@router.post("/forgot-password/reset")
def forgot_password_reset(
    payload: ForgotPasswordResetRequest,
    db: Session = Depends(get_db),
):
    if payload.new_password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match.",
        )

    record = (
        db.query(PasswordResetOTP)
        .filter(
            PasswordResetOTP.id == payload.reset_id,
            PasswordResetOTP.verified_at.is_not(None),
            PasswordResetOTP.used_at.is_(None),
        )
        .first()
    )
    if (
        not record
        or not record.reset_session_token_hash
        or hash_secret_token(payload.reset_session_token) != record.reset_session_token_hash
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset session.",
        )

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    user.password_hash = hash_password(payload.new_password)
    record.used_at = datetime.now(timezone.utc)

    create_notification(
        db=db,
        user_id=user.id,
        notification_type="password_reset",
        title="Password Reset Successful",
        message="Your password was reset via Forgot Password. If this wasn't you, update your password immediately.",
    )
    db.commit()

    return {"message": "Password updated successfully. You can now log in with your new password."}