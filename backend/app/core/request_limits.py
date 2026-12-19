"""Reject oversized uploads before the body is read.

Starlette parses a multipart body (spooling large parts to a temporary file) before a route
runs, so a size check inside the route only helps after the whole upload has been received.
This ASGI middleware looks at the ``Content-Length`` header of selected POST endpoints and
answers 413 straight away when the declared size is over the limit. Bodies sent with chunked
transfer encoding have no declared size, so they are refused with 411.

The route still enforces the exact file-size limit on the bytes it reads.
"""

from collections.abc import Iterable

from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.schemas.errors import ErrorBody, ErrorResponse

# Room for the multipart boundaries and part headers around the file itself.
MULTIPART_OVERHEAD_BYTES = 64 * 1024


class RequestSizeLimitMiddleware:
    def __init__(
        self,
        app: ASGIApp,
        *,
        protected_paths: Iterable[str],
        max_file_bytes: int,
        overhead_bytes: int = MULTIPART_OVERHEAD_BYTES,
    ) -> None:
        self.app = app
        self.protected_paths = frozenset(protected_paths)
        self.max_file_bytes = max_file_bytes
        self.max_body_bytes = max_file_bytes + overhead_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if (
            scope["type"] != "http"
            or scope["method"] != "POST"
            or scope["path"] not in self.protected_paths
        ):
            await self.app(scope, receive, send)
            return

        rejection = self._check(Headers(scope=scope))
        if rejection is None:
            await self.app(scope, receive, send)
            return

        status, code, message, details = rejection
        body = ErrorResponse(error=ErrorBody(code=code, message=message, details=details))
        response = JSONResponse(status_code=status, content=body.model_dump(mode="json"))
        await response(scope, receive, send)

    def _check(self, headers: Headers) -> tuple[int, str, str, dict | None] | None:
        if "chunked" in headers.get("transfer-encoding", "").lower():
            return (
                411,
                "length_required",
                "Upload the file with a Content-Length header; chunked uploads are not accepted.",
                None,
            )
        raw_length = headers.get("content-length")
        if raw_length is None:
            return None  # no body declared; the route will report the missing file
        try:
            length = int(raw_length)
        except ValueError:
            length = -1
        if length < 0:
            return 400, "bad_request", "The Content-Length header is not valid.", None
        if length > self.max_body_bytes:
            return (
                413,
                "file_too_large",
                f"The upload is larger than the {self.max_file_bytes}-byte limit.",
                {"max_bytes": self.max_file_bytes},
            )
        return None
