from flask import current_app
from sqlalchemy import text
from app.extensions import db
from app.routes import api
from app.utils.errors import ok, APIError


@api.get('/health')
def health():
    try:
        db.session.execute(text('SELECT 1'))
    except Exception:
        raise APIError(503, 'SERVICE_UNAVAILABLE', 'Database chưa sẵn sàng.')
    if current_app.config.get('CHECK_GARAGE_HEALTH'):
        # Lazy import to avoid circular application imports.
        from app.utils.storage_probe import check_bucket
        try:
            check_bucket()
        except Exception:
            raise APIError(503, 'SERVICE_UNAVAILABLE', 'Garage chưa sẵn sàng.')
    return ok({'status':'ok'})
