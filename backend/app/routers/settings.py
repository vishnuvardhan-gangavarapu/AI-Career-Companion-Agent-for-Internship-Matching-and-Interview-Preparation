import shutil
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import STORAGE_ROOT
from app.core.database import get_db
from app.core.dependencies import get_current_user, get_current_user_with_token
from app.core.security import hash_password, verify_password
from app.models.models import RevokedToken, User, UserProfile
from app.routers.auth import build_user_session_state
from app.schemas.settings import (
    AccountStatusToggleRequest,
    ChangePasswordRequest,
    DeleteAccountRequest,
    UpdateAccountDetailsRequest,
)
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/settings", tags=["Settings & Account Management"])


@router.get("")
def get_settings_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session_state = build_user_session_state(current_user, db)
    return {
        "full_name": current_user.full_name,
        "email": current_user.email,
        "phone": current_user.phone,
        "account_status": current_user.account_status,
        "created_at": current_user.created_at,
        "updated_at": current_user.updated_at,
        "session_state": session_state.model_dump(),
    }


@router.put("/details")
def update_account_details(
    payload: UpdateAccountDetailsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    normalized_email = payload.email.strip().lower()
    email_in_use = (
        db.query(User)
        .filter(func.lower(User.email) == normalized_email, User.id != current_user.id)
        .first()
    )
    if email_in_use:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email address is already registered to another account.",
        )

    if payload.phone:
        phone_in_use = (
            db.query(User)
            .filter(User.phone == payload.phone, User.id != current_user.id)
            .first()
        )
        if phone_in_use:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This phone number is already registered to another account.",
            )

    current_user.full_name = payload.full_name.strip()
    current_user.email = normalized_email
    current_user.phone = payload.phone

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="account_details_updated",
        title="Account Details Updated",
        message="Your registered name, email, or phone number was updated successfully.",
    )
    db.commit()
    db.refresh(current_user)

    return {
        "message": "Account details saved successfully.",
        "user": build_user_session_state(current_user, db).model_dump(),
    }


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.present_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Present password does not match our records. Password was not changed.",
        )

    if payload.new_password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password and confirm password do not match.",
        )

    if verify_password(payload.new_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from your current password.",
        )

    current_user.password_hash = hash_password(payload.new_password)

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="password_changed",
        title="Password Changed",
        message="Your account password was changed successfully.",
    )
    db.commit()

    return {"message": "Password changed successfully."}


@router.post("/account-status")
def toggle_account_status(
    payload: AccountStatusToggleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect password. Account status was not changed.",
        )

    new_status = "deactivated" if payload.action == "deactivate" else "active"
    if current_user.account_status == new_status:
        return {
            "message": f"Account is already {new_status}.",
            "user": build_user_session_state(current_user, db).model_dump(),
        }

    current_user.account_status = new_status

    title = "Account Deactivated" if new_status == "deactivated" else "Account Reactivated"
    msg = (
        "Your account is deactivated. Only Dashboard and Settings remain accessible until you reactivate."
        if new_status == "deactivated"
        else "Your account is active again. Full workspace access has been restored based on your resume status."
    )
    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type=f"account_{new_status}",
        title=title,
        message=msg,
    )
    db.commit()
    db.refresh(current_user)

    return {
        "message": msg,
        "user": build_user_session_state(current_user, db).model_dump(),
    }


@router.delete("/account")
def delete_account(
    payload: DeleteAccountRequest,
    auth=Depends(get_current_user_with_token),
    db: Session = Depends(get_db),
):
    current_user, token_payload = auth

    if not payload.confirm_delete:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Account deletion was not confirmed.",
        )

    if not verify_password(payload.password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect password. Account deletion cancelled.",
        )

    user_id = current_user.id

    # 1. Remove isolated user files from disk (resumes, avatars, chat documents)
    user_dir = STORAGE_ROOT / str(user_id)
    if user_dir.exists() and user_dir.is_dir():
        shutil.rmtree(user_dir, ignore_errors=True)

    # 2. Delete user row -> PostgreSQL ON DELETE CASCADE removes all rows across all tables
    db.delete(current_user)
    db.commit()

    return {
        "message": "Your account and all associated data have been permanently deleted.",
        "deleted_user_id": user_id,
    }