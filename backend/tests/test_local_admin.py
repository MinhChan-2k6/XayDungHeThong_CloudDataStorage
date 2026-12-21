from sqlalchemy import select, func
from werkzeug.security import check_password_hash
from app.extensions import db
from app.models import User, StorageUsage, Subscription
from app.services.auth_service import LOCAL_ADMIN_EMAIL
from conftest import register, login


def seed(app, enabled=True):
    app.config.update(LOCAL_ADMIN=enabled)
    result = app.test_cli_runner().invoke(args=['seed-plans'])
    assert result.exit_code == 0, result.exception


def test_local_admin_bootstrap(app, client, csrf):
    seed(app, False)
    assert client.get("/api/v1/auth/me").status_code == 401
    assert login(client, csrf, 'admin', 'admin').status_code == 401
    assert register(client, csrf, LOCAL_ADMIN_EMAIL).status_code == 409
    seed(app)
    seed(app)
    with app.app_context():
        user = db.session.scalars(select(User)).one()
        assert user.role == 'admin' and user.status == 'active'
        assert user.password_hash != 'admin' and check_password_hash(user.password_hash, 'admin')
        assert db.session.get(StorageUsage, user.id).used_bytes == 0
        assert db.session.scalar(select(func.count(Subscription.id))) == 1
    assert login(client, csrf, 'admin', 'wrong').status_code == 401
    assert client.get('/api/v1/admin/users').status_code == 401
    assert login(client, csrf, 'admin', 'admin').json['data']['user']['role'] == 'admin'
    assert client.get('/api/v1/admin/metrics').json['data']['users'] == 1
    assert client.get('/api/v1/admin/payments').json['data'] == []
    assert client.post('/api/v1/users/me/change-password',
                       json={'current_password':'admin', 'new_password':'Changed123'},
                       headers={'X-CSRF-Token':csrf()}).status_code == 200
    assert client.post('/api/v1/auth/logout', headers={'X-CSRF-Token':csrf()}).status_code == 200
    seed(app)
    assert login(client, csrf, 'admin', 'admin').status_code == 401
    assert login(client, csrf, 'admin', 'Changed123').status_code == 200
    seed(app, False)
    assert client.get("/api/v1/auth/me").status_code == 401
    assert login(client, csrf, 'admin', 'Changed123').status_code == 401
    assert login(client, csrf, LOCAL_ADMIN_EMAIL, 'Changed123').status_code == 401


def test_admin_access_and_creation(app, client, csrf):
    seed(app)
    data = {'full_name':'New Admin', 'email':'staff@example.org', 'password':'Password123'}
    def post(path, payload):
        return client.post('/api/v1/' + path, json=payload, headers={'X-CSRF-Token':csrf()})
    assert post('admin/admins', data).status_code == 401
    public = post('auth/register', dict(data, email='user@example.org', role='admin'))
    assert public.json['data']['user']['role'] == 'user'
    assert login(client, csrf, 'user@example.org').status_code == 200
    assert post('admin/admins', data).status_code == 403
    for path in ['users','metrics','plans','payments']:
        assert client.get('/api/v1/admin/'+path+'?preview=1').status_code == 403
    owner = login(client, csrf, 'admin', 'admin').json['data']['user']
    assert post('admin/admins', dict(data, password='admin')).status_code == 422
    staff = post('admin/admins', data)
    assert staff.status_code == 201 and staff.json['data']['role'] == 'admin'
    assert post('admin/admins', data).status_code == 409
    assert login(client, csrf, data['email']).json['data']['user']['role'] == 'admin'
    users = client.get('/api/v1/admin/users').json['data']
    assert len(users) == 3 and all(u['plan_id'] and u['files'] == 0 for u in users)
    assert client.patch('/api/v1/admin/users/'+owner['id'], json={'status':'disabled'},
                        headers={'X-CSRF-Token':csrf()}).status_code == 200
    seed(app)
    assert login(client, csrf, 'admin', 'admin').status_code == 401
