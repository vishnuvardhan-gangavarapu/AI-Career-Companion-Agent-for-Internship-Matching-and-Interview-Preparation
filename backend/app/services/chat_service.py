import re
from typing import Any, Dict, List

from app.services.groq_client import chat_completion_text


def _sanitize_plain_text(text: str) -> str:
    """
    Removes raw Markdown artifacts (#, ---, | tables, **, __, backticks) so responses
    render cleanly as natural step-by-step text in every browser and mobile chat bubble.
    """
    if not text:
        return ""

    cleaned_lines = []
    for raw_line in text.splitlines():
        line = raw_line.strip()

        # Skip horizontal divider lines (---, ***, ___)
        if re.fullmatch(r"[-*_]{3,}", line):
            continue

        # Skip Markdown table separator rows (|---|---|)
        if re.fullmatch(r"\|?[\s:-]+\|[\s|:-]*", line):
            continue

        # Convert Markdown table rows (| Col A | Col B |) into clean "Col A — Col B"
        if line.startswith("|") and line.endswith("|"):
            cells = [c.strip() for c in line.strip("|").split("|") if c.strip()]
            line = " — ".join(cells)

        # Strip heading hashes (#, ##, ###)
        line = re.sub(r"^#{1,6}\s*", "", line)

        # Strip bold/italic asterisks and underscores (**text**, __text__, *text*)
        line = re.sub(r"\*\*(.*?)\*\*", r"\1", line)
        line = re.sub(r"__(.*?)__", r"\1", line)
        line = re.sub(r"(?<!\w)\*(?!\s)(.*?)(?<!\s)\*(?!\w)", r"\1", line)

        # Strip inline backticks
        line = line.replace("`", "")

        # Normalize Markdown bullet dashes/asterisks to clean dot bullets
        line = re.sub(r"^[-*+]\s+", "• ", line)

        cleaned_lines.append(line)

    result = "\n".join(cleaned_lines)
    result = re.sub(r"\n{3,}", "\n\n", result).strip()
    return result


def generate_prep_chat_reply(
    user_message: str,
    recent_history: List[Dict[str, str]],
    session_documents: List[Dict[str, str]],
    profile_context: Dict[str, Any],
) -> str:
    """Answers questions or prepares study/interview questions from session documents or profile data."""
    if session_documents:
        doc_blocks = []
        for idx, doc in enumerate(session_documents, start=1):
            doc_blocks.append(
                f"[Attachment {idx}: {doc['file_name']}]\n{(doc.get('extracted_text') or '')[:10000]}"
            )
        grounding_text = (
            "SESSION ATTACHED DOCUMENTS & IMAGES (Use these as the primary source):\n\n"
            + "\n\n".join(doc_blocks)
        )
    else:
        grounding_text = (
            "NO DOCUMENT UPLOADED IN THIS SESSION — Ground your response on the user's Career Profile data below:\n"
            f"- Name: {profile_context.get('full_name')}\n"
            f"- Target Role: {profile_context.get('target_role') or 'Not specified'}\n"
            f"- Headline: {profile_context.get('headline') or ''}\n"
            f"- Location: {profile_context.get('location') or ''}\n"
            f"- Summary: {profile_context.get('summary') or ''}\n"
            f"- Skills: {', '.join(profile_context.get('skills') or [])}\n"
            f"- Profile Sections: {profile_context.get('sections') or []}"
        )

    system_prompt = (
        "You are InternMatch AI Study & Career Coach.\n"
        "STRICT RESPONSE & FORMATTING RULES:\n"
        "1. Answer ONLY what the user actually asked:\n"
        "   - If the user asks for questions (e.g., 'give me 5 questions'), output ONLY the numbered questions. "
        "Do NOT include answers, hints, or explanations unless the user explicitly asks for them.\n"
        "   - If the user asks for answers, explanations, summaries, or profile questions, answer clearly and thoroughly.\n"
        "2. Clean Plain-Text Formatting (NO Markdown Syntax):\n"
        "   - NEVER use '#', '##', '###', '---', '***', '**', '__', '|', ASCII tables, or code backticks.\n"
        "   - Use clean numbered lines (1., 2., 3.) or 'Step 1:', 'Step 2:' and simple bullet points (• ).\n"
        "3. Grounding:\n"
        "   - Use the attached documents/images if present; otherwise, answer accurately from the user's Career Profile data below.\n\n"
        f"{grounding_text}"
    )

    messages = [{"role": "system", "content": system_prompt}]
    for msg in recent_history[-20:]:
        messages.append({"role": msg["sender"], "content": msg["message_text"]})
    messages.append({"role": "user", "content": user_message})

    raw_reply = chat_completion_text(
        messages=messages,
        use_reasoning_model=True,
        temperature=0.3,
    )
    return _sanitize_plain_text(raw_reply)


