from typing import Optional
from pydantic import BaseModel, Field


class AssistantConversationCreateRequest(BaseModel):
    title: Optional[str] = Field(default="New Conversation", max_length=255)


class AssistantMessageSendRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)