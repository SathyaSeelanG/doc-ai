from fastapi import Request, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
import logging
import traceback
import os

logger = logging.getLogger(__name__)

_DEBUG = os.getenv("DEBUG", "false").lower() in ("true", "1", "yes")

class GlobalErrorHandler(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        try:
            return await call_next(request)
        except Exception as e:
            logger.error(f"Unhandled exception: {str(e)}")
            logger.error(traceback.format_exc())

            return JSONResponse(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                content={
                    "success": False,
                    "message": "Internal Server Error",
                    "error": type(e).__name__,
                    # Only expose details in debug mode to prevent info leaks
                    "detail": str(e) if _DEBUG else "An unexpected error occurred. Check server logs for details.",
                }
            )