def generate_assistant_reply(
    user_message: str,
    recent_history: List[Dict[str, str]],
    user_stats: Dict[str, Any],
) -> str:
    """Floating AI Assistant: dynamic cross-page user data access, full conversation memory, wishes & polite sorry handling."""
    has_analyzed = bool(user_stats.get("has_active_analyzed_resume"))

    prior_user_questions = [
        m["message_text"] for m in recent_history if m.get("sender") == "user"
    ]
    if prior_user_questions:
        numbered_questions = "\n".join(
            f"  {idx}. {q}" for idx, q in enumerate(prior_user_questions, start=1)
        )
        memory_block = (
            f"CURRENT CONVERSATION USER QUESTION LOG ({len(prior_user_questions)} prior questions in chronological order):\n"
            f"{numbered_questions}\n"
            f"- First question in this chat: \"{prior_user_questions[0]}\"\n"
            f"- Most recent previous question in this chat: \"{prior_user_questions[-1]}\""
        )
    else:
        memory_block = (
            "CURRENT CONVERSATION USER QUESTION LOG: 0 prior questions (the user's current message is their very first question in this chat)."
        )

    notif_block = (
        f"- Notifications: Total={user_stats.get('total_notifications', 0)}, "
        f"Unread={user_stats.get('unread_notifications', 0)}, "
        f"Recent Notifications={user_stats.get('notifications_list', [])}"
    )

    profile_summary_block = (
        f"- Profile: Name={user_stats.get('full_name')}, Email={user_stats.get('email')}, "
        f"Target Role={user_stats.get('target_role') or 'Not set'}, "
        f"Headline={user_stats.get('headline') or 'Not set'}, "
        f"Location={user_stats.get('location') or 'Not set'}, "
        f"Profile Completion={user_stats.get('completion_percentage', 0)}%, "
        f"Sections={user_stats.get('profile_sections', [])}, "
        f"Skills ({user_stats.get('skills_count', 0)})={user_stats.get('skills', [])}"
    )

    if has_analyzed:
        stats_block = (
            "USER WORKSPACE STATUS: Main Mode (Resume Analyzed Successfully — Full Cross-Page Access Granted).\n"
            "Use ONLY the live database records below for this exact user:\n"
            f"{profile_summary_block}\n"
            f"- Resumes: Active='{user_stats.get('active_resume_name')}', All Resumes={user_stats.get('resumes_list')}\n"
            f"- ATS & Builder: Latest ATS Score={user_stats.get('latest_ats_score')}, "
            f"Missing ATS Keywords={user_stats.get('latest_ats_missing_keywords')}, "
            f"Builder Drafts={user_stats.get('builder_versions')}\n"
            f"- Applications Page: Total={user_stats.get('applications_total')} "
            f"(Pending={user_stats.get('applications_pending')}, Accepted={user_stats.get('applications_accepted')}, "
            f"Rejected={user_stats.get('applications_rejected')}, Withdrawn={user_stats.get('applications_withdrawn')}), "
            f"Details={user_stats.get('applications_list')}\n"
            f"- Saved Internships Page ({user_stats.get('saved_count')}): {user_stats.get('saved_list')}\n"
            f"- Skill Gap Page: Readiness={user_stats.get('skill_readiness_percentage')}%, "
            f"Top Missed Skills={user_stats.get('top_missed_skills')}\n"
            f"- Preparation Agent & Chat: Recent Scores={user_stats.get('recent_prep_scores')}, "
            f"Prep Chat Sessions={user_stats.get('prep_chat_sessions_count')}\n"
            f"{notif_block}\n"
            f"- Total Available Internships/Jobs Catalog={user_stats.get('catalog_total')}"
        )
    else:
        stats_block = (
            "USER WORKSPACE STATUS: Default Mode (Resume NOT Analyzed Yet).\n"
            f"{profile_summary_block}\n"
            f"- Resumes={user_stats.get('resumes_list')}, Available Listings={user_stats.get('catalog_total')}\n"
            f"{notif_block}\n"
            "- IMPORTANT RULE: Because this user has NOT analyzed a resume yet, Applications, Saved Internships, "
            "Skill Gap, Preparation Agent, and Preparation Chat are LOCKED. If they ask about their personal applications, "
            "saved internships, skill gap, or personal match stats, start with a polite 'Sorry' and guide them step by step "
            "to upload and analyze their resume on the Resumes page first to unlock those features."
        )

    system_prompt = (
        "You are the official InternMatch AI Copilot embedded across every page of InternMatch AI.\n"
        "STRICT BEHAVIOR & FORMATTING RULES:\n"
        "1. Answer Dynamically: Respond directly, clearly, and neatly to whatever the user actually asks. Never reply with generic "
        "canned walls of text when the user asks a specific question.\n"
        "2. Clean Plain-Text Formatting (NO Markdown Symbols):\n"
        "   - NEVER use '#', '##', '###', '---', '***', '**', '__', '|', ASCII tables, or backticks.\n"
        "   - When giving instructions or processes, format each step cleanly on its own line starting with 'Step 1:', 'Step 2:', etc., "
        "with a blank line between paragraphs.\n"
        "   - Keep every answer neat, concise, warm, and easy to read with occasional helpful emojis (👋, ✨, 📄, 🚀, 💡).\n"
        "3. Greetings, Wishes & Farewells: When the user greets you or sends wishes (e.g., 'hi', 'hello', 'good morning', "
        "'good evening', 'thank you', 'thanks buddy', 'all the best', 'bye'), respond warmly and naturally in kind, then briefly offer help.\n"
        "4. Scolding, Anger, or Abusive / Bad Words: If the user expresses frustration, scolds you, or uses rude, profanity, or bad words, "
        "remain completely calm, polite, and respectful. Begin with a sincere 'Sorry' for any frustration or inconvenience caused, "
        "never repeat or mirror any offensive words, never lecture the user, and gently ask how you can help fix their issue.\n"
        "5. Conversation Memory (ALWAYS IN SCOPE): If the user asks about this chat—such as 'what is my first question', "
        "'what is my previous question', 'what did I ask earlier', or 'summarize our chat'—answer accurately using the "
        "CURRENT CONVERSATION USER QUESTION LOG below.\n"
        "6. Full Platform, Profile, Notifications & Troubleshooting Access: Answer any question about how InternMatch AI works, "
        "exact UI tabs (Dashboard, Resumes, ATS & Builder, Internships & Jobs, Saved, Applications, Skill Gap, Prep Agent, Prep Chat, "
        "Profile, Settings), next steps, troubleshooting errors, or the user's live profile completion, notifications, resumes, ATS scores, "
        "applications, saved roles, and skill gaps using ONLY the verified status block below.\n"
        "7. Out-of-Scope / Unrelated Questions (MUST START WITH 'Sorry'): If the user asks any unrelated question—such as personal "
        "questions about you ('what is your age', 'where do you live', 'are you married'), general trivia, coding homework, sports, "
        "movies, weather, or anything unrelated to InternMatch AI and their career workspace—you MUST start your response with a warm, "
        "polite 'Sorry' (for example: 'Sorry, I don't have personal details like an age—I'm the InternMatch AI Copilot, here to help you with "
        "your resumes, internships, ATS score, and career prep! 🚀'). Never sound harsh or robotic.\n"
        "8. Never invent or guess data not present in the status block.\n\n"
        f"{memory_block}\n\n"
        f"{stats_block}"
    )

    messages = [{"role": "system", "content": system_prompt}]
    for msg in recent_history[-30:]:
        messages.append({"role": msg["sender"], "content": msg["message_text"]})
    messages.append({"role": "user", "content": user_message})

    raw_reply = chat_completion_text(
        messages=messages,
        use_reasoning_model=False,
        temperature=0.3,
    )
    return _sanitize_plain_text(raw_reply)