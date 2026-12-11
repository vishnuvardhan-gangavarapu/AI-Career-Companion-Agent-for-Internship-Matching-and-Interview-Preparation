from typing import Literal, Optional
from pydantic import BaseModel, Field


class CoverLetterGenerateRequest(BaseModel):
    regeneration_count: int = Field(default=1, ge=1, le=50)
    custom_focus: Optional[str] = Field(default=None, max_length=500)


class CoverLetterDownloadRequest(BaseModel):
    cover_letter_text: str = Field(..., min_length=20)
    format: Literal["pdf", "docx"] = "pdf"


class ApplicationCreateRequest(BaseModel):
    internship_id: int
    cover_letter: str = Field(..., min_length=30)


class ApplicationStatusUpdateRequest(BaseModel):
    status: Literal["pending", "accepted", "rejected", "withdrawn"]