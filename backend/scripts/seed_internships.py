import csv
import json
import os
from pathlib import Path
import psycopg2  # pyright: ignore[reportMissingModuleSource]
from psycopg2.extras import Json  # pyright: ignore[reportMissingModuleSource]

BASE_DIR = Path(__file__).resolve().parent.parent
def load_env_file(path):
    """Load KEY=VALUE entries from .env without requiring python-dotenv."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[7:].lstrip()
        key, separator, value = line.partition("=")
        if separator and key.strip():
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
                value = value[1:-1]
            os.environ.setdefault(key.strip(), value)


load_env_file(BASE_DIR / ".env")

DATABASE_URL = os.getenv("DATABASE_URL")
CSV_PATH = BASE_DIR / "internships.csv"

SKILL_ALIASES = {
    "reactjs": "react",
    "react.js": "react",
    "nodejs": "node.js",
    "expressjs": "express.js",
    "nextjs": "next.js",
    "js": "javascript",
    "ts": "typescript",
    "postgres": "postgresql",
    "rest api": "rest apis",
}


def normalize_skill(raw: str) -> str:
    cleaned = " ".join(raw.strip().lower().split())
    return SKILL_ALIASES.get(cleaned, cleaned)


def clean_str(val):
    if val is None:
        return None
    s = str(val).strip()
    return s if s != "" else None


def clean_int(val):
    s = clean_str(val)
    if s is None:
        return None
    return int(float(s))


def clean_bool(val, default=False):
    s = clean_str(val)
    if s is None:
        return default
    return s.lower() in ("true", "1", "yes", "t")


def seed():
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL is missing in backend/.env")
    if not CSV_PATH.exists():
        raise FileNotFoundError(
            f"CSV file not found at: {CSV_PATH}. Place internships.csv inside the backend folder."
        )

    conn = psycopg2.connect(DATABASE_URL)
    cur = conn.cursor()

    try:
        cur.execute("SELECT id, normalized_name FROM skills;")
        skill_cache = {norm: sid for sid, norm in cur.fetchall()}

        rows_processed = 0

        with open(CSV_PATH, mode="r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                raw_skills_str = clean_str(row.get("required_skills")) or "[]"
                parsed_skills = json.loads(raw_skills_str)
                skills_list = [
                    s.strip() for s in parsed_skills if isinstance(s, str) and s.strip()
                ]

                cur.execute(
                    """
                    INSERT INTO internships (
                        title, company_name, category, department, company_image_url,
                        description, location, work_mode, internship_type, education_level,
                        application_url, source_url, source_name, external_id,
                        stipend, stipend_min_inr, stipend_max_inr, is_paid, currency,
                        required_skills, posted_at, start_date, deadline,
                        duration, duration_months, experience_level, eligibility,
                        work_authorization, education_requirements, openings,
                        application_method, is_available, source_verified
                    )
                    VALUES (
                        %s, %s, %s, %s, %s,
                        %s, %s, %s, %s, %s,
                        %s, %s, %s, %s,
                        %s, %s, %s, %s, %s,
                        %s, %s, %s, %s,
                        %s, %s, %s, %s,
                        %s, %s, %s,
                        %s, %s, %s
                    )
                    ON CONFLICT (external_id, source_name)
                    DO UPDATE SET
                        title = EXCLUDED.title,
                        company_name = EXCLUDED.company_name,
                        category = EXCLUDED.category,
                        department = EXCLUDED.department,
                        company_image_url = EXCLUDED.company_image_url,
                        description = EXCLUDED.description,
                        location = EXCLUDED.location,
                        work_mode = EXCLUDED.work_mode,
                        internship_type = EXCLUDED.internship_type,
                        education_level = EXCLUDED.education_level,
                        application_url = EXCLUDED.application_url,
                        source_url = EXCLUDED.source_url,
                        stipend = EXCLUDED.stipend,
                        stipend_min_inr = EXCLUDED.stipend_min_inr,
                        stipend_max_inr = EXCLUDED.stipend_max_inr,
                        is_paid = EXCLUDED.is_paid,
                        required_skills = EXCLUDED.required_skills,
                        posted_at = EXCLUDED.posted_at,
                        start_date = EXCLUDED.start_date,
                        deadline = EXCLUDED.deadline,
                        duration = EXCLUDED.duration,
                        duration_months = EXCLUDED.duration_months,
                        experience_level = EXCLUDED.experience_level,
                        eligibility = EXCLUDED.eligibility,
                        education_requirements = EXCLUDED.education_requirements,
                        openings = EXCLUDED.openings,
                        is_available = EXCLUDED.is_available,
                        source_verified = EXCLUDED.source_verified,
                        updated_at = NOW()
                    RETURNING id;
                    """,
                    (
                        clean_str(row.get("title")),
                        clean_str(row.get("company_name")),
                        clean_str(row.get("category")),
                        clean_str(row.get("department")),
                        clean_str(row.get("company_image_url")),
                        clean_str(row.get("description")),
                        clean_str(row.get("location")),
                        clean_str(row.get("work_mode")),
                        clean_str(row.get("internship_type")) or "Internship",
                        clean_str(row.get("education_level")) or "Undergraduate",
                        clean_str(row.get("application_url")),
                        clean_str(row.get("source_url")),
                        clean_str(row.get("source_name")) or "internmatch_curated_catalog",
                        clean_str(row.get("external_id")),
                        clean_str(row.get("stipend")),
                        clean_int(row.get("stipend_min_inr")),
                        clean_int(row.get("stipend_max_inr")),
                        clean_str(row.get("is_paid")) or "Paid",
                        clean_str(row.get("currency")) or "INR",
                        Json(skills_list),
                        clean_str(row.get("posted_at")),
                        clean_str(row.get("start_date")),
                        clean_str(row.get("deadline")),
                        clean_str(row.get("duration")),
                        clean_int(row.get("duration_months")),
                        clean_str(row.get("experience_level")),
                        clean_str(row.get("eligibility")),
                        clean_str(row.get("work_authorization")) or "India",
                        clean_str(row.get("education_requirements")),
                        clean_int(row.get("openings")) or 1,
                        clean_str(row.get("application_method")),
                        clean_bool(row.get("is_available"), True),
                        clean_bool(row.get("source_verified"), True),
                    ),
                )
                internship_id = cur.fetchone()[0]

                for skill_label in skills_list:
                    norm = normalize_skill(skill_label)
                    if norm not in skill_cache:
                        cur.execute(
                            """
                            INSERT INTO skills (name, normalized_name, category)
                            VALUES (%s, %s, %s)
                            ON CONFLICT (normalized_name) DO UPDATE
                                SET name = EXCLUDED.name
                            RETURNING id;
                            """,
                            (skill_label, norm, clean_str(row.get("category"))),
                        )
                        skill_cache[norm] = cur.fetchone()[0]

                    cur.execute(
                        """
                        INSERT INTO internship_skills (internship_id, skill_id)
                        VALUES (%s, %s)
                        ON CONFLICT (internship_id, skill_id) DO NOTHING;
                        """,
                        (internship_id, skill_cache[norm]),
                    )

                rows_processed += 1

        conn.commit()

        cur.execute("SELECT COUNT(*) FROM internships;")
        total_internships = cur.fetchone()[0]
        cur.execute("SELECT COUNT(DISTINCT company_name) FROM internships;")
        total_companies = cur.fetchone()[0]
        cur.execute("SELECT COUNT(*) FROM skills;")
        total_skills = cur.fetchone()[0]
        cur.execute("SELECT COUNT(*) FROM internship_skills;")
        total_links = cur.fetchone()[0]

        print("============================================")
        print("SEEDING COMPLETED SUCCESSFULLY")
        print(f"CSV rows processed : {rows_processed}")
        print(f"DB internships     : {total_internships}")
        print(f"Unique companies   : {total_companies}")
        print(f"Normalized skills  : {total_skills}")
        print(f"Skill mappings     : {total_links}")
        print("============================================")
    except Exception as exc:
        conn.rollback()
        print("ERROR during seeding (rolled back cleanly):", exc)
        raise
    finally:
        cur.close()
        conn.close()


if __name__ == "__main__":
    seed()