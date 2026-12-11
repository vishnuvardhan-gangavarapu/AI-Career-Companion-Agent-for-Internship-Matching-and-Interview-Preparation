import html
import io
import re
import unicodedata
from typing import Any, Dict, List, Optional

import docx
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.services.groq_client import chat_completion_json

ATS_TEMPLATES = [
    {
        "id": "jakes_latex",
        "name": "Jake's LaTeX SWE (GitHub #1)",
        "audience": "Software Engineers & CS New Grads",
        "description": "MIT/Overleaf single-column LaTeX standard with serif small-caps headers, clickable social anchors, and tight bullet density.",
        "accent_hex": "#0F172A",
    },
    {
        "id": "hackerrank_classic",
        "name": "HackerRank Classic Tech",
        "audience": "Full-Stack & Competitive Coders",
        "description": "Centered bold header, clickable LinkedIn/GitHub/Portfolio strip, crisp section rules, and inline tech stacks.",
        "accent_hex": "#1E293B",
    },
    {
        "id": "faang_new_grad",
        "name": "FAANG New-Grad Single-Column",
        "audience": "Product Engineering & Internships",
        "description": "Education-and-Projects forward single-column layout optimized for Workday, Greenhouse & Lever parsers.",
        "accent_hex": "#1D4ED8",
    },
    {
        "id": "modern_sidebar",
        "name": "Modern Two-Column Executive",
        "audience": "Frontend, UI/UX & Product Builders",
        "description": "Clean tinted left rail for Contact, Clickable Links, Skills & Certifications paired with a wide Experience/Projects column.",
        "accent_hex": "#1D4ED8",
    },
    {
        "id": "data_ai_engineer",
        "name": "AI / ML & Data Scientist ATS",
        "audience": "AI, Machine Learning & Data Analytics",
        "description": "Highlights technical stack, research/capstone projects, model metrics, and certifications cleanly.",
        "accent_hex": "#0369A1",
    },
    {
        "id": "fresher_no_exp",
        "name": "Fresher / Student (No-Experience)",
        "audience": "1st–4th Year Students & Campus Placements",
        "description": "Elevates academic CGPA, technical projects, hackathons, and coursework when formal work experience is minimal.",
        "accent_hex": "#0284C7",
    },
    {
        "id": "executive_pro",
        "name": "Executive Navy Header",
        "audience": "Post-Graduates, Leads & Experienced",
        "description": "Bold dark-navy institutional header banner with structured summary callout and formal section dividers.",
        "accent_hex": "#0F172A",
    },
    {
        "id": "minimalist_nordic",
        "name": "Minimalist Nordic Plain-ATS",
        "audience": "All Corporate & Operations Roles",
        "description": "Ultra-clean whitespace hierarchy with subtle slate dividers and 100% linear plain-text parser compatibility.",
        "accent_hex": "#334155",
    },
]

# Safe WinAnsi characters allowed beyond ASCII (em-dash, en-dash, bullet, smart quotes, ellipsis)
_ALLOWED_EXTENDED = {
    "\u2013",  # – en dash
    "\u2014",  # — em dash
    "\u2022",  # • bullet
    "\u2018",  # ‘ left single quote
    "\u2019",  # ’ right single quote
    "\u201c",  # “ left double quote
    "\u201d",  # ” right double quote
    "\u2026",  # … ellipsis
}


def _clean_text(val: Any) -> str:
    """Ensure every character is safely renderable by ReportLab PDF fonts (no ■ boxes)."""
    if val is None:
        return ""
    s = str(val)
    # Remove invisible zero-width and soft-hyphen characters
    s = re.sub(r"[\u00ad\u200b-\u200f\u202a-\u202e\ufeff]", "", s)

    out: list[str] = []
    for ch in s:
        code = ord(ch)
        if ch in ("\n", "\r", "\t") or 32 <= code <= 126:
            out.append(ch)
        elif ch in _ALLOWED_EXTENDED:
            out.append(ch)
        elif unicodedata.category(ch) == "Pd" or code in (0x2212, 0x2043, 0xFE63, 0xFF0D):
            # Any Unicode Dash Punctuation (\u2010-\u2015, etc.) or minus sign -> ASCII hyphen
            out.append("-")
        elif 160 <= code <= 255:
            # Standard Latin-1 characters (accented letters, degree, etc.) supported by WinAnsi
            out.append(ch)
        else:
            # Any unsupported symbol/control char (like \u0082-\u009f or PUA glyph) -> ASCII hyphen
            out.append("-")

    return "".join(out).strip()


