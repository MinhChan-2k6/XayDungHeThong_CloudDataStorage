import secrets
from datetime import timedelta
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from app.extensions import db
from app.models import Plan, Subscription, Order, Invoice, StorageUsage, User, Payment
from app.models.user import utcnow
from app.services.quota_service import ensure_subscription
from app.utils.errors import APIError
from app.utils.validators import require_uuid


def paid_plan(plan_id):
    plan = db.session.get(Plan, require_uuid(plan_id))
    if not plan or not plan.is_active:
        raise APIError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy gói dịch vụ.')
    if plan.price_vnd <= 0 or not plan.duration_days or plan.code == 'free':
        raise APIError(422, 'INVALID_FIELD', 'Gói miễn phí không cần thanh toán.')
    return plan


def pending_order(user_id):
    return db.session.scalar(select(Order).where(Order.pending_user_id == user_id))


def existing_order(order, plan_id):
    if order.plan_id != plan_id:
        raise APIError(409, 'PENDING_ORDER', 'Bạn đã có một đơn chưa thanh toán.',
                       {'order_id': order.id})
    return order, False


def set_plan(order, plan):
    order.plan_id = plan.id
    order.amount_vnd = plan.price_vnd
    order.quota_bytes = plan.quota_bytes
    order.duration_days = plan.duration_days


def new_order(user_id, plan_id):
    plan_id = require_uuid(plan_id)
    current = pending_order(user_id)
    if current:
        return existing_order(current, plan_id)
    plan = paid_plan(plan_id)
    order = Order(user_id=user_id, order_code='CDS'+secrets.token_hex(12).upper(), status='pending')
    set_plan(order, plan)
    db.session.add(order)
    try:
        db.session.commit()
    except IntegrityError:
        # A concurrent request may have claimed this user's single pending slot.
        db.session.rollback()
        current = pending_order(user_id)
        if not current:
            raise
        return existing_order(current, plan_id)
    return order, True


def change_order_plan(user_id, order_id, plan_id):
    order = db.session.scalar(select(Order).where(
        Order.id == require_uuid(order_id), Order.user_id == user_id).with_for_update())
    if not order:
        raise APIError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy đơn hàng.')
    # Checkout locks the same order before writing a VNPay transaction.
    if order.status != 'pending' or latest_payment(order.id, lock=True) is not None:
        raise APIError(409, 'INVALID_STATE', 'Chỉ có thể đổi gói khi chưa mở phiên thanh toán.')
    set_plan(order, paid_plan(plan_id))
    db.session.commit()
    return order


def cancel_order(user_id, order_id):
    # Serialize with checkout and IPN. Never trust a status from the browser.
    order = db.session.scalar(select(Order).where(
        Order.id == require_uuid(order_id), Order.user_id == user_id
    ).with_for_update().execution_options(populate_existing=True))
    if not order:
        raise APIError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy đơn hàng.')
    if order.status == 'cancelled':
        return order
    if order.status != 'pending' or order.paid_at is not None:
        raise APIError(409, 'INVALID_STATE', 'Chỉ có thể hủy đơn chưa thanh toán.')
    attempts = db.session.scalars(select(Payment).where(
        Payment.order_id == order.id).with_for_update().execution_options(populate_existing=True))
    now = utcnow()
    for payment in attempts:
        if payment.status == 'paid' or payment.paid_at is not None:
            raise APIError(409, 'INVALID_STATE', 'Giao dịch đã được thanh toán.')
        if payment.status == 'pending' and payment.created_at + CHECKOUT_TTL > now:
            raise APIError(409, 'CHECKOUT_ACTIVE', 'Phiên VNPay vẫn còn hiệu lực. Hãy chờ kết quả hoặc hết phiên rồi kiểm tra lại.')
    order.status = 'cancelled'
    db.session.commit()
    return order


def order_for_user(user_id, order_id):
    order = db.session.scalar(select(Order).where(Order.id == require_uuid(order_id), Order.user_id == user_id))
    if not order:
        raise APIError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy đơn hàng.')
    return order


CHECKOUT_TTL = timedelta(minutes=15)


def latest_payment(order_id, *, lock=False):
    query = (select(Payment).where(Payment.order_id == order_id)
             .order_by(Payment.created_at.desc(), Payment.id.desc()).limit(1))
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return db.session.scalar(query)


def payment_state(order, payment):
    # Only the verified IPN can mark the order paid. A timeout is not proof of failure.
    if order.status != 'pending':
        return order.status
    if not payment:
        return 'not_started'
    if payment.status == 'failed':
        return 'failed'
    if payment.created_at + CHECKOUT_TTL <= utcnow():
        return 'unconfirmed'
    return 'waiting'


def activate_after_payment(order):
    """Only called by a verified, successful IPN with an order row lock."""
    if order.status == 'paid':
        return
    now = utcnow()
    # Lock user and retire the previous subscription before applying paid entitlement.
    db.session.scalar(select(User).where(User.id == order.user_id).with_for_update())
    current = db.session.scalar(select(Subscription).where(
        Subscription.user_id == order.user_id, Subscription.status == 'active').with_for_update())
    if current:
        current.status = 'ended'
        current.ended_at = now
        db.session.flush()
    db.session.add(Subscription(user_id=order.user_id, plan_id=order.plan_id, order_id=order.id,
                                quota_bytes=order.quota_bytes, status='active', started_at=now,
                                expires_at=now + timedelta(days=order.duration_days)))
    order.status = 'paid'
    order.paid_at = now
    db.session.add(Invoice(order_id=order.id, invoice_no='CDSINV'+secrets.token_hex(12).upper(),
                           amount_vnd=order.amount_vnd, status='issued', issued_at=now))


def subscription_for_user(user_id):
    active = ensure_subscription(user_id)
    plan = db.session.get(Plan, active.plan_id)
    usage = db.session.get(StorageUsage, user_id)
    result = active.to_dict(plan, usage.used_bytes)
    db.session.commit()
    return result
