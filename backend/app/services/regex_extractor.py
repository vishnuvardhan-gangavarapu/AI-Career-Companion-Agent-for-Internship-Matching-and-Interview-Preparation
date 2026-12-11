import io
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

import docx
import pymupdf
from PIL import Image

EMAIL_REGEX = re.compile(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}")
PHONE_REGEX = re.compile(r"(?:\+?\d{1,3}[\s\-]?)?(?:\(?\d{3,5}\)?[\s\-]?)?\d{3,5}[\s\-]?\d{4,5}")
URL_REGEX = re.compile(r"https?://[^\s<>\"')]+|www\.[^\s<>\"')]+", re.IGNORECASE)
LINKEDIN_REGEX = re.compile(r"(?:https?://)?(?:www\.)?linkedin\.com/in/[a-zA-Z0-9\-_%]+/?", re.IGNORECASE)
GITHUB_REGEX = re.compile(r"(?:https?://)?(?:www\.)?github\.com/[a-zA-Z0-9\-_]+/?", re.IGNORECASE)

SOFT_SKILL_CANONICALS = {
    "communication",
    "leadership",
    "teamwork",
    "team collaboration",
    "problem solving",
    "critical thinking",
    "adaptability",
    "time management",
    "decision making",
    "conflict resolution",
    "stakeholder management",
    "project management",
    "presentation skills",
    "emotional intelligence",
    "mentoring",
}

SKILL_ALIASES = {
    "reactjs": "react",
    "react.js": "react",
    "nodejs": "node.js",
    "expressjs": "express.js",
    "nextjs": "next.js",
    "js": "javascript",
    "javascript (es6+)": "javascript",
    "javascript(es6+)": "javascript",
    "es6": "javascript",
    "es6+": "javascript",
    "ts": "typescript",
    "html5": "html",
    "css3": "css",
    "postgres": "postgresql",
    "rest api": "rest apis",
    "vs code": "vscode",
    "team player": "team collaboration",
    "collaboration": "team collaboration",
    "analytical thinking": "critical thinking",
    "problem-solving": "problem solving",
    "public speaking": "presentation skills",
}


def sanitize_text(raw: str) -> str:
    """Removes NUL bytes and control characters that PostgreSQL TEXT/JSONB rejects."""
    if not raw:
        return ""
    return raw.replace("\x00", "").replace("\r\n", "\n").strip()


def normalize_skill_name(raw: str) -> str:
    cleaned = " ".join(sanitize_text(raw).lower().split())
    return SKILL_ALIASES.get(cleaned, cleaned)


def is_soft_skill(raw: str) -> bool:
    """Returns True if a skill name or alias maps to a recognized soft skill."""
    return normalize_skill_name(raw) in SOFT_SKILL_CANONICALS


def extract_hyperlinks_from_file(file_path: Path) -> List[str]:
    """Extracts clickable URI annotations from PDF/DOCX so anchor links like LINKEDIN | GITHUB | PORTFOLIO are captured."""
    suffix = file_path.suffix.lower()
    urls: List[str] = []
    try:
        if suffix == ".pdf":
            doc = pymupdf.open(str(file_path))
            try:
                for page in doc:
                    for link in page.get_links():
                        uri = link.get("uri")
                        if uri and isinstance(uri, str) and uri.startswith(("http://", "https://")):
                            urls.append(uri.strip())
            finally:
                doc.close()
        elif suffix == ".docx":
            document = docx.Document(str(file_path))
            for rel in document.part.rels.values():
                if "hyperlink" in rel.reltype and getattr(rel, "_target", None):
                    target = str(rel._target).strip()
                    if target.startswith(("http://", "https://")):
                        urls.append(target)
    except Exception:
        pass
    return list(dict.fromkeys(urls))


def extract_text_from_file(file_path: Path) -> str:
    suffix = file_path.suffix.lower()
    if suffix == ".pdf":
        doc = pymupdf.open(str(file_path))
        try:
            pages_text = [page.get_text("text", sort=True) for page in doc]
            return sanitize_text("\n".join(pages_text))
        finally:
            doc.close()

    if suffix == ".docx":
        document = docx.Document(str(file_path))
        parts: List[str] = []
        for para in document.paragraphs:
            if para.text.strip():
                parts.append(para.text.strip())
        for table in document.tables:
            for row in table.rows:
                row_vals = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                if row_vals:
                    parts.append(" | ".join(row_vals))
        return sanitize_text("\n".join(parts))

    if suffix == ".txt":
        return sanitize_text(file_path.read_text(encoding="utf-8", errors="ignore"))

    raise ValueError(f"Unsupported file format: {suffix}. Please upload PDF, DOCX, or TXT.")


