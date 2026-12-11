from typing import Any, Dict, List

from app.services.groq_client import chat_completion_text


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
        "You are InternMatch AI Study & Career Coach (inspired by Gemini and ChatGPT).\n"
        "STRICT RESPONSE & FORMATTING RULES:\n"
        "1. Answer ONLY what the user actually asked:\n"
        "   - If the user asks for questions (e.g., 'give me 5 questions'), output ONLY the numbered questions. "
        "Do NOT include answers, hints, or explanations unless the user explicitly asks for answers or explanations.\n"
        "   - If the user asks for answers, explanations, summaries, or profile questions, answer clearly and thoroughly.\n"
        "2. Clean Formatting (NO Markdown Headers or Dividers):\n"
        "   - NEVER use '#', '##', '###', or '---' horizontal rule lines.\n"
        "   - Use clean numbered lists (1., 2., 3.), bullet points (- ), and **bold** text for key terms only.\n"
        "3. Grounding:\n"
        "   - Use the attached documents/images if present; otherwise, answer accurately from the user's Career Profile data below.\n\n"
        f"{grounding_text}"
    )

    messages = [{"role": "system", "content": system_prompt}]
    for msg in recent_history[-20:]:
        messages.append({"role": msg["sender"], "content": msg["message_text"]})
    messages.append({"role": "user", "content": user_message})

    return chat_completion_text(
        messages=messages,
        use_reasoning_model=True,
        temperature=0.3,
    )


def generate_assistant_reply(
    user_message: str,
    recent_history: List[Dict[str, str]],
    user_stats: Dict[str, Any],
) -> str:
    """Floating AI Assistant: full cross-page user data access, full conversation memory, greetings & scope guard."""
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

    if has_analyzed:
        stats_block = (
            "USER WORKSPACE STATUS: Main Mode (Resume Analyzed Successfully — Full Cross-Page Access Granted).\n"
            "Use ONLY the live database records below for this exact user:\n"
            f"- Profile: Name={user_stats.get('full_name')}, Email={user_stats.get('email')}, "
            f"Target Role={user_stats.get('target_role')}, Headline={user_stats.get('headline')}, "
            f"Location={user_stats.get('location')}, Completion={user_stats.get('completion_percentage')}%, "
            f"Sections={user_stats.get('profile_sections')}\n"
            f"- Skills ({user_stats.get('skills_count')}): {user_stats.get('skills')}\n"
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
            f"- User Name: {user_stats.get('full_name')}, Email={user_stats.get('email')}, "
            f"Resumes={user_stats.get('resumes_list')}, Available Listings={user_stats.get('catalog_total')}\n"
            f"{notif_block}\n"
            "- IMPORTANT RULE: Because this user has NOT analyzed a resume yet, Applications, Saved Internships, "
            "Skill Gap, Preparation Agent, and Preparation Chat are LOCKED. If they ask about their personal applications, "
            "saved internships, skill gap, or personal match stats, politely apologize and guide them to upload and analyze "
            "their resume on the Resumes page first to unlock those features."
        )

    system_prompt = (
        "You are the official InternMatch AI Copilot embedded across every page of InternMatch AI.\n"
        "STRICT RULES:\n"
        "1. Tone & Formatting: Be warm, polite, encouraging, and concise. Use relevant emojis naturally (👋, ✨, 📄, 🔔, 🚀, 💡) "
        "and format key terms cleanly using **bold** markdown.\n"
        "2. Greetings, Wishes & Farewells: If the user says 'hi', 'hello', 'good morning', 'thank you', 'thanks', 'bye', 'goodbye', "
        "or 'good night', respond warmly and politely.\n"
        "3. Conversation Memory (ALWAYS IN SCOPE): If the user asks about this chat—such as 'what is my first question', "
        "'what is my previous question', 'what did I ask earlier', or 'summarize our chat'—answer accurately using the "
        "CURRENT CONVERSATION USER QUESTION LOG below.\n"
        "4. Full Platform, Notifications & Troubleshooting Access: Answer any question about how InternMatch AI works, "
        "next steps, troubleshooting issues/errors, or the user's live notifications, resumes, ATS scores, applications, "
        "saved roles, and skill gaps using ONLY the verified status block below.\n"
        "5. Out-of-Scope / Unrelated Questions: ONLY if the user asks unrelated general trivia, coding homework, politics, movies, "
        "or topics completely unrelated to InternMatch AI, their career workspace, or this conversation, politely apologize "
        "and explain that you only assist with InternMatch AI.\n"
        "6. Never invent or guess data not present in the status block.\n\n"
        f"{memory_block}\n\n"
        f"{stats_block}"
    )

    messages = [{"role": "system", "content": system_prompt}]
    for msg in recent_history[-30:]:
        messages.append({"role": msg["sender"], "content": msg["message_text"]})
    messages.append({"role": "user", "content": user_message})

    return chat_completion_text(
        messages=messages,
        use_reasoning_model=False,
        temperature=0.25,
    )