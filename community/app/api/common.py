"""
文件名：app/api/common.py
作用：公共接口，负责路由、参数校验、权限判断并调用 crud。
说明：业务判断只允许出现在这一层，crud 层保持纯数据库操作。
"""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.crud import crud_comment, crud_forum, crud_topic
from app.crud import crud_user
from app.database import get_db
from app.dependencies import get_optional_user
from app.exceptions import BadRequestException
from app.models.topics import Topic
from app.models.user import User
from app.schemas.search import (
    SearchCommentOut,
    SearchForumOut,
    SearchReplyOut,
    SearchResultOut,
    SearchTopicOut,
    SearchUserOut,
)
from app.schemas.topics import TopicOut
from app.schemas.user import UserPublicOut
from app.schemas.common import ApiResponse, PageResult

common_router = APIRouter(prefix="/common", tags=["公共"])

@common_router.get(
    "/hot",
    response_model=ApiResponse[List[TopicOut]],
    summary="获取热门帖子",
    description="获取热门帖子（按点赞数倒序），默认只返回正常状态（status=1）的帖子，共 10 条。",
)
def get_hot_topics(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
) -> ApiResponse[List[TopicOut]]:
    """获取热门帖子，默认返回 10 条，并附带当前用户的点赞 / 收藏状态。"""
    topics = crud_topic.get_hot_topics(db, limit=10)
    data = [TopicOut.model_validate(t) for t in topics]
    # 登录时批量填充当前用户的点赞 / 收藏状态（未登录恒为 0）
    if current_user is not None and data:
        flags = crud_topic.get_user_topic_flags(
            db, current_user.uid, [t.topic_id for t in topics]
        )
        for out in data:
            flag = flags[out.topic_id]
            out.is_votes = flag["is_votes"]
            out.is_favorites = flag["is_favorites"]
    return ApiResponse.ok(data)

@common_router.get(
    "/hot/images",
    response_model=ApiResponse[List[str]],
    summary="获取热门帖子的图片",
    description="获取热门帖子（按点赞数倒序），默认只返回正常状态（status=1）的帖子，共 10 条。",
)

def get_hot_topics_card(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
) -> ApiResponse[List[str]]:
    """获取热门帖子的图片，默认返回 5 条。"""
    topics = crud_topic.get_hot_topics(db, limit=5)
    hot_topics = [p.cover for p in topics if p.cover]
    return ApiResponse.ok(hot_topics)

@common_router.get(
    "/userList",
    response_model=ApiResponse[PageResult[UserPublicOut]],
    summary="获取所有用户列表",
    description="登录用户可查看所有用户的公开信息（不含邮箱、状态等隐私字段）。",
)

def read_user_list(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
    page: int = Query(1, ge=1, description="页码，从 1 开始"),
    pageSize: int = Query(10, ge=1, le=100, description="每页条数，1-100"),
) -> ApiResponse[PageResult[UserPublicOut]]:
    """获取所有用户列表。游客可访问，返回所有用户的公开信息。不包含邮箱、状态等隐私字段。"""
    users = crud_user.list_users(db, offset=(page - 1) * pageSize, limit=pageSize)
    for user in users:
        user.is_follow = (
            1 if current_user is not None and crud_user.is_following(db, follower_uid=current_user.uid, following_uid=user.uid) else 0
        )
    data =  PageResult[UserPublicOut].create(
        lists=[UserPublicOut.model_validate(user) for user in users],
        total=crud_user.count_users(db),
        page=page,
        pageSize=pageSize,
    )
    return ApiResponse.ok(data, msg="查询成功")

@common_router.get(
    "/searchTopics",
    response_model=ApiResponse[PageResult[SearchTopicOut]],
    summary="搜索帖子",
    description="搜索帖子，只返回正常状态（status=1）的帖子，共 limit 条。",
)
def search_topics(
    keyword: str = Query(..., min_length=1, max_length=100, description="搜索关键字"),
    page: int = Query(1, ge=1, description="页码，从 1 开始"),
    pageSize: int = Query(10, ge=1, le=100, description="每页条数，1-100"),
    db: Session = Depends(get_db),
) -> ApiResponse[PageResult[SearchTopicOut]]:
    """搜索帖子：关键字命中帖子标题/内容时返回。"""
    kw = keyword.strip()
    if not kw:
        raise BadRequestException("搜索关键字不能为空")
    offset = (page - 1) * pageSize
    topics = crud_topic.search_topics(db, kw, offset, pageSize)
    data = PageResult[SearchTopicOut].create(
        lists=[SearchTopicOut.model_validate(topic) for topic in topics],
        total=crud_topic.count_keyword_topics(db, keyword=kw, status=1),
        page=page,
        pageSize=pageSize,
    )
    return ApiResponse.ok(data, msg="查询成功")

