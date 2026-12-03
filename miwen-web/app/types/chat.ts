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
  /** 文本内容，图片消息可能为空字符串 */
  content: string;
  /** 图片地址，图文消息时与 content 同时存在（兼容单图） */
  image?: string | null;
  /** 图片地址列表，支持一条消息多张图片 */
  images?: string[] | null;
  type: "text" | "image" | "mixed";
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
  /** 文本内容，可单独发送或与图片一起发送 */
  content?: string;
  /** 图片地址列表（上传接口返回），可与文本一起发送，最多 9 张 */
  images?: string[];
}
