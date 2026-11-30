"use client";
import { PlainText, SafeHtml } from "@/app/components/Dompurify";
import SiderRight from "@/app/components/SiderRight";
import {
  favoriteTopic,
  getHotPostImageList,
  getPostList,
  likeTopic,
  unfavoriteTopic,
  unlikeTopic,
} from "@/app/lib/api";
import { getUserState } from "@/app/store/userStore";
import { CreatePostDto, HotTopicsImageOut } from "@/app/types/topic";
import { CaretDownFilled, CaretUpFilled } from "@ant-design/icons";
import { Carousel, message, Typography } from "antd";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./page.module.scss";

const contentStyle: React.CSSProperties = {
  margin: "0 auto",
  height: "160px",
  color: "#fff",
  lineHeight: "160px",
  textAlign: "center",
  background: "#364d79",
};

// 首页
export default function Home() {
  // 展开全文状态
  const [expandMap, setExpandMap] = useState<Record<number, boolean>>({});
  const [postList, setPostList] = useState<CreatePostDto[]>([]);
  const [hotPostImageList, setHotPostImageList] = useState<HotTopicsImageOut[]>(
    [],
  );
  // 上拉分页状态：loadingRef 防止重复请求，hasMoreRef 控制停止时机，nextPageRef 记录下一页
  const loadingRef = useRef(false);
  const hasMoreRef = useRef(true);
  const nextPageRef = useRef(2);

  /** 追加下一页数据（按 topic_id 去重，空页或已到末页时停止） */
  const loadMore = useCallback(async () => {
    if (loadingRef.current || !hasMoreRef.current) return;
    loadingRef.current = true;
    try {
      const page = nextPageRef.current;
      const res = await getPostList({ page, pageSize: 10 });
      if (res?.code !== 200) return;
      const lists = res.data?.lists || [];
      const pages = res.data?.pages ?? 0;
      if (lists.length === 0) {
        hasMoreRef.current = false;
        return;
      }
      setPostList((prev) => {
        const existIds = new Set(prev.map((p) => p.topic_id));
        return [...prev, ...lists.filter((p) => !existIds.has(p.topic_id))];
      });
      nextPageRef.current = page + 1;
      hasMoreRef.current = page < pages;
    } catch {
      message.warning("加载更多失败，请稍后重试");
    } finally {
      loadingRef.current = false;
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      const postRes = await getPostList({
        page: 1,
        pageSize: 10,
      });
      if (postRes?.code === 200) {
        setPostList(postRes?.data?.lists || []);
        nextPageRef.current = 2;
        hasMoreRef.current = (postRes?.data?.pages ?? 0) > 1;
      }

      const hotPostImageList = await getHotPostImageList();
      if (hotPostImageList?.code === 200) {
        setHotPostImageList(hotPostImageList?.data || []);
      }
    };
    init();
  }, []);

  // 滚动到底部时自动请求下一页
  useEffect(() => {
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } =
        document.documentElement;
      if (scrollHeight - scrollTop - clientHeight <= 200) {
        loadMore();
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [loadMore]);

  /** 点赞：游客提示登录；已点赞不重复请求；成功后用服务端数据更新总数与状态 */
  const toggleVote = async (item: CreatePostDto) => {
    if (!getUserState().token) {
      message.warning("请先登录后再点赞");
      return;
    }
    if (item.is_votes === 1) {
      // 已点赞，调用取消点赞 API
      try {
        const res = await unlikeTopic(item.topic_id);
        if (res?.code === 200) {
          message.success("取消点赞成功");
          setPostList((prev) =>
            prev.map((p) =>
              p.topic_id === res?.data?.topic_id
                ? { ...p, is_votes: res?.data.is_votes, votes: res?.data.votes }
                : p,
            ),
          );
        } else {
          message.warning(res?.msg || "取消点赞失败");
        }
      } catch (err: unknown) {
        const msg =
          (err as { response?: { data?: { msg?: string } } })?.response?.data
            ?.msg || "取消点赞失败";
        message.warning(msg);
      }
      return;
    }
    try {
      const res = await likeTopic(item.topic_id);
      if (res?.code === 200) {
        message.success("点赞成功");
        setPostList((prev) =>
          prev.map((p) =>
            p.topic_id === res?.data?.topic_id
              ? { ...p, is_votes: res?.data.is_votes, votes: res?.data.votes }
              : p,
          ),
        );
      } else {
        message.warning(res?.msg || "点赞失败");
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { msg?: string } } })?.response?.data
          ?.msg || "点赞失败";
      message.warning(msg);
    }
  };
  /** 收藏：游客提示登录；已收藏不重复请求；成功后用服务端数据更新总数与状态 */
  const toggleFav = async (item: CreatePostDto) => {
    if (!getUserState().token) {
      message.warning("请先登录后再收藏");
      return;
    }
    if (item.is_favorites === 1) {
      try {
        const res = await unfavoriteTopic(item.topic_id);
        if (res?.code === 200) {
          message.success("取消收藏成功");
          setPostList((prev) =>
            prev.map((p) =>
              p.topic_id === res?.data?.topic_id
                ? {
                    ...p,
                    is_favorites: res?.data.is_favorites,
                    favorites: res?.data.favorites,
                  }
                : p,
            ),
          );
        }
      } catch (err: unknown) {
        const msg =
          (err as { response?: { data?: { msg?: string } } })?.response?.data
            ?.msg || "取消收藏失败";
        message.warning(msg);
      }
      return;
    }
    try {
      const res = await favoriteTopic(item.topic_id);
      if (res?.code === 200) {
        message.success("收藏成功");
        setPostList((prev) =>
          prev.map((p) =>
            p.topic_id === res?.data?.topic_id
              ? {
                  ...p,
                  is_favorites: res?.data.is_favorites,
                  favorites: res?.data.favorites,
                }
              : p,
          ),
        );
      } else {
        message.warning(res?.msg || "收藏失败");
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { msg?: string } } })?.response?.data
          ?.msg || "收藏失败";
      message.warning(msg);
    }
  };
  const toggleExpand = (id: number) => {
    setExpandMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="container">
      <div className={styles["content-home"]}>
        {/* 主列：创作入口 + 信息流 */}
        <div className={styles["main-column"]}>
          <div className={styles.carouselContainer}>
            <Carousel arrows autoplay>
              {hotPostImageList.map((item) => (
                <div key={item.id}>
                  <img
                    style={contentStyle}
                    src={item.img_url}
                    alt={item.img_url}
                  />
                </div>
              ))}
            </Carousel>
          </div>
          {/* 信息流卡片 */}
          {postList.map((item) => {
            const voted = item.is_votes === 1;
            const fav = item.is_favorites === 1;
            return (
              <div key={item.id} className={styles.feedCard}>
                <h2 className={styles.cardTitle}>
                  <Link href={`/topics/${item.topic_id}`}>{item.title}</Link>
                </h2>
                <div className={styles.cardBody}>
                  <Typography.Paragraph
                    ellipsis={{
                      rows: 4,
                      expandable: true,
                      expanded: expandMap[item.topic_id],
                      symbol: "阅读全文",
                      onExpand: () => toggleExpand(item.topic_id),
                    }}
                  >
                    {expandMap[item.topic_id] ? (
                      <SafeHtml html={item.content} />
                    ) : (
                      PlainText(item.content)
                    )}
                  </Typography.Paragraph>
                </div>

                {/* 底部操作栏 */}
                <div className={styles.cardFooter}>
                  <div className={styles.voteGroup}>
                    <button
                      type="button"
                      className={`${styles.voteBtn} ${voted ? styles.voteBtnActive : ""}`}
                      onClick={() => toggleVote(item)}
                    >
                      <CaretUpFilled />
                      {voted ? "已赞同" : "赞同"} {item.votes}
                    </button>
                    <button
                      type="button"
                      className={styles.downBtn}
                      aria-label="反对"
                    >
                      <CaretDownFilled />
                    </button>
                  </div>
                  <button type="button" className={styles.actionItem}>
                    <svg
                      viewBox="0 0 24 24"
                      width="15"
                      height="15"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" />
                    </svg>
                    {item.comments > 0 ? `${item.comments} 条评论` : "添加评论"}
                  </button>
                  <button
                    type="button"
                    className={`${styles.actionItem} ${fav ? styles.liked : ""}`}
                    onClick={() => toggleFav(item)}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="15"
                      height="15"
                      fill={fav ? "currentColor" : "none"}
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                    <span>{item.favorites}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {/* 右侧栏 */}
        <SiderRight />
      </div>
    </div>
  );
}
