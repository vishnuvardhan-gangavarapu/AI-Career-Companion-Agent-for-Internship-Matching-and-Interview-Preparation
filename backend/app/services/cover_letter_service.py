import html
import io
import re
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional

import docx
from docx.shared import Pt, RGBColor
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

from app.services.groq_client import chat_completion_text

BOLD_SPAN_REGEX = re.compile(r"\*\*(.+?)\*\*")


def _clean_cover_letter_text(raw_text: str) -> str:
    """Strips markdown fences, hashes, and stray asterisks while keeping clean executive structure."""
    if not raw_text:
        return ""
    text = raw_text.replace("\r\n", "\n").strip()
    # Remove markdown code fences if present
    text = re.sub(r"^```[a-zA-Z]*\n?", "", text)
    text = re.sub(r"\n?```$", "", text)
    # Remove markdown heading markers (#)
    text = re.sub(r"^#{1,6}\s*", "", text, flags=re.MULTILINE)
    # Convert markdown bullet lists (* item or - item) into clean bullet symbol •
    text = re.sub(r"^\s*[\*\-]\s+", "• ", text, flags=re.MULTILINE)
    # Strip any remaining ** or * markers so no literal stars appear in plain text
    text = text.replace("**", "").replace("*", "")
    # Collapse 3+ blank lines into double newline
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def generate_fresh_cover_letter(
    user_info: Dict[str, Any],
    internship_info: Dict[str, Any],
    matched_skills: List[str],
    regeneration_count: int = 1,
    custom_focus: Optional[str] = None,
) -> str:
    """Generates a completely fresh, clean, properly formatted cover letter on every click."""
    variation_seed = uuid.uuid4().hex[:8]
    today_str = datetime.now().strftime("%B %d, %Y")

    focus_instruction = (
        f"Candidate's special note to emphasize: {custom_focus.strip()}"
        if custom_focus and custom_focus.strip()
        else "Highlight the candidate's strongest matching technical skills and hands-on projects."
    )

    links_line = " | ".join(
        [
            lnk
            for lnk in [
                user_info.get("linkedin_url"),
                user_info.get("github_url"),
                user_info.get("portfolio_url"),
            ]
            if lnk
        ]
    )

    system_prompt = (
        "You are an executive career strategist writing a polished, recruiter-ready formal cover letter.\n"
        "Strict Formatting Rules:\n"
        "1. Do NOT use Markdown symbols anywhere—NEVER use asterisks (** or *), hashtags (#), or code fences.\n"
        "2. Use standard formal business letter layout:\n"
        "   - Candidate Contact Header at the top (Full Name, Location, Phone, Email, and Profile Links if provided)\n"
        f"   - Date: {today_str}\n"
        "   - Recipient Block (Hiring Manager / Recruitment Team, Company Name, Company Location)\n"
        "   - Subject Line: Application for <Role Title>\n"
        "   - Salutation: Dear Hiring Manager,\n"
        "   - 3 to 4 crisp, persuasive paragraphs connecting matched skills, projects, and academic strengths to the role\n"
        "   - Formal Sign-off: Sincerely, followed by Candidate Full Name\n"
        "3. If listing 2-3 key technical strengths, format each item as '• Skill Name: concise impact statement' without asterisks.\n"
        "4. Output ONLY the clean cover letter text.\n"
        f"5. Freshness directive (Attempt #{regeneration_count}, Seed {variation_seed}): Write a freshly structured opening hook and phrasing distinct from prior drafts."
    )

    user_prompt = (
        f"CANDIDATE DETAILS:\n"
        f"- Full Name: {user_info.get('full_name')}\n"
        f"- Email: {user_info.get('email')}\n"
        f"- Phone: {user_info.get('phone') or 'Available upon request'}\n"
        f"- Location: {user_info.get('location') or 'India'}\n"
        f"- Links: {links_line or 'Not provided'}\n"
        f"- Headline: {user_info.get('headline') or ''}\n"
        f"- Summary: {user_info.get('summary') or ''}\n"
        f"- Matched Skills for this Role: {', '.join(matched_skills) if matched_skills else 'Listed in profile'}\n"
        f"- All Candidate Skills: {', '.join(user_info.get('skills') or [])}\n"
        f"- Projects: {user_info.get('projects') or []}\n"
        f"- Experience: {user_info.get('experience') or []}\n"
        f"- Education: {user_info.get('education') or []}\n\n"
        f"TARGET OPPORTUNITY:\n"
        f"- Role Title: {internship_info.get('title')}\n"
        f"- Company Name: {internship_info.get('company_name')}\n"
        f"- Opportunity Type: {internship_info.get('internship_type')}\n"
        f"- Department / Category: {internship_info.get('department')} / {internship_info.get('category')}\n"
        f"- Location & Work Mode: {internship_info.get('location')} ({internship_info.get('work_mode')})\n"
        f"- Required Skills: {', '.join(internship_info.get('required_skills') or [])}\n"
        f"- Role Description: {internship_info.get('description')}\n\n"
        f"{focus_instruction}"
    )

    raw_output = chat_completion_text(
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        use_reasoning_model=True,
        temperature=0.65,
    )
    return _clean_cover_letter_text(raw_output)


