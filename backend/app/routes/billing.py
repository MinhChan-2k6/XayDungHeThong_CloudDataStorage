from sqlalchemy import select, func
from app.extensions import db
from app.models import Order, Plan, Invoice
from app.routes import api
from app.services.billing_service import (new_order, subscription_for_user,
                                          latest_payment, payment_state, pending_order, change_order_plan, cancel_order)
from app.utils.errors import APIError, ok
from app.utils.security import current_user, login_required
from app.utils.validators import json_object, pagination, require_uuid


def order_data(order, plan_name, invoice_id):
    payment = latest_payment(order.id) if order.status == 'pending' else None
    return dict(order.to_dict(plan_name), order_code=order.order_code,
                payment_state=payment_state(order, payment), invoice_id=invoice_id)


def order_query(user_id):
    return (select(Order, Plan.name, Invoice.id).join(Plan, Plan.id == Order.plan_id)
            .outerjoin(Invoice, Invoice.order_id == Order.id).where(Order.user_id == user_id))


@api.get('/billing/subscription')
@login_required
def subscription():
    return ok(subscription_for_user(current_user().id))


@api.post('/billing/orders')
@login_required
def buy_plan():
    data = json_object()
    order, created = new_order(current_user().id, data.get('plan_id'))
    return ok(order.to_dict(), 201 if created else 200)


@api.get('/billing/orders/pending')
@login_required
def open_order():
    order = pending_order(current_user().id)
    if order is None:
        return ok(None)
    return ok(order_data(order, db.session.get(Plan, order.plan_id).name, None))


@api.patch('/billing/orders/<order_id>')
@login_required
def switch_plan(order_id):
    order = change_order_plan(current_user().id, order_id, json_object().get('plan_id'))
    return ok(order.to_dict())


@api.post('/billing/orders/<order_id>/cancel')
@login_required
def cancel_unpaid(order_id):
    order = cancel_order(current_user().id, order_id)
    return ok(order_data(order, db.session.get(Plan, order.plan_id).name, None))


@api.get('/billing/orders')
@login_required
def orders():
    user_id = current_user().id
    page, size = pagination()
    q = order_query(user_id)
    count = db.session.scalar(select(func.count()).select_from(Order).where(Order.user_id == user_id))
    rows = db.session.execute(q.order_by(Order.created_at.desc(), Order.id).offset((page-1)*size).limit(size)).all()
    return ok([order_data(*row) for row in rows], meta={'page':page,'page_size':size,'total':count})


@api.get('/billing/orders/<order_id>')
@login_required
def get_order(order_id):
    row = db.session.execute(order_query(current_user().id).where(Order.id == require_uuid(order_id))).first()
    if not row:
        raise APIError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy đơn hàng.')
    return ok(order_data(*row))


def invoice_query(user_id):
    return (select(Invoice, Order.order_code, Plan.name)
            .join(Order, Invoice.order_id == Order.id).join(Plan, Plan.id == Order.plan_id)
            .where(Order.user_id == user_id))


def invoice_data(invoice, code, plan_name):
    return dict(invoice.to_dict(), invoice_no=invoice.invoice_no, order_code=code, plan_name=plan_name)


@api.get('/billing/invoices')
@login_required
def invoices():
    user_id = current_user().id
    page, size = pagination()
    q = invoice_query(user_id)
    count = db.session.scalar(select(func.count()).select_from(Invoice).join(Order, Invoice.order_id==Order.id).where(Order.user_id == user_id))
    rows = db.session.execute(q.order_by(Invoice.issued_at.desc(), Invoice.id).offset((page-1)*size).limit(size)).all()
    return ok([invoice_data(*r) for r in rows], meta={'page':page,'page_size':size,'total':count})


@api.get('/billing/invoices/<invoice_id>')
@login_required
def invoice_detail(invoice_id):
    row = db.session.execute(invoice_query(current_user().id).where(Invoice.id == require_uuid(invoice_id))).first()
    if not row:
        raise APIError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy biên nhận.')
    return ok(invoice_data(*row))
