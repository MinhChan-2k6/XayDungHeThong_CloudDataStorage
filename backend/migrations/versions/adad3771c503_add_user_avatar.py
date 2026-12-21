"""add user avatar
Revision ID: adad3771c503
Revises: 0001_initial
Create Date: 2026-12-17 15:14:27.418328
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql
revision = 'adad3771c503'
down_revision = '0001_initial'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('users', sa.Column('avatar', sa.LargeBinary().with_variant(mysql.MEDIUMBLOB(), 'mysql'), nullable=True))


def downgrade():
    op.drop_column('users', 'avatar')
