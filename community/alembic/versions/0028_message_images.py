"""
文件名：alembic/versions/0028_message_images.py
作用：给 messages 增加 images（JSON 数组）列，支持一条消息携带多张图片，
      并把已有的单图 image_url 回填为单元素数组。
"""

import sqlalchemy as sa
from alembic import op

revision = "0028_message_images"
down_revision = "0027_message_image"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "messages",
        sa.Column(
            "images",
            sa.JSON(),
            nullable=True,
            comment="图片地址列表，支持一条消息携带多张图片",
        ),
    )
    op.get_bind().execute(
        sa.text(
            "UPDATE messages SET images = JSON_ARRAY(image_url) "
            "WHERE image_url IS NOT NULL AND image_url <> '' AND images IS NULL"
        )
    )


def downgrade() -> None:
    op.drop_column("messages", "images")
