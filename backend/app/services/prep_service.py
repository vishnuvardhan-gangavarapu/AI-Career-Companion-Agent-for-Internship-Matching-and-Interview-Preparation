import uuid
from typing import Any, Dict, List, Optional

from app.services.groq_client import chat_completion_json


def generate_skill_learning_tasks(skill_name: str, category: Optional[str] = None) -> List[Dict[str, str]]:
    """Generates a 5-step structured learning checklist with free official/reputable resource URLs."""
    system_prompt = (
        "You are a technical curriculum architect. Create a practical 5-step hands-on learning checklist "
        "with real, free, reputable learning resource links (official docs, MDN, freeCodeCamp, W3Schools, Python.org, "
        "Microsoft Learn, AWS Skill Builder, Kaggle Learn, GeeksforGeeks) for a student to master a skill. "
        "Return ONLY valid JSON:\n"
        '{\n'
        '  "tasks": [\n'
        '    {"title": "Step title", "description": "What to learn and practice", "resource_url": "https://..."}\n'
        "  ]\n"
        "}"
    )
    user_prompt = f"Skill to learn: {skill_name}\nDomain/Category: {category or 'Technology & Career'}"

    data = chat_completion_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        use_reasoning_model=False,
        temperature=0.2,
    )
    tasks = data.get("tasks") or []
    if not tasks:
        query_slug = skill_name.replace(" ", "+")
        return [
            {
                "title": f"Core Concepts & Syntax of {skill_name}",
                "description": f"Read official documentation and foundational guides for {skill_name}.",
                "resource_url": f"https://www.freecodecamp.org/news/search/?query={query_slug}",
            },
            {
                "title": f"Hands-on Mini Exercise in {skill_name}",
                "description": f"Complete practical beginner-to-intermediate exercises using {skill_name}.",
                "resource_url": f"https://www.geeksforgeeks.org/search/?q={query_slug}",
            },
            {
                "title": f"Real-World Patterns & Best Practices",
                "description": f"Study production patterns, debugging, and optimization for {skill_name}.",
                "resource_url": f"https://developer.mozilla.org/en-US/search?q={query_slug}",
            },
            {
                "title": f"Build a Portfolio Mini-Project with {skill_name}",
                "description": f"Apply {skill_name} in a small end-to-end feature you can explain in interviews.",
                "resource_url": f"https://github.com/topics/{skill_name.lower().replace(' ', '-')}",
            },
        ]
    return tasks[:6]


def generate_unique_questions(
    session_type: str,
    target_role: Optional[str],
    skill_name: Optional[str],
    difficulty: str,
    interview_type: str,
    question_count: int,
    prior_questions: List[str],
) -> List[Dict[str, Any]]:
    """Generates non-repeating interview or skill-exam questions with expected keywords."""
    seed = uuid.uuid4().hex[:8]
    avoid_block = (
        "DO NOT repeat or paraphrase any of these previously asked questions:\n- "
        + "\n- ".join(prior_questions[-30:])
        if prior_questions
        else "Ensure every question in this batch is distinct and covers a different angle."
    )

    topic_focus = (
        f"Skill Assessment Exam focused specifically on: {skill_name}"
        if session_type == "skill_exam" and skill_name
        else f"Target Role / Topic: {target_role or skill_name or 'Software & Career Readiness'}"
    )

    system_prompt = (
        "You are an expert technical and HR interviewer. Generate unique, realistic interview/exam questions "
        "along with a concise model answer and 4 to 7 essential technical/domain keywords expected in a strong response. "
        "Return ONLY valid JSON:\n"
        "{\n"
        '  "questions": [\n'
        "    {\n"
        '      "question_text": "Clear, specific question",\n'
        '      "expected_answer": "Ideal model answer (3-5 sentences) naturally containing the keywords",\n'
        '      "keywords": ["keyword1", "keyword2", "keyword3", "keyword4"]\n'
        "    }\n"
        "  ]\n"
        "}"
    )
    user_prompt = (
        f"Session Type: {session_type}\n"
        f"{topic_focus}\n"
        f"Difficulty: {difficulty}\n"
        f"Round / Style: {interview_type}\n"
        f"Exact Number of Questions Required: {question_count}\n"
        f"Uniqueness Seed: {seed}\n\n"
        f"{avoid_block}"
    )

    data = chat_completion_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        use_reasoning_model=True,
        temperature=0.55,
    )
    questions = data.get("questions") or []
    cleaned: List[Dict[str, Any]] = []
    seen_texts = {q.strip().lower() for q in prior_questions}

    for q in questions:
        q_text = str(q.get("question_text") or "").strip()
        if not q_text or q_text.lower() in seen_texts:
            continue
        seen_texts.add(q_text.lower())
        keywords = [str(k).strip() for k in (q.get("keywords") or []) if str(k).strip()]
        cleaned.append(
            {
                "question_text": q_text,
                "expected_answer": str(q.get("expected_answer") or "").strip(),
                "keywords": keywords[:8],
            }
        )
        if len(cleaned) >= question_count:
            break

    return cleaned


