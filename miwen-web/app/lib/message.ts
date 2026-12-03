import type {
  ConversationItem,
  MessageHistoryParams,
  MessageItem,
  SendMessageParams,
} from "@/app/types/chat";
import type { ApiResult } from "@/app/types/user";
import { request } from "./request";

/** 会话列表：可按昵称/最后消息搜索，unread=true 只看有未读的会话 */
export const getConversations = async (params?: {
  search?: string;
  unread?: boolean;
}) => {
  const res = await request.get<ApiResult<ConversationItem[]>>(
    "/api/message/conversations",
    {
      params: {
        search: params?.search || undefined,
        unread: params?.unread ? true : undefined,
      },
    },
  );
  return res.data;
};

/** 聊天记录：按会话分页拉取（返回按时间正序的一页） */
export const getMessageHistory = async (params: MessageHistoryParams) => {
  const res = await request.get<ApiResult<MessageItem[]>>(
    "/api/message/history",
    { params },
  );
  return res.data;
};

/** 发送消息（文本 / 图片地址） */
export const sendMessage = async (data: SendMessageParams) => {
  const res = await request.post<ApiResult<MessageItem>>(
    "/api/message/send",
    data,
  );
  return res.data;
};

/** 标记会话已读，清空未读红点（后端为 POST） */
export const readConversation = async (conversationId: number) => {
  const res = await request.post<ApiResult<null>>(
    `/api/message/read/${conversationId}`,
  );
  return res.data;
};

/** 新建会话（已存在则返回已有会话 id） */
export const createConversation = async (targetUserId: number) => {
  const res = await request.post<ApiResult<number>>(
    "/api/message/conversation",
    { targetUserId },
  );
  return res.data;
};

/** 上传私信图片，返回可直接发送的图片 url */
export const uploadMsgImage = async (file: File) => {
  const formData = new FormData();
  formData.append("file", file);
  const res = await request.post<ApiResult<string>>(
    "/api/upload/msg-image",
    formData,
  );
  return res.data;
};

// 删除指定消息
export const deleteMessage = async (messageId: number) => {
  const res = await request.post<ApiResult<null>>(
    `/api/message/deleteMsg/${messageId}`,
  );
  return res.data;
};

// 删除指定会话
export const deleteConversation = async (conversationId: number) => {
  const res = await request.post<ApiResult<null>>(
    `/api/message/deleteConversation/${conversationId}`,
  );
  return res.data;
};
