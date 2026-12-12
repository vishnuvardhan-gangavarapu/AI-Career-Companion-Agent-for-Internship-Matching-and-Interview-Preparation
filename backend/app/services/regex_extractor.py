import io
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import docx
import pymupdf
from PIL import Image

EMAIL_REGEX = re.compile(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}")
PHONE_REGEX = re.compile(r"(?:\+?\d{1,3}[\s\-]?)?(?:\(?\d{3,5}\)?[\s\-]?)?\d{3,5}[\s\-]?\d{4,5}")
URL_REGEX = re.compile(r"https?://[^\s<>\"')]+|www\.[^\s<>\"')]+", re.IGNORECASE)
LINKEDIN_REGEX = re.compile(r"(?:https?://)?(?:www\.)?linkedin\.com/in/[a-zA-Z0-9\-_%]+/?", re.IGNORECASE)
GITHUB_REGEX = re.compile(r"(?:https?://)?(?:www\.)?github\.com/[a-zA-Z0-9\-_]+/?", re.IGNORECASE)

TECH_SKILL_HEADERS = {
    "technical skills",
    "skills",
    "core skills",
    "core competencies",
    "technical competencies",
    "technologies",
    "tech stack",
    "tools & technologies",
    "tools and technologies",
    "skills & technologies",
    "programming skills",
    "it skills",
    "key skills",
}

SOFT_SKILL_HEADERS = {
    "soft skills",
    "interpersonal skills",
    "personal skills",
    "soft skills & interpersonal strengths",
    "interpersonal strengths",
    "professional skills",
    "behavioral skills",
    "people skills",
}

OTHER_SECTION_HEADERS = {
    "professional summary",
    "summary",
    "career objective",
    "objective",
    "profile",
    "about me",
    "professional experience",
    "work experience",
    "experience",
    "employment history",
    "internships",
    "projects",
    "personal projects",
    "academic projects",
    "key projects",
    "education",
    "academic qualifications",
    "certifications",
    "certificates",
    "licenses & certifications",
    "achievements",
    "achievements & activities",
    "awards",
    "honors",
    "publications",
    "volunteering",
    "languages",
    "additional information",
    "extracurricular activities",
    "references",
    "declaration",
}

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
    "fast learning",
    "analytical thinking",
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


def _strip_heading_markers(line: str) -> str:
    s = line.strip()
    s = re.sub(r"^#{1,6}\s*", "", s)
    s = s.strip("*_").strip()
    return s


def _classify_section_line(line: str) -> Tuple[Optional[str], str]:
    """
    Classifies a line as ('tech_skills' | 'soft_skills' | 'other', inline_remainder).
    Supports both standalone headings ('TECHNICAL SKILLS') and inline headings
    ('Technical Skills: Python, React, SQL').
    """
    cleaned = _strip_heading_markers(line)
    if not cleaned or cleaned.startswith(("•", "-", "*")):
        return None, ""

    # Inline heading pattern: "Header: value1, value2"
    if ":" in cleaned:
        prefix, _, remainder = cleaned.partition(":")
        prefix_norm = " ".join(prefix.strip("*_ ").lower().split())
        if len(prefix_norm) <= 45:
            if prefix_norm in TECH_SKILL_HEADERS:
                return "tech_skills", remainder.strip()
            if prefix_norm in SOFT_SKILL_HEADERS:
                return "soft_skills", remainder.strip()
            if prefix_norm in OTHER_SECTION_HEADERS:
                return "other", remainder.strip()
        return None, ""

    # Standalone heading pattern
    if len(cleaned) <= 55:
        low = " ".join(cleaned.lower().split())
        if low in TECH_SKILL_HEADERS:
            return "tech_skills", ""
        if low in SOFT_SKILL_HEADERS:
            return "soft_skills", ""
        if low in OTHER_SECTION_HEADERS:
            return "other", ""

    return None, ""