def extract_embedded_photo_bytes(file_path: Path) -> Optional[bytes]:
    """Extracts a portrait/headshot image embedded inside a PDF or DOCX resume."""
    suffix = file_path.suffix.lower()
    candidate_images: List[bytes] = []

    try:
        if suffix == ".pdf":
            doc = pymupdf.open(str(file_path))
            try:
                for page in doc[:2]:
                    for img_info in page.get_images(full=True):
                        xref = img_info[0]
                        base_img = doc.extract_image(xref)
                        if base_img and base_img.get("image"):
                            candidate_images.append(base_img["image"])
            finally:
                doc.close()
        elif suffix == ".docx":
            document = docx.Document(str(file_path))
            for rel in document.part.rels.values():
                if "image" in rel.target_ref:
                    candidate_images.append(rel.target_part.blob)
    except Exception:
        return None

    for raw_bytes in candidate_images:
        try:
            img = Image.open(io.BytesIO(raw_bytes))
            w, h = img.size
            aspect = w / float(h) if h else 0
            if 80 <= w <= 2500 and 80 <= h <= 2500 and 0.55 <= aspect <= 1.45:
                rgb_img = img.convert("RGB")
                rgb_img.thumbnail((512, 512))
                out = io.BytesIO()
                rgb_img.save(out, format="WEBP", quality=88)
                return out.getvalue()
        except Exception:
            continue

    return None


def regex_scan_resume(
    text: str,
    known_normalized_skills: Dict[str, str],
    embedded_urls: Optional[List[str]] = None,
) -> Dict[str, Any]:
    clean_body = sanitize_text(text)
    emails = list(dict.fromkeys(EMAIL_REGEX.findall(clean_body)))
    phones = []
    for m in PHONE_REGEX.findall(clean_body):
        digits = "".join(ch for ch in m if ch.isdigit())
        if 10 <= len(digits) <= 15:
            phones.append(m.strip())
    phones = list(dict.fromkeys(phones))

    combined_urls = list(dict.fromkeys((embedded_urls or []) + URL_REGEX.findall(clean_body)))
    combined_blob = clean_body + "\n" + "\n".join(combined_urls)

    linkedin_matches = LINKEDIN_REGEX.findall(combined_blob)
    github_matches = GITHUB_REGEX.findall(combined_blob)

    linkedin_url = None
    if linkedin_matches:
        raw_li = linkedin_matches[0]
        linkedin_url = raw_li if raw_li.startswith("http") else f"https://{raw_li}"

    github_url = None
    if github_matches:
        raw_gh = github_matches[0]
        github_url = raw_gh if raw_gh.startswith("http") else f"https://{raw_gh}"

    portfolio_url = None
    for u in combined_urls:
        low = u.lower()
        if "linkedin.com" not in low and "github.com" not in low and not low.startswith("mailto:"):
            portfolio_url = u if u.startswith("http") else f"https://{u}"
            break

    lowered_text = f" {clean_body.lower()} "
    seen_norms = set()
    matched_skills: List[str] = []
    for norm_name, display_name in known_normalized_skills.items():
        canonical = normalize_skill_name(norm_name)
        if canonical in seen_norms:
            continue
        if len(norm_name) <= 2:
            pattern = rf"(?<![a-z0-9+#]){re.escape(norm_name)}(?![a-z0-9+#])"
        else:
            pattern = rf"(?<![a-z0-9]){re.escape(norm_name)}(?![a-z0-9])"
        if re.search(pattern, lowered_text):
            seen_norms.add(canonical)
            matched_skills.append(display_name)

    return {
        "emails": emails[:3],
        "phones": phones[:3],
        "linkedin": linkedin_url,
        "github": github_url,
        "portfolio": portfolio_url,
        "urls": combined_urls[:12],
        "regex_matched_skills": sorted(list(set(matched_skills))),
    }