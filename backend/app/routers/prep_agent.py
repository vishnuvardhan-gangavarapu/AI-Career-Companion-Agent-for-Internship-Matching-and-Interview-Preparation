from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_analyzed_resume
from app.models.models import (
    PreparationAnswer,
    PreparationQuestion,
    PreparationSession,
    Skill,
    User,
    UserProfile,
    UserSkill,
)
from app.routers.profile import recalculate_profile_completion
from app.schemas.preparation import PrepQuestionAnswerRequest, PrepSessionStartRequest
from app.services.notification_service import create_notification
from app.services.prep_service import evaluate_single_answer, generate_unique_questions

router = APIRouter(prefix="/api/prep-agent", tags=["Preparation Agent (Practice, Mock, Voice & Exam)"])


def _serialize_session(
    session: PreparationSession,
    questions: List[PreparationQuestion],
    answers_map: dict[int, PreparationAnswer],
    skill_name: str | None = None,
    reveal_answers: bool = False,
) -> dict:
    q_list = []
    for q in questions:
        ans = answers_map.get(q.id)
        item = {
            "id": q.id,
            "display_order": q.display_order,
            "question_text": q.question_text,
            "user_answer": ans.answer_text if ans else None,
            "answered": ans is not None and ans.answer_text is not None,
        }
        if reveal_answers or session.status == "completed":
            item.update(
                {
                    "keywords": q.keywords or [],
                    "score": float(ans.score) if ans and ans.score is not None else 0.0,
                    "matched_keywords": ans.matched_keywords if ans else [],
                    "missing_keywords": ans.missing_keywords if ans else (q.keywords or []),
                    "english_clarity_feedback": ans.english_clarity_feedback if ans else "Not answered.",
                    "evaluation_feedback": ans.evaluation_feedback if ans else "No answer submitted.",
                    "model_answer": (ans.model_answer if ans and ans.model_answer else q.expected_answer),
                }
            )
        q_list.append(item)

    return {
        "session_id": session.id,
        "session_type": session.session_type,
        "target_role": session.target_role,
        "skill_id": session.skill_id,
        "skill_name": skill_name,
        "difficulty": session.difficulty,
        "interview_type": session.interview_type,
        "requested_question_count": session.requested_question_count,
        "status": session.status,
        "score": float(session.score) if session.score is not None else None,
        "passed": session.passed,
        "started_at": session.started_at,
        "completed_at": session.completed_at,
        "questions": q_list,
    }