def evaluate_single_answer(
    question_text: str,
    expected_answer: str,
    expected_keywords: List[str],
    user_answer: str,
    difficulty: str,
) -> Dict[str, Any]:
    """Evaluates keyword coverage, contextual relevance, and general English quality."""
    ans_clean = (user_answer or "").strip()
    if not ans_clean:
        return {
            "score": 0.0,
            "verdict": "wrong",
            "matched_keywords": [],
            "missing_keywords": expected_keywords,
            "english_clarity_feedback": "No answer was submitted for this question.",
            "evaluation_feedback": "Answer left blank. Review the highlighted model answer below.",
            "model_answer": expected_answer,
        }

    system_prompt = (
        "You are an objective interview evaluator. Grade the candidate's answer on:\n"
        "1. Keyword & Concept Accuracy (whether expected keywords/concepts are present AND used accurately to answer the question—not just keyword stuffing).\n"
        "2. General English & Communication Clarity (grammar, sentence structure, professional tone).\n"
        "Return ONLY valid JSON:\n"
        "{\n"
        '  "score": 0 to 100 number,\n'
        '  "verdict": "correct | partial | wrong",\n'
        '  "matched_keywords": ["keywords from expected_keywords accurately demonstrated"],\n'
        '  "missing_keywords": ["keywords from expected_keywords missed or misused"],\n'
        '  "english_clarity_feedback": "1-2 sentences evaluating general English grammar, clarity, and phrasing",\n'
        '  "evaluation_feedback": "2-3 sentences explaining technical/contextual strengths and gaps",\n'
        '  "model_answer": "Complete ideal answer naturally incorporating all expected keywords"\n'
        "}"
    )
    user_prompt = (
        f"Difficulty: {difficulty}\n"
        f"Question: {question_text}\n"
        f"Expected Keywords: {expected_keywords}\n"
        f"Reference Answer: {expected_answer}\n\n"
        f"Candidate's Answer:\n{ans_clean[:4000]}"
    )

    graded = chat_completion_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        use_reasoning_model=True,
        temperature=0.15,
    )

    score = round(max(0.0, min(100.0, float(graded.get("score", 0)))), 2)
    verdict = str(graded.get("verdict") or ("correct" if score >= 80 else "partial" if score >= 40 else "wrong")).lower()
    if verdict not in {"correct", "partial", "wrong"}:
        verdict = "correct" if score >= 80 else ("partial" if score >= 40 else "wrong")

    return {
        "score": score,
        "verdict": verdict,
        "matched_keywords": graded.get("matched_keywords") or [],
        "missing_keywords": graded.get("missing_keywords") or [],
        "english_clarity_feedback": str(graded.get("english_clarity_feedback") or "Clear communication."),
        "evaluation_feedback": str(graded.get("evaluation_feedback") or ""),
        "model_answer": str(graded.get("model_answer") or expected_answer),
    }