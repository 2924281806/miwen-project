"""
文件名：app/api/message.py
作用：私信接口（会话列表 / 聊天记录 / 发送消息 / 标记已读 / 新建会话）与私信图片上传，
      负责路由、参数校验、权限判断并调用 crud。
说明：业务判断只允许出现在这一层，crud 层保持纯数据库操作。
"""

import logging
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Path as PathParam, Query, Request, UploadFile
from sqlalchemy.orm import Session

from app.api.upload import _detect_ext, _ext_matches
from app.crud import crud_message, crud_user
from app.database import get_db
from app.dependencies import get_current_user
from app.exceptions import BadRequestException, ForbiddenException, NotFoundException
from app.models.message import Conversation, Message
from app.models.user import User
from app.schemas.common import ApiResponse
from app.schemas.message import (
    ConversationOut,
    CreateConversationIn,
    MessageOut,
    SendMessageIn,
    TargetUserOut,
)
from config import settings

logger = logging.getLogger(__name__)

message_router = APIRouter(prefix="/message", tags=["私信"])
msg_upload_router = APIRouter(prefix="/upload", tags=["上传"])

# 私信图片允许的类型与大小（与前端限制保持一致）
MSG_IMAGE_EXTS = {"jpg", "jpeg", "png", "webp"}
MSG_IMAGE_MAX_SIZE = 5 * 1024 * 1024
# 最近多少分钟内有登录记录视为「在线」
ONLINE_WINDOW = timedelta(minutes=5)


def _uid_to_int(uid: str) -> int:
    """把字符串 uid 转为前端使用的数字 id（非数字时退回 0）。"""
    try:
        return int(uid)
    except (TypeError, ValueError):
        return 0


def _format_time(value: Optional[datetime]) -> str:
    """格式化消息时间：今天 HH:MM，昨天 HH:MM，其余 MM-DD HH:MM。"""
    if value is None:
        return ""
    today = datetime.now().date()
    if value.date() == today:
        return value.strftime("%H:%M")
    if value.date() == today - timedelta(days=1):
        return f"昨天 {value.strftime('%H:%M')}"
    return value.strftime("%m-%d %H:%M")


def _is_online(user: User) -> bool:
    """在线判定：最近 ONLINE_WINDOW 内有登录记录。"""
    return bool(user.last_login_at and datetime.now() - user.last_login_at <= ONLINE_WINDOW)


def _target_user_out(user: User) -> TargetUserOut:
    """把 User 转为会话对方信息。"""
    return TargetUserOut(
        id=_uid_to_int(user.uid),
        uid=user.uid,
        nickname=user.nickname or user.username,
        avatar=user.avatar,
        online=_is_online(user),
    )


def _message_out(message: Message, current_uid: str) -> MessageOut:
    """把 Message 转为接口返回结构（兼容旧数据：图片消息曾把 url 存在 content 里）。"""
    content = message.content or ""
    images = [url for url in (message.images or []) if url]
    if not images and message.image_url:
        images = [message.image_url]
    msg_type = message.msg_type if message.msg_type in ("text", "image", "mixed") else "text"
    if not images and msg_type == "image" and content:
        images, content = [content], ""
    return MessageOut(
        id=message.id,
        isSelf=message.sender_uid == current_uid,
        content=content,
        image=images[0] if images else None,
        images=images,
        type=msg_type,
        time=_format_time(message.created_at),
        failed=False,
    )


def _get_my_conversation(db: Session, conversation_id: int, current_user: User) -> Conversation:
    """取出会话并校验当前用户属于会话双方。"""
    conversation = crud_message.get_conversation_by_id(db, conversation_id)
    if conversation is None:
        raise NotFoundException("会话不存在")
    if current_user.uid not in (conversation.user_a_uid, conversation.user_b_uid):
        raise ForbiddenException("无权访问该会话")
    return conversation

def _get_my_message(db: Session, message_id: int, current_user: User) -> Message:
    """取出消息并校验当前用户发送了该消息。"""
    message = crud_message.get_message_by_id(db, message_id)
    if message is None:
        raise NotFoundException("消息不存在")
    if message.sender_uid != current_user.uid:
        raise ForbiddenException("无权访问该消息")
    return message