def _format_pdf_line_with_bold(line: str, is_header_name: bool = False) -> str:
    escaped = html.escape(line.strip())
    if is_header_name:
        return f"<b>{escaped}</b>"
    # Bold bullet lead-ins like "• HTML & CSS: ..."
    if escaped.startswith("• ") and ":" in escaped:
        prefix, rest = escaped.split(":", 1)
        return f"<b>{prefix}:</b>{rest}"
    # Bold Subject line
    if escaped.lower().startswith("subject:"):
        return f"<b>{escaped}</b>"
    return escaped


def render_cover_letter_pdf(cover_letter_text: str, candidate_name: str, company_name: str) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=50,
        rightMargin=50,
        topMargin=46,
        bottomMargin=46,
        title=f"Cover Letter - {candidate_name} - {company_name}",
    )
    styles = getSampleStyleSheet()
    header_style = ParagraphStyle(
        "CoverHeader",
        parent=styles["Normal"],
        fontSize=12.5,
        leading=17,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=2,
    )
    body_style = ParagraphStyle(
        "CoverBody",
        parent=styles["Normal"],
        fontSize=10.5,
        leading=15.5,
        textColor=colors.HexColor("#1E293B"),
        spaceAfter=10,
    )

    clean_text = _clean_cover_letter_text(cover_letter_text)
    story = []
    blocks = clean_text.split("\n\n")

    for block_idx, block in enumerate(blocks):
        lines = [ln.strip() for ln in block.split("\n") if ln.strip()]
        if not lines:
            continue

        if block_idx == 0:
            # Candidate Contact Header block
            first_line = _format_pdf_line_with_bold(lines[0], is_header_name=True)
            story.append(Paragraph(first_line, header_style))
            if len(lines) > 1:
                rest_html = "<br/>".join(_format_pdf_line_with_bold(ln) for ln in lines[1:])
                story.append(Paragraph(rest_html, body_style))
        else:
            formatted_html = "<br/>".join(_format_pdf_line_with_bold(ln) for ln in lines)
            story.append(Paragraph(formatted_html, body_style))
        story.append(Spacer(1, 3))

    doc.build(story)
    return buf.getvalue()


def render_cover_letter_docx(cover_letter_text: str) -> bytes:
    document = docx.Document()
    clean_text = _clean_cover_letter_text(cover_letter_text)
    blocks = clean_text.split("\n\n")

    for block_idx, block in enumerate(blocks):
        lines = [ln.strip() for ln in block.split("\n") if ln.strip()]
        if not lines:
            continue

        p = document.add_paragraph()
        p.paragraph_format.space_after = Pt(8)
        p.paragraph_format.line_spacing = 1.25

        for line_idx, line in enumerate(lines):
            if line_idx > 0:
                p.add_run("\n")

            if block_idx == 0 and line_idx == 0:
                run = p.add_run(line)
                run.bold = True
                run.font.size = Pt(13)
                run.font.color.rgb = RGBColor(15, 23, 42)
            elif line.startswith("• ") and ":" in line:
                prefix, rest = line.split(":", 1)
                r_bold = p.add_run(f"{prefix}:")
                r_bold.bold = True
                r_bold.font.size = Pt(10.5)
                r_rest = p.add_run(rest)
                r_rest.font.size = Pt(10.5)
            elif line.lower().startswith("subject:"):
                run = p.add_run(line)
                run.bold = True
                run.font.size = Pt(10.5)
            else:
                run = p.add_run(line)
                run.font.size = Pt(10.5)

    out = io.BytesIO()
    document.save(out)
    return out.getvalue()