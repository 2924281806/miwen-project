"use client";
import { PlainText } from "@/app/components/Dompurify";
import SearchHot from "@/app/components/SiderRight/searchHot";
import {
  getSearchComments,
  getSearchForums,
  getSearchReplies,
  getSearchTopics,
  getSearchUsers,
} from "@/app/lib/api";
import type {
  SearchCommentItem,
  SearchForumItem,
  SearchReplyItem,
  SearchTabItem,
  SearchTopicItem,
  SearchUserItem,
} from "@/app/types/search";
import { message, Pagination, Typography } from "antd";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./search.module.scss";

export type TabKey = "topics" | "comment" | "group" | "user" | "reply";

interface TabMeta {
  key: TabKey;
  label: string;
}

/** tab 元信息：静态定义在模块层，不随渲染重建 */
const TAB_META: TabMeta[] = [
  { key: "topics", label: "帖子" },
  { key: "comment", label: "评论" },
  { key: "group", label: "圈子" },
  { key: "reply", label: "回复" },
  { key: "user", label: "用户" },
];

interface TabState {
  count: number;
  page: number;
  list: SearchTabItem[];
}

/** 每个 tab 独立的状态，请求结果按 key 合并，互不覆盖 */
const createInitialTabs = (): Record<TabKey, TabState> => ({
  topics: { count: 0, page: 1, list: [] },
  comment: { count: 0, page: 1, list: [] },
  group: { count: 0, page: 1, list: [] },
  reply: { count: 0, page: 1, list: [] },
  user: { count: 0, page: 1, list: [] },
});

/** 各 tab 加载失败时的提示语 */
const TAB_ERROR_MSG: Record<TabKey, string> = {
  topics: "搜索帖子失败",
  comment: "搜索评论失败",
  group: "搜索圈子失败",
  reply: "搜索回复失败",
  user: "搜索用户失败",
};

