from flask import current_app
from sqlalchemy import select
from werkzeug.security import generate_password_hash, check_password_hash
from app.extensions import db
from app.models import User, StorageUsage, Plan, Subscription
from app.models.user import utcnow
from app.utils.errors import APIError
from app.utils.validators import email_address, password_check, safe_name


# Alias for the single local account. Public registration still requires an email.
LOCAL_ADMIN_EMAIL = 'local-admin@cloudds.invalid'


def seed_local_admin():
    existing = db.session.scalar(select(User).where(User.email == LOCAL_ADMIN_EMAIL))
    if existing:
        if existing.role != 'admin':
            current_app.logger.warning('Local admin email already in use. Existing account left unchanged.')
        return
    _create_user('Quản trị CloudDS', LOCAL_ADMIN_EMAIL, 'admin', role='admin')


def register(data, *, role='user'):
    full_name = safe_name(data.get('full_name'), max_len=100)
    if len(full_name) < 2:
        raise APIError(422, 'INVALID_FIELD', 'Họ và tên cần ít nhất 2 ký tự.')
    email = email_address(data.get('email'))
    password = password_check(data.get('password'))
    if email == LOCAL_ADMIN_EMAIL:
        raise APIError(409, 'EMAIL_ALREADY_EXISTS', 'Địa chỉ email đã được dành riêng.')
    return _create_user(full_name, email, password, role=role)


def _create_user(full_name, email, password, *, role):
    if db.session.scalar(select(User.id).where(User.email == email)):
        raise APIError(409, 'EMAIL_ALREADY_EXISTS', 'Địa chỉ email đã được sử dụng.')
    free = db.session.scalar(select(Plan).where(Plan.code == 'free', Plan.is_active.is_(True)))
    if not free:
        raise APIError(503, 'SERVICE_UNAVAILABLE', 'Gói Free chưa được khởi tạo.')
    user = User(full_name=full_name, email=email, role=role, password_hash=generate_password_hash(password))
    try:
        db.session.add(user)
        db.session.flush()
        db.session.add(StorageUsage(user_id=user.id, used_bytes=0, reserved_bytes=0))
        db.session.add(Subscription(user_id=user.id, plan_id=free.id, quota_bytes=free.quota_bytes,
                                    status='active', started_at=utcnow()))
        db.session.commit()
    except Exception:
        db.session.rollback()
        # Unique email constraint handles concurrent registration attempts.
        if db.session.scalar(select(User.id).where(User.email == email)):
            raise APIError(409, 'EMAIL_ALREADY_EXISTS', 'Địa chỉ email đã được sử dụng.')
        raise
    return user


def account_active(user):
    if user is None or user.status != 'active':
        return False
    if user.email == LOCAL_ADMIN_EMAIL and user.role == 'admin':
        return current_app.config['LOCAL_ADMIN']
    return True


def authenticate(data):
    login = data.get('email')
    alias = isinstance(login, str) and login.strip().lower() == 'admin'
    email = LOCAL_ADMIN_EMAIL if alias else email_address(login)
    pwd = data.get('password')
    user = db.session.scalar(select(User).where(User.email == email))
    if (not account_active(user)
            or (alias and (user.role != 'admin' or user.email != LOCAL_ADMIN_EMAIL))
            or not isinstance(pwd, str) or not check_password_hash(user.password_hash, pwd)):
        raise APIError(401, 'INVALID_CREDENTIALS', 'Thông tin đăng nhập không chính xác.')
    return user
