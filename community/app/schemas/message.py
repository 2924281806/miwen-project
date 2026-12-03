"""
文件名：app/schemas/message.py
作用：私信相关请求校验与返回序列化 schema，字段命名对齐前端接口文档（camelCase）。
"""

from typing import List, Literal, Optional

from pydantic import BaseModel, Field

MsgType = Literal["text", "image", "mixed"]


class TargetUserOut(BaseModel):
    """会话对方用户信息。"""

    id: int = Field(..., description="对方用户数字ID（uid 转 int）")
    uid: str = Field(..., description="对方用户uid")
    nickname: Optional[str] = Field(None, description="昵称")
    avatar: Optional[str] = Field(None, description="头像")
    online: bool = Field(False, description="是否在线（最近 5 分钟内有登录记录）")


class ConversationOut(BaseModel):
    """会话列表项。"""

    id: int = Field(..., description="会话ID")
    targetUser: TargetUserOut = Field(..., description="会话对方用户")
    lastMsg: str = Field("", description="最后一条消息（图片为 [图片]）")
    lastTime: str = Field("", description="最后消息时间：HH:MM / 昨天 HH:MM / MM-DD HH:MM")
    unread: int = Field(0, description="当前用户未读数")


class MessageOut(BaseModel):
    """消息列表项。"""

    id: int = Field(..., description="消息ID")
    isSelf: bool = Field(..., description="是否自己发送")
    content: str = Field("", description="文本内容（图片消息为空字符串）")
    image: Optional[str] = Field(None, description="首张图片地址（兼容单图场景）")
    images: List[str] = Field(default_factory=list, description="图片地址列表，支持多图")
    type: MsgType = Field(..., description="消息类型：text 文本，image 图片，mixed 图文")
    time: str = Field(..., description="发送时间：HH:MM / 昨天 HH:MM / MM-DD HH:MM")
    failed: bool = Field(False, description="是否发送失败（服务端正常入库恒为 false）")


class SendMessageIn(BaseModel):
    """发送消息请求体：content 与 image/images 至少传一个，同时传即为图文消息。"""

    conversationId: int = Field(..., ge=1, description="会话ID")
    content: Optional[str] = Field(None, max_length=5000, description="文本内容，可单独发送或与图片一起发送")
    image: Optional[str] = Field(None, max_length=500, description="单张图片地址（兼容旧参数）")
    images: List[str] = Field(default_factory=list, max_length=9, description="图片地址列表，最多 9 张")
    type: Optional[MsgType] = Field(None, description="兼容旧参数；实际类型由是否携带 content / images 自动判定")


class CreateConversationIn(BaseModel):
    """新建会话请求体。"""

    targetUserId: int = Field(..., ge=1, description="目标用户数字ID（uid 转 int）")
