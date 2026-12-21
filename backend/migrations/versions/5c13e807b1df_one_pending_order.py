"""Limit each account to one pending order while retaining billing history."""
from alembic import op
import sqlalchemy as sa

revision = '5c13e807b1df'
down_revision = 'c278566040ff'
branch_labels = None
depends_on = None

INDEX = 'uq_orders_pending_user'


def upgrade():
    conn = op.get_bind()
    # Keep only the latest unpaid order. Older drafts predating a successful
    # purchase are history too, even when the user has no newer pending order.
    duplicates = conn.execute(sa.text("""
        SELECT id FROM (
            SELECT id, status, ROW_NUMBER() OVER (
                PARTITION BY user_id ORDER BY created_at DESC,
                CASE WHEN status = 'paid' THEN 0 ELSE 1 END, id DESC
            ) AS row_num
            FROM orders WHERE status IN ('paid', 'pending')
        ) AS ranked WHERE row_num > 1 AND status = 'pending'
    """)).scalars().all()
    if duplicates:
        conn.execute(sa.text("UPDATE orders SET status='archived' WHERE id=:oid AND status='pending'"),
                     [{'oid': oid} for oid in duplicates])

    # MySQL DDL can commit independently; allow retry after an interrupted upgrade.
    if 'pending_user_id' not in {c['name'] for c in sa.inspect(conn).get_columns('orders')}:
        op.add_column('orders', sa.Column('pending_user_id', sa.CHAR(36), sa.Computed(
            "CASE WHEN status = 'pending' THEN user_id ELSE NULL END", persisted=False)))
    if INDEX not in {i['name'] for i in sa.inspect(conn).get_indexes('orders')}:
        op.create_index(INDEX, 'orders', ['pending_user_id'], unique=True)


def downgrade():
    op.drop_index(INDEX, table_name='orders')
    op.drop_column('orders', 'pending_user_id')
    op.execute("UPDATE orders SET status='pending' WHERE status='archived'")
