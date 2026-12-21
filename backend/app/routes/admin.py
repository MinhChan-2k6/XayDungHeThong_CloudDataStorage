from flask import current_app
from sqlalchemy import select,func
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from app.models.user import utcnow
from app.extensions import db
from app.models import User,File,Plan,StorageUsage,Subscription,Order,Payment,Invoice
from app.routes import api
from app.utils.errors import APIError,ok
from app.utils.security import admin_required,current_user
from app.utils.validators import json_object, pagination, require_uuid, iso
from app.services.auth_service import register


DEFAULT_CODES = frozenset({'free', 'basic', 'vip'})


def plan_payload(data, current=None):
    code=data.get('code',current.code if current else None)
    name=data.get('name',current.name if current else None)
    quota=data.get('quota_bytes',current.quota_bytes if current else None)
    price=data.get('price_vnd',current.price_vnd if current else None)
    duration=data.get('duration_days',current.duration_days if current else None)
    active=data.get('is_active',current.is_active if current else True)
    if not isinstance(code,str) or not code.isascii() or not code.islower() or not code.replace('_','').isalnum() or len(code)>32:
        raise APIError(422,'INVALID_FIELD','Mã gói không hợp lệ.')
    if code in DEFAULT_CODES and (current is None or current.code != code):
        raise APIError(409, 'INVALID_STATE', 'Mã gói này dành riêng cho hệ thống.')
    if current is not None and current.code in DEFAULT_CODES and code != current.code:
        raise APIError(409, 'INVALID_STATE', 'Không thể đổi mã gói mặc định.')
    if not isinstance(name,str) or not name.strip() or len(name)>80:
        raise APIError(422,'INVALID_FIELD','Tên gói không hợp lệ.')
    if type(quota) is not int or quota<=0 or type(price) is not int or price<0:
        raise APIError(422,'INVALID_FIELD','Giá hoặc dung lượng không hợp lệ.')
    if type(active) is not bool or ((duration is None) != (price==0)) or (duration is not None and (type(duration) is not int or duration<=0)):
        raise APIError(422,'INVALID_FIELD','Thời hạn gói không hợp lệ.')
    return dict(code=code,name=name.strip(),quota_bytes=quota,price_vnd=price,duration_days=duration,is_active=active)


@api.get('/admin/users')
@admin_required
def users():
    page, size = pagination()
    files = (select(func.count(File.id))
             .where(File.user_id == User.id, File.storage_state == 'ready').scalar_subquery())
    query = (select(User, StorageUsage.used_bytes, Subscription.plan_id, files)
             .outerjoin(StorageUsage, StorageUsage.user_id == User.id)
             .outerjoin(Subscription, Subscription.active_user_id == User.id)
             .order_by(User.created_at.desc(), User.id)
             .offset((page - 1) * size).limit(size))
    rows = [dict(user.to_dict(), used_bytes=used or 0, plan_id=plan_id, files=count)
            for user, used, plan_id, count in db.session.execute(query)]
    return ok(rows, meta={'page': page, 'page_size': size,
                          'total': db.session.scalar(select(func.count(User.id)))})


@api.post('/admin/admins')
@admin_required
def add_admin():
    user = register(json_object(), role='admin')
    return ok(user.to_dict(), 201)


@api.get('/admin/payments')
@admin_required
def admin_payments():
    # Read only. Payment status is still determined by the existing VNPay flow.
    page, size = pagination()
    query = (select(Payment, Order, Plan.name, Invoice.invoice_no)
             .join(Order, Order.id == Payment.order_id)
             .join(Plan, Plan.id == Order.plan_id)
             .outerjoin(Invoice, Invoice.order_id == Order.id)
             .order_by(Payment.created_at.desc(), Payment.id)
             .offset((page - 1) * size).limit(size))
    rows = [dict(id=p.id, order_code=o.order_code, user_id=o.user_id,
                 plan_id=o.plan_id, plan=name, amount_vnd=p.amount_vnd,
                 provider=p.provider, status=p.status, txn_ref=p.txn_ref,
                 provider_txn_no=p.provider_txn_no, created_at=iso(p.created_at),
                 paid_at=iso(p.paid_at), invoice_no=invoice_no if p.status == 'paid' else None)
            for p, o, name, invoice_no in db.session.execute(query)]
    return ok(rows, meta={'page': page, 'page_size': size,
                          'total': db.session.scalar(select(func.count(Payment.id)))})


@api.patch('/admin/users/<user_id>')
@admin_required
def patch_user(user_id):
    user=db.session.get(User,require_uuid(user_id))
    if not user:
        raise APIError(404,'RESOURCE_NOT_FOUND','Không tìm thấy người dùng.')
    if user.id==current_user().id:
        raise APIError(409,'INVALID_STATE','Không thể tự khóa tài khoản của mình.')
    status=json_object().get('status')
    if status not in ('active','disabled'):
        raise APIError(422,'INVALID_FIELD','Trạng thái không hợp lệ.')
    user.status=status
    db.session.commit()
    return ok(user.to_dict())


