"""
文件名：alembic/versions/0027_message_image_url.py
作用：给 messages 增加 image_url 列，支持「文本 + 图片」图文消息；
      并把旧的图片消息（url 存在 content 中）回填到 image_url。
"""

import sqlalchemy as sa
from alembic import op

revision = "0027_message_image"
down_revision = "0026_chat_messages"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "messages",
        sa.Column(
            "image_url",
            sa.String(length=500),
            nullable=True,
            comment="图片地址，可与文本内容同时存在（图文消息）",
        ),
    )
    # 旧数据：图片消息把 url 存在 content 里，迁移到 image_url
    op.get_bind().execute(
        sa.text(
            "UPDATE messages SET image_url = content, content = '' "
            "WHERE msg_type = 'image' AND image_url IS NULL AND content IS NOT NULL AND content <> ''"
        )
    )


def downgrade() -> None:
    # 回滚：图片消息的 url 放回 content
    op.get_bind().execute(
        sa.text(
            "UPDATE messages SET content = image_url "
            "WHERE msg_type = 'image' AND (content IS NULL OR content = '') AND image_url IS NOT NULL"
        )
    )
    op.drop_column("messages", "image_url")
