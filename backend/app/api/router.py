from fastapi import APIRouter

from app.api.routes import analysis, health, info, uploads
from app.schemas.errors import ErrorResponse

# Documents the shared error envelope in the OpenAPI schema for every route below.
_error_responses: dict[int | str, dict] = {
    400: {"model": ErrorResponse, "description": "Bad request"},
    404: {"model": ErrorResponse, "description": "Not found"},
    409: {"model": ErrorResponse, "description": "Conflict"},
    422: {"model": ErrorResponse, "description": "Validation error"},
    500: {"model": ErrorResponse, "description": "Internal server error"},
}

api_router = APIRouter(prefix="/api", responses=_error_responses)

# Unversioned operational endpoints.
api_router.include_router(health.router)

# Versioned application endpoints: new feature routers are added here.
v1_router = APIRouter(prefix="/v1")
v1_router.include_router(info.router)
v1_router.include_router(uploads.router)
v1_router.include_router(analysis.router)
api_router.include_router(v1_router)