def deletion_reason(plan, subscriptions=None, orders=None):
    if plan.code in DEFAULT_CODES:
        return 'Không thể xóa gói mặc định của hệ thống.'
    if plan.is_active:
        return 'Hãy ẩn gói trước khi xóa.'
    if subscriptions is None or orders is None:
        # Recheck current references under the plan lock on DELETE. Payments
        # and invoices always belong to an order, including archived orders.
        subscriptions = db.session.scalar(plan_count(Subscription, plan.id).with_for_update())
        orders = db.session.scalar(plan_count(Order, plan.id).with_for_update())
    if subscriptions or orders:
        return (f'Gói này có {subscriptions} lượt đăng ký và {orders} đơn hàng. '
                'Hãy giữ gói ở trạng thái ẩn để bảo toàn lịch sử.')
    return None


def plan_count(model, plan_id):
    return select(func.count(model.id)).where(model.plan_id == plan_id)


def admin_plan_rows(plan_id=None):
    # Independent counts avoid multiplying rows when both tables reference a plan.
    subscriptions = plan_count(Subscription, Plan.id).scalar_subquery()
    orders = plan_count(Order, Plan.id).scalar_subquery()
    query = select(Plan, subscriptions, orders).order_by(Plan.price_vnd)
    if plan_id is not None:
        query = query.where(Plan.id == plan_id)
    for plan, sub_count, order_count in db.session.execute(query):
        reason = deletion_reason(plan, sub_count, order_count)
        yield dict(plan.to_dict(), can_delete=reason is None, delete_reason=reason)


def saved_plan(plan):
    data = next(admin_plan_rows(plan.id), None)
    if data is None:
        raise APIError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy gói.')
    return data


@api.get('/admin/plans')
@admin_required
def plans():
    return ok(list(admin_plan_rows()))


@api.post('/admin/plans')
@admin_required
def add_plan():
    data=plan_payload(json_object())
    if db.session.scalar(select(Plan.id).where(Plan.code==data['code'])):
        raise APIError(409,'DUPLICATE_NAME','Mã gói đã tồn tại.')
    plan=Plan(**data)
    db.session.add(plan)
    db.session.flush()
    result = saved_plan(plan)
    db.session.commit()
    return ok(result,201)


@api.patch('/admin/plans/<plan_id>')
@admin_required
def update_plan(plan_id):
    plan=db.session.scalar(select(Plan).where(Plan.id == require_uuid(plan_id)).with_for_update())
    if not plan:
        raise APIError(404,'RESOURCE_NOT_FOUND','Không tìm thấy gói.')
    data=json_object()
    if plan.code=='free' and (('code' in data and data['code'] != 'free') or 'price_vnd' in data or 'duration_days' in data or data.get('is_active') is False):
        raise APIError(409,'INVALID_STATE','Gói Free phải miễn phí và luôn có sẵn.')
    values=plan_payload(data,plan)
    if db.session.scalar(select(Plan.id).where(Plan.code==values['code'],Plan.id!=plan.id)):
        raise APIError(409,'DUPLICATE_NAME','Mã gói đã tồn tại.')
    for k,v in values.items():
        setattr(plan,k,v)
    db.session.flush()
    result = saved_plan(plan)
    db.session.commit()
    return ok(result)


@api.delete('/admin/plans/<plan_id>')
@admin_required
def delete_plan(plan_id):
    admin_id = current_user().id
    plan_id = require_uuid(plan_id)
    code = name = None
    outcome = 'error'
    try:
        plan = db.session.scalar(select(Plan).where(Plan.id == plan_id).with_for_update())
        if plan is None:
            raise APIError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy gói.')
        code, name = plan.code, plan.name
        reason = deletion_reason(plan)
        if reason:
            raise APIError(409, 'INVALID_STATE', reason)
        db.session.delete(plan)
        db.session.commit()
        outcome = 'deleted'
        return ok({'id': plan_id})
    except APIError as exc:
        db.session.rollback()
        outcome = exc.code
        raise
    except IntegrityError:
        db.session.rollback()
        outcome = 'reference_conflict'
        raise APIError(409, 'INVALID_STATE', 'Gói có dữ liệu liên quan nên không thể xóa.') from None
    except SQLAlchemyError:
        db.session.rollback()
        outcome = 'database_error'
        raise APIError(500, 'INTERNAL_ERROR', 'Không thể xóa gói. Vui lòng kiểm tra lại và thử lại.') from None
    finally:
        current_app.logger.warning(
            'delete_plan time=%s admin_id=%s plan_id=%s code=%r name=%r result=%s',
            iso(utcnow()), admin_id, plan_id, code, name, outcome)


@api.get('/admin/metrics')
@admin_required
def metrics():
    return ok({'users':db.session.scalar(select(func.count()).select_from(User)),
               'files':db.session.scalar(select(func.count()).select_from(File).where(File.storage_state=='ready')),
               'storage_bytes':db.session.scalar(select(func.coalesce(func.sum(StorageUsage.used_bytes),0)))})
