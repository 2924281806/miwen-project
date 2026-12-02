// 私信相关类型（对齐后端 app/schemas/message.py）
export interface UserItem {
  /** 对方用户数字ID（uid 转 int） */
  id: number;
  /** 对方用户 uid */
  uid?: string;
  nickname: string | null;
  avatar: string | null;
  online: boolean;
}

export interface ConversationItem {
  id: number;
  targetUser: UserItem;
  lastMsg: string;
  lastTime: string;
  unread: number;
}

export interface MessageItem {
  id: number;
  isSelf: boolean;
  content: string;
  type: "text" | "image";
  time: string;
  failed?: boolean;
  /** 日期分组（前端根据 time 推导），用于渲染「今天 / 昨天」分割线 */
  day?: string;
}

export interface MessageHistoryParams {
  conversationId: number;
  page: number;
  pageSize: number;
}

export interface SendMessageParams {
  conversationId: number;
  content: string;
  type: "text" | "image";
}
