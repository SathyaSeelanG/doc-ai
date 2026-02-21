"""Add version_number column to document_versions

Revision ID: 003_add_version_numbers
Revises: 002_confidence_float
Create Date: 2026-02-21 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '003_add_version_numbers'
down_revision: Union[str, None] = '002_confidence_float'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('document_versions') as batch_op:
        batch_op.add_column(sa.Column('version_number', sa.Integer, nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('document_versions') as batch_op:
        batch_op.drop_column('version_number')
