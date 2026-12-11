# InternMatch AI

> **Enterprise-grade, AI-powered internship & graduate job discovery, live 5-step resume intelligence, ATS audit & 8-template resume builder, skill-gap upskilling & verification exams, cover-letter studio, and multi-modal interview preparation platform.**

InternMatch AI is a comprehensive full-stack career acceleration platform designed to guide students, freshers, and early-career software engineers through every stage of their career journey:

**Resume Upload & 5-Step AI Extraction → ATS Compatibility Audit & 8-Template Resume Builder → Personalized Role Matching → Skill-Gap Upskilling & Verification Exams → Ephemeral AI Cover Letter Studio & Applications → Mock/Voice Interviews & Document-Grounded Study Chat**

The platform combines a **React 19 + Tailwind CSS + Framer Motion** frontend styled with an **Ultra-Frosted Real Liquid Glass** design system and a **FastAPI + SQLAlchemy 2 + PostgreSQL + Groq LLM** backend.

------------------------------------------------------------------------

## 📑 Table of Contents

1.  [Highlights & Core Capabilities](#-highlights--core-capabilities)
2.  [Technology Stack](#-technology-stack)
3.  [Workspace Modes & Access Control](#-workspace-modes--access-control)
4.  [Core Modules (All 11 Workspace Routes)](#-core-modules-all-11-workspace-routes)
5.  [Complete Project Structure](#-complete-project-structure)
6.  [Application & Data Flow Architecture](#-application--data-flow-architecture)
7.  [AI & Deterministic Processing Pipelines](#-ai--deterministic-processing-pipelines)
8.  [PostgreSQL Database Schema (21 Core Tables)](#-postgresql-database-schema-21-core-tables)
9.  [Complete REST API Reference](#-complete-rest-api-reference)
10. [Prerequisites & Installation](#-prerequisites--installation)
11. [Environment Variables & Security](#-environment-variables--security)
12. [Frontend & Backend Commands](#-frontend--backend-commands)
13. [Troubleshooting Guide](#-troubleshooting-guide)
14. [Future Roadmap](#-future-roadmap)
15. [License (MIT)](#-license)

------------------------------------------------------------------------

## ✨ Highlights & Core Capabilities

-   🔐 **Authentication & Lifecycle Security:** User registration, JWT login, forgot-password recovery, in-app password updates, and reversible account deactivation/reactivation (`ProtectedRoute` and `ActiveAccountRoute` guards).
-   📄 **Live 5-Step AI Resume Extraction Pipeline:** Drag-and-drop `PDF`, `DOCX`, or `TXT` upload with real-time background step polling (`File Validation & Text Extraction → Regex Contact, Links & Photo Scan → AI Resume Structuring & Skill Extraction → Profile & Skill Database Sync → Unlocking Main Workspace & Matches`).
-   🧠 **Dual-Identity Architecture & Technical/Soft Skills Separation:** Keeps your registered login account (`users`) strictly separate from your resume-synced **Main Career Profile** (`user_profiles.profile_overrides`), extracting clickable hyperlinks (`LinkedIn`, `GitHub`, `Portfolio`), embedded portrait headshots, structured multi-entry sections (`Education`, `Experience`, `Projects`, `Certifications`, `Achievements`, `Custom Sections`), and separating **Technical & Core Skills** from **Soft Skills & Interpersonal Strengths**.
-   🛠️ **ATS Compatibility Engine & 8-Template Resume Builder (`/ats-builder`):**
    -   **ATS Score Checker:** Evaluates new uploads, existing workspace resumes, or built drafts against optional target roles and job descriptions, generating an animated SVG score ring, strengths, weaknesses, 1-click injectable missing keywords, and categorized optimization suggestions.
    -   **Resume Builder Studio:** Sync from Profile or build from scratch across **8 free ATS-friendly templates** (*Jake's LaTeX SWE*, *HackerRank Classic Tech*, *FAANG New-Grad Single-Column*, *Modern Two-Column Executive*, *AI / ML & Data Scientist ATS*, *Fresher / Student No-Experience*, *Executive Navy Header*, and *Minimalist Nordic Plain-ATS*), with live paper preview, full-screen preview modal, saved drafts CRUD (load, save new copy, delete with Liquid Glass warning modal), `PDF` & `DOCX` downloads, and 1-click export to the **Resumes** page.
-   🎯 **AI Skill-Matched Opportunities (`/opportunities`):** Browse 1,500+ verified internships, graduate jobs, and post-graduate roles with domain, work-mode (`Remote`, `Hybrid`, `On-site`), stipend (`Paid`, `Unpaid`), education level, and **Matched Only** filters, company logos, matched/missed skill pills, bookmarking, and full role details.
-   ✉️ **Ephemeral AI Cover Letter Studio:** Generate, regenerate, compare multiple drafts in memory, edit inline, export as `PDF` or `DOCX`, and apply with 1 click (drafts are never persisted to the database unless submitted with an application).
-   💾 **Saved Roles & Applications Tracker (`/saved`, `/applications`):** Bookmark roles and track application statuses (`pending`, `accepted`, `rejected`, `withdrawn`) with submitted cover letter viewing, downloading, and withdrawal support.
-   📊 **Skill Gap & Guided Learning Roadmap (`/skill-gap`):** Benchmark readiness against live market demand for your target role (or any custom role query), complete step-by-step free learning checklists, and sync verified skills straight to your profile.
-   🎓 **Preparation Agent (`/prep-agent`):** Launch unique, non-repeating AI sessions across **Mock Interview (`mock`)**, **Voice Interview (`voice` with Web Speech API mic dictation & question audio read-aloud)**, **Guided Practice (`practice`)**, and **Skill Verification Exams (`skill_exam` — score ≥ 70% to auto-verify and unlock a skill badge on your profile)**.
-   📚 **Gemini / ChatGPT-Style Preparation Chat (`/prep-chat`):** Isolated study and interview chat workspace with collapsible history sidebar, inline chat renaming, Liquid Glass delete confirmation modal, automatic Profile grounding when no files are uploaded, and inline document (`PDF`, `DOCX`, `TXT`) & image (`PNG`, `JPG`, `WEBP`) attachments inside the prompt composer box.
-   🤖 **Floating InternMatch AI Copilot:** Persistent, glassmorphic AI assistant accessible across every page with full cross-module user data awareness, notification summaries, conversation history management, and smooth typewriter streaming.
-   🔔 **Real-Time Notifications:** Event-driven alerts for resume analysis, ATS scoring, profile updates, skill verification, applications, and completed prep sessions.

------------------------------------------------------------------------

## 🏗️ Technology Stack

### Frontend

  Technology                  Version / Role   Purpose
  --------------------------- ---------------- -------------------------------------------------------------------------
  **React**                   19.x             Component-based UI architecture and reactive workspace state
  **React Router**            7.x              Client-side routing with `ProtectedRoute` & `ActiveAccountRoute` guards
  **Vite**                    6.x / 7.x        Ultra-fast HMR development server and production asset bundler
  **Tailwind CSS**            4.x              Utility-first responsive grid, typography, and spacing foundation
  **Custom Liquid Glass CSS** Modular (`*.css`) Real multi-layered frosted glassmorphism, specular rims & blur tokens
  **Framer Motion**           12.x             Spring physics transitions, sliding pills, score rings, and modals
  **Axios**                   1.x              REST API client with JWT auth interceptor & media token URL builder
  **Web Speech API**          Browser Native   Speech-to-text microphone dictation & text-to-speech question audio

### Backend

  Technology                Purpose
  ------------------------- -------------------------------------------------------------------------------
  **Python 3.11+**          Core backend runtime environment
  **FastAPI**               High-performance async/sync REST API framework with `BackgroundTasks`
  **SQLAlchemy 2**          Declarative ORM models, session management, and relational joins
  **PostgreSQL**            Primary ACID-compliant relational database
  **Pydantic v2**           Strict request payload validation and response serialization
  **PyJWT & Passlib/bcrypt** Stateless JWT bearer authentication and salted password hashing
  **Groq API**              LLM reasoning & fast inference for resume parsing, ATS, cover letters & prep
  **PyMuPDF (`fitz`)**      PDF text extraction, clickable hyperlink URI extraction, and embedded photos
  **python-docx**           `.docx` parsing and recruiter-ready Word document generation
  **ReportLab**             Dynamic multi-layout `.pdf` resume and cover letter rendering with hyperlinks
  **Pillow (`PIL`)**        Avatar & attachment image validation, resizing, and `.webp` compression

------------------------------------------------------------------------

## 🛡️ Workspace Modes & Access Control

InternMatch AI dynamically adapts its navigation, permissions, and data visibility across three explicit account states:

1.  **Default Mode (`workspace_mode = "default"`):**
    -   Active immediately after registration before a resume is analyzed.
    -   Users can edit basic account info in **Settings**, view **Default Profile** and **Default Dashboard**, browse the **Opportunities** catalog in preview mode, and upload/analyze a resume on the **Resumes** page.
    -   Personal matching, saving, applying, Skill Gap, Prep Agent, and Prep Chat remain gated until a resume completes the 5-step analysis.
2.  **Main Mode (`workspace_mode = "main"`):**
    -   Unlocked automatically as soon as any uploaded or built resume finishes the 5-step AI analysis (`is_active = True`, `analysis_status = "analyzed"`).
    -   Unlocks all **11 workspace modules**, personalized skill-match rankings, ATS Builder profile sync, cover letter generation, applications, skill verification exams, and document-grounded study chats.
3.  **Deactivated Mode (`account_status = "deactivated"`):**
    -   Triggered when a user deactivates their account in **Settings**.
    -   All data (resumes, profile, skills, saved roles, applications, chat history) is safely preserved, while `ActiveAccountRoute` locks feature routes until the user enters their password in **Settings** and clicks **Reactivate Account**.

------------------------------------------------------------------------

## 🧩 Core Modules (All 11 Workspace Routes)

### 1. Authentication & Lifecycle Security (`/login`, `/register`, `/forgot-password`, `/settings`)

-   Full registration, login, and session bootstrap (`/api/auth/me`)
-   Forgot-password reset flow and authenticated password change
-   Account deactivation and password-verified reactivation

```text
backend/app/routers/auth.py
backend/app/core/security.py
backend/app/core/dependencies.py
frontend/src/context/AuthContext.jsx
frontend/src/pages/LoginPage.jsx
frontend/src/pages/RegisterPage.jsx
frontend/src/pages/ForgotPasswordPage.jsx
frontend/src/pages/SettingsPage.jsx
```

------------------------------------------------------------------------

### 2. Executive Dashboard (`/dashboard`)

-   Displays current workspace mode banner, profile completion percentage ring, active resume status, total applications breakdown (`pending`, `accepted`, `rejected`, `withdrawn`), saved roles count, skill readiness %, and quick-action navigation cards.

```text
backend/app/routers/dashboard.py
frontend/src/pages/DashboardPage.jsx
frontend/src/styles/DashboardPage.css
```

------------------------------------------------------------------------

### 3. Resumes & Live 5-Step AI Analyzer (`/resumes`)

-   Drag-and-drop upload for `PDF`, `DOCX`, and `TXT` files (up to 10 MB) with automatic version numbering (`v1`, `v2`, ...).
-   **Live 5-Step Progress Tracker:** Polls `/api/resumes/{id}/analysis-status` every 900ms to animate each stage and display real-time extraction diagnostics.
-   **View Details Modal:** Displays neatly aligned extracted identity, target role, career summary, **Extracted Technical & Core Skills**, **Extracted Soft Skills**, and structured cards for `Education`, `Experience`, `Projects`, `Certifications`, and `Achievements`.

```text
backend/app/routers/resumes.py
backend/app/services/resume_pipeline.py
backend/app/services/regex_extractor.py
frontend/src/pages/ResumesPage.jsx
frontend/src/styles/ResumesPage.css
```

------------------------------------------------------------------------

### 4. My Career Profile (`/profile`)

-   **Separate Main Career Identity:** Edit your resume-facing full name, contact email, phone, location, `LinkedIn`, `GitHub`, and `Portfolio` URLs without modifying your registered login credentials.
-   **Avatar Sync:** Upload or remove profile photos (`.webp` optimized) synced across Profile and the top navigation bar.
-   **Technical vs. Soft Skills Manager:** Add, categorize, and delete **Technical & Core Skills** and **Soft Skills & Interpersonal Strengths** independently with canonical deduplication.
-   **Structured Section Editors:** Add, edit, and delete multi-entry sections for `Education`, `Projects` (with live demo links & tech stack chips), `Certifications`, `Experience`, and `Custom Sections`.

```text
backend/app/routers/profile.py
frontend/src/pages/ProfilePage.jsx
frontend/src/styles/ProfilePage.css
```

------------------------------------------------------------------------

### 5. ATS Compatibility Engine & 8-Template Resume Builder (`/ats-builder`)

-   **Tab 1 — Resume Builder Studio:**
    -   **Sync Profile or Build From Scratch:** Populate directly from your Main Career Profile (including Technical Skills, Soft Skills, links, and sections) or start a clean blank resume.
    -   **8 Free ATS-Friendly Templates:**
        1.  *Jake's LaTeX SWE (GitHub #1)*
        2.  *HackerRank Classic Tech*
        3.  *FAANG New-Grad Single-Column*
        4.  *Modern Two-Column Executive*
        5.  *AI / ML & Data Scientist ATS*
        6.  *Fresher / Student (No-Experience)*
        7.  *Executive Navy Header*
        8.  *Minimalist Nordic Plain-ATS*
    -   **Saved Resume Drafts Manager:** Save drafts, save copies, load any saved draft back into the editor, or delete unneeded drafts with an ultra-frosted Liquid Glass confirmation warning modal.
    -   **Export & Workspace Sync:** Download `PDF` or `DOCX` with clickable hyperlink labels (`LinkedIn ↗`, `GitHub ↗`, `Portfolio ↗`, `Live Link ↗`, `Credential ↗`), run an ATS audit on the built draft, or send directly to the **Resumes** page.
-   **Tab 2 — ATS Score Checker:**
    -   Audit any uploaded `PDF`/`DOCX`/`TXT` ephemerally or select a workspace resume, optionally target a specific role and job description, and inject missing ATS keywords into the builder with 1 click.

```text
backend/app/routers/ats_builder.py
backend/app/services/ats_builder_service.py
frontend/src/pages/AtsBuilderPage.jsx
frontend/src/styles/AtsBuilderPage.css
```

------------------------------------------------------------------------

### 6. Opportunities, Saved Roles & Applications (`/opportunities`, `/saved`, `/applications`)

-   **Internships & Graduate Roles (`/opportunities`):** Filter across `Internship`, `Graduate Job`, `Post-Graduate Role`, work mode, stipend, education level, domain, and **Matched Only**.
-   **Tailored AI Cover Letter Studio:** Inside any role's details modal, generate tailored cover letters, regenerate multiple versions, switch between drafts, edit text inline, export to `PDF`/`DOCX`, and submit your application.
-   **Saved Roles (`/saved`) & Applications (`/applications`):** Manage bookmarked roles and track submitted applications with status filters and withdrawal support.

```text
backend/app/routers/internships.py
backend/app/routers/saved.py
backend/app/routers/applications.py
backend/app/services/cover_letter_service.py
frontend/src/pages/OpportunitiesPage.jsx
frontend/src/pages/SavedPage.jsx
frontend/src/pages/ApplicationsPage.jsx
```

------------------------------------------------------------------------

### 7. Skill Gap & Guided Learning Roadmap (`/skill-gap`)

-   Computes **Role Readiness %** and **Skill Gap %** against market demand for your target role or any custom role filter.
-   Lists missing skills ranked by hiring demand with step-by-step free learning checklists (`LearningTask` & `LearningProgress`) and 1-click **Add Skill to Profile** verification.

```text
backend/app/routers/skill_gap.py
frontend/src/pages/SkillGapPage.jsx
frontend/src/styles/SkillGapPage.css
```

------------------------------------------------------------------------

### 8. Preparation Agent (`/prep-agent`)

-   Generates unique, non-repeating questions (checking your prior 40 asked questions so questions never repeat) across:
    -   **Mock Interview (`mock`)**
    -   **Voice Interview (`voice`)** — supports browser speech-to-text dictation and question read-aloud
    -   **Guided Practice (`practice`)**
    -   **Skill Verification Exam (`skill_exam`)** — scoring `>= 70%` automatically verifies the skill on your profile and removes it from your Skill Gap
-   Grades every response on keyword coverage, English clarity, and alignment with a model answer.

```text
backend/app/routers/prep_agent.py
backend/app/services/prep_service.py
frontend/src/pages/PrepAgentPage.jsx
frontend/src/styles/PrepAgentPage.css
```

------------------------------------------------------------------------

### 9. Gemini / ChatGPT-Style Preparation Chat (`/prep-chat`)

-   Isolated multi-session study and interview chat workspace with collapsible history sidebar, inline chat title renaming (`PATCH /api/prep-chat/sessions/{id}`), and a Liquid Glass delete confirmation modal.
-   **Smart Grounding:** Automatically uses your **Main Career Profile** (skills, projects, summary, target role) when no document is attached, or grounds strictly on the session's attached `PDF`, `DOCX`, `TXT`, and image (`PNG`, `JPG`, `WEBP`) files when uploaded inside the prompt composer box.

```text
backend/app/routers/prep_chat.py
backend/app/services/chat_service.py
frontend/src/pages/PrepChatPage.jsx
frontend/src/styles/PrepChatPage.css
```

------------------------------------------------------------------------

### 10. Floating InternMatch AI Copilot & Notifications

-   Persistent floating glassmorphic launcher on every workspace page with full cross-page user context, conversation memory, session history management, and real-time notification summaries.

```text
backend/app/routers/assistant.py
backend/app/routers/notifications.py
backend/app/services/notification_service.py
frontend/src/components/FloatingAiAssistant.jsx
frontend/src/components/MainLayout.jsx
```

------------------------------------------------------------------------

## 🗂️ Complete Project Structure

```text
Infosys_Internship/
│
├── backend/
│   ├── app/
│   │   ├── core/
│   │   │   ├── config.py                  # Settings loader (DATABASE_URL, JWT, GROQ_API_KEY)
│   │   │   ├── database.py                # SQLAlchemy engine, SessionLocal & Base
│   │   │   ├── dependencies.py            # get_current_user, require_active_account, require_analyzed_resume
│   │   │   └── security.py                # Password hashing (bcrypt) & JWT token creation/verification
│   │   │
│   │   ├── models/
│   │   │   └── models.py                  # Complete 21-table SQLAlchemy ORM schema
│   │   │
│   │   ├── routers/
│   │   │   ├── applications.py            # Apply, list, detail, cover letter download, withdraw
│   │   │   ├── assistant.py               # Floating AI Copilot conversations & cross-page queries
│   │   │   ├── ats_builder.py             # ATS audits, prefill, 8 templates, saved draft CRUD, PDF/DOCX
│   │   │   ├── auth.py                    # Register, login, /me session state, password reset, activation
│   │   │   ├── dashboard.py               # Workspace KPIs, readiness summary & recent activity
│   │   │   ├── internships.py             # Catalog filtering, skill-match ranking, cover letter studio
│   │   │   ├── notifications.py           # Notification list, unread count, mark-read & clear
│   │   │   ├── prep_agent.py              # Practice, mock, voice & skill exam sessions + AI grading
│   │   │   ├── prep_chat.py               # Isolated study chats, rename, delete, PDF/DOCX/image attachments
│   │   │   ├── profile.py                 # Main/Default profile, avatar upload, Technical & Soft skills, sections
│   │   │   ├── resumes.py                 # Resume upload, 5-step background pipeline, polling, view/download
│   │   │   ├── saved.py                   # Saved internships listing & bookmark toggling
│   │   │   └── skill_gap.py               # Market skill benchmarking, learning checklists & skill verification
│   │   │
│   │   ├── schemas/
│   │   │   ├── auth.py                    # Auth & account Pydantic schemas
│   │   │   ├── preparation.py             # Prep Agent, Skill Gap & Prep Chat schemas
│   │   │   ├── profile.py                 # Profile summary & structured section schemas
│   │   │   └── resume.py                  # Resume, ATS audit & Resume Builder schemas
│   │   │
│   │   ├── services/
│   │   │   ├── ats_builder_service.py     # ATS scoring engine + ReportLab PDF & python-docx builders
│   │   │   ├── chat_service.py            # Prep Chat & Floating AI Copilot prompt orchestration
│   │   │   ├── cover_letter_service.py    # Ephemeral AI cover letter generation & PDF/DOCX export
│   │   │   ├── groq_client.py             # Groq LLM JSON & text completion wrappers
│   │   │   ├── notification_service.py    # Centralized database notification helper
│   │   │   ├── prep_service.py            # Non-repeating question generator, answer grader & learning plans
│   │   │   ├── regex_extractor.py         # PyMuPDF/DOCX text, hyperlinks, photo & Technical/Soft skill scanner
│   │   │   └── resume_pipeline.py         # 5-step background resume extraction & profile sync orchestrator
│   │   │
│   │   └── main.py                        # FastAPI app initialization, CORS & router registration
│   │
│   ├── requirements.txt
│   └── .env                               # Local environment secrets (excluded from Git)
│
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   │   └── client.js                  # Axios instance, JWT interceptor & media URL builder
│   │   │
│   │   ├── components/
│   │   │   ├── ColoredIcons.jsx           # Custom multi-stop gradient SVG icons
│   │   │   ├── FloatingAiAssistant.jsx    # Persistent Liquid Glass AI Copilot popup
│   │   │   └── MainLayout.jsx             # Responsive Liquid Glass sidebar, topbar & notification bell
│   │   │
│   │   ├── context/
│   │   │   └── AuthContext.jsx            # Auth state, workspace_mode sync & RESUME_SYNC_EVENT bus
│   │   │
│   │   ├── pages/
│   │   │   ├── ApplicationsPage.jsx
│   │   │   ├── AtsBuilderPage.jsx
│   │   │   ├── DashboardPage.jsx
│   │   │   ├── ForgotPasswordPage.jsx
│   │   │   ├── LandingPage.jsx
│   │   │   ├── LoginPage.jsx
│   │   │   ├── OpportunitiesPage.jsx
│   │   │   ├── PrepAgentPage.jsx
│   │   │   ├── PrepChatPage.jsx
│   │   │   ├── ProfilePage.jsx
│   │   │   ├── RegisterPage.jsx
│   │   │   ├── ResumesPage.jsx
│   │   │   ├── SavedPage.jsx
│   │   │   ├── SettingsPage.jsx
│   │   │   └── SkillGapPage.jsx
│   │   │
│   │   ├── styles/
│   │   │   ├── ApplicationsPage.css
│   │   │   ├── AtsBuilderPage.css
│   │   │   ├── DashboardPage.css
│   │   │   ├── OpportunitiesPage.css
│   │   │   ├── PrepAgentPage.css
│   │   │   ├── PrepChatPage.css
│   │   │   ├── ProfilePage.css
│   │   │   ├── ResumesPage.css
│   │   │   ├── SavedPage.css
│   │   │   ├── SettingsPage.css
│   │   │   └── SkillGapPage.css
│   │   │
│   │   ├── App.jsx                        # Route definitions & ProtectedRoute / ActiveAccountRoute guards
│   │   ├── index.css                      # Global Liquid Glass design tokens & utility classes
│   │   └── main.jsx                       # React 19 entry point
│   │
│   ├── public/
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
│
├── LICENSE                                # MIT License
└── README.md
```

------------------------------------------------------------------------

## 🔄 Application & Data Flow Architecture

```text
                    ┌───────────────────┐
                    │   Landing Page    │
                    └─────────┬─────────┘
                              │
                     Register / Login (JWT)
                              │
                              ▼
                    ┌───────────────────┐
                    │   Default Mode    │ ──► Browse Roles / Settings
                    └─────────┬─────────┘
                              │
               Upload Resume & Run 5-Step AI Pipeline
         (PyMuPDF/DOCX → Regex/Links/Photo → Groq → DB Sync)
                              │
                              ▼
                    ┌───────────────────┐
                    │   Main Workspace  │
                    │  (11 Modules Live)│
                    └─────────┬─────────┘
                              │
       ┌──────────────────────┼──────────────────────┐
       ▼                      ▼                      ▼
ATS Audit & Studio   Matched Roles & Cover    Skill Gap, Prep Agent
(8 Templates + PDF)   Letters + Applications    & Gemini-Style Chat
```

------------------------------------------------------------------------

## 🧠 AI & Deterministic Processing Pipelines

### 1. Live 5-Step Resume Extraction Pipeline (`resume_pipeline.py`)

1.  **File Validation & Text Extraction:** Reads `PDF` (via PyMuPDF), `DOCX` (paragraphs + tables via `python-docx`), or `TXT` and extracts all embedded clickable URI annotations (`LinkedIn`, `GitHub`, `Portfolio`).
2.  **Regex Contact, Links & Photo Scan:** Extracts emails, international phone numbers, social links, canonical catalog skills, and any embedded portrait headshot (converted to `512x512` `.webp`).
3.  **AI Structured Parsing (Groq Reasoning Model):** Parses candidate identity, headline, target role, summary, **Technical & Core Skills**, **Soft Skills**, `Education`, `Experience`, `Projects`, `Certifications`, `Achievements`, and `Extra Sections`.
4.  **Profile & Normalized Skill Database Sync:** Updates `UserProfile.profile_overrides` (preserving `users` login credentials separately), syncs deduplicated `Skill` and `UserSkill` records (`Extracted` vs. `Soft Skill`), and recalculates `completion_percentage`.
5.  **Workspace Unlock:** Marks the resume as `is_active = True`, transitions the session into **Main Mode**, and dispatches a real-time notification.

### 2. Ephemeral Cover Letter Generator (`cover_letter_service.py`)

-   Generates tailored cover letters strictly grounded on the candidate's verified profile sections, technical/soft skills, and the target internship's requirements.
-   Supports multi-draft regeneration in browser memory so candidates can compare versions, edit text, and export `PDF` or `DOCX` without polluting the database until an application is submitted.

### 3. Document-Grounded Prep Chat (`chat_service.py` & `prep_chat.py`)

-   Isolates uploaded `PDF`, `DOCX`, `TXT`, and image (`PNG`, `JPG`, `WEBP`) attachments per `chat_session_id`.
-   When files are attached, responses are grounded on the session's documents; when no files are attached, the AI automatically grounds responses on the user's **Main Career Profile**.

------------------------------------------------------------------------

## 🗄️ PostgreSQL Database Schema (21 Core Tables)

All tables are defined in `backend/app/models/models.py` and initialized via SQLAlchemy 2:

  Domain                    Tables                                                                 Purpose
  ------------------------- ---------------------------------------------------------------------- ----------------------------------------------------------------
  **Identity & Profile**    `users`, `user_profiles`, `profile_sections`                           Auth accounts, separate Main Career Profile overrides & sections
  **Resumes & Skills**      `resumes`, `resume_analyses`, `skills`, `user_skills`                  Uploaded/built resumes, 5-step logs, normalized Technical/Soft skills
  **Opportunities**         `internships`, `internship_skills`, `saved_internships`, `applications` Role catalog, skill requirements, bookmarks & applications
  **ATS & Builder**         `ats_results`, `ats_suggestions`, `resume_versions`                    ATS audit scores, fix checklists & saved 8-template builder drafts
  **Skill Gap & Learning**  `learning_tasks`, `learning_progress`                                  Per-skill guided learning steps & user completion tracking
  **Preparation Agent**     `preparation_sessions`, `preparation_questions`, `preparation_answers` Mock, voice, practice & skill exam sessions + AI grading
  **Prep Chat & Assistant** `chat_sessions`, `chat_documents`, `chat_messages`                     Isolated study chat threads, attached files & message history
  **Notifications**         `notifications`                                                        In-app event alerts & unread status tracking

------------------------------------------------------------------------

## 🔌 Complete REST API Reference

Inspect interactive request/response schemas anytime at `http://localhost:8000/docs`.

### Authentication (`/api/auth`)

  Method   Endpoint                    Description
  -------- --------------------------- --------------------------------------------------------
  `POST`   `/api/auth/register`        Register a new student/candidate account
  `POST`   `/api/auth/login`           Authenticate and receive JWT bearer token + session state
  `GET`    `/api/auth/me`              Retrieve current user session & workspace mode
  `POST`   `/api/auth/forgot-password` Reset password using registered email
  `PUT`    `/api/auth/password`        Update password for authenticated user
  `POST`   `/api/auth/deactivate`      Deactivate account (preserves all data, locks features)
  `POST`   `/api/auth/reactivate`      Reactivate account with password verification

### Resumes & 5-Step Analysis (`/api/resumes`)

  Method   Endpoint                              Description
  -------- ------------------------------------- ----------------------------------------------------
  `GET`    `/api/resumes`                        List all uploaded & builder resumes + pipeline steps
  `POST`   `/api/resumes/upload`                 Upload `PDF`, `DOCX`, or `TXT` resume
  `POST`   `/api/resumes/{id}/analyze`           Start background 5-step AI extraction pipeline
  `GET`    `/api/resumes/{id}/analysis-status`   Poll real-time 5-step progress & diagnostics
  `GET`    `/api/resumes/{id}/details`           Get structured extracted data (Tech & Soft skills)
  `GET`    `/api/resumes/{id}/view`              Stream original resume file inline
  `GET`    `/api/resumes/{id}/download`          Download original resume file
  `DELETE` `/api/resumes/{id}`                   Delete resume and cascade-clean derived records

### Career Profile (`/api/profile`)

  Method   Endpoint                      Description
  -------- ----------------------------- -----------------------------------------------------
  `GET`    `/api/profile`                Fetch Main/Default profile, identity, skills & sections
  `POST`   `/api/profile/photo`          Upload & optimize profile avatar (`.webp`)
  `GET`    `/api/profile/photo`          Serve authenticated profile avatar
  `DELETE` `/api/profile/photo`          Remove profile avatar
  `PUT`    `/api/profile/summary`        Update headline, target role, location & career identity
  `POST`   `/api/profile/sections`       Add structured profile section
  `PUT`    `/api/profile/sections/{id}`  Update structured profile section
  `DELETE` `/api/profile/sections/{id}`  Delete profile section
  `POST`   `/api/profile/skills`         Add Technical or Soft skill with canonical deduplication
  `DELETE` `/api/profile/skills/{id}`    Remove skill from profile

### ATS Checker & Resume Builder (`/api/ats-builder`)

  Method   Endpoint                                            Description
  -------- --------------------------------------------------- -----------------------------------------------------
  `POST`   `/api/ats-builder/ats/analyze-upload`               Run ephemeral ATS audit on an uploaded resume file
  `POST`   `/api/ats-builder/ats/analyze-existing`             Run ATS audit on an existing workspace resume
  `GET`    `/api/ats-builder/ats/{id}/prefill-builder`         Load profile + ATS improvement checklist into Builder
  `GET`    `/api/ats-builder/builder/init-from-profile`        Sync Builder with Main Profile, links & Tech/Soft skills
  `GET`    `/api/ats-builder/builder/templates`                List all 8 free ATS-friendly resume templates
  `GET`    `/api/ats-builder/builder/versions`                 List user's saved resume builder drafts
  `POST`   `/api/ats-builder/builder/versions`                 Save a new resume builder draft version
  `PUT`    `/api/ats-builder/builder/versions/{id}`            Update an existing saved resume draft
  `DELETE` `/api/ats-builder/builder/versions/{id}`            Permanently delete a saved resume draft
  `GET`    `/api/ats-builder/builder/versions/{id}/download`   Export built resume as `.pdf` or `.docx`
  `POST`   `/api/ats-builder/builder/versions/{id}/use`        Render PDF and send directly to the Resumes page
  `POST`   `/api/ats-builder/builder/versions/{id}/check-ats`  Run ATS compatibility audit on a built resume draft

### Opportunities, Saved & Applications (`/api/internships`, `/api/saved`, `/api/applications`)

  Method   Endpoint                                         Description
  -------- ------------------------------------------------ --------------------------------------------------------
  `GET`    `/api/internships`                               List/filter internships & jobs with skill-match scoring
  `GET`    `/api/internships/filters/meta`                  Retrieve filter options (domains, work modes, education)
  `GET`    `/api/internships/{id}`                          Get full role details, matched/missed skills & status
  `POST`   `/api/internships/{id}/save`                     Toggle bookmark in Saved Roles
  `POST`   `/api/internships/{id}/cover-letter/generate`    Generate ephemeral AI cover letter draft
  `POST`   `/api/internships/{id}/cover-letter/download`    Download cover letter draft as `.pdf` or `.docx`
  `GET`    `/api/saved`                                     List all saved opportunities
  `GET`    `/api/applications`                              List submitted applications & statuses
  `POST`   `/api/applications`                              Submit application with selected cover letter
  `POST`   `/api/applications/{id}/withdraw`                Withdraw a pending application

### Skill Gap, Prep Agent, Prep Chat & AI Copilot

  Method   Endpoint                                                    Description
  -------- ----------------------------------------------------------- ----------------------------------------------------
  `GET`    `/api/skill-gap`                                            Compute Role Readiness %, Skill Gap % & missing skills
  `GET`    `/api/skill-gap/skills/{skill_id}/learning`                 Get or generate guided learning checklist for a skill
  `PATCH`  `/api/skill-gap/tasks/{task_id}`                            Toggle completion of a learning checklist task
  `POST`   `/api/skill-gap/skills/{skill_id}/sync-to-profile`          Verify & add skill directly to user profile
  `GET`    `/api/prep-agent/sessions`                                  List recent Prep Agent sessions
  `POST`   `/api/prep-agent/sessions`                                  Start `practice`, `mock`, `voice`, or `skill_exam` session
  `GET`    `/api/prep-agent/sessions/{id}`                             Retrieve session questions, responses & grading report
  `POST`   `/api/prep-agent/sessions/{id}/questions/{qid}/answer`      Save answer for a specific question
  `POST`   `/api/prep-agent/sessions/{id}/finish`                      Grade all answers with AI & unlock skill if passed
  `GET`    `/api/prep-chat/sessions`                                   List isolated Prep Chat sessions
  `POST`   `/api/prep-chat/sessions`                                   Create a new Prep Chat session
  `PATCH`  `/api/prep-chat/sessions/{id}`                              Rename a Prep Chat session
  `GET`    `/api/prep-chat/sessions/{id}`                              Get messages & attachments for a Prep Chat session
  `POST`   `/api/prep-chat/sessions/{id}/documents`                    Attach `PDF`, `DOCX`, `TXT`, or image to chat session
  `POST`   `/api/prep-chat/sessions/{id}/messages`                     Send message grounded on session files or Profile
  `DELETE` `/api/prep-chat/sessions/{id}`                              Permanently delete chat session & attached files
  `GET`    `/api/assistant/conversations`                              List Floating AI Copilot conversations
  `POST`   `/api/assistant/conversations/{id}/messages`                Ask cross-page workspace or notification questions
  `GET`    `/api/notifications`                                        Fetch user notifications & unread count

------------------------------------------------------------------------

## ⚙️ Prerequisites & Installation

### Prerequisites

-   **Python 3.11+**
-   **Node.js 18+**
-   **PostgreSQL 14+**
-   A **Groq API Key** ([console.groq.com](https://console.groq.com))

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd Infosys_Internship
```

### 2. Create the PostgreSQL Database

```sql
CREATE DATABASE infosys_internship;
```

### 3. Configure Backend Environment Variables

Create `backend/.env`:

```env
DATABASE_URL=postgresql+psycopg://<username>:<password>@localhost:5432/infosys_internship

JWT_SECRET_KEY=<your-secure-random-secret>
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60

GROQ_API_KEY=<your-groq-api-key>
```

### 4. Set Up & Run the FastAPI Backend

```bash
cd backend
python -m venv venv

# Activate virtual environment:
# Windows PowerShell:
.\venv\Scripts\Activate.ps1
# macOS / Linux:
# source venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload
```

-   **Backend API:** `http://localhost:8000`
-   **Interactive Swagger Docs:** `http://localhost:8000/docs`
-   **Health Endpoint:** `http://localhost:8000/health`

### 5. Set Up & Run the React Frontend

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

-   **Frontend Application:** `http://localhost:5173`

------------------------------------------------------------------------

## 🔐 Environment Variables & Security

Never commit sensitive credentials or user-generated files to version control. Ensure your `.gitignore` excludes:

```text
.env
.env.*
venv/
__pycache__/
*.pyc
node_modules/
dist/
uploads/
storage/
```

------------------------------------------------------------------------

## 🧪 Frontend & Backend Commands

### Frontend (`frontend/`)

```bash
npm run dev      # Start Vite development server on port 5173
npm run build    # Create optimized production build in dist/
npm run preview  # Preview production build locally
npm run lint     # Run ESLint / Oxlint checks
```

### Backend (`backend/`)

```bash
uvicorn app.main:app --reload               # Run development server with auto-reload
uvicorn app.main:app --host 0.0.0.0 --port 8000  # Run production ASGI server
```

------------------------------------------------------------------------

## 🛠️ Troubleshooting Guide

-   **Backend fails to start (`OperationalError` / PostgreSQL connection refused):**
    Verify PostgreSQL is running on port `5432`, the `infosys_internship` database exists, and `DATABASE_URL` in `backend/.env` has the correct credentials.
-   **AI features return `502` or LLM errors:**
    Confirm `GROQ_API_KEY` is valid and active in `backend/.env`, then restart `uvicorn`.
-   **422 Unprocessable Entity on Prep Agent:**
    Ensure `session_type` uses the canonical backend enum values: `'practice'`, `'mock'`, `'voice'`, or `'skill_exam'`.
-   **Locked Workspace Modules:**
    Upload a resume on `/resumes` and click **Analyze with AI** until all 5 steps reach `100%` to unlock Main Mode across all 11 routes. If your account is deactivated, visit `/settings` to reactivate it with your password.

------------------------------------------------------------------------

## 🚧 Future Roadmap

-   Alembic database migration scripts for zero-downtime schema upgrades
-   Pytest & Playwright end-to-end automated test suites
-   Docker & `docker-compose.yml` multi-container deployment
-   S3 / Cloudflare R2 object storage adapter for uploaded resumes and study documents
-   Hybrid vector embeddings (`pgvector`) for large multi-document Prep Chat libraries

------------------------------------------------------------------------

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file in the root directory for full license text and permissions.