def _esc(val: Any) -> str:
    cleaned = _clean_text(val)
    if not cleaned:
        return ""
    return html.escape(cleaned)


def _normalize_url(url: str) -> str:
    clean = _clean_text(url)
    if not clean:
        return ""
    if clean.startswith("http://") or clean.startswith("https://") or clean.startswith("mailto:"):
        return clean
    return f"https://{clean}"


def _pdf_link(url: str, label: str, hex_color: str = "#1D4ED8") -> str:
    href = _normalize_url(url)
    if not href:
        return ""
    return f'<link href="{_esc(href)}" color="{hex_color}"><u>{_esc(label)}</u></link>'


def _add_docx_hyperlink(paragraph, url: str, text: str, color_hex: str = "1D4ED8"):
    href = _normalize_url(url)
    if not href:
        return
    part = paragraph.part
    r_id = part.relate_to(
        href,
        docx.opc.constants.RELATIONSHIP_TYPE.HYPERLINK,
        is_external=True,
    )
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), r_id)

    new_run = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")

    c = OxmlElement("w:color")
    c.set(qn("w:val"), color_hex)
    rPr.append(c)

    u = OxmlElement("w:u")
    u.set(qn("w:val"), "single")
    rPr.append(u)

    new_run.append(rPr)
    t = OxmlElement("w:t")
    t.text = _clean_text(text)
    new_run.append(t)
    hyperlink.append(new_run)
    paragraph._p.append(hyperlink)


def _format_cert_pdf(cert: Dict[str, Any], include_issuer: bool = True) -> str:
    name = _esc(cert.get("name"))
    issuer = _esc(cert.get("issuer")) if include_issuer else ""
    year = _esc(cert.get("year"))
    link = _pdf_link(cert.get("link"), "Credential") if cert.get("link") else ""

    main_parts = [p for p in [name, issuer] if p]
    line = " — ".join(main_parts)
    if year:
        line = f"{line} ({year})" if line else f"({year})"
    if link:
        line = f"{line} ({link})" if line else f"({link})"
    return f"• {line}" if line else ""


def _format_custom_item_pdf(item: Any) -> str:
    if isinstance(item, dict):
        title = _esc(item.get("title") or item.get("name") or "")
        sub = _esc(item.get("subtitle") or item.get("organization") or "")
        yr = _esc(item.get("year") or item.get("duration") or "")
        desc = _esc(item.get("description") or "")
        link = _pdf_link(item.get("link"), "Link") if item.get("link") else ""

        head_parts = [p for p in [f"<b>{title}</b>" if title else "", sub] if p]
        head = " — ".join(head_parts)
        if yr:
            head = f"{head} ({yr})" if head else f"({yr})"
        if link:
            head = f"{head} ({link})" if head else f"({link})"

        return f"{head}: {desc}" if head and desc else (head or desc)
    return _esc(item)


