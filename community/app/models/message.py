"""
文件名：app/models/message.py
作用：conversations（会话表）与 messages（消息表）的 ORM 模型，只描述表结构，不包含业务逻辑。
说明：
      1. 两个用户之间最多一个会话，用 (user_a_uid, user_b_uid) 唯一索引约束，
         uid 按字典序排序后存储，保证同一对用户只会有一行；
      2. 消息通过 conversation_id 关联会话，is_read 标记接收方是否已读，用于统计未读数。
"""

from datetime import datetime
from typing import Optional

from sqlalchemy import JSON, DateTime, ForeignKey, Index, String, Text, func, text
from sqlalchemy.dialects.mysql import BIGINT, TINYINT
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Conversation(Base):
    """私信会话表：一行代表两个用户之间的一个会话。"""

    __tablename__ = "conversations"
    __table_args__ = (
        Index("uk_user_pair", "user_a_uid", "user_b_uid", unique=True),
        Index("idx_user_b", "user_b_uid"),
        Index("idx_updated_at", "updated_at"),
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
            "mysql_collate": "utf8mb4_unicode_ci",
            "comment": "私信会话表",
        },
    )

    id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True), primary_key=True, autoincrement=True, comment="会话ID"
    )
    user_a_uid: Mapped[str] = mapped_column(
        String(32),
        ForeignKey("users.uid", ondelete="RESTRICT", onupdate="CASCADE"),
        nullable=False,
        comment="会话用户A的uid（字典序较小），关联 users.uid",
    )
    user_b_uid: Mapped[str] = mapped_column(
        String(32),
        ForeignKey("users.uid", ondelete="RESTRICT", onupdate="CASCADE"),
        nullable=False,
        comment="会话用户B的uid（字典序较大），关联 users.uid",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now(), comment="创建时间"
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
        comment="最后活跃时间（新消息时更新）",
    )
    deleted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime, nullable=True, comment="删除时间（软删除）"
    )

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Conversation id={self.id} a={self.user_a_uid!r} b={self.user_b_uid!r}>"


class Message(Base):
    """私信消息表：文本或图片消息，is_read 表示接收方是否已读。"""

    __tablename__ = "messages"
    __table_args__ = (
        Index("idx_conversation_id", "conversation_id"),
        Index("idx_conv_read", "conversation_id", "is_read"),
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
            "mysql_collate": "utf8mb4_unicode_ci",
            "comment": "私信消息表",
        },
    )

    id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True), primary_key=True, autoincrement=True, comment="消息ID"
    )
    conversation_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("conversations.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        comment="所属会话ID，关联 conversations.id",
    )
    sender_uid: Mapped[str] = mapped_column(
        String(32),
        ForeignKey("users.uid", ondelete="RESTRICT", onupdate="CASCADE"),
        nullable=False,
        comment="发送者uid，关联 users.uid",
    )
    content: Mapped[str] = mapped_column(Text, nullable=False, comment="文本内容（图片消息可为空字符串）")
    image_url: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True, comment="首张图片地址（兼容单图字段，多图时与 images 首元素一致）"
    )
    images: Mapped[Optional[list]] = mapped_column(
        JSON, nullable=True, comment="图片地址列表，支持一条消息携带多张图片"
    )
    msg_type: Mapped[str] = mapped_column(
        String(10),
        nullable=False,
        default="text",
        server_default=text("'text'"),
        comment="消息类型：text 文本，image 图片，mixed 图文",
    )
    is_read: Mapped[int] = mapped_column(
        TINYINT,
        nullable=False,
        default=0,
        server_default=text("0"),
        comment="接收方是否已读：0未读，1已读",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now(), comment="发送时间"
    )
    deleted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime, nullable=True, comment="删除时间（软删除）"
    )

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Message id={self.id} conv={self.conversation_id} type={self.msg_type}>"
