import hmac
from fastapi import Header, HTTPException, status
from typing import Optional

from app.core.config import settings
from app.core.exceptions import UnauthorizedInternalRequestError


async def verify_internal_api_key(
    x_internal_api_key: Optional[str] = Header(None, alias="X-Internal-API-Key"),
    authorization: Optional[str] = Header(None, alias="Authorization"),
) -> bool:
    """
    Validates service-to-service internal authentication.
    Accepts either 'X-Internal-API-Key' header or 'Authorization: Bearer <secret>'.
    Uses constant-time comparison to prevent timing side-channel attacks.
    """
    supplied_key = None

    if x_internal_api_key:
        supplied_key = x_internal_api_key.strip()
    elif authorization and authorization.startswith("Bearer "):
        supplied_key = authorization[7:].strip()

    if not supplied_key:
        raise UnauthorizedInternalRequestError("Missing internal service authentication credentials")

    # Constant-time comparison
    is_valid = hmac.compare_digest(
        supplied_key.encode("utf-8"),
        settings.INTERNAL_API_SECRET.encode("utf-8"),
    )

    if not is_valid:
        raise UnauthorizedInternalRequestError("Invalid internal service authentication credentials")

    return True
