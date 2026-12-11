from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship

from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(BigInteger, primary_key=True, index=True)
    full_name = Column(String(150), nullable=False)
    email = Column(String(255), nullable=False)
    phone = Column(String(30), nullable=True)
    password_hash = Column(Text, nullable=False)
    account_status = Column(String(20), nullable=False, default="active")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    last_active_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=True)

    profile = relationship("UserProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")


class PasswordResetOTP(Base):
    __tablename__ = "password_reset_otps"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    identifier_used = Column(String(255), nullable=False)
    otp_code_hash = Column(Text, nullable=False)
    demo_otp_plain = Column(String(10), nullable=True)
    reset_session_token_hash = Column(Text, unique=True, nullable=True)
    attempts = Column(Integer, nullable=False, default=0)
    last_sent_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class RevokedToken(Base):
    __tablename__ = "revoked_tokens"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token_id = Column(String(255), nullable=False, unique=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class UserProfile(Base):
    __tablename__ = "user_profiles"

    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    profile_photo_path = Column(Text, nullable=True)
    headline = Column(String(255), nullable=True)
    target_role = Column(String(255), nullable=True)
    location = Column(String(255), nullable=True)
    summary = Column(Text, nullable=True)
    profile_overrides = Column(JSONB, nullable=False, default=dict)
    completion_percentage = Column(SmallInteger, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user = relationship("User", back_populates="profile")


class Resume(Base):
    __tablename__ = "resumes"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    resume_name = Column(String(255), nullable=False)
    file_path = Column(Text, nullable=False)
    origin = Column(String(20), nullable=False, default="upload")
    analysis_status = Column(String(20), nullable=False, default="uploaded")
    is_active = Column(Boolean, nullable=False, default=False)
    version_number = Column(Integer, nullable=False, default=1)
    parent_resume_id = Column(BigInteger, ForeignKey("resumes.id", ondelete="SET NULL"), nullable=True)
    uploaded_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    analyzed_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ProfileSection(Base):
    __tablename__ = "profile_sections"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    section_title = Column(String(150), nullable=False)
    section_content = Column(JSONB, nullable=False, default=dict)
    display_order = Column(Integer, nullable=False, default=0)
    section_source = Column(String(20), nullable=False, default="custom")
    source_resume_id = Column(BigInteger, ForeignKey("resumes.id", ondelete="CASCADE"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ResumeAnalysis(Base):
    __tablename__ = "resume_analyses"

    id = Column(BigInteger, primary_key=True)
    resume_id = Column(BigInteger, ForeignKey("resumes.id", ondelete="CASCADE"), nullable=False, index=True)
    attempt_number = Column(Integer, nullable=False)
    status = Column(String(20), nullable=False)
    current_step = Column(String(60), nullable=True)
    failed_step = Column(String(60), nullable=True)
    step_logs = Column(JSONB, nullable=False, default=list)
    extracted_data = Column(JSONB, nullable=False, default=dict)
    error_message = Column(Text, nullable=True)
    started_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)


class ResumeVersion(Base):
    __tablename__ = "resume_versions"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    source_resume_id = Column(BigInteger, ForeignKey("resumes.id", ondelete="SET NULL"), nullable=True)
    version_number = Column(Integer, nullable=False)
    version_name = Column(String(255), nullable=False)
    template_id = Column(String(60), nullable=False, default="classic_ats")
    resume_content = Column(JSONB, nullable=False, default=dict)
    file_path = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class AtsResult(Base):
    __tablename__ = "ats_results"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    resume_id = Column(BigInteger, ForeignKey("resumes.id", ondelete="CASCADE"), nullable=True)
    resume_version_id = Column(BigInteger, ForeignKey("resume_versions.id", ondelete="CASCADE"), nullable=True)
    is_direct_upload = Column(Boolean, nullable=False, default=False)
    uploaded_file_name = Column(String(255), nullable=True)
    extracted_resume_snapshot = Column(JSONB, nullable=False, default=dict)
    target_role = Column(String(255), nullable=True)
    job_description = Column(Text, nullable=True)
    score = Column(Numeric(5, 2), nullable=True)
    strengths = Column(JSONB, nullable=False, default=list)
    weaknesses = Column(JSONB, nullable=False, default=list)
    missing_keywords = Column(JSONB, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class AtsSuggestion(Base):
    __tablename__ = "ats_suggestions"

    id = Column(BigInteger, primary_key=True)
    ats_result_id = Column(BigInteger, ForeignKey("ats_results.id", ondelete="CASCADE"), nullable=False)
    suggestion = Column(Text, nullable=False)
    category = Column(String(100), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Internship(Base):
    __tablename__ = "internships"

    id = Column(BigInteger, primary_key=True)
    title = Column(String(255), nullable=False)
    company_name = Column(String(255), nullable=False)
    category = Column(String(150), nullable=True)
    department = Column(String(150), nullable=True)
    company_image_url = Column(Text, nullable=True)
    description = Column(Text, nullable=False)
    location = Column(String(255), nullable=True)
    work_mode = Column(String(30), nullable=True)
    internship_type = Column(String(50), nullable=False, default="Internship")
    education_level = Column(String(50), nullable=False, default="Undergraduate")
    application_url = Column(Text, nullable=True)
    source_url = Column(Text, nullable=True)
    source_name = Column(String(150), nullable=True)
    external_id = Column(String(255), nullable=True)
    stipend = Column(String(100), nullable=True)
    stipend_min_inr = Column(Integer, nullable=True)
    stipend_max_inr = Column(Integer, nullable=True)
    is_paid = Column(String(10), nullable=False, default="Paid")
    currency = Column(String(10), nullable=False, default="INR")
    required_skills = Column(JSONB, nullable=False, default=list)
    posted_at = Column(DateTime(timezone=True), nullable=True)
    start_date = Column(Date, nullable=True)
    deadline = Column(DateTime(timezone=True), nullable=True)
    duration = Column(String(50), nullable=True)
    duration_months = Column(Integer, nullable=True)
    experience_level = Column(String(80), nullable=True)
    eligibility = Column(Text, nullable=True)
    work_authorization = Column(Text, nullable=True)
    education_requirements = Column(Text, nullable=True)
    openings = Column(Integer, nullable=False, default=1)
    application_method = Column(String(100), nullable=True)
    is_available = Column(Boolean, nullable=False, default=True)
    source_verified = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class SavedInternship(Base):
    __tablename__ = "saved_internships"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    internship_id = Column(BigInteger, ForeignKey("internships.id", ondelete="CASCADE"), nullable=False)
    saved_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Application(Base):
    __tablename__ = "applications"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    internship_id = Column(BigInteger, ForeignKey("internships.id", ondelete="SET NULL"), nullable=True)
    internship_title_snapshot = Column(String(255), nullable=False)
    company_name_snapshot = Column(String(255), nullable=False)
    application_url_snapshot = Column(Text, nullable=True)
    cover_letter = Column(Text, nullable=False)
    status = Column(String(20), nullable=False, default="pending")
    applied_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    withdrawn_at = Column(DateTime(timezone=True), nullable=True)


class Skill(Base):
    __tablename__ = "skills"

    id = Column(BigInteger, primary_key=True)
    name = Column(String(150), nullable=False)
    normalized_name = Column(String(150), nullable=False, unique=True)
    category = Column(String(100), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class InternshipSkill(Base):
    __tablename__ = "internship_skills"

    internship_id = Column(BigInteger, ForeignKey("internships.id", ondelete="CASCADE"), primary_key=True)
    skill_id = Column(BigInteger, ForeignKey("skills.id", ondelete="CASCADE"), primary_key=True)


class UserSkill(Base):
    __tablename__ = "user_skills"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(BigInteger, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    source = Column(String(30), nullable=False, default="resume")
    source_resume_id = Column(BigInteger, ForeignKey("resumes.id", ondelete="CASCADE"), nullable=True)
    is_verified = Column(Boolean, nullable=False, default=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class LearningTask(Base):
    __tablename__ = "learning_tasks"

    id = Column(BigInteger, primary_key=True)
    skill_id = Column(BigInteger, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    resource_url = Column(Text, nullable=True)
    display_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class LearningProgress(Base):
    __tablename__ = "learning_progress"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    learning_task_id = Column(BigInteger, ForeignKey("learning_tasks.id", ondelete="CASCADE"), nullable=False)
    is_completed = Column(Boolean, nullable=False, default=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class PreparationSession(Base):
    __tablename__ = "preparation_sessions"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    session_type = Column(String(30), nullable=False)
    target_role = Column(String(255), nullable=True)
    skill_id = Column(BigInteger, ForeignKey("skills.id", ondelete="SET NULL"), nullable=True)
    difficulty = Column(String(20), nullable=True)
    interview_type = Column(String(50), nullable=True)
    requested_question_count = Column(Integer, nullable=True)
    score = Column(Numeric(5, 2), nullable=True)
    passed = Column(Boolean, nullable=True)
    status = Column(String(20), nullable=False, default="in_progress")
    started_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)


class PreparationQuestion(Base):
    __tablename__ = "preparation_questions"

    id = Column(BigInteger, primary_key=True)
    session_id = Column(BigInteger, ForeignKey("preparation_sessions.id", ondelete="CASCADE"), nullable=False)
    question_text = Column(Text, nullable=False)
    expected_answer = Column(Text, nullable=True)
    keywords = Column(JSONB, nullable=False, default=list)
    display_order = Column(Integer, nullable=False)


class PreparationAnswer(Base):
    __tablename__ = "preparation_answers"

    id = Column(BigInteger, primary_key=True)
    question_id = Column(BigInteger, ForeignKey("preparation_questions.id", ondelete="CASCADE"), nullable=False, unique=True)
    answer_text = Column(Text, nullable=True)
    evaluation_feedback = Column(Text, nullable=True)
    model_answer = Column(Text, nullable=True)
    matched_keywords = Column(JSONB, nullable=False, default=list)
    missing_keywords = Column(JSONB, nullable=False, default=list)
    english_clarity_feedback = Column(Text, nullable=True)
    score = Column(Numeric(5, 2), nullable=True)
    answered_at = Column(DateTime(timezone=True), nullable=True)


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False, default="New Chat")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ChatDocument(Base):
    __tablename__ = "chat_documents"

    id = Column(BigInteger, primary_key=True)
    chat_session_id = Column(BigInteger, ForeignKey("chat_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    file_name = Column(String(255), nullable=False)
    file_path = Column(Text, nullable=False)
    extracted_text = Column(Text, nullable=True)
    uploaded_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(BigInteger, primary_key=True)
    chat_session_id = Column(BigInteger, ForeignKey("chat_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    sender = Column(String(20), nullable=False)
    message_text = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class AssistantConversation(Base):
    __tablename__ = "assistant_conversations"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False, default="New Conversation")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class AssistantMessage(Base):
    __tablename__ = "assistant_messages"

    id = Column(BigInteger, primary_key=True)
    conversation_id = Column(BigInteger, ForeignKey("assistant_conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    sender = Column(String(20), nullable=False)
    message_text = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(BigInteger, primary_key=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    notification_type = Column(String(100), nullable=False)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    related_entity_type = Column(String(100), nullable=True)
    related_entity_id = Column(BigInteger, nullable=True)
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    read_at = Column(DateTime(timezone=True), nullable=True)