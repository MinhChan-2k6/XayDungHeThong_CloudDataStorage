from datetime import timedelta
from urllib.parse import parse_qs, urlsplit
import pytest
from sqlalchemy import select
from conftest import register, login
from app.extensions import db
from app.models import Payment
from app.services.vnpay_service import sign


@pytest.fixture()
def order(app, client, csrf):
    app.config.update(VNPAY_TMN_CODE='TEST', VNPAY_HASH_SECRET='test-key',
                      VNPAY_RETURN_URL='https://example.org/return')
    register(client, csrf, 'owner@example.org')
    login(client, csrf, 'owner@example.org')
    plan = next(p for p in client.get('/api/v1/plans').json['data'] if p['code'] == 'basic')
    return client.post('/api/v1/billing/orders', json={'plan_id':plan['id']},
                       headers={'X-CSRF-Token':csrf()}).json['data']['id']


def start(client, csrf, order):
    res = client.post('/api/v1/payments/vnpay/checkout', json={'order_id':order},
                      headers={'X-CSRF-Token':csrf()})
    assert res.status_code == 200
    return parse_qs(urlsplit(res.json['data']['checkout_url']).query)['vnp_TxnRef'][0]


def notify(client, ref, code):
    data = dict(vnp_TmnCode='TEST', vnp_TxnRef=ref, vnp_Amount='1000000',
                vnp_ResponseCode=code, vnp_TransactionStatus=code, vnp_TransactionNo='765'+code)
    data['vnp_SecureHash'] = sign(data, 'test-key')
    return client.get('/api/v1/payments/vnpay/ipn', query_string=data).json['RspCode']


def test_retry_and_invoice(client, csrf, order):
    path = '/api/v1/billing/orders/' + order
    assert client.get(path).json['data']['payment_state'] == 'not_started'
    first = start(client, csrf, order)
    assert start(client, csrf, order) == first
    assert client.get(path).json['data']['payment_state'] == 'waiting'
    assert notify(client, first, '24') == '00'
    assert client.get(path).json['data']['payment_state'] == 'failed'
    assert not client.get('/api/v1/billing/invoices').json['data']
    second = start(client, csrf, order)
    assert first != second
    assert notify(client, second, '00') == '00'
    assert notify(client, second, '00') == '02'
    info = client.get(path).json['data']
    assert info['payment_state'] == 'paid'
    assert client.get('/api/v1/billing/orders').json['data'] == [info]
    receipt = '/api/v1/billing/invoices/' + info['invoice_id']
    data = client.get(receipt).json['data']
    assert data['plan_name'] == 'Basic' and data['order_code'] == info['order_code']
    assert data['invoice_no'] and data['amount_vnd'] == 10000
    assert client.get('/api/v1/billing/invoices').json['data'] == [data]
    assert client.post('/api/v1/payments/vnpay/checkout', json={'order_id':order},
                       headers={'X-CSRF-Token':csrf()}).status_code == 409
    register(client, csrf, 'other@example.org')
    login(client, csrf, 'other@example.org')
    assert client.get(receipt).status_code == client.get(path).status_code == 404
    assert not client.get('/api/v1/billing/invoices').json['data']


def test_expired_checkout_is_not_paid(app, client, csrf, order):
    first = start(client, csrf, order)
    with app.app_context():
        payment = db.session.scalar(select(Payment).where(Payment.txn_ref == first))
        payment.created_at -= timedelta(minutes=16)
        db.session.commit()
    info = client.get('/api/v1/billing/orders/' + order).json['data']
    assert info['payment_state'] == 'unconfirmed' and not info['invoice_id']
    assert info['status'] == 'pending'
    assert client.get('/api/v1/billing/subscription').json['data']['plan']['code'] == 'free'


def test_no_sandbox_settings(app, client, csrf, order):
    app.config.update(VNPAY_HASH_SECRET='')
    res = client.post('/api/v1/payments/vnpay/checkout', json={'order_id':order},
                      headers={'X-CSRF-Token':csrf()})
    assert res.status_code == 503
    assert client.get('/api/v1/billing/orders/' + order).json['data']['payment_state'] == 'not_started'
