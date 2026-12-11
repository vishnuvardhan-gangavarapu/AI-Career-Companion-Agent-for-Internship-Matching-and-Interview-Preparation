from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ExistingResumeAtsRequest(BaseModel):
    resume_id: int
    target_role: Optional[str] = Field(default=None, max_length=255)
    job_description: Optional[str] = None


class ResumeBuilderSaveRequest(BaseModel):
    version_name: str = Field(..., min_length=1, max_length=255)
    template_id: str = Field(default="classic_ats", max_length=60)
    source_resume_id: Optional[int] = None
    resume_content: Dict[str, Any] = Field(default_factory=dict)


class BuilderVersionAtsRequest(BaseModel):
    target_role: Optional[str] = Field(default=None, max_length=255)
    job_description: Optional[str] = None