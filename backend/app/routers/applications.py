from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_analyzed_resume
from app.models.models import Application, Internship, User
from app.schemas.internship import (
    ApplicationCreateRequest,
    ApplicationStatusUpdateRequest,
)
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/applications", tags=["Applications"])


def _serialize_application(app_row: Application, include_cover_letter: bool = False) -> dict:
    data = {
        "id": app_row.id,
        "internship_id": app_row.internship_id,
        "internship_title": app_row.internship_title_snapshot,
        "company_name": app_row.company_name_snapshot,
        "application_url": app_row.application_url_snapshot,
        "status": app_row.status,
        "applied_at": app_row.applied_at,
        "updated_at": app_row.updated_at,
        "withdrawn_at": app_row.withdrawn_at,
    }
    if include_cover_letter:
        data["cover_letter"] = app_row.cover_letter
    return data


@router.post("", status_code=status.HTTP_201_CREATED)
def apply_to_internship(
    payload: ApplicationCreateRequest,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    if not payload.cover_letter or not payload.cover_letter.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must generate and select a cover letter before applying.",
        )

    item = db.query(Internship).filter(Internship.id == payload.internship_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found.")

    existing_active = (
        db.query(Application)
        .filter(
            Application.user_id == current_user.id,
            Application.internship_id == item.id,
            Application.status.in_(["pending", "accepted"]),
        )
        .first()
    )
    if existing_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"You already have an active ({existing_active.status}) application for this role.",
        )

    new_app = Application(
        user_id=current_user.id,
        internship_id=item.id,
        internship_title_snapshot=item.title,
        company_name_snapshot=item.company_name,
        application_url_snapshot=item.application_url,
        cover_letter=payload.cover_letter.strip(),
        status="pending",
    )
    db.add(new_app)
    db.flush()

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="application_submitted",
        title="Application Submitted",
        message=f"Applied to '{item.title}' at {item.company_name} (Status: Pending).",
        related_entity_type="application",
        related_entity_id=new_app.id,
    )
    db.commit()
    db.refresh(new_app)

    return {
        "message": "Application submitted successfully with your cover letter.",
        "application": _serialize_application(new_app, include_cover_letter=True),
    }


@router.get("")
def list_my_applications(
    status_filter: Optional[str] = Query(
        default=None,
        description="Filter by: pending | accepted | rejected | withdrawn",
    ),
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    query = db.query(Application).filter(Application.user_id == current_user.id)
    if status_filter:
        query = query.filter(Application.status == status_filter.strip().lower())

    rows = query.order_by(Application.applied_at.desc(), Application.id.desc()).all()

    counts = {"pending": 0, "accepted": 0, "rejected": 0, "withdrawn": 0}
    all_user_apps = (
        db.query(Application.status)
        .filter(Application.user_id == current_user.id)
        .all()
    )
    for (st,) in all_user_apps:
        if st in counts:
            counts[st] += 1

    return {
        "counts": counts,
        "total": len(rows),
        "applications": [_serialize_application(r, include_cover_letter=False) for r in rows],
    }


@router.get("/{application_id}")
def get_application_details(
    application_id: int,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    app_row = (
        db.query(Application)
        .filter(
            Application.id == application_id,
            Application.user_id == current_user.id,
        )
        .first()
    )
    if not app_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    return _serialize_application(app_row, include_cover_letter=True)


@router.post("/{application_id}/withdraw")
def withdraw_application(
    application_id: int,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    app_row = (
        db.query(Application)
        .filter(
            Application.id == application_id,
            Application.user_id == current_user.id,
        )
        .first()
    )
    if not app_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    if app_row.status == "withdrawn":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This application is already withdrawn.",
        )

    if app_row.status in ("accepted", "rejected"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot withdraw an application that has already been {app_row.status}.",
        )

    app_row.status = "withdrawn"
    app_row.withdrawn_at = datetime.now(timezone.utc)

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type="application_withdrawn",
        title="Application Withdrawn",
        message=f"Withdrew your application for '{app_row.internship_title_snapshot}' at {app_row.company_name_snapshot}.",
        related_entity_type="application",
        related_entity_id=app_row.id,
    )
    db.commit()
    db.refresh(app_row)

    return {
        "message": "Application withdrawn successfully.",
        "application": _serialize_application(app_row, include_cover_letter=True),
    }


@router.patch("/{application_id}/status")
def update_application_hr_decision(
    application_id: int,
    payload: ApplicationStatusUpdateRequest,
    current_user: User = Depends(require_analyzed_resume),
    db: Session = Depends(get_db),
):
    """Updates recruiter decision (accepted / rejected / pending) for the logged-in user's application."""
    app_row = (
        db.query(Application)
        .filter(
            Application.id == application_id,
            Application.user_id == current_user.id,
        )
        .first()
    )
    if not app_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    app_row.status = payload.status
    if payload.status == "withdrawn":
        app_row.withdrawn_at = datetime.now(timezone.utc)

    create_notification(
        db=db,
        user_id=current_user.id,
        notification_type=f"application_{payload.status}",
        title=f"Application {payload.status.capitalize()}",
        message=f"Your application for '{app_row.internship_title_snapshot}' at {app_row.company_name_snapshot} is now '{payload.status}'.",
        related_entity_type="application",
        related_entity_id=app_row.id,
    )
    db.commit()
    db.refresh(app_row)

    return {
        "message": f"Application status updated to {payload.status}.",
        "application": _serialize_application(app_row, include_cover_letter=True),
    }