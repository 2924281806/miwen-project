"""
文件名：app/crud/crud_message.py
作用：conversations / messages 表纯数据库操作（增删改查），不处理权限等业务规则判断。
说明：会话双方校验、是否本人等业务判断一律放在 api 层。
"""

from datetime import datetime
from typing import List, Optional, Tuple

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.models.message import Conversation, Message


def normalize_user_pair(uid1: str, uid2: str) -> Tuple[str, str]:
    """把两个 uid 按字典序排序，保证同一对用户只对应一个会话。"""
    return (uid1, uid2) if uid1 <= uid2 else (uid2, uid1)


def get_conversation_by_id(db: Session, conversation_id: int) -> Optional[Conversation]:
    """按会话ID查询会话。"""
    stmt = select(Conversation).where(Conversation.id == conversation_id)
    return db.execute(stmt).scalar_one_or_none()

def get_message_by_id(db: Session, message_id: int) -> Optional[Message]:
    """按消息ID查询消息。"""
    stmt = select(Message).where(Message.id == message_id)
    return db.execute(stmt).scalar_one_or_none()

def get_conversation_between(db: Session, uid1: str, uid2: str) -> Optional[Conversation]:
    """查询两个用户之间已有的会话（无则返回 None）。"""
    user_a, user_b = normalize_user_pair(uid1, uid2)
    stmt = select(Conversation).where(
        Conversation.user_a_uid == user_a, Conversation.user_b_uid == user_b
    )
    return db.execute(stmt).scalar_one_or_none()


def create_conversation(db: Session, uid1: str, uid2: str) -> Conversation:
    """新建会话（uid 自动排序，唯一索引兜底）。"""
    user_a, user_b = normalize_user_pair(uid1, uid2)
    conversation = Conversation(user_a_uid=user_a, user_b_uid=user_b)
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation


def list_conversations(db: Session, uid: str) -> List[Conversation]:
    """查询某用户参与的全部会话，按最后活跃时间倒序。"""
    stmt = (
        select(Conversation)
        .where(or_(Conversation.user_a_uid == uid, Conversation.user_b_uid == uid))
        .where(Conversation.deleted_at.is_(None))
        .order_by(Conversation.updated_at.desc(), Conversation.id.desc())
    )
    return list(db.execute(stmt).scalars().all())


def get_last_message(db: Session, conversation_id: int) -> Optional[Message]:
    """查询会话最后一条消息。"""
    stmt = (
        select(Message)
        .where(Message.conversation_id == conversation_id, Message.deleted_at.is_(None))
        .order_by(Message.created_at.desc(), Message.id.desc())
        .limit(1)
    )
    return db.execute(stmt).scalar_one_or_none()


def count_unread(db: Session, conversation_id: int, uid: str) -> int:
    """统计会话中当前用户未读的消息数（自己发送的不计入）。"""
    stmt = select(func.count()).select_from(Message).where(
        Message.conversation_id == conversation_id,
        Message.is_read == 0,
        Message.sender_uid != uid,
    )
    return int(db.execute(stmt).scalar() or 0)


def list_messages(
    db: Session, conversation_id: int, offset: int = 0, limit: int = 20
) -> List[Message]:
    """分页查询会话消息：按时间倒序取一页，再翻转成正序返回，便于聊天窗口直接渲染。"""
    stmt = (
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .where(Message.deleted_at.is_(None))
        .order_by(Message.created_at.desc(), Message.id.desc())
        .offset(offset)
        .limit(limit)
    )
    messages = list(db.execute(stmt).scalars().all())
    messages.reverse()
    return messages


def create_message(
    db: Session,
    *,
    conversation_id: int,
    sender_uid: str,
    content: str,
    msg_type: str = "text",
    image_url: Optional[str] = None,
    images: Optional[List[str]] = None,
) -> Message:
    """新增消息并刷新会话活跃时间（content 与 images 可同时存在，支持多图）。"""
    message = Message(
        conversation_id=conversation_id,
        sender_uid=sender_uid,
        content=content,
        image_url=image_url,
        images=images,
        msg_type=msg_type,
    )
    db.add(message)
    conversation = get_conversation_by_id(db, conversation_id)
    if conversation is not None:
        conversation.updated_at = datetime.now()
    db.commit()
    db.refresh(message)
    return message


def mark_conversation_read(db: Session, conversation_id: int, uid: str) -> int:
    """把会话中发给当前用户的未读消息全部标记为已读，返回受影响行数。"""
    stmt = (
        update(Message)
        .where(
            Message.conversation_id == conversation_id,
            Message.sender_uid != uid,
            Message.is_read == 0,
        )
        .values(is_read=1)
    )
    result = db.execute(stmt)
    db.commit()
    return result.rowcount or 0

def delete_message(db: Session, message: Message) -> Message:
    """删除指定消息，返回消息对象。"""
    message.deleted_at = datetime.now()
    db.commit()
    db.refresh(message)
    return message

def delete_conversation(db: Session, conversation: Conversation) -> Conversation:
    """删除指定会话，返回受影响行数。"""
    conversation.deleted_at = datetime.now()
    db.commit()
    db.refresh(conversation)
    return conversation