def extract_dedicated_skill_sections(text: str) -> Tuple[str, str]:
    """
    Extracts ONLY the text under dedicated Technical Skills and Soft Skills headings
    (both standalone and inline), ignoring Projects, Experience, and Coursework.
    """
    clean_body = sanitize_text(text)
    tech_lines: List[str] = []
    soft_lines: List[str] = []
    current_bucket: Optional[str] = None

    for raw_line in clean_body.splitlines():
        heading_type, inline_val = _classify_section_line(raw_line)
        if heading_type == "tech_skills":
            current_bucket = "tech"
            if inline_val:
                tech_lines.append(inline_val)
            continue
        if heading_type == "soft_skills":
            current_bucket = "soft"
            if inline_val:
                soft_lines.append(inline_val)
            continue
        if heading_type == "other":
            current_bucket = None
            continue

        if current_bucket == "tech" and raw_line.strip():
            tech_lines.append(raw_line.strip())
        elif current_bucket == "soft" and raw_line.strip():
            soft_lines.append(raw_line.strip())

    return "\n".join(tech_lines), "\n".join(soft_lines)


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


def _extract_pdf_text_column_aware(file_path: Path) -> str:
    """
    Extracts PDF text preserving every individual line break (including unbulleted items)
    while reading two-column sidebars in natural column order (left column first, then right).
    """
    doc = pymupdf.open(str(file_path))
    all_pages: List[str] = []
    try:
        for page in doc:
            page_mid_x = page.rect.width * 0.45
            blocks = page.get_text("blocks")  # (x0, y0, x1, y1, text, block_no, block_type)
            text_blocks = [b for b in blocks if b[6] == 0 and str(b[4]).strip()]

            # Detect true two-column layout: multiple narrow blocks strictly on left AND right halves
            left_blocks = [
                b for b in text_blocks if b[2] <= page_mid_x + 25 and b[0] < page_mid_x - 20
            ]
            right_blocks = [b for b in text_blocks if b[0] >= page_mid_x - 15]

            if len(left_blocks) >= 3 and len(right_blocks) >= 3:
                left_blocks.sort(key=lambda b: (round(b[1], 1), round(b[0], 1)))
                right_blocks.sort(key=lambda b: (round(b[1], 1), round(b[0], 1)))
                ordered_blocks = left_blocks + right_blocks
            else:
                text_blocks.sort(key=lambda b: (round(b[1], 1), round(b[0], 1)))
                ordered_blocks = text_blocks

            page_lines: List[str] = []
            for b in ordered_blocks:
                for ln in str(b[4]).splitlines():
                    if ln.strip():
                        page_lines.append(ln.strip())
            all_pages.append("\n".join(page_lines))
    finally:
        doc.close()

    return sanitize_text("\n".join(all_pages))


def extract_text_from_file(file_path: Path) -> str:
    suffix = file_path.suffix.lower()
    if suffix == ".pdf":
        return _extract_pdf_text_column_aware(file_path)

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
                    parts.append(" | ".join(dict.fromkeys(row_vals)))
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


def _match_skills_in_block(block: str, known_normalized_skills: Dict[str, str]) -> List[str]:
    if not block.strip():
        return []
    lowered_text = f" {block.lower()} "
    seen_norms = set()
    matched: List[str] = []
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
            matched.append(display_name)
    return sorted(list(set(matched)))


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

    tech_section_text, soft_section_text = extract_dedicated_skill_sections(clean_body)
    has_dedicated_sections = bool(tech_section_text.strip() or soft_section_text.strip())

    if has_dedicated_sections:
        # Strict mode: match ONLY inside dedicated Technical & Soft Skills sections
        regex_tech_skills = _match_skills_in_block(tech_section_text, known_normalized_skills)
        regex_soft_skills = _match_skills_in_block(soft_section_text, known_normalized_skills)
    else:
        # Fallback mode: resume has no dedicated Skills heading, so scan full document
        all_matched = _match_skills_in_block(clean_body, known_normalized_skills)
        regex_tech_skills = [s for s in all_matched if not is_soft_skill(s)]
        regex_soft_skills = [s for s in all_matched if is_soft_skill(s)]

    return {
        "emails": emails[:3],
        "phones": phones[:3],
        "linkedin": linkedin_url,
        "github": github_url,
        "portfolio": portfolio_url,
        "urls": combined_urls[:12],
        "has_dedicated_skill_sections": has_dedicated_sections,
        "tech_skills_section_text": tech_section_text,
        "soft_skills_section_text": soft_section_text,
        "regex_tech_skills": regex_tech_skills,
        "regex_soft_skills": regex_soft_skills,
        "regex_matched_skills": sorted(list(set(regex_tech_skills + regex_soft_skills))),
    }