@common_router.get(
    "/searchComments",
    response_model=ApiResponse[PageResult[SearchCommentOut]],
    summary="搜索评论",
    description="搜索评论，只返回正常状态（status=1）的评论，共 limit 条。",
)
def search_comments(
    keyword: str = Query(..., min_length=1, max_length=100, description="搜索关键字"),
    page: int = Query(1, ge=1, description="页码，从 1 开始"),
    pageSize: int = Query(10, ge=1, le=100, description="每页条数，1-100"),
    db: Session = Depends(get_db),
) -> ApiResponse[PageResult[SearchCommentOut]]:
    """搜索评论：关键字命中评论内容时返回。"""
    kw = keyword.strip()
    if not kw:
        raise BadRequestException("搜索关键字不能为空")
    offset = (page - 1) * pageSize
    comments = crud_comment.search_comments(db, kw, offset, pageSize)
    for comment in comments:
        comment.topicTitle = crud_topic.get_topic_title(db, comment.topic_id)
    data = PageResult[SearchCommentOut].create(
        lists=[SearchCommentOut.model_validate(comment) for comment in comments],
        total=crud_comment.count_keyword_comments(db, keyword=kw),
        page=page,
        pageSize=pageSize,
    )
    return ApiResponse.ok(data, msg="查询成功")
        
@common_router.get(
    "/searchReplies",
    response_model=ApiResponse[PageResult[SearchReplyOut]],
    summary="搜索回复",
    description="搜索回复，只返回正常状态（status=1）的回复，共 limit 条。",
)
def search_replies(
    keyword: str = Query(..., min_length=1, max_length=100, description="搜索关键字"),
    page: int = Query(1, ge=1, description="页码，从 1 开始"),
    pageSize: int = Query(10, ge=1, le=100, description="每页条数，1-100"),
    db: Session = Depends(get_db),
) -> ApiResponse[PageResult[SearchReplyOut]]:
    """搜索回复：关键字命中回复内容时返回。"""
    kw = keyword.strip()
    if not kw:
        raise BadRequestException("搜索关键字不能为空")
    offset = (page - 1) * pageSize
    replies = crud_comment.search_replies(db, kw, offset, pageSize)
    
    for reply in replies:
        reply.topicTitle = crud_topic.get_topic_title(db, reply.topic_id)
    data = PageResult[SearchReplyOut].create(
        lists=[SearchReplyOut.model_validate(reply) for reply in replies],
        total=crud_comment.count_keyword_replies(db, keyword=kw),
        page=page,
        pageSize=pageSize,
    )
    return ApiResponse.ok(data, msg="查询成功")

@common_router.get(
    "/searchUsers",
    response_model=ApiResponse[PageResult[SearchUserOut]],
    summary="搜索用户",
    description="搜索用户，只返回正常状态（status=1）的用户，共 limit 条。",
)
def search_users(
    keyword: str = Query(..., min_length=1, max_length=100, description="搜索关键字"),
    page: int = Query(1, ge=1, description="页码，从 1 开始"),
    pageSize: int = Query(10, ge=1, le=100, description="每页条数，1-100"),
    db: Session = Depends(get_db),
) -> ApiResponse[PageResult[SearchUserOut]]:
    """搜索用户：关键字命中用户名时返回。"""
    kw = keyword.strip()
    if not kw:
        raise BadRequestException("搜索关键字不能为空")
    offset = (page - 1) * pageSize
    users = crud_user.search_users(db, kw, offset, pageSize)
    data = PageResult[SearchUserOut].create(
        lists=[SearchUserOut.model_validate(user) for user in users],
        total=crud_user.count_keyword_users(db, keyword=kw),
        page=page,
        pageSize=pageSize,
    )
    return ApiResponse.ok(data, msg="查询成功")
@common_router.get(
    "/searchForums",
    response_model=ApiResponse[PageResult[SearchForumOut]],
    summary="搜索圈子",
    description="搜索圈子，只返回正常状态（status=1）的圈子，共 limit 条。",
)

def search_forums(
    keyword: str = Query(..., min_length=1, max_length=100, description="搜索关键字"),
    page: int = Query(1, ge=1, description="页码，从 1 开始"),
    pageSize: int = Query(10, ge=1, le=100, description="每页条数，1-100"),
    db: Session = Depends(get_db),
) -> ApiResponse[PageResult[SearchForumOut]]:
    """搜索圈子：关键字命中圈子名称时返回。"""
    kw = keyword.strip()
    if not kw:
        raise BadRequestException("搜索关键字不能为空")
    offset = (page - 1) * pageSize
    forums = crud_forum.search_forums(db, kw, offset, pageSize)
    data = PageResult[SearchForumOut].create(
        lists=[SearchForumOut.model_validate(forum) for forum in forums],
        total=crud_forum.count_keyword_forums(db, keyword=kw),
        page=page,
        pageSize=pageSize,
    )
    return ApiResponse.ok(data, msg="查询成功")