def evaluate_resume_ats(
    resume_text: str,
    target_role: Optional[str] = None,
    job_description: Optional[str] = None,
) -> Dict[str, Any]:
    role_ctx = target_role.strip() if target_role else "General Internship / Entry-Level Role"
    jd_ctx = (
        job_description.strip()[:6000]
        if job_description
        else "Not provided — evaluate general ATS readiness, formatting clarity, action verbs, and measurable impact."
    )

    system_prompt = (
        "You are an enterprise Applicant Tracking System (ATS) evaluator and career coach. "
        "Analyze the candidate resume against the target role and optional job description. "
        "Return ONLY valid JSON with these exact keys:\n"
        "{\n"
        '  "score": 0 to 100 number,\n'
        '  "strengths": ["3 to 6 specific strong points"],\n'
        '  "weaknesses": ["3 to 6 specific weak areas or formatting/impact gaps"],\n'
        '  "missing_keywords": ["important role/JD keywords missing from resume"],\n'
        '  "suggestions": [\n'
        '    {"category": "Keywords | Impact | Formatting | Projects | Summary", "suggestion": "concrete actionable fix"}\n'
        "  ],\n"
        '  "structured_resume": {\n'
        '    "full_name": "",\n'
        '    "email": "",\n'
        '    "phone": "",\n'
        '    "location": "",\n'
        '    "linkedin": "",\n'
        '    "github": "",\n'
        '    "portfolio": "",\n'
        '    "headline": "",\n'
        '    "summary": "",\n'
        '    "skills": [""],\n'
        '    "soft_skills": [""],\n'
        '    "education": [{"degree": "", "institution": "", "year": "", "score": ""}],\n'
        '    "experience": [{"role": "", "company": "", "duration": "", "description": "", "highlights": [""]}],\n'
        '    "projects": [{"name": "", "link": "", "tech_stack": [""], "description": ""}],\n'
        '    "certifications": [{"name": "", "issuer": "", "year": "", "link": ""}]\n'
        "  }\n"
        "}"
    )
    user_prompt = (
        f"Target Role: {role_ctx}\n"
        f"Job Description:\n{jd_ctx}\n\n"
        f"Candidate Resume Text:\n{resume_text[:14000]}"
    )

    result = chat_completion_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        use_reasoning_model=True,
        temperature=0.15,
    )

    raw_score = float(result.get("score", 65))
    clamped_score = round(max(0.0, min(100.0, raw_score)), 2)

    return {
        "score": clamped_score,
        "strengths": result.get("strengths") or [],
        "weaknesses": result.get("weaknesses") or [],
        "missing_keywords": result.get("missing_keywords") or [],
        "suggestions": result.get("suggestions") or [],
        "structured_resume": result.get("structured_resume") or {},
    }


