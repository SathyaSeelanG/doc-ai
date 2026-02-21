"""Add compound indexes for timestamp-ordered queries

Revision ID: 005_compound_indexes
Revises: 004_soft_delete
Create Date: 2026-02-21 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op


revision: str = '005_compound_indexes'
down_revision: Union[str, None] = '004_soft_delete'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index(
        'ix_ai_interactions_doc_timestamp',
        'ai_interactions',
        ['doc_id', 'timestamp'],
    )
    op.create_index(
        'ix_document_versions_doc_created',
        'document_versions',
        ['doc_id', 'created_at'],
    )
    op.create_index(
        'ix_chat_messages_doc_timestamp',
        'chat_messages',
        ['doc_id', 'timestamp'],
    )
    op.create_index(
        'ix_generated_images_doc_id',
        'generated_images',
        ['doc_id'],
    )


def downgrade() -> None:
    op.drop_index('ix_generated_images_doc_id', table_name='generated_images')
    op.drop_index('ix_chat_messages_doc_timestamp', table_name='chat_messages')
    op.drop_index('ix_document_versions_doc_created', table_name='document_versions')
    op.drop_index('ix_ai_interactions_doc_timestamp', table_name='ai_interactions')
