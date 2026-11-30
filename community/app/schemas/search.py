"""
文件名：app/schemas/search.py
作用：综合搜索相关的返回 schema（用户 / 帖子 / 圈子 / 评论 / 回复），只做序列化，不包含业务逻辑。
"""

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class SearchUserOut(BaseModel):
    """综合搜索 - 用户结果。"""

    model_config = ConfigDict(from_attributes=True)

    uid: str = Field(..., description="用户uid")
    username: str = Field(..., description="用户名")
    nickname: Optional[str] = Field(None, description="昵称")
    avatar: Optional[str] = Field(None, description="头像")


class SearchTopicOut(BaseModel):
    """综合搜索 - 帖子结果（标题或内容命中关键字）。"""

    model_config = ConfigDict(from_attributes=True)

    topic_id: int = Field(..., description="帖子唯一编号")
    forum_id: int = Field(..., description="所属圈子编号")
    uid: str = Field(..., description="发帖用户uid")
    title: str = Field(..., description="帖子标题")
    content: str = Field(..., description="帖子内容")
    created_at: datetime = Field(..., description="发布时间")


class SearchForumOut(BaseModel):
    """综合搜索 - 圈子结果（名称或描述命中关键字）。"""

    model_config = ConfigDict(from_attributes=True)

    forum_id: int = Field(..., description="圈子唯一编号")
    uid: str = Field(..., description="创建用户uid")
    name: str = Field(..., description="圈子名称")
    description: Optional[str] = Field(None, description="圈子描述")
    created_at: datetime = Field(..., description="创建时间")


class SearchCommentOut(BaseModel):
    """综合搜索 - 评论结果（评论内容命中关键字）。"""

    model_config = ConfigDict(from_attributes=True)

    comment_id: int = Field(..., description="评论唯一编号")
    topic_id: int = Field(..., description="所属帖子编号")
    topicTitle: str = Field("", description="所属帖子标题")
    content: str = Field(..., description="评论内容")
    uid: str = Field(..., description="评论用户uid")
    created_at: datetime = Field(..., description="评论时间")


class SearchReplyOut(BaseModel):
    """综合搜索 - 回复结果（回复内容命中关键字）。"""

    model_config = ConfigDict(from_attributes=True)

    reply_id: int = Field(..., description="回复唯一编号")
    comment_id: int = Field(..., description="所属评论编号")
    topic_id: int = Field(..., description="所属帖子编号")
    content: str = Field(..., description="回复内容")
    uid: str = Field(..., description="回复用户uid")
    created_at: datetime = Field(..., description="回复时间")
    topicTitle: str = Field("", description="所属帖子标题")



class SearchResultOut(BaseModel):
    """综合搜索返回：按分类分组，每组最多 limit 条。"""

    keyword: str = Field(..., description="搜索关键字")
    users: List[SearchUserOut] = Field(default_factory=list, description="用户结果")
    topics: List[SearchTopicOut] = Field(default_factory=list, description="帖子结果")
    forums: List[SearchForumOut] = Field(default_factory=list, description="圈子结果")
    comments: List[SearchCommentOut] = Field(default_factory=list, description="评论结果")
    replies: List[SearchReplyOut] = Field(default_factory=list, description="回复结果")
