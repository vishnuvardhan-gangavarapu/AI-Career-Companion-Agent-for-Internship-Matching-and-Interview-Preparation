import json
import re
from typing import Any, Dict, List, Optional
from groq import Groq
from app.core.config import settings


def get_groq_client() -> Groq:
    if not settings.GROQ_API_KEY or settings.GROQ_API_KEY.startswith("YOUR_"):
        raise RuntimeError("GROQ_API_KEY is not configured in backend/.env")
    return Groq(api_key=settings.GROQ_API_KEY)


def _extract_json_object(raw_text: str) -> Dict[str, Any]:
    cleaned = raw_text.strip()
    # Strip markdown code fences if present
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)

    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        pass

    # Fallback: find first outermost { ... } block
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        return json.loads(cleaned[start : end + 1])

    raise ValueError("AI response did not contain valid JSON.")


def chat_completion_json(
    system_prompt: str,
    user_prompt: str,
    use_reasoning_model: bool = True,
    temperature: float = 0.2,
) -> Dict[str, Any]:
    client = get_groq_client()
    model = settings.GROQ_REASONING_MODEL if use_reasoning_model else settings.GROQ_FAST_MODEL

    response = client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        temperature=temperature,
        response_format={"type": "json_object"},
    )
    content = response.choices[0].message.content or "{}"
    return _extract_json_object(content)


def chat_completion_text(
    messages: List[Dict[str, str]],
    use_reasoning_model: bool = False,
    temperature: float = 0.4,
) -> str:
    client = get_groq_client()
    model = settings.GROQ_REASONING_MODEL if use_reasoning_model else settings.GROQ_FAST_MODEL

    response = client.chat.completions.create(
        model=model,
        messages=messages,
        temperature=temperature,
    )
    return (response.choices[0].message.content or "").strip()