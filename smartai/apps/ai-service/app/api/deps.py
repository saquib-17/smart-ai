from fastapi import Depends
from app.core.security import verify_internal_api_key

# Dependency ensuring internal service-to-service authentication
get_authenticated_service = Depends(verify_internal_api_key)
