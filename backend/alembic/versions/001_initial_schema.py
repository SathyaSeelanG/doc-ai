"""Initial schema — all tables including document_indexes

Revision ID: 001_initial_schema
Revises: 
Create Date: 2026-01-01 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '001_initial_schema'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # --- documents ---
    op.create_table(
        'documents',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('title', sa.String(255), nullable=False, server_default='Untitled Document'),
        sa.Column('content', sa.Text, nullable=False, server_default=''),
        sa.Column('elements', sa.JSON, nullable=False),
        sa.Column('doc_metadata', sa.JSON),
        sa.Column('created_at', sa.DateTime, nullable=False),
        sa.Column('updated_at', sa.DateTime, nullable=False),
    )

    # --- document_versions ---
    op.create_table(
        'document_versions',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('doc_id', sa.String(36), sa.ForeignKey('documents.id', ondelete='CASCADE'), nullable=False),
        sa.Column('title', sa.String(255)),
        sa.Column('content', sa.Text),
        sa.Column('elements', sa.JSON),
        sa.Column('created_at', sa.DateTime, nullable=False),
    )
    op.create_index('ix_document_versions_doc_id', 'document_versions', ['doc_id'])

    # --- ai_interactions ---
    op.create_table(
        'ai_interactions',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('doc_id', sa.String(36), sa.ForeignKey('documents.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_command', sa.Text, nullable=False),
        sa.Column('action_taken', sa.String(100), nullable=False),
        sa.Column('target_element_id', sa.String(100)),
        sa.Column('changes_applied', sa.JSON),
        sa.Column('success', sa.Boolean, nullable=False, server_default='true'),
        sa.Column('error_message', sa.Text),
        sa.Column('confidence', sa.Integer, server_default='90'),
        sa.Column('timestamp', sa.DateTime, nullable=False),
    )
    op.create_index('ix_ai_interactions_doc_id', 'ai_interactions', ['doc_id'])

    # --- generated_images ---
    op.create_table(
        'generated_images',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('doc_id', sa.String(36), sa.ForeignKey('documents.id', ondelete='CASCADE')),
        sa.Column('prompt', sa.Text, nullable=False),
        sa.Column('image_url', sa.String(500), nullable=False),
        sa.Column('file_path', sa.String(500)),
        sa.Column('element_id', sa.String(100)),
        sa.Column('image_metadata', sa.JSON),
        sa.Column('created_at', sa.DateTime, nullable=False),
    )

    # --- document_indexes ---
    op.create_table(
        'document_indexes',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('doc_id', sa.String(36), sa.ForeignKey('documents.id', ondelete='CASCADE'),
                  nullable=False, unique=True),
        sa.Column('status', sa.String(20), nullable=False, server_default='idle'),
        sa.Column('chunks_count', sa.Integer, server_default='0'),
        sa.Column('last_indexed', sa.DateTime),
        sa.Column('error_message', sa.Text),
        sa.Column('created_at', sa.DateTime, nullable=False),
        sa.Column('updated_at', sa.DateTime, nullable=False),
    )
    op.create_index('ix_document_indexes_doc_id', 'document_indexes', ['doc_id'])

    # --- chat_messages ---
    op.create_table(
        'chat_messages',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('doc_id', sa.String(36), sa.ForeignKey('documents.id', ondelete='CASCADE'), nullable=False),
        sa.Column('role', sa.String(20), nullable=False),
        sa.Column('content', sa.Text, nullable=False),
        sa.Column('timestamp', sa.DateTime, nullable=False),
    )
    op.create_index('ix_chat_messages_doc_id', 'chat_messages', ['doc_id'])


def downgrade() -> None:
    op.drop_table('chat_messages')
    op.drop_table('document_indexes')
    op.drop_table('generated_images')
    op.drop_table('ai_interactions')
    op.drop_table('document_versions')
    op.drop_table('documents')
