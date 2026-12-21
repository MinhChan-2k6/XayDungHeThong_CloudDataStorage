"""Record the latest access without inferring past activity from upload dates."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql

revision = '71b8adca6210'
down_revision = '5c13e807b1df'
branch_labels = None
depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    if 'last_accessed_at' not in {col['name'] for col in inspector.get_columns('files')}:
        dt = sa.DateTime().with_variant(mysql.DATETIME(fsp=6), 'mysql')
        op.add_column('files', sa.Column('last_accessed_at', dt, nullable=True))
    if 'ix_file_owner_access' not in {idx['name'] for idx in inspector.get_indexes('files')}:
        op.create_index('ix_file_owner_access', 'files', ['user_id', 'last_accessed_at', 'id'])


def downgrade():
    op.drop_index('ix_file_owner_access', table_name='files')
    op.drop_column('files', 'last_accessed_at')
