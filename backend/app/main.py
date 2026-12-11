import os
os.environ["DISABLE_SQLALCHEMY_CEXT_RUNTIME"] = "1"

from contextlib import asynccontextmanager
from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from groq import Groq
from sqlalchemy import text

from app.core.config import settings as app_settings
from app.core.database import Base, SessionLocal, engine
from app.models import models  # noqa: F401
from app.routers import (
    applications,
    assistant,
    ats_builder,
    auth,
    internships,
    notifications,
    prep_agent,
    prep_chat,
    profile,
    resumes,
    settings,
    skill_gap,
)
from scripts.seed_internships import seed as seed_internships_catalog


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        try:
            count = db.execute(text("SELECT COUNT(*) FROM internships")).scalar() or 0
            if count == 0:
                seed_internships_catalog()
        finally:
            db.close()
    except Exception as exc:
        print(f"[Startup] Database initialization notice: {exc}")
    yield


app = FastAPI(
    title="InternMatch AI API",
    version="1.0.0",
    description="Complete zero-leak multi-user backend for InternMatch AI",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=app_settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register all 12 modular routers
app.include_router(auth.router)
app.include_router(settings.router)
app.include_router(profile.router)
app.include_router(notifications.router)
app.include_router(resumes.router)
app.include_router(ats_builder.router)
app.include_router(internships.router)
app.include_router(applications.router)
app.include_router(skill_gap.router)
app.include_router(prep_agent.router)
app.include_router(prep_chat.router)
app.include_router(assistant.router)


@app.get("/")
def root():
    return {
        "app": "InternMatch AI API",
        "status": "running",
        "docs": "/docs",
    }


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return Response(status_code=204)


@app.get("/api/health")
def health_check():
    db = SessionLocal()
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False
    finally:
        db.close()

    return {
        "status": "ok" if db_ok else "degraded",
        "database": "connected" if db_ok else "disconnected",
    }


@app.get("/api/health/ai")
def ai_health_check():
    if not app_settings.GROQ_API_KEY or app_settings.GROQ_API_KEY.startswith("YOUR_"):
        return {"ai_active": False, "reason": "GROQ_API_KEY not configured"}
    try:
        client = Groq(api_key=app_settings.GROQ_API_KEY)
        client.models.list()
        return {
            "ai_active": True,
            "reasoning_model": app_settings.GROQ_REASONING_MODEL,
            "fast_model": app_settings.GROQ_FAST_MODEL,
        }
    except Exception as exc:
        return {"ai_active": False, "reason": str(exc)[:120]}