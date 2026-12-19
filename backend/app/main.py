from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import Settings, get_settings
from app.core.error_handlers import register_exception_handlers
from app.core.request_limits import RequestSizeLimitMiddleware

# Endpoints that accept file uploads and get the early Content-Length check.
UPLOAD_LIMITED_PATHS = ("/api/v1/analysis",)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()

    app = FastAPI(title=settings.app_name, version=settings.app_version)
    app.state.settings = settings

    # Added first, so it sits inside CORS: its 413/411 responses still get CORS headers.
    app.add_middleware(
        RequestSizeLimitMiddleware,
        protected_paths=UPLOAD_LIMITED_PATHS,
        max_file_bytes=settings.max_upload_bytes,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)
    app.include_router(api_router)
    return app


app = create_app()
