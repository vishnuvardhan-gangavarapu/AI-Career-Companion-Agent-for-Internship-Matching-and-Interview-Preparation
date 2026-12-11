import html
import io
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


def _esc(val: Any) -> str:
    if val is None:
        return ""
    return html.escape(str(val))


def _normalize_url(url: str) -> str:
    clean = str(url or "").strip()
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
    t.text = text
    new_run.append(t)
    hyperlink.append(new_run)
    paragraph._p.append(hyperlink)


def _format_custom_item_pdf(item: Any) -> str:
    if isinstance(item, dict):
        title = item.get("title") or item.get("name") or ""
        sub = item.get("subtitle") or item.get("organization") or ""
        yr = item.get("year") or item.get("duration") or ""
        desc = item.get("description") or ""
        link = item.get("link") or ""
        parts = [
            p
            for p in [
                f"<b>{_esc(title)}</b>" if title else "",
                _esc(sub),
                f"({_esc(yr)})" if yr else "",
                _pdf_link(link, "Link") if link else "",
            ]
            if p
        ]
        head = " — ".join(parts)
        return f"{head}: {_esc(desc)}" if head and desc else (head or _esc(desc))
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
        if p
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
        if content.get("summary"):
            append_section_heading("Professional Summary")
            story.append(Paragraph(_esc(content["summary"]), body_style))

    def append_skills():
        skills = content.get("skills") or []
        soft_skills = content.get("soft_skills") or []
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
                line = (
                    f"<b>{_esc(edu.get('degree'))}</b> — {_esc(edu.get('institution'))} "
                    f"({_esc(edu.get('year'))}) {_esc(edu.get('score'))}"
                )
                story.append(Paragraph(line.strip(), body_style))

    def append_experience():
        experiences = content.get("experience") or []
        if experiences:
            append_section_heading("Experience")
            for exp in experiences:
                header = (
                    f"<b>{_esc(exp.get('role'))}</b> — {_esc(exp.get('company'))} "
                    f"({_esc(exp.get('duration'))})"
                )
                story.append(Paragraph(header, body_style))
                if exp.get("description"):
                    story.append(Paragraph(f"• {_esc(exp['description'])}", body_style))
                for hl in exp.get("highlights") or []:
                    story.append(Paragraph(f"• {_esc(hl)}", body_style))

    def append_projects():
        projects = content.get("projects") or []
        if projects:
            append_section_heading("Projects")
            for proj in projects:
                tech = ", ".join(_esc(t) for t in (proj.get("tech_stack") or []))
                link_anchor = (
                    f" ({_pdf_link(proj['link'], 'Live Link')})" if proj.get("link") else ""
                )
                title_line = (
                    f"<b>{_esc(proj.get('name'))}</b>{link_anchor}"
                    + (f"  |  <i>{tech}</i>" if tech else "")
                )
                story.append(Paragraph(title_line, body_style))
                if proj.get("description"):
                    story.append(Paragraph(f"• {_esc(proj['description'])}", body_style))

    def append_certs():
        certs = content.get("certifications") or []
        if certs:
            append_section_heading("Certifications")
            for c in certs:
                c_link = f" ({_pdf_link(c['link'], 'Credential')})" if c.get("link") else ""
                story.append(
                    Paragraph(
                        f"• <b>{_esc(c.get('name'))}</b> — {_esc(c.get('issuer'))} ({_esc(c.get('year'))}){c_link}",
                        body_style,
                    )
                )

    def append_custom():
        for custom in content.get("custom_sections") or []:
            title = custom.get("title") or custom.get("section_title")
            items = custom.get("items") or []
            if title:
                append_section_heading(title)
                for item in items:
                    story.append(Paragraph(f"• {_format_custom_item_pdf(item)}", body_style))

    if is_two_col:
        left_flow = []
        right_flow = []

        if content.get("skills"):
            left_flow.append(Paragraph("TECHNICAL SKILLS", sec_style))
            left_flow.append(Paragraph("<br/>".join(f"• {_esc(s)}" for s in content["skills"]), body_style))
        if content.get("soft_skills"):
            left_flow.append(Paragraph("SOFT SKILLS", sec_style))
            left_flow.append(Paragraph("<br/>".join(f"• {_esc(s)}" for s in content["soft_skills"]), body_style))
        if content.get("education"):
            left_flow.append(Paragraph("EDUCATION", sec_style))
            for edu in content["education"]:
                left_flow.append(
                    Paragraph(
                        f"<b>{_esc(edu.get('degree'))}</b><br/>{_esc(edu.get('institution'))}<br/>{_esc(edu.get('year'))} {_esc(edu.get('score'))}",
                        body_style,
                    )
                )
        if content.get("certifications"):
            left_flow.append(Paragraph("CERTIFICATIONS", sec_style))
            for c in content["certifications"]:
                left_flow.append(Paragraph(f"• <b>{_esc(c.get('name'))}</b> ({_esc(c.get('year'))})", body_style))

        if content.get("summary"):
            right_flow.append(Paragraph("PROFESSIONAL SUMMARY", sec_style))
            right_flow.append(Paragraph(_esc(content["summary"]), body_style))
        if content.get("experience"):
            right_flow.append(Paragraph("EXPERIENCE", sec_style))
            for exp in content["experience"]:
                right_flow.append(
                    Paragraph(f"<b>{_esc(exp.get('role'))}</b> — {_esc(exp.get('company'))} ({_esc(exp.get('duration'))})", body_style)
                )
                if exp.get("description"):
                    right_flow.append(Paragraph(f"• {_esc(exp['description'])}", body_style))
        if content.get("projects"):
            right_flow.append(Paragraph("PROJECTS", sec_style))
            for proj in content["projects"]:
                tech = ", ".join(_esc(t) for t in (proj.get("tech_stack") or []))
                link_anchor = f" ({_pdf_link(proj['link'], 'Live Link')})" if proj.get("link") else ""
                right_flow.append(Paragraph(f"<b>{_esc(proj.get('name'))}</b>{link_anchor} [{tech}]", body_style))
                if proj.get("description"):
                    right_flow.append(Paragraph(f"• {_esc(proj['description'])}", body_style))
        for custom in content.get("custom_sections") or []:
            title = custom.get("title") or custom.get("section_title")
            if title:
                right_flow.append(Paragraph(_esc(title).upper(), sec_style))
                for item in custom.get("items") or []:
                    right_flow.append(Paragraph(f"• {_format_custom_item_pdf(item)}", body_style))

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
    h = document.add_heading(content.get("full_name") or "Candidate Name", level=0)
    h.runs[0].font.color.rgb = RGBColor(15, 23, 42)

    contact_parts = [
        str(p)
        for p in [
            content.get("headline"),
            content.get("email"),
            content.get("phone"),
            content.get("location"),
        ]
        if p
    ]
    p_contact = document.add_paragraph(" | ".join(contact_parts))
    social_items = [
        ("LinkedIn", content.get("linkedin")),
        ("GitHub", content.get("github")),
        ("Portfolio", content.get("portfolio")),
    ]
    active_socials = [(lbl, url) for lbl, url in social_items if url]
    if active_socials:
        if contact_parts:
            p_contact.add_run("  |  ")
        for idx, (lbl, url) in enumerate(active_socials):
            if idx > 0:
                p_contact.add_run("  •  ")
            _add_docx_hyperlink(p_contact, url, lbl)
    p_contact.paragraph_format.space_after = Pt(8)

    if content.get("summary"):
        document.add_heading("Professional Summary", level=1)
        document.add_paragraph(str(content["summary"]))

    if content.get("skills"):
        document.add_heading("Technical Skills", level=1)
        document.add_paragraph(", ".join(str(s) for s in content["skills"]))

    if content.get("soft_skills"):
        document.add_heading("Soft Skills", level=1)
        document.add_paragraph(", ".join(str(s) for s in content["soft_skills"]))

    if content.get("experience"):
        document.add_heading("Experience", level=1)
        for exp in content["experience"]:
            p = document.add_paragraph()
            p.add_run(
                f"{exp.get('role', '')} — {exp.get('company', '')} ({exp.get('duration', '')})"
            ).bold = True
            if exp.get("description"):
                document.add_paragraph(str(exp["description"]), style="List Bullet")
            for hl in exp.get("highlights") or []:
                document.add_paragraph(str(hl), style="List Bullet")

    if content.get("projects"):
        document.add_heading("Projects", level=1)
        for proj in content["projects"]:
            tech = ", ".join(proj.get("tech_stack") or [])
            p = document.add_paragraph()
            p.add_run(f"{proj.get('name', '')}").bold = True
            if proj.get("link"):
                p.add_run(" (")
                _add_docx_hyperlink(p, proj["link"], "Live Link")
                p.add_run(")")
            if tech:
                p.add_run(f" [{tech}]")
            if proj.get("description"):
                document.add_paragraph(str(proj["description"]), style="List Bullet")

    if content.get("education"):
        document.add_heading("Education", level=1)
        for edu in content["education"]:
            document.add_paragraph(
                f"{edu.get('degree', '')} — {edu.get('institution', '')} ({edu.get('year', '')}) {edu.get('score', '')}".strip()
            )

    if content.get("certifications"):
        document.add_heading("Certifications", level=1)
        for cert in content["certifications"]:
            p = document.add_paragraph(style="List Bullet")
            p.add_run(f"{cert.get('name', '')} — {cert.get('issuer', '')} ({cert.get('year', '')})".strip())
            if cert.get("link"):
                p.add_run(" (")
                _add_docx_hyperlink(p, cert["link"], "Credential")
                p.add_run(")")

    for custom in content.get("custom_sections") or []:
        title = custom.get("title") or custom.get("section_title")
        if title:
            document.add_heading(str(title), level=1)
            for item in custom.get("items") or []:
                if isinstance(item, dict):
                    txt = f"{item.get('title', '')} — {item.get('subtitle', '')} ({item.get('year', '')}): {item.get('description', '')}".strip()
                    document.add_paragraph(txt, style="List Bullet")
                else:
                    document.add_paragraph(str(item), style="List Bullet")

    out = io.BytesIO()
    document.save(out)
    return out.getvalue()