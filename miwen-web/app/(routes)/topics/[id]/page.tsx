// 帖子详情页
"use client";
import Comment from "@/app/components/Comment";
import { SafeHtml } from "@/app/components/Dompurify";
import TinyEditor from "@/app/components/Editor/TinyEditor";
import {
  createComment,
  favoriteTopic,
  followUser,
  getAllForumList,
  getTopicListDetail,
  likeTopic,
  unfavoriteTopic,
  unfollowUser,
  unlikeTopic,
} from "@/app/lib/api";
import { getUserState } from "@/app/store/userStore";
import type { CreatePostDto } from "@/app/types/topic";
import { useRouterPush } from "@/app/utils/routes";
import { timeAgo } from "@/app/utils/time";
import {
  CommentOutlined,
  EditOutlined,
  LikeFilled,
  LikeOutlined,
  MailOutlined,
  PlusOutlined,
  StarFilled,
  StarOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { Avatar, Button, Empty, message } from "antd";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "./detail.module.scss";

export default function TopicDetail() {
  const routePush = useRouterPush();
  const params = useParams();
  const tid = Number(params.id);
  const [topicDetail, setTopicDetail] = useState<CreatePostDto | null>(null);
  const [forumName, setForumName] = useState<string>("");
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [following, setFollowing] = useState(false);
  /** 评论列表刷新标记：发表评论后自增，触发 Comment 组件重新拉取 */
  const [commentKey, setCommentKey] = useState(0);
  const currentUser = getUserState().userInfo;

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      const res = await getTopicListDetail(tid);
      if (res.code === 200) {
        setLoading(false);
        setTopicDetail(res.data);
        setFollowing(res.data?.author?.is_follow === 1 || false);
        // 面包屑：查询帖子所属圈子名称
        if (res.data?.forum_id) {
          try {
            const forumRes = await getAllForumList();
            if (forumRes?.code === 200) {
              const forum = (forumRes.data || []).find(
                (f) => f.forum_id === res.data.forum_id,
              );
              setForumName(forum?.name || "");
            }
          } catch {
            /* 圈子名获取失败不影响正文展示 */
          }
        }
      } else {
        message.error(res.msg);
        setTopicDetail(null);
        setFollowing(false);
        setLoading(false);
      }
    };
    init();
  }, [tid]);
  const author = topicDetail?.author;

  /** 点赞 / 取消点赞（未登录提示） */
  const handleVote = async () => {
    if (!topicDetail) return;
    if (!getUserState().token) {
      message.warning("请先登录后再点赞");
      return;
    }
    const liked = topicDetail.is_votes === 1;
    try {
      const res = liked
        ? await unlikeTopic(topicDetail.topic_id)
        : await likeTopic(topicDetail.topic_id);
      if (res.code === 200) {
        setTopicDetail({
          ...topicDetail,
          is_votes: liked ? 0 : 1,
          votes: topicDetail.votes + (liked ? -1 : 1),
        });
        message.success(liked ? "取消点赞成功" : "点赞成功");
      } else {
        message.warning(res.msg);
      }
    } catch {
      message.error("操作失败，请稍后重试");
    }
  };

  /** 收藏 / 取消收藏（未登录提示） */
  const handleFavorite = async () => {
    if (!topicDetail) return;
    if (!getUserState().token) {
      message.warning("请先登录后再收藏");
      return;
    }
    const faved = topicDetail.is_favorites === 1;
    try {
      const res = faved
        ? await unfavoriteTopic(topicDetail.topic_id)
        : await favoriteTopic(topicDetail.topic_id);
      if (res.code === 200) {
        setTopicDetail({
          ...topicDetail,
          is_favorites: faved ? 0 : 1,
          favorites: topicDetail.favorites + (faved ? -1 : 1),
        });
        message.success(faved ? "取消收藏成功" : "收藏成功");
      } else {
        message.warning(res.msg);
      }
    } catch {
      message.error("操作失败，请稍后重试");
    }
  };

  const toggleFollow = async (uid: number) => {
    if (!getUserState().token) {
      message.warning("请先登录后再关注");
      return;
    }
    if (uid === Number(getUserState().userInfo?.uid)) {
      message.warning("不能关注自己");
      return;
    }
    if (!uid) {
      message.warning("用户不存在");
      return;
    }
    try {
      if (following) {
        const res = await unfollowUser(uid);
        if (res?.code === 200) {
          setFollowing(false);
          message.success("已取消关注");
        } else {
          message.error(res?.msg || "取消关注失败");
        }
      } else {
        const res = await followUser(uid);
        if (res?.code === 200) {
          setFollowing(true);
          message.success("关注成功");
        } else {
          message.error(res?.msg || "关注失败");
        }
      }
    } catch {
      message.error("操作失败，请稍后重试");
    }
  };

  /** 发表评论（快速回复） */
  const handleCommentSubmit = async () => {
    if (!comment.trim()) {
      message.warning("评论内容不能为空");
      return;
    }
    try {
      const res = await createComment(tid, comment);
      if (res.code === 200) {
        message.success("评论成功");
        setComment("");
        setCommentKey((key) => key + 1);
      } else {
        message.warning(res.msg || "评论失败");
      }
    } catch {
      message.error("评论失败，请稍后重试");
    }
  };

  /** 编辑帖子 */
  const handleEdit = (topicId: number) => {
    routePush(`/topics/write?topicId=${topicId}`);
  };

  return loading ? (
    <Empty
      style={{ height: "100vh" }}
      image={Empty.PRESENTED_IMAGE_SIMPLE}
      description="加载中..."
    />
  ) : (
    <div className={styles["header"]}>
      <div className={styles["content"]}>
        {/* ===== 左栏：随页面滚动 ===== */}
        <div className={styles["left"]}>
          <div className={styles["breadcrumb"]}>
            <Link href="/group">圈子</Link>
            {forumName && (
              <Link href={`/group/${topicDetail?.forum_id}`}>{forumName}</Link>
            )}
            <span className={styles["current"]}>帖子详情</span>
          </div>

          <div className={styles["main"]}>
            <h1 className={styles["title"]}>{topicDetail?.title}</h1>

            <div className={styles["meta"]}>
              <span>
                发表于 {topicDetail ? timeAgo(topicDetail.created_at) : "--"}
              </span>
              <div className={styles["meta-counts"]}>
                <span>
                  <CommentOutlined /> {topicDetail?.reply_count ?? 0}
                </span>
              </div>
            </div>

            <div
              className={styles["author-bar"]}
              onClick={() => routePush(`/user/${author?.uid}`)}
            >
              <Avatar
                size={32}
                src={author?.avatar || undefined}
                icon={<UserOutlined />}
                alt={author?.nickname || ""}
              />
              <span className={styles["author-bar-name"]}>
                {author?.nickname || author?.username || "未知用户"}
              </span>
            </div>

            <div className={styles["body"]}>
              <SafeHtml html={topicDetail?.content || ""} />
            </div>

            <div className={styles["actions"]}>
              <Button
                className={`${styles["action-btn"]} ${
                  topicDetail?.is_votes ? styles["actionActive"] : ""
                }`}
                icon={topicDetail?.is_votes ? <LikeFilled /> : <LikeOutlined />}
                onClick={handleVote}
              >
                点赞 {topicDetail?.votes ?? 0}
              </Button>
              <Button
                className={`${styles["action-btn"]} ${
                  topicDetail?.is_favorites ? styles["actionActive"] : ""
                }`}
                icon={
                  topicDetail?.is_favorites ? <StarFilled /> : <StarOutlined />
                }
                onClick={handleFavorite}
              >
                收藏 {topicDetail?.favorites ?? 0}
              </Button>
              {(currentUser?.uid === author?.uid || currentUser?.is_admin) && (
                <Button
                  className={styles["action-btn"]}
                  icon={<EditOutlined />}
                  onClick={() => handleEdit(topicDetail?.topic_id || 0)}
                >
                  编辑
                </Button>
              )}
            </div>
            {currentUser?.uid && (
              <div className={styles["comment-box"]}>
                <div className={styles["comment-input"]}>
                  <div>
                    <Avatar
                      size={32}
                      src={currentUser?.avatar || undefined}
                      icon={<UserOutlined />}
                      alt={currentUser?.nickname || ""}
                    />
                  </div>
                  <div className={styles["comment-editor"]}>
                    <TinyEditor
                      value={comment}
                      onChange={setComment}
                      height={150}
                      toolbar="bold italic underline"
                      location="bottom"
                      placeholder="说点什么..."
                    />
                  </div>
                </div>
                <Button
                  type="primary"
                  className={styles["reply-btn"]}
                  onClick={handleCommentSubmit}
                >
                  快速回复
                </Button>
              </div>
            )}
          </div>
          <Comment topicId={tid} refreshKey={commentKey} />
        </div>

        {/* ===== 右栏：sticky 固定不随滚动 ===== */}
        <div className={styles["side"]}>
          <div className={styles["author-card"]}>
            <Avatar
              className={styles["author-user-name"]}
              size={64}
              src={author?.avatar || undefined}
              icon={<UserOutlined />}
              alt={author?.nickname || ""}
              onClick={() => routePush(`/user/${author?.uid}`)}
            />
            <div className={styles["author-name"]}>
              <span
                className={styles["author-user-name"]}
                onClick={() => routePush(`/user/${author?.uid}`)}
              >
                {author?.nickname || author?.username || "未知用户"}
              </span>
              <span className={styles["op-badge"]}>楼主</span>
            </div>
            <div className={styles["author-stats"]}>
              <div className={styles["stat"]}>
                <div className={styles["stat-count"]}>{author?.posts ?? 0}</div>
                <div className={styles["stat-label"]}>帖子</div>
              </div>
              <div className={styles["stats-divider"]}></div>
              <div className={styles["stat"]}>
                <div className={styles["stat-count"]}>{author?.fans ?? 0}</div>
                <div className={styles["stat-label"]}>粉丝</div>
              </div>
            </div>
            <div className={styles["author-actions"]}>
              <Button
                type="primary"
                className={styles["follow-btn"]}
                icon={<PlusOutlined />}
                onClick={() => toggleFollow(parseInt(author?.uid || ""))}
              >
                {following ? "已关注" : "关注作者"}
              </Button>
              <Button
                className={styles["msg-btn"]}
                icon={<MailOutlined />}
                onClick={() => routePush(`/chat?uid=${author?.uid}`)}
              >
                发私信
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