@message_router.get(
    "/conversations",
    response_model=ApiResponse[List[ConversationOut]],
    summary="获取会话列表",
    description="获取当前登录用户参与的全部会话，按最后活跃时间倒序；可按昵称/最后消息搜索，"
                "unread=true 时只返回有未读消息的会话。",
)
def get_conversations(
    search: Optional[str] = Query(None, max_length=100, description="按对方昵称或最后消息模糊搜索"),
    unread: Optional[bool] = Query(None, description="仅返回存在未读消息的会话"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ApiResponse[List[ConversationOut]]:
    """获取当前用户的会话列表。"""
    conversations = crud_message.list_conversations(db, current_user.uid)
    outs: List[ConversationOut] = []
    keyword = (search or "").strip()

    for conversation in conversations:
        target_uid = (
            conversation.user_b_uid
            if conversation.user_a_uid == current_user.uid
            else conversation.user_a_uid
        )
        target = crud_user.get_user_by_uid(db, target_uid)
        if target is None:
            continue

        last_message = crud_message.get_last_message(db, conversation.id)
        last_msg = ""
        if last_message is not None:
            if last_message.content:
                # 图文消息优先展示文字
                last_msg = last_message.content
            elif last_message.images or last_message.image_url or last_message.msg_type == "image":
                last_msg = "[图片]"

        unread_count = crud_message.count_unread(db, conversation.id, current_user.uid)

        if keyword and keyword not in (target.nickname or target.username) and keyword not in last_msg:
            continue
        if unread and unread_count == 0:
            continue

        outs.append(
            ConversationOut(
                id=conversation.id,
                targetUser=_target_user_out(target),
                lastMsg=last_msg,
                lastTime=_format_time(last_message.created_at) if last_message else "",
                unread=unread_count,
            )
        )
    return ApiResponse.ok(outs, msg="查询成功")


@message_router.get(
    "/history",
    response_model=ApiResponse[List[MessageOut]],
    summary="获取聊天记录",
    description="分页获取指定会话的聊天记录，返回按时间正序排列的一页消息（page 从 1 开始）。",
)
def get_history(
    conversationId: int = Query(..., ge=1, description="会话ID"),
    page: int = Query(1, ge=1, description="页码，从 1 开始"),
    pageSize: int = Query(20, ge=1, le=100, description="每页条数，1-100"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ApiResponse[List[MessageOut]]:
    """分页获取会话聊天记录。"""
    _get_my_conversation(db, conversationId, current_user)
    messages = crud_message.list_messages(
        db, conversationId, offset=(page - 1) * pageSize, limit=pageSize
    )
    return ApiResponse.ok(
        [_message_out(message, current_user.uid) for message in messages], msg="查询成功"
    )


@message_router.post(
    "/send",
    response_model=ApiResponse[MessageOut],
    summary="发送消息",
    description="发送文本、图片或图文消息：content 与 image/images 至少传一个；"
                "images 支持一次发送多张图片（最多 9 张），与 content 同时传即为图文消息（type=mixed）。",
)
def send_message(
    payload: SendMessageIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ApiResponse[MessageOut]:
    """发送一条消息（文本 / 多图 / 图文）。"""
    _get_my_conversation(db, payload.conversationId, current_user)

    content = (payload.content or "").strip()
    # 合并 images 与兼容参数 image，去重并过滤空值
    images: List[str] = []
    for url in [*(payload.images or []), payload.image]:
        clean = (url or "").strip()
        if clean and clean not in images:
            images.append(clean)

    if not content and not images:
        raise BadRequestException("消息内容不能为空")
    if len(content) > 5000:
        raise BadRequestException("文本消息不能超过 5000 字")
    if len(images) > 9:
        raise BadRequestException("一次最多发送 9 张图片")

    # 由是否携带文本 / 图片自动判定消息类型
    if content and images:
        msg_type = "mixed"
    elif images:
        msg_type = "image"
    else:
        msg_type = "text"

    message = crud_message.create_message(
        db,
        conversation_id=payload.conversationId,
        sender_uid=current_user.uid,
        content=content,
        image_url=images[0] if images else None,
        images=images or None,
        msg_type=msg_type,
    )
    logger.info(
        "发送私信 | uid=%s conversation_id=%s type=%s images=%s message_id=%s",
        current_user.uid,
        payload.conversationId,
        msg_type,
        len(images),
        message.id,
    )
    return ApiResponse.ok(_message_out(message, current_user.uid), msg="发送成功")


@message_router.post(
    "/read/{conversation_id}",
    response_model=ApiResponse[None],
    summary="标记会话已读",
    description="把该会话中发给当前用户的未读消息全部标记为已读，用于清空未读红点。",
)
def read_conversation(
    conversation_id: int = PathParam(..., ge=1, description="会话ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ApiResponse[None]:
    """标记会话已读。"""
    _get_my_conversation(db, conversation_id, current_user)
    changed = crud_message.mark_conversation_read(db, conversation_id, current_user.uid)
    logger.info(
        "标记会话已读 | uid=%s conversation_id=%s changed=%s",
        current_user.uid,
        conversation_id,
        changed,
    )
    return ApiResponse.ok(None, msg="已读")


@message_router.post(
    "/conversation",
    response_model=ApiResponse[int],
    summary="新建会话",
    description="与目标用户创建会话；若两人之间已存在会话则直接返回已有会话ID。",
)
def create_conversation(
    payload: CreateConversationIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ApiResponse[int]:
    """新建（或复用）与目标用户的会话。"""
    target = crud_user.get_user_by_uid(db, str(payload.targetUserId))
    if target is None:
        raise NotFoundException("目标用户不存在")
    if target.uid == current_user.uid:
        raise BadRequestException("不能和自己发起私信")

    existed = crud_message.get_conversation_between(db, current_user.uid, target.uid)
    if existed is not None:
        return ApiResponse.ok(existed.id, msg="会话已存在")

    conversation = crud_message.create_conversation(db, current_user.uid, target.uid)
    logger.info(
        "新建私信会话 | uid=%s target_uid=%s conversation_id=%s",
        current_user.uid,
        target.uid,
        conversation.id,
    )
    return ApiResponse.ok(conversation.id, msg="创建成功")


@msg_upload_router.post(
    "/msg-image",
    response_model=ApiResponse[str],
    summary="上传私信图片",
    description="上传聊天图片，仅支持 jpg/jpeg/png/webp，单张最大 5MB；"
                "服务端校验文件头后落盘并返回可直接访问的图片地址。",
)
def upload_message_image(
    request: Request,
    file: UploadFile = File(..., description="图片文件，支持 jpg/jpeg/png/webp"),
    current_user: User = Depends(get_current_user),
) -> ApiResponse[str]:
    """上传私信图片并返回图片地址。"""
    suffix = Path(file.filename or "").suffix.lower().lstrip(".")
    if suffix not in MSG_IMAGE_EXTS:
        raise BadRequestException("仅支持 jpg/jpeg/png/webp 格式")
    if file.content_type and not file.content_type.startswith("image/"):
        raise BadRequestException("上传文件不是图片")

    content = file.file.read()
    if not content:
        raise BadRequestException("上传文件为空")
    if len(content) > MSG_IMAGE_MAX_SIZE:
        raise BadRequestException("图片大小不能超过 5MB")

    detected = _detect_ext(content[:16])
    if detected is None or not _ext_matches(suffix, detected):
        raise BadRequestException("文件内容不是有效图片或与后缀不一致")

    sub_dir = f"msg/{datetime.now().strftime('%Y%m')}"
    save_dir = Path(settings.UPLOAD_DIR) / sub_dir
    save_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.{detected}"
    (save_dir / filename).write_bytes(content)

    url = f"{str(request.base_url).rstrip('/')}{settings.UPLOAD_URL_PREFIX}/{sub_dir}/{filename}"
    logger.info("私信图片上传成功 | uid=%s size=%s url=%s", current_user.uid, len(content), url)
    return ApiResponse.ok(url, msg="上传成功")

@message_router.post(
    "/deleteMsg/{message_id}",
    response_model=ApiResponse[None],
    summary="删除消息",
    description="删除指定会话中的消息。",
)
def delete_message(
    message_id: int = PathParam(..., ge=1, description="消息ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ApiResponse[None]:
    """删除指定消息。"""
    message = _get_my_message(db, message_id, current_user)
    crud_message.delete_message(db, message)
    logger.info("删除私信消息 | uid=%s message_id=%s", current_user.uid, message)
    return ApiResponse.ok(None, msg="删除成功")

@message_router.post(
    "/deleteConversation/{conversation_id}",
    response_model=ApiResponse[None],
    summary="删除会话",
    description="删除指定会话。",
)
def delete_conversation(
    conversation_id: int = PathParam(..., ge=1, description="会话ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ApiResponse[None]:
    """删除指定会话。"""
    conversation = _get_my_conversation(db, conversation_id, current_user)
    crud_message.delete_conversation(db, conversation)
    logger.info("删除私信会话 | uid=%s conversation_id=%s", current_user.uid, conversation)
    return ApiResponse.ok(None, msg="删除成功")