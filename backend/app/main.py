"""FastAPI application entrypoint for Bethlehem Engineering EduServe Portal."""

from contextlib import asynccontextmanager
from datetime import datetime, timezone
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.routers import admin, auth, faculty, fee_payment, student, timetable
from app.seed import ensure_sqlite_columns, seed_initial_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize SQLite schema and seed baseline development records on startup."""
    Base.metadata.create_all(bind=engine)
    ensure_sqlite_columns(engine)
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    yield


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application."""
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        description=(
            "Authentication & Student Affairs Administration API backed by SQLite. "
            "Supports Student login (Google OAuth + dev simple login), Faculty login "
            "(with biometric punching machine access state), Parent login (Reg No + DOB), "
            "and hidden Student Affairs administration."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Server-Time"],
    )

    @app.middleware("http")
    async def add_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, private"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Server-Time"] = datetime.now(timezone.utc).isoformat()
        return response

    app.include_router(auth.router, prefix=settings.api_v1_prefix)
    app.include_router(admin.router, prefix=settings.api_v1_prefix)
    app.include_router(student.router, prefix=settings.api_v1_prefix)
    app.include_router(fee_payment.router, prefix=settings.api_v1_prefix)
    app.include_router(timetable.router, prefix=settings.api_v1_prefix)
    app.include_router(faculty.router, prefix=settings.api_v1_prefix)

    @app.get("/health", tags=["Health"])
    def health_check() -> dict[str, str]:
        """Liveness check endpoint."""
        return {"status": "ok", "database": "sqlite"}

    return app


app = create_app()
