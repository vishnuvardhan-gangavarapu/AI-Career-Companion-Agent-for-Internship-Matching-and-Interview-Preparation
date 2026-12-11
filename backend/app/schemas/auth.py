from typing import List, Optional
from pydantic import BaseModel, EmailStr, Field, field_validator


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    phone: Optional[str] = Field(default=None, max_length=30)
    password: str = Field(..., min_length=6, max_length=128)
    confirm_password: str = Field(..., min_length=6, max_length=128)

    @field_validator("phone")
    @classmethod
    def clean_phone(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = "".join(ch for ch in v.strip() if ch.isdigit() or ch == "+")
        return cleaned if cleaned else None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class ForgotPasswordSendOTPRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=255)  # Email or Phone


class ForgotPasswordResendOTPRequest(BaseModel):
    reset_id: int


class ForgotPasswordValidateOTPRequest(BaseModel):
    reset_id: int
    otp_code: str = Field(..., min_length=4, max_length=10)


class ForgotPasswordResetRequest(BaseModel):
    reset_id: int
    reset_session_token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=6, max_length=128)
    confirm_password: str = Field(..., min_length=6, max_length=128)


class UserSessionState(BaseModel):
    id: int
    full_name: str
    email: str
    phone: Optional[str]
    account_status: str
    workspace_mode: str  # "deactivated" | "default" | "main"
    has_active_analyzed_resume: bool
    active_resume_id: Optional[int]
    profile_photo_url: Optional[str]
    completion_percentage: int
    unread_notifications: int
    unlocked_features: List[str]
    locked_features: List[str]