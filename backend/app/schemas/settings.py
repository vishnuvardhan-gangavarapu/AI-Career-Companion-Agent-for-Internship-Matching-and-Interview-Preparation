import re
from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, Field, field_validator


class UpdateAccountDetailsRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    phone: Optional[str] = Field(default=None, max_length=30)

    @field_validator("phone")
    @classmethod
    def clean_phone(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = "".join(ch for ch in v.strip() if ch.isdigit() or ch == "+")
        return cleaned if cleaned else None


class ChangePasswordRequest(BaseModel):
    present_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def validate_strong_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters long.")
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must include at least one uppercase letter (A-Z).")
        if not re.search(r"[a-z]", v):
            raise ValueError("Password must include at least one lowercase letter (a-z).")
        if not re.search(r"\d", v):
            raise ValueError("Password must include at least one number (0-9).")
        if not re.search(r"[^A-Za-z0-9]", v):
            raise ValueError("Password must include at least one special character (!@#$...).")
        return v


class AccountStatusToggleRequest(BaseModel):
    action: Literal["activate", "deactivate"]
    password: str = Field(..., min_length=1)


class DeleteAccountRequest(BaseModel):
    password: str = Field(..., min_length=1)
    confirm_delete: bool = Field(default=True)