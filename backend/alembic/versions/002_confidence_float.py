"""Change ai_interactions.confidence from Integer (0-100) to Float (0.0-1.0)

Revision ID: 002_confidence_float
Revises: 001_initial_schema
Create Date: 2026-02-21 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '002_confidence_float'
down_revision: Union[str, None] = '001_initial_schema'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add a new float column, populate it, drop the old integer column,
    # then rename — works on SQLite which doesn't support ALTER COLUMN TYPE.
    with op.batch_alter_table('ai_interactions') as batch_op:
        batch_op.add_column(sa.Column('confidence_float', sa.Float, nullable=True))

    op.execute(
        "UPDATE ai_interactions SET confidence_float = CAST(confidence AS FLOAT) / 100.0"
    )

    with op.batch_alter_table('ai_interactions') as batch_op:
        batch_op.drop_column('confidence')
        batch_op.alter_column('confidence_float', new_column_name='confidence',
                              existing_type=sa.Float, nullable=True,
                              server_default='0.9')


def downgrade() -> None:
    with op.batch_alter_table('ai_interactions') as batch_op:
        batch_op.add_column(sa.Column('confidence_int', sa.Integer, nullable=True))

    op.execute(
        "UPDATE ai_interactions SET confidence_int = CAST(confidence * 100 AS INTEGER)"
    )

    with op.batch_alter_table('ai_interactions') as batch_op:
        batch_op.drop_column('confidence')
        batch_op.alter_column('confidence_int', new_column_name='confidence',
                              existing_type=sa.Integer, nullable=True,
                              server_default='90')
