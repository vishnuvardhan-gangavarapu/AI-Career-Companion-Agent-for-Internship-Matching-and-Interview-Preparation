from typing import Any, Dict, Optional
from pydantic import BaseModel, Field


class ProfileSummaryUpdateRequest(BaseModel):
    headline: Optional[str] = Field(default=None, max_length=255)
    target_role: Optional[str] = Field(default=None, max_length=255)
    location: Optional[str] = Field(default=None, max_length=255)
    summary: Optional[str] = None
    profile_overrides: Optional[Dict[str, Any]] = None


class ProfileSectionCreateRequest(BaseModel):
    section_title: str = Field(..., min_length=1, max_length=150)
    section_content: Dict[str, Any] = Field(default_factory=dict)
    display_order: int = 0


class ProfileSectionUpdateRequest(BaseModel):
    section_title: Optional[str] = Field(default=None, min_length=1, max_length=150)
    section_content: Optional[Dict[str, Any]] = None
    display_order: Optional[int] = None