@router.get("/sessions")
def list_prep_sessions(
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    sessions = (
        db.query(PreparationSession)
        .filter(PreparationSession.user_id == current_user.id)
        .order_by(PreparationSession.started_at.desc())
        .limit(30)
        .all()
    )
    return {
        "sessions": [
            {
                "session_id": s.id,
                "session_type": s.session_type,
                "target_role": s.target_role,
                "skill_id": s.skill_id,
                "difficulty": s.difficulty,
                "interview_type": s.interview_type,
                "requested_question_count": s.requested_question_count,
                "status": s.status,
                "score": float(s.score) if s.score is not None else None,
                "passed": s.passed,
                "started_at": s.started_at,
                "completed_at": s.completed_at,
            }
            for s in sessions
        ]
    }


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
def start_prep_session(
    payload: PrepSessionStartRequest,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    skill_obj = None
    if payload.skill_id:
        skill_obj = db.query(Skill).filter(Skill.id == payload.skill_id).first()
        if not skill_obj:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found.")

    # Gather prior questions asked to this user so AI never repeats questions
    prior_q_rows = (
        db.query(PreparationQuestion.question_text)
        .join(PreparationSession, PreparationQuestion.session_id == PreparationSession.id)
        .filter(PreparationSession.user_id == current_user.id)
        .order_by(PreparationQuestion.id.desc())
        .limit(40)
        .all()
    )
    prior_questions = [r[0] for r in prior_q_rows]

    generated_questions = generate_unique_questions(
        session_type=payload.session_type,
        target_role=payload.target_role,
        skill_name=skill_obj.name if skill_obj else None,
        difficulty=payload.difficulty,
        interview_type=payload.interview_type,
        question_count=payload.question_count,
        prior_questions=prior_questions,
    )
    if not generated_questions:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI could not generate questions right now. Please try again.",
        )

    session = PreparationSession(
        user_id=current_user.id,
        session_type=payload.session_type,
        target_role=payload.target_role.strip() if payload.target_role else (skill_obj.name if skill_obj else "General"),
        skill_id=skill_obj.id if skill_obj else None,
        difficulty=payload.difficulty,
        interview_type=payload.interview_type,
        requested_question_count=len(generated_questions),
        status="in_progress",
    )
    db.add(session)
    db.flush()

    q_models: List[PreparationQuestion] = []
    for idx, q_item in enumerate(generated_questions, start=1):
        qm = PreparationQuestion(
            session_id=session.id,
            question_text=q_item["question_text"],
            expected_answer=q_item["expected_answer"],
            keywords=q_item["keywords"],
            display_order=idx,
        )
        db.add(qm)
        q_models.append(qm)

    db.commit()
    db.refresh(session)
    for qm in q_models:
        db.refresh(qm)

    return _serialize_session(
        session=session,
        questions=q_models,
        answers_map={},
        skill_name=skill_obj.name if skill_obj else None,
        reveal_answers=False,
    )


@router.get("/sessions/{session_id}")
def get_prep_session(
    session_id: int,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    session = (
        db.query(PreparationSession)
        .filter(
            PreparationSession.id == session_id,
            PreparationSession.user_id == current_user.id,
        )
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Preparation session not found.")

    questions = (
        db.query(PreparationQuestion)
        .filter(PreparationQuestion.session_id == session.id)
        .order_by(PreparationQuestion.display_order.asc())
        .all()
    )
    q_ids = [q.id for q in questions]
    answers = (
        db.query(PreparationAnswer)
        .filter(PreparationAnswer.question_id.in_(q_ids))
        .all()
        if q_ids
        else []
    )
    answers_map = {a.question_id: a for a in answers}
    skill_obj = db.query(Skill).filter(Skill.id == session.skill_id).first() if session.skill_id else None

    return _serialize_session(
        session=session,
        questions=questions,
        answers_map=answers_map,
        skill_name=skill_obj.name if skill_obj else None,
        reveal_answers=session.status == "completed",
    )


@router.post("/sessions/{session_id}/questions/{question_id}/answer")
def save_question_answer(
    session_id: int,
    question_id: int,
    payload: PrepQuestionAnswerRequest,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    """Saves the user's response as they click Next Question."""
    session = (
        db.query(PreparationSession)
        .filter(
            PreparationSession.id == session_id,
            PreparationSession.user_id == current_user.id,
        )
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Preparation session not found.")

    if session.status == "completed":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Session is already completed.")

    question = (
        db.query(PreparationQuestion)
        .filter(
            PreparationQuestion.id == question_id,
            PreparationQuestion.session_id == session.id,
        )
        .first()
    )
    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found in this session.")

    now = datetime.now(timezone.utc)
    ans = db.query(PreparationAnswer).filter(PreparationAnswer.question_id == question.id).first()
    if not ans:
        ans = PreparationAnswer(
            question_id=question.id,
            answer_text=payload.answer_text.strip(),
            answered_at=now,
        )
        db.add(ans)
    else:
        ans.answer_text = payload.answer_text.strip()
        ans.answered_at = now

    db.commit()
    return {
        "message": "Answer saved.",
        "question_id": question.id,
        "display_order": question.display_order,
    }


@router.post("/sessions/{session_id}/finish")
def finish_and_evaluate_session(
    session_id: int,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    """Evaluates every question for keywords + English clarity, computes overall %, and unlocks skill on passing exam."""
    session = (
        db.query(PreparationSession)
        .filter(
            PreparationSession.id == session_id,
            PreparationSession.user_id == current_user.id,
        )
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Preparation session not found.")

    questions = (
        db.query(PreparationQuestion)
        .filter(PreparationQuestion.session_id == session.id)
        .order_by(PreparationQuestion.display_order.asc())
        .all()
    )
    if not questions:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No questions in session.")

    now = datetime.now(timezone.utc)
    answers_map: dict[int, PreparationAnswer] = {}
    total_score = 0.0

    for q in questions:
        ans = db.query(PreparationAnswer).filter(PreparationAnswer.question_id == q.id).first()
        user_text = ans.answer_text if ans and ans.answer_text else ""

        graded = evaluate_single_answer(
            question_text=q.question_text,
            expected_answer=q.expected_answer or "",
            expected_keywords=q.keywords or [],
            user_answer=user_text,
            difficulty=session.difficulty or "medium",
        )

        if not ans:
            ans = PreparationAnswer(question_id=q.id, answer_text=user_text, answered_at=now)
            db.add(ans)

        ans.score = graded["score"]
        ans.matched_keywords = graded["matched_keywords"]
        ans.missing_keywords = graded["missing_keywords"]
        ans.english_clarity_feedback = graded["english_clarity_feedback"]
        ans.evaluation_feedback = graded["evaluation_feedback"]
        ans.model_answer = graded["model_answer"]
        answers_map[q.id] = ans
        total_score += graded["score"]

    overall_pct = round(total_score / len(questions), 2)
    passed = overall_pct >= 70.0

    session.score = overall_pct
    session.passed = passed
    session.status = "completed"
    session.completed_at = now

    skill_obj = db.query(Skill).filter(Skill.id == session.skill_id).first() if session.skill_id else None
    skill_unlocked = False

    # If this was a Skill Gap Exam and user scored >= 70%, verify & unlock the skill automatically!
    if session.session_type == "skill_exam" and skill_obj and passed:
        existing_us = (
            db.query(UserSkill)
            .filter(
                UserSkill.user_id == current_user.id,
                UserSkill.skill_id == skill_obj.id,
            )
            .first()
        )
        if not existing_us:
            db.add(
                UserSkill(
                    user_id=current_user.id,
                    skill_id=skill_obj.id,
                    source="learning_exam",
                    source_resume_id=None,
                    is_verified=True,
                )
            )
        else:
            existing_us.is_verified = True

        profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
        if profile:
            recalculate_profile_completion(current_user, profile, db)
        skill_unlocked = True

    notif_title = (
        f"Skill Exam Passed ({overall_pct}%): {skill_obj.name}"
        if session.session_type == "skill_exam" and skill_obj and passed
        else f"Preparation Session Completed ({overall_pct}%)"
    )
    notif_msg = (
        f"Congratulations! '{skill_obj.name}' has been verified and removed from your Skill Gap."
        if skill_unlocked and skill_obj
        else f"Completed {session.session_type.replace('_', ' ')} session with an overall score of {overall_pct}%."
    )
    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="prep_session_completed",
        title=notif_title,
        message=notif_msg,
        related_entity_type="preparation_session",
        related_entity_id=session.id,
    )
    db.commit()
    db.refresh(session)

    result = _serialize_session(
        session=session,
        questions=questions,
        answers_map=answers_map,
        skill_name=skill_obj.name if skill_obj else None,
        reveal_answers=True,
    )
    result["skill_unlocked"] = skill_unlocked
    return result