def render_resume_pdf_bytes(content: Dict[str, Any], template_id: str = "jakes_latex") -> bytes:
    """Renders clean, recruiter-ready ATS PDFs with clickable short hyperlink labels and Technical + Soft Skills."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=36,
        rightMargin=36,
        topMargin=32,
        bottomMargin=32,
    )
    styles = getSampleStyleSheet()

    is_latex = template_id in ("jakes_latex", "data_ai_engineer")
    is_centered = template_id in ("jakes_latex", "hackerrank_classic", "faang_new_grad")
    is_navy_banner = template_id == "executive_pro"
    is_edu_first = template_id in ("faang_new_grad", "fresher_no_exp")
    is_two_col = template_id == "modern_sidebar"

    accent_map = {
        "jakes_latex": colors.HexColor("#0F172A"),
        "hackerrank_classic": colors.HexColor("#1E293B"),
        "faang_new_grad": colors.HexColor("#1D4ED8"),
        "modern_sidebar": colors.HexColor("#1D4ED8"),
        "data_ai_engineer": colors.HexColor("#0369A1"),
        "fresher_no_exp": colors.HexColor("#0284C7"),
        "executive_pro": colors.HexColor("#0F172A"),
        "minimalist_nordic": colors.HexColor("#334155"),
    }
    accent = accent_map.get(template_id, colors.HexColor("#0F172A"))
    base_font = "Times-Roman" if is_latex else "Helvetica"
    bold_font = "Times-Bold" if is_latex else "Helvetica-Bold"
    link_hex = "#38BDF8" if is_navy_banner else "#1D4ED8"

    name_style = ParagraphStyle(
        "NameStyle",
        parent=styles["Heading1"],
        fontName=bold_font,
        fontSize=19 if is_centered else 17.5,
        leading=22,
        alignment=1 if is_centered else 0,
        textColor=colors.white if is_navy_banner else accent,
        spaceAfter=2,
    )
    sub_style = ParagraphStyle(
        "SubStyle",
        parent=styles["Normal"],
        fontName=base_font,
        fontSize=9.2,
        leading=13,
        alignment=1 if is_centered else 0,
        textColor=colors.HexColor("#E2E8F0") if is_navy_banner else colors.HexColor("#334155"),
        spaceAfter=6,
    )
    sec_style = ParagraphStyle(
        "SecStyle",
        parent=styles["Heading2"],
        fontName=bold_font,
        fontSize=10.5,
        leading=13.5,
        textColor=accent,
        spaceBefore=7,
        spaceAfter=2,
    )
    body_style = ParagraphStyle(
        "BodyStyle",
        parent=styles["Normal"],
        fontName=base_font,
        fontSize=9.5,
        leading=13.2,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=3.5,
    )

    story = []
    full_name = _esc(content.get("full_name") or "Candidate Name")

    primary_contact = [
        _esc(p)
        for p in [
            content.get("headline"),
            content.get("email"),
            content.get("phone"),
            content.get("location"),
        ]
        if _clean_text(p)
    ]
    social_links = [
        p
        for p in [
            _pdf_link(content.get("linkedin"), "LinkedIn", link_hex) if content.get("linkedin") else "",
            _pdf_link(content.get("github"), "GitHub", link_hex) if content.get("github") else "",
            _pdf_link(content.get("portfolio"), "Portfolio", link_hex) if content.get("portfolio") else "",
        ]
        if p
    ]

    if is_navy_banner:
        banner_content = [Paragraph(full_name, name_style)]
        if primary_contact:
            banner_content.append(Paragraph("  |  ".join(primary_contact), sub_style))
        if social_links:
            banner_content.append(Paragraph("  •  ".join(social_links), sub_style))
        tbl = Table([[banner_content]], colWidths=[523])
        tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#0F172A")),
                    ("TOPPADDING", (0, 0), (-1, -1), 14),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 12),
                    ("LEFTPADDING", (0, 0), (-1, -1), 16),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 16),
                ]
            )
        )
        story.append(tbl)
        story.append(Spacer(1, 8))
    else:
        story.append(Paragraph(full_name, name_style))
        if primary_contact:
            story.append(Paragraph("  |  ".join(primary_contact), sub_style))
        if social_links:
            story.append(Paragraph("  •  ".join(social_links), sub_style))
        story.append(HRFlowable(width="100%", thickness=1.1 if is_latex else 0.85, color=accent))
        story.append(Spacer(1, 5))

    def append_section_heading(title_text: str):
        story.append(Paragraph(_esc(title_text).upper(), sec_style))
        if template_id in ("jakes_latex", "hackerrank_classic", "faang_new_grad", "data_ai_engineer"):
            story.append(HRFlowable(width="100%", thickness=0.6, color=colors.HexColor("#94A3B8")))
            story.append(Spacer(1, 2))

    def append_summary():
        if _clean_text(content.get("summary")):
            append_section_heading("Professional Summary")
            story.append(Paragraph(_esc(content["summary"]), body_style))

    def append_skills():
        skills = [s for s in (content.get("skills") or []) if _clean_text(s)]
        soft_skills = [s for s in (content.get("soft_skills") or []) if _clean_text(s)]
        if skills or soft_skills:
            append_section_heading("Skills & Core Competencies")
            if skills:
                story.append(
                    Paragraph(
                        f"<b>Technical Skills:</b> {', '.join(_esc(s) for s in skills)}",
                        body_style,
                    )
                )
            if soft_skills:
                story.append(
                    Paragraph(
                        f"<b>Soft Skills:</b> {', '.join(_esc(s) for s in soft_skills)}",
                        body_style,
                    )
                )

    def append_education():
        education = content.get("education") or []
        if education:
            append_section_heading("Education")
            for edu in education:
                deg = _esc(edu.get("degree"))
                inst = _esc(edu.get("institution"))
                yr = _esc(edu.get("year"))
                score = _esc(edu.get("score"))
                head = " — ".join([p for p in [f"<b>{deg}</b>" if deg else "", inst] if p])
                tail = " ".join([p for p in [f"({yr})" if yr else "", score] if p])
                line = f"{head} {tail}".strip()
                if line:
                    story.append(Paragraph(line, body_style))

    def append_experience():
        experiences = content.get("experience") or []
        if experiences:
            append_section_heading("Experience")
            for exp in experiences:
                role = _esc(exp.get("role"))
                comp = _esc(exp.get("company"))
                dur = _esc(exp.get("duration"))
                head = " — ".join([p for p in [f"<b>{role}</b>" if role else "", comp] if p])
                if dur:
                    head = f"{head} ({dur})" if head else f"({dur})"
                if head:
                    story.append(Paragraph(head, body_style))
                if _clean_text(exp.get("description")):
                    story.append(Paragraph(f"• {_esc(exp['description'])}", body_style))
                for hl in exp.get("highlights") or []:
                    if _clean_text(hl):
                        story.append(Paragraph(f"• {_esc(hl)}", body_style))

    def append_projects():
        projects = content.get("projects") or []
        if projects:
            append_section_heading("Projects")
            for proj in projects:
                tech = ", ".join(_esc(t) for t in (proj.get("tech_stack") or []) if _clean_text(t))
                link_anchor = (
                    f" ({_pdf_link(proj['link'], 'Live Link')})" if _clean_text(proj.get("link")) else ""
                )
                proj_name = _esc(proj.get("name"))
                title_line = (
                    f"<b>{proj_name}</b>{link_anchor}"
                    + (f"  |  <i>{tech}</i>" if tech else "")
                )
                if title_line.strip():
                    story.append(Paragraph(title_line, body_style))
                if _clean_text(proj.get("description")):
                    story.append(Paragraph(f"• {_esc(proj['description'])}", body_style))

    def append_certs():
        certs = content.get("certifications") or []
        if certs:
            append_section_heading("Certifications")
            for c in certs:
                formatted = _format_cert_pdf(c, include_issuer=True)
                if formatted:
                    story.append(Paragraph(formatted, body_style))

    def append_custom():
        for custom in content.get("custom_sections") or []:
            title = custom.get("title") or custom.get("section_title")
            items = custom.get("items") or []
            if _clean_text(title):
                append_section_heading(title)
                for item in items:
                    formatted_item = _format_custom_item_pdf(item)
                    if formatted_item:
                        story.append(Paragraph(f"• {formatted_item}", body_style))

    if is_two_col:
        left_flow = []
        right_flow = []

        if content.get("skills"):
            left_flow.append(Paragraph("TECHNICAL SKILLS", sec_style))
            left_flow.append(Paragraph("<br/>".join(f"• {_esc(s)}" for s in content["skills"] if _clean_text(s)), body_style))
        if content.get("soft_skills"):
            left_flow.append(Paragraph("SOFT SKILLS", sec_style))
            left_flow.append(Paragraph("<br/>".join(f"• {_esc(s)}" for s in content["soft_skills"] if _clean_text(s)), body_style))
        if content.get("education"):
            left_flow.append(Paragraph("EDUCATION", sec_style))
            for edu in content["education"]:
                parts = [
                    p
                    for p in [
                        f"<b>{_esc(edu.get('degree'))}</b>" if _clean_text(edu.get("degree")) else "",
                        _esc(edu.get("institution")),
                        " ".join([x for x in [f"({_esc(edu.get('year'))})" if _clean_text(edu.get("year")) else "", _esc(edu.get("score"))] if x]),
                    ]
                    if p
                ]
                if parts:
                    left_flow.append(Paragraph("<br/>".join(parts), body_style))
        if content.get("certifications"):
            left_flow.append(Paragraph("CERTIFICATIONS", sec_style))
            for c in content["certifications"]:
                formatted = _format_cert_pdf(c, include_issuer=False)
                if formatted:
                    left_flow.append(Paragraph(formatted, body_style))

        if _clean_text(content.get("summary")):
            right_flow.append(Paragraph("PROFESSIONAL SUMMARY", sec_style))
            right_flow.append(Paragraph(_esc(content["summary"]), body_style))
        if content.get("experience"):
            right_flow.append(Paragraph("EXPERIENCE", sec_style))
            for exp in content["experience"]:
                role = _esc(exp.get("role"))
                comp = _esc(exp.get("company"))
                dur = _esc(exp.get("duration"))
                head = " — ".join([p for p in [f"<b>{role}</b>" if role else "", comp] if p])
                if dur:
                    head = f"{head} ({dur})" if head else f"({dur})"
                if head:
                    right_flow.append(Paragraph(head, body_style))
                if _clean_text(exp.get("description")):
                    right_flow.append(Paragraph(f"• {_esc(exp['description'])}", body_style))
        if content.get("projects"):
            right_flow.append(Paragraph("PROJECTS", sec_style))
            for proj in content["projects"]:
                tech = ", ".join(_esc(t) for t in (proj.get("tech_stack") or []) if _clean_text(t))
                link_anchor = f" ({_pdf_link(proj['link'], 'Live Link')})" if _clean_text(proj.get("link")) else ""
                proj_name = _esc(proj.get("name"))
                tech_part = f" [{tech}]" if tech else ""
                right_flow.append(Paragraph(f"<b>{proj_name}</b>{link_anchor}{tech_part}", body_style))
                if _clean_text(proj.get("description")):
                    right_flow.append(Paragraph(f"• {_esc(proj['description'])}", body_style))
        for custom in content.get("custom_sections") or []:
            title = custom.get("title") or custom.get("section_title")
            if _clean_text(title):
                right_flow.append(Paragraph(_esc(title).upper(), sec_style))
                for item in custom.get("items") or []:
                    formatted_item = _format_custom_item_pdf(item)
                    if formatted_item:
                        right_flow.append(Paragraph(f"• {formatted_item}", body_style))

        grid = Table([[left_flow, right_flow]], colWidths=[175, 348])
        grid.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("BACKGROUND", (0, 0), (0, 0), colors.HexColor("#F8FAFC")),
                    ("LEFTPADDING", (0, 0), (0, 0), 10),
                    ("RIGHTPADDING", (0, 0), (0, 0), 10),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("LEFTPADDING", (1, 0), (1, 0), 14),
                ]
            )
        )
        story.append(grid)
    elif is_edu_first:
        append_summary()
        append_education()
        append_skills()
        append_projects()
        append_experience()
        append_certs()
        append_custom()
    else:
        append_summary()
        append_skills()
        append_experience()
        append_projects()
        append_education()
        append_certs()
        append_custom()

    doc.build(story)
    return buf.getvalue()


def render_resume_docx_bytes(content: Dict[str, Any]) -> bytes:
    document = docx.Document()
    h = document.add_heading(_clean_text(content.get("full_name") or "Candidate Name"), level=0)
    h.runs[0].font.color.rgb = RGBColor(15, 23, 42)

    contact_parts = [
        _clean_text(p)
        for p in [
            content.get("headline"),
            content.get("email"),
            content.get("phone"),
            content.get("location"),
        ]
        if _clean_text(p)
    ]
    p_contact = document.add_paragraph(" | ".join(contact_parts))
    social_items = [
        ("LinkedIn", content.get("linkedin")),
        ("GitHub", content.get("github")),
        ("Portfolio", content.get("portfolio")),
    ]
    active_socials = [(lbl, url) for lbl, url in social_items if _clean_text(url)]
    if active_socials:
        if contact_parts:
            p_contact.add_run("  |  ")
        for idx, (lbl, url) in enumerate(active_socials):
            if idx > 0:
                p_contact.add_run("  •  ")
            _add_docx_hyperlink(p_contact, url, lbl)
    p_contact.paragraph_format.space_after = Pt(8)

    if _clean_text(content.get("summary")):
        document.add_heading("Professional Summary", level=1)
        document.add_paragraph(_clean_text(content["summary"]))

    if content.get("skills"):
        clean_skills = [_clean_text(s) for s in content["skills"] if _clean_text(s)]
        if clean_skills:
            document.add_heading("Technical Skills", level=1)
            document.add_paragraph(", ".join(clean_skills))

    if content.get("soft_skills"):
        clean_soft = [_clean_text(s) for s in content["soft_skills"] if _clean_text(s)]
        if clean_soft:
            document.add_heading("Soft Skills", level=1)
            document.add_paragraph(", ".join(clean_soft))

    if content.get("experience"):
        document.add_heading("Experience", level=1)
        for exp in content["experience"]:
            role = _clean_text(exp.get("role"))
            comp = _clean_text(exp.get("company"))
            dur = _clean_text(exp.get("duration"))
            head = " — ".join([p for p in [role, comp] if p])
            if dur:
                head = f"{head} ({dur})" if head else f"({dur})"
            if head:
                p = document.add_paragraph()
                p.add_run(head).bold = True
            if _clean_text(exp.get("description")):
                document.add_paragraph(_clean_text(exp["description"]), style="List Bullet")
            for hl in exp.get("highlights") or []:
                if _clean_text(hl):
                    document.add_paragraph(_clean_text(hl), style="List Bullet")

    if content.get("projects"):
        document.add_heading("Projects", level=1)
        for proj in content["projects"]:
            tech = ", ".join(_clean_text(t) for t in (proj.get("tech_stack") or []) if _clean_text(t))
            p = document.add_paragraph()
            p.add_run(_clean_text(proj.get("name"))).bold = True
            if _clean_text(proj.get("link")):
                p.add_run(" (")
                _add_docx_hyperlink(p, proj["link"], "Live Link")
                p.add_run(")")
            if tech:
                p.add_run(f" [{tech}]")
            if _clean_text(proj.get("description")):
                document.add_paragraph(_clean_text(proj["description"]), style="List Bullet")

    if content.get("education"):
        document.add_heading("Education", level=1)
        for edu in content["education"]:
            deg = _clean_text(edu.get("degree"))
            inst = _clean_text(edu.get("institution"))
            yr = _clean_text(edu.get("year"))
            score = _clean_text(edu.get("score"))
            head = " — ".join([p for p in [deg, inst] if p])
            tail = " ".join([p for p in [f"({yr})" if yr else "", score] if p])
            line = f"{head} {tail}".strip()
            if line:
                document.add_paragraph(line)

    if content.get("certifications"):
        document.add_heading("Certifications", level=1)
        for cert in content["certifications"]:
            name = _clean_text(cert.get("name"))
            issuer = _clean_text(cert.get("issuer"))
            yr = _clean_text(cert.get("year"))
            link = _clean_text(cert.get("link"))

            main_line = " — ".join([p for p in [name, issuer] if p])
            if yr:
                main_line = f"{main_line} ({yr})" if main_line else f"({yr})"

            if main_line or link:
                p = document.add_paragraph(style="List Bullet")
                if main_line:
                    p.add_run(main_line)
                if link:
                    p.add_run(" (" if main_line else "")
                    _add_docx_hyperlink(p, link, "Credential")
                    if main_line:
                        p.add_run(")")

    for custom in content.get("custom_sections") or []:
        title = _clean_text(custom.get("title") or custom.get("section_title"))
        if title:
            document.add_heading(title, level=1)
            for item in custom.get("items") or []:
                if isinstance(item, dict):
                    t = _clean_text(item.get("title") or item.get("name"))
                    sub = _clean_text(item.get("subtitle") or item.get("organization"))
                    yr = _clean_text(item.get("year") or item.get("duration"))
                    desc = _clean_text(item.get("description"))
                    head = " — ".join([p for p in [t, sub] if p])
                    if yr:
                        head = f"{head} ({yr})" if head else f"({yr})"
                    txt = f"{head}: {desc}" if head and desc else (head or desc)
                    if txt:
                        document.add_paragraph(txt, style="List Bullet")
                else:
                    cleaned_item = _clean_text(item)
                    if cleaned_item:
                        document.add_paragraph(cleaned_item, style="List Bullet")

    out = io.BytesIO()
    document.save(out)
    return out.getvalue()