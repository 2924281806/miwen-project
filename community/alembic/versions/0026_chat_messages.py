"""
文件名：alembic/versions/0026_chat_messages.py
作用：创建私信会话表 conversations 与消息表 messages。
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

revision = "0026_chat_messages"
down_revision = "0025_reply_to_id"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "conversations",
        sa.Column("id", mysql.BIGINT(unsigned=True), autoincrement=True, nullable=False, comment="会话ID"),
        sa.Column("user_a_uid", sa.String(length=32), nullable=False, comment="会话用户A的uid（字典序较小）"),
        sa.Column("user_b_uid", sa.String(length=32), nullable=False, comment="会话用户B的uid（字典序较大）"),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False, comment="创建时间"),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False, comment="最后活跃时间"),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["user_a_uid"], ["users.uid"], ondelete="RESTRICT", onupdate="CASCADE"),
        sa.ForeignKeyConstraint(["user_b_uid"], ["users.uid"], ondelete="RESTRICT", onupdate="CASCADE"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        comment="私信会话表",
    )
    op.create_index("uk_user_pair", "conversations", ["user_a_uid", "user_b_uid"], unique=True)
    op.create_index("idx_user_b", "conversations", ["user_b_uid"], unique=False)
    op.create_index("idx_updated_at", "conversations", ["updated_at"], unique=False)

    op.create_table(
        "messages",
        sa.Column("id", mysql.BIGINT(unsigned=True), autoincrement=True, nullable=False, comment="消息ID"),
        sa.Column("conversation_id", mysql.BIGINT(unsigned=True), nullable=False, comment="所属会话ID"),
        sa.Column("sender_uid", sa.String(length=32), nullable=False, comment="发送者uid"),
        sa.Column("content", sa.Text(), nullable=False, comment="消息内容：文本或图片地址"),
        sa.Column("msg_type", sa.String(length=10), server_default=sa.text("'text'"), nullable=False, comment="消息类型：text/image"),
        sa.Column("is_read", mysql.TINYINT(), server_default=sa.text("0"), nullable=False, comment="接收方是否已读：0未读，1已读"),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False, comment="发送时间"),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["conversation_id"], ["conversations.id"], ondelete="CASCADE", onupdate="CASCADE"),
        sa.ForeignKeyConstraint(["sender_uid"], ["users.uid"], ondelete="RESTRICT", onupdate="CASCADE"),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        comment="私信消息表",
    )
    op.create_index("idx_conversation_id", "messages", ["conversation_id"], unique=False)
    op.create_index("idx_conv_read", "messages", ["conversation_id", "is_read"], unique=False)


def downgrade() -> None:
    op.drop_table("messages")
    op.drop_table("conversations")
