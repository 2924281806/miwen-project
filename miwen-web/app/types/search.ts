// 综合搜索相关类型（对齐后端 app/schemas/search.py 的五类返回结构）
export interface SearchTopicItem {
  topic_id: number;
  forum_id: number;
  uid: string;
  title: string;
  content: string;
  created_at: string;
}

export interface SearchCommentItem {
  comment_id: number;
  topic_id: number;
  topicTitle: string;
  content: string;
  uid: string;
  created_at: string;
}

export interface SearchReplyItem {
  reply_id: number;
  comment_id: number;
  topic_id: number;
  topicTitle?: string;
  content: string;
  uid: string;
  created_at: string;
}

export interface SearchUserItem {
  uid: string;
  username: string;
  nickname: string | null;
  avatar: string | null;
}

export interface SearchForumItem {
  forum_id: number;
  uid: string;
  name: string;
  description: string | null;
  created_at: string;
}

export type SearchTabItem =
  | SearchTopicItem
  | SearchCommentItem
  | SearchReplyItem
  | SearchUserItem
  | SearchForumItem;
