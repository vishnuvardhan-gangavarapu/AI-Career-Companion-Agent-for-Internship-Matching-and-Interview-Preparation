from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class ToggleLearningTaskRequest(BaseModel):
    is_completed: bool


class PrepSessionStartRequest(BaseModel):
    session_type: Literal["practice", "mock", "voice", "skill_exam"] = "practice"
    target_role: Optional[str] = Field(default=None, max_length=255)
    skill_id: Optional[int] = None
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    interview_type: str = Field(default="Technical", max_length=50)
    question_count: int = Field(default=5, ge=1, le=20)


class PrepQuestionAnswerRequest(BaseModel):
    answer_text: str = Field(default="", max_length=8000)


class ChatSessionCreateRequest(BaseModel):
    title: Optional[str] = Field(default="New Chat", max_length=255)


class ChatMessageSendRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=6000)