export default function Search() {
  const searchParams = useSearchParams();
  // 统一去空格，避免空关键字打到后端
  const keyword = (searchParams.get("keyword") || "").trim();

  const [activeTab, setActiveTab] = useState<TabKey>("topics");
  const [tabsData, setTabsData] =
    useState<Record<TabKey, TabState>>(createInitialTabs);

  const currentData = tabsData[activeTab];
  // 用 ref 读取最新 tabsData，避免 effect 因 tabsData 变化而反复触发
  const tabsRef = useRef(tabsData);
  tabsRef.current = tabsData;

  /** 加载指定 tab：结果按 key 合并进 state，互不覆盖 */
  const loadTab = useCallback(async (key: TabKey, page: number, kw: string) => {
    if (!kw) {
      setTabsData((prev) => ({ ...prev, [key]: { count: 0, page, list: [] } }));
      return;
    }
    const params = { keyword: kw, page, pageSize: 10 };
    try {
      let total = 0;
      let list: SearchTabItem[] = [];
      switch (key) {
        case "topics": {
          const res = await getSearchTopics(params);
          if (res?.code !== 200 || !res.data) return;
          total = res.data.total || 0;
          list = res.data.lists || [];
          break;
        }
        case "comment": {
          const res = await getSearchComments(params);
          if (res?.code !== 200 || !res.data) return;
          total = res.data.total || 0;
          list = res.data.lists || [];
          break;
        }
        case "group": {
          const res = await getSearchForums(params);
          if (res?.code !== 200 || !res.data) return;
          total = res.data.total || 0;
          list = res.data.lists || [];
          break;
        }
        case "user": {
          const res = await getSearchUsers(params);
          if (res?.code !== 200 || !res.data) return;
          total = res.data.total || 0;
          list = res.data.lists || [];
          break;
        }
        case "reply": {
          const res = await getSearchReplies(params);
          if (res?.code !== 200 || !res.data) return;
          total = res.data.total || 0;
          list = res.data.lists || [];
          break;
        }
      }
      setTabsData((prev) => ({
        ...prev,
        [key]: { count: total, page, list },
      }));
    } catch {
      message.error(TAB_ERROR_MSG[key]);
    }
  }, []);

  // 关键字变化：这是唯一需要整体重置所有 tab 的时机
  useEffect(() => {
    setTabsData(createInitialTabs());
  }, [keyword]);

  // 当前 tab 或关键字变化：使用该 tab 已保存的页码加载；已有数据则直接复用，页码不重置
  useEffect(() => {
    const state = tabsRef.current[activeTab];
    if (state.list.length === 0 && state.count === 0) {
      loadTab(activeTab, state.page, keyword);
    }
  }, [activeTab, keyword, loadTab]);

  /** 翻页：只重新加载当前 tab，页码写回该 tab 自己的状态 */
  const handlePageChange = (page: number) => {
    loadTab(activeTab, page, keyword);
  };

  const renderCard = (
    key: string,
    href: string,
    title: string,
    content: string,
  ) => (
    <div className={styles.card} key={key}>
      <h2 className={styles.cardTitle}>
        <Link href={href}>{title}</Link>
      </h2>
      <div className={styles.cardBody}>
        <Typography.Paragraph ellipsis={{ rows: 3 }}>
          {PlainText(content)}
        </Typography.Paragraph>
      </div>
    </div>
  );

  /** 按当前 tab 取对应字段渲染，避免各类型字段错位；key 用各类型自身唯一编号 */
  const renderItem = (item: SearchTabItem) => {
    switch (activeTab) {
      case "topics": {
        const topic = item as SearchTopicItem;
        return renderCard(
          `topic-${topic.topic_id}`,
          `/topics/${topic.topic_id}`,
          topic.title,
          topic.content,
        );
      }
      case "comment": {
        const comment = item as SearchCommentItem;
        return renderCard(
          `comment-${comment.comment_id}`,
          `/topics/${comment.topic_id}`,
          comment.topicTitle || "评论",
          comment.content,
        );
      }
      case "reply": {
        const reply = item as SearchReplyItem;
        return renderCard(
          `reply-${reply.reply_id}`,
          `/topics/${reply.topic_id}`,
          reply.topicTitle || "回复",
          reply.content,
        );
      }
      case "group": {
        const forum = item as SearchForumItem;
        return renderCard(
          `forum-${forum.forum_id}`,
          `/group/${forum.forum_id}`,
          forum.name,
          forum.description || "",
        );
      }
      case "user": {
        const user = item as SearchUserItem;
        return renderCard(
          `user-${user.uid}`,
          `/user/${user.uid}`,
          user.nickname || user.username,
          user.username,
        );
      }
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.layout}>
        {/* 左侧主列 */}
        <div className={styles.main}>
          {/* 顶部导航 */}
          <div className={styles.navBar}>
            <div className={styles.navInner}>
              {TAB_META.map((tab) => (
                <span
                  key={tab.key}
                  className={`${styles.tab} ${activeTab === tab.key ? styles.active : ""}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.label}
                </span>
              ))}
            </div>
          </div>

          {/* 结果列表 */}
          <div className={styles.discussion}>
            <div className={styles.mainCol}>
              {currentData.list.length > 0 ? (
                <div className={styles.pagination}>
                  {currentData.list.map((item) => renderItem(item))}
                  {currentData.count > 10 && (
                    <Pagination
                      current={currentData.page}
                      defaultCurrent={1}
                      defaultPageSize={10}
                      total={currentData.count}
                      onChange={handlePageChange}
                    />
                  )}
                </div>
              ) : (
                <div className={styles.emptyState}>
                  <img src="/images/user-data.svg" alt="" />
                  <p className={styles.emptyText}>暂无数据</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 右侧栏 */}
        <div className={styles.siderRight}>
          <SearchHot />
        </div>
      </div>
    </div>
  );
}
