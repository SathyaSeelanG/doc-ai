"""Add soft-delete columns to documents table

Revision ID: 004_soft_delete
Revises: 003_add_version_numbers
Create Date: 2026-02-21 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '004_soft_delete'
down_revision: Union[str, None] = '003_add_version_numbers'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('documents') as batch_op:
        batch_op.add_column(sa.Column('is_deleted', sa.Boolean, nullable=False, server_default='0'))
        batch_op.add_column(sa.Column('deleted_at', sa.DateTime, nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('documents') as batch_op:
        batch_op.drop_column('deleted_at')
        batch_op.drop_column('is_deleted')
