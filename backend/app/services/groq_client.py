import json
import re
from typing import Any, Dict, List

from groq import Groq

from app.core.config import settings


def get_groq_client() -> Groq:
    if not settings.GROQ_API_KEY or settings.GROQ_API_KEY.startswith("YOUR_"):
        raise RuntimeError("AI service is not configured on the server right now.")
    return Groq(api_key=settings.GROQ_API_KEY)


def _extract_json_object(raw_text: str) -> Dict[str, Any]:
    cleaned = (raw_text or "").strip()
    # Strip markdown code fences if present
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)

    # Clean up occasional LLM JS/Python string expressions like `"url".replace("a","b")`
    cleaned = re.sub(r'"([^"]*)"\.replace\([^)]*\)', r'"\1"', cleaned)

    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        pass

    # Fallback: find outermost { ... } block
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        candidate = cleaned[start : end + 1]
        candidate = re.sub(r'"([^"]*)"\.replace\([^)]*\)', r'"\1"', candidate)
        parsed = json.loads(candidate)
        if isinstance(parsed, dict):
            return parsed

    raise ValueError("AI response could not be structured properly.")


def chat_completion_json(
    system_prompt: str,
    user_prompt: str,
    use_reasoning_model: bool = True,
    temperature: float = 0.2,
) -> Dict[str, Any]:
    client = get_groq_client()
    primary_model = settings.GROQ_REASONING_MODEL if use_reasoning_model else settings.GROQ_FAST_MODEL
    fallback_model = settings.GROQ_FAST_MODEL

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]

    # Attempt 1: Primary model with strict JSON object mode
    try:
        response = client.chat.completions.create(
            model=primary_model,
            messages=messages,
            temperature=temperature,
            response_format={"type": "json_object"},
        )
        content = response.choices[0].message.content or "{}"
        return _extract_json_object(content)
    except Exception as first_err:
        err_lower = str(first_err).lower()
        # Attempt 2: Retry without strict response_format (and fast model if needed)
        # so minor JSON formatting quirks are recovered cleanly by _extract_json_object
        retry_model = fallback_model if "json_validate_failed" in err_lower else primary_model
        response = client.chat.completions.create(
            model=retry_model,
            messages=messages,
            temperature=min(temperature, 0.1),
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