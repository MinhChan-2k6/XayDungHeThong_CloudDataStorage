from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
import pytest
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from conftest import register, login
from app.extensions import db
from app.models import Order, Plan, Payment
from app.services.billing_service import new_order
from app.services.vnpay_service import sign

ORDERS = '/api/v1/billing/orders'
PAY = '/api/v1/payments/vnpay/checkout'


@pytest.fixture()
def buyer(client, csrf):
    email = 'buyer@example.org'
    register(client, csrf, email)
    uid = login(client, csrf, email).json['data']['user']['id']
    plans = {p['code']:p['id'] for p in client.get('/api/v1/plans').json['data']}
    return uid, plans


def post(client, csrf, plan):
    return client.post(ORDERS, json={'plan_id':plan}, headers={'X-CSRF-Token':csrf()})


def test_reuse_across_plans_and_accounts(client, csrf, buyer):
    _, plans = buyer
    assert client.get(ORDERS+'/pending').json['data'] is None
    first = post(client, csrf, plans['basic'])
    assert first.status_code == 201
    oid = first.json['data']['id']
    for _ in range(6):
        again = post(client, csrf, plans['basic'])
        assert again.status_code == 200 and again.json['data']['id'] == oid
    conflict = post(client, csrf, plans['vip'])
    assert conflict.status_code == 409 and conflict.json['error']['details']['order_id'] == oid
    assert client.get(ORDERS).json['meta']['total'] == 1
    assert client.get(ORDERS+'/pending').json['data']['id'] == oid
    register(client, csrf, 'other@example.org')
    login(client, csrf, 'other@example.org')
    assert client.get(ORDERS+'/pending').json['data'] is None
    assert client.patch(ORDERS+'/'+oid, json={'plan_id':plans['vip']},
                        headers={'X-CSRF-Token':csrf()}).status_code == 404
    assert post(client, csrf, plans['vip']).status_code == 201


def test_change_before_checkout_and_release_after_payment(app, client, csrf, buyer):
    app.config.update(VNPAY_TMN_CODE='TEST', VNPAY_HASH_SECRET='test-key',
                      VNPAY_RETURN_URL='https://example.org/return')
    _, plans = buyer
    oid = post(client, csrf, plans['basic']).json['data']['id']
    headers = {'X-CSRF-Token':csrf()}
    change = client.patch(ORDERS+'/'+oid, json={'plan_id':plans['vip'], 'amount_vnd':1}, headers=headers)
    assert change.status_code == 200
    assert change.json['data']['id'] == oid and change.json['data']['amount_vnd'] == 20000
    assert client.get(ORDERS).json['meta']['total'] == 1
    stale = client.post(PAY, json={'order_id':oid,'plan_id':plans['basic']}, headers=headers)
    assert stale.status_code == 409 and stale.json['error']['code'] == 'ORDER_CHANGED'
    assert client.post(PAY, json={'order_id':oid,'plan_id':plans['vip']}, headers=headers).status_code == 200
    assert client.patch(ORDERS+'/'+oid, json={'plan_id':plans['basic']}, headers=headers).status_code == 409
    assert post(client, csrf, plans['basic']).status_code == 409
    with app.app_context():
        ref = db.session.scalar(select(Payment.txn_ref).where(Payment.order_id == oid))
    query = dict(vnp_TmnCode='TEST', vnp_TxnRef=ref, vnp_Amount='2000000', vnp_ResponseCode='00',
                 vnp_TransactionStatus='00', vnp_TransactionNo='876523')
    query['vnp_SecureHash'] = sign(query, 'test-key')
    assert client.get('/api/v1/payments/vnpay/ipn', query_string=query).json['RspCode']=='00'
    assert client.get(ORDERS+'/pending').json['data'] is None
    assert post(client, csrf, plans['basic']).status_code == 201
    assert client.get(ORDERS).json['meta']['total'] == 2
    assert client.get('/api/v1/billing/invoices').json['meta']['total'] == 1


def test_database_prevents_duplicate(app, buyer):
    user, plans = buyer
    with app.app_context():
        new_order(user, plans['basic'])
        db.session.add(Order(user_id=user, plan_id=plans['vip'], order_code='duplicate',
                             amount_vnd=20000, quota_bytes=123, duration_days=30, status='pending'))
        with pytest.raises(IntegrityError):
            db.session.commit()
        db.session.rollback()
        assert db.session.scalar(select(func.count(Order.id))) == 1


def test_concurrent_orders(app, buyer):
    user, plans = buyer
    barrier = Barrier(8)
    def request_order(_):
        with app.app_context():
            barrier.wait(timeout=10)
            order, created = new_order(user, plans['basic'])
            return order.id, created
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(request_order, range(8)))
    assert len({row[0] for row in results}) == 1
    assert sum(row[1] for row in results) == 1
