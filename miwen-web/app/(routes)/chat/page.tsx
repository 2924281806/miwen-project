"use client";
import { getAllUserList, otherUserInfo } from "@/app/lib/api";
import {
  createConversation,
  deleteConversation,
  deleteMessage,
  getConversations,
  getMessageHistory,
  readConversation,
  sendMessage,
  uploadMsgImage,
} from "@/app/lib/message";
import { useUserStore } from "@/app/store/userStore";
import type { ConversationItem, MessageItem } from "@/app/types/chat";
import type { UserInfo } from "@/app/types/user";
import { useRouterPush } from "@/app/utils/routes";
import {
  ArrowLeftOutlined,
  CloseCircleFilled,
  CloseOutlined,
  CopyOutlined,
  DeleteOutlined,
  MessageOutlined,
  PictureOutlined,
  PlusOutlined,
  SearchOutlined,
  SendOutlined,
  SmileOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  Avatar,
  Badge,
  Button,
  Empty,
  Image,
  Input,
  message,
  Modal,
  Popconfirm,
  Popover,
  Spin,
  Upload,
} from "antd";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./chat.module.scss";

const EMOJIS = ["😀", "😂", "👍", "🎉", "🔥", "🤔", "😭", "🙏", "👏", "✅"];

const IMAGE_EXTS = ["image/jpeg", "image/png", "image/webp"];
const IMAGE_MAX_SIZE = 5 * 1024 * 1024;

const nowTime = () =>
  new Date().toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  });

/** 根据后端返回的时间字符串推导日期分组 */
const dayOf = (time: string): string => {
  if (!time) return "今天";
  if (time.startsWith("昨天")) return "昨天";
  if (/^\d{2}-\d{2}/.test(time)) return time.slice(0, 5);
  return "今天";
};

/** 统一提取接口错误提示 */
const errorTip = (err: unknown, fallback: string): string =>
  (err as { response?: { data?: { msg?: string } } })?.response?.data?.msg ||
  fallback;

export default function MessagePage() {
  const routePush = useRouterPush();
  const searchParams = useSearchParams();
  // URL 上的 ?uid= 为目标用户 uid，用于首次加载时自动选中对应会话
  const targetUid = useMemo(() => {
    const raw = searchParams.get("uid");
    const value = Number(raw);
    return raw && Number.isFinite(value) && value > 0 ? value : null;
  }, [searchParams]);
  const token = useUserStore((state) => state.token);
  const selfInfo = useUserStore((state) => state.userInfo);

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [convLoading, setConvLoading] = useState(false);
  const [msgLoading, setMsgLoading] = useState(false);
  const [inputText, setInputText] = useState("");
  const [sendLoading, setSendLoading] = useState(false);
  const [searchKey, setSearchKey] = useState("");
  const [tabKey, setTabKey] = useState<"all" | "unread">("all");
  const [newConvOpen, setNewConvOpen] = useState(false);
  const [userKeyword, setUserKeyword] = useState("");
  const [userList, setUserList] = useState<UserInfo[]>([]);
  const [userLoading, setUserLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  // 待发送的图片列表（上传后暂存，和输入框文字一起发送，最多 9 张）
  const [pendingImages, setPendingImages] = useState<string[]>([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  // 记录已应用过的 URL uid，保证自动选中只执行一次，不影响后续手动切会话
  const appliedUidRef = useRef<number | null>(null);

  const activeConv =
    conversations.find((item) => item.id === activeConvId) || null;
  const unreadTotal = conversations.reduce((sum, item) => sum + item.unread, 0);

  /** 会话列表：搜索 / 未读筛选交给后端 */
  const loadConversations = useCallback(async () => {
    if (!token) {
      setConversations([]);
      return;
    }
    setConvLoading(true);
    try {
      const res = await getConversations({
        search: searchKey.trim() || undefined,
        unread: tabKey === "unread" ? true : undefined,
      });
      if (res?.code === 200) {
        const lists = res.data ?? [];
        setConversations(lists);
        // URL uid 自动选中只在首次（每个 uid 一次）生效；ref 的写入放在 updater 外，
        // 避免 React 严格模式下 updater 被调用两次导致选中态被覆盖
        console.log(targetUid);
        console.log(appliedUidRef.current);
        const shouldApplyUid =
          Boolean(targetUid) && appliedUidRef.current !== targetUid;
        const matched = shouldApplyUid
          ? lists.find(
              (item) =>
                item.targetUser.id === targetUid ||
                Number(item.targetUser.uid) === targetUid,
            )
          : undefined;
        if (matched && targetUid) {
          appliedUidRef.current = targetUid;
        } else {
          const userRes = await otherUserInfo(String(targetUid));
          if (userRes?.code === 200) {
            handleStartChat(userRes.data);
          }
        }
        setActiveConvId((prev) => {
          if (matched) return matched.id;
          // 否则保持已选中的会话（仍存在时），避免列表刷新后丢失选中态
          return prev && lists.some((item) => item.id === prev) ? prev : null;
        });
      } else {
        message.warning(res?.msg || "获取会话列表失败");
      }
    } catch (err) {
      message.error(errorTip(err, "获取会话列表失败"));
    } finally {
      setConvLoading(false);
    }
  }, [token, searchKey, tabKey, targetUid]);

  useEffect(() => {
    const timer = setTimeout(loadConversations, searchKey ? 300 : 0);
    return () => clearTimeout(timer);
  }, [loadConversations]);

  /** 拉取当前会话的聊天记录（取最近一页，按时间正序） */
  const loadHistory = useCallback(async (convId: number) => {
    setMsgLoading(true);
    try {
      const res = await getMessageHistory({
        conversationId: convId,
        page: 1,
        pageSize: 50,
      });
      if (res?.code === 200) {
        setMessages(
          (res.data ?? []).map((item) => ({ ...item, day: dayOf(item.time) })),
        );
      } else {
        message.warning(res?.msg || "获取聊天记录失败");
      }
    } catch (err) {
      message.error(errorTip(err, "获取聊天记录失败"));
    } finally {
      setMsgLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    loadHistory(activeConvId);
    // 打开会话即标记已读，并本地清零红点
    readConversation(activeConvId).catch(() => undefined);
    setConversations((prev) =>
      prev.map((item) =>
        item.id === activeConvId ? { ...item, unread: 0 } : item,
      ),
    );
  }, [activeConvId, loadHistory]);

  const scrollBottom = useCallback(() => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }, 50);
  }, []);

  useEffect(() => {
    scrollBottom();
  }, [messages.length, activeConvId, scrollBottom]);

  /** 新建私信弹窗：拉取社区用户列表 */
  useEffect(() => {
    if (!newConvOpen) return;
    let cancelled = false;
    setUserLoading(true);
    getAllUserList()
      .then((res) => {
        if (!cancelled && res?.code === 200) {
          setUserList(res.data?.lists ?? []);
        }
      })
      .catch(() => message.error("获取用户列表失败"))
      .finally(() => {
        if (!cancelled) setUserLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [newConvOpen]);

  const filteredUsers = useMemo(() => {
    const key = userKeyword.trim();
    return userList.filter((user) => {
      if (user.uid === selfInfo?.uid) return false;
      if (!key) return true;
      return (user.nickname || "").includes(key) || user.username.includes(key);
    });
  }, [userList, userKeyword, selfInfo?.uid]);

  /** 统一发送：文本与多张图片可同时携带，成功返回 true，失败返回 false */
  const postMessage = async (content: string, images: string[] = []) => {
    if (!activeConvId) return false;
    const convId = activeConvId;
    setSendLoading(true);
    try {
      const res = await sendMessage({
        conversationId: convId,
        content: content || undefined,
        images: images.length > 0 ? images : undefined,
      });
      if (res?.code === 200 && res.data) {
        const saved: MessageItem = {
          ...res.data,
          day: dayOf(res.data.time),
        };
        setMessages((prev) => [...prev, saved]);
        setConversations((prev) =>
          prev.map((item) =>
            item.id === convId
              ? {
                  ...item,
                  lastMsg: content || "[图片]",
                  lastTime: saved.time,
                }
              : item,
          ),
        );
        return true;
      }
      message.warning(res?.msg || "发送失败");
      return false;
    } catch {
      return false;
    } finally {
      setSendLoading(false);
    }
  };

  const handleSendText = async () => {
    const val = inputText.trim();
    const images = pendingImages;
    if ((!val && images.length === 0) || !activeConvId || sendLoading) return;
    const ok = await postMessage(val, images);
    if (ok) {
      setInputText("");
      setPendingImages([]);
      return;
    }
    // 发送失败：本地插入失败气泡（保留图片与文字），支持重试
    setMessages((prev) => [
      ...prev,
      {
        id: -Date.now(),
        isSelf: true,
        content: val,
        images,
        image: images[0] || null,
        type: images.length > 0 ? (val ? "mixed" : "image") : "text",
        time: nowTime(),
        failed: true,
        day: "今天",
      },
    ]);
  };

  /** 失败消息重试（图文 / 多图一并重发） */
  const handleRetry = async (msg: MessageItem) => {
    if (!activeConvId) return;
    const images = msg.images ?? (msg.image ? [msg.image] : []);
    try {
      const res = await sendMessage({
        conversationId: activeConvId,
        content: msg.content || undefined,
        images: images.length > 0 ? images : undefined,
      });
      if (res?.code === 200 && res.data) {
        const saved: MessageItem = { ...res.data, day: dayOf(res.data.time) };
        setMessages((prev) =>
          prev.map((item) => (item.id === msg.id ? saved : item)),
        );
        message.success("已重新发送");
      } else {
        message.warning(res?.msg || "重试失败");
      }
    } catch (err) {
      message.error(errorTip(err, "重试失败"));
    }
  };

  /** 图片：先上传拿 url 暂存（可多张），点发送时与文字一起提交 */
  const handleImageUpload = (file: File) => {
    if (!IMAGE_EXTS.includes(file.type)) {
      message.error("仅支持 JPG / PNG / WebP 格式");
      return Upload.LIST_IGNORE;
    }
    if (file.size > IMAGE_MAX_SIZE) {
      message.error("图片大小不能超过 5MB");
      return Upload.LIST_IGNORE;
    }
    if (!activeConvId) return Upload.LIST_IGNORE;
    if (pendingImages.length >= 9) {
      message.warning("一次最多发送 9 张图片");
      return Upload.LIST_IGNORE;
    }
    void (async () => {
      setSendLoading(true);
      try {
        const up = await uploadMsgImage(file);
        if (up?.code !== 200 || !up.data) {
          message.warning(up?.msg || "图片上传失败");
          return;
        }
        setPendingImages((prev) =>
          prev.length >= 9 || prev.includes(up.data!)
            ? prev
            : [...prev, up.data!],
        );
        message.success("图片已添加，可继续选择或输入文字后一起发送");
      } catch (err) {
        message.error(errorTip(err, "图片上传失败"));
      } finally {
        setSendLoading(false);
      }
    })();
    return Upload.LIST_IGNORE;
  };
  const handleCopy = async (msg: MessageItem) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      message.success("已复制");
    } catch {
      message.warning("复制失败，请手动选择复制");
    }
  };

  const handleDelete = async (msg: MessageItem) => {
    try {
      const res = await deleteMessage(msg.id);
      if (res?.code !== 200) {
        message.warning(res?.msg || "删除失败");
        return;
      }
      setMessages((prev) => prev.filter((item) => item.id !== msg.id));
      message.success("已删除");
    } catch (err) {
      message.error(errorTip(err, "删除失败"));
    }
  };

  /** 新建会话：调用接口拿会话 id 后直接进入聊天 */
  const handleStartChat = async (user: UserInfo) => {
    try {
      const res = await createConversation(Number(user.uid));
      if (res?.code !== 200 || typeof res.data !== "number") {
        message.warning(res?.msg || "创建会话失败");
        return;
      }
      const convId = res.data;
      setNewConvOpen(false);
      setUserKeyword("");
      setConversations((prev) =>
        prev.some((item) => item.id === convId)
          ? prev
          : [
              {
                id: convId,
                targetUser: {
                  id: Number(user.uid),
                  uid: user.uid,
                  nickname: user.nickname || user.username,
                  avatar: user.avatar ?? null,
                  online: false,
                },
                lastMsg: "",
                lastTime: "刚刚",
                unread: 0,
              },
              ...prev,
            ],
      );
      setActiveConvId(convId);
    } catch (err) {
      message.error(errorTip(err, "创建会话失败"));
    }
  };

  const deleteConvers = async (convId: number) => {
    try {
      const res = await deleteConversation(convId);
      if (res?.code !== 200) {
        message.warning(res?.msg || "删除会话失败");
        return;
      }
      const rest = conversations.filter((item) => item.id !== convId);
      setConversations(rest);
      setActiveConvId(rest[0]?.id ?? null);
      message.success("已从本端移除会话");
    } catch (err) {
      message.error(errorTip(err, "删除会话失败"));
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendText();
    }
  };

  /** 是否为同一发送者连续消息的第一条（只有第一条展示头像） */
  const isFirstOfGroup = (list: MessageItem[], index: number): boolean => {
    if (index === 0) return true;
    const prev = list[index - 1];
    const cur = list[index];
    return prev.isSelf !== cur.isSelf || prev.day !== cur.day;
  };

  const renderMessages = () => {
    let lastDay: string | undefined;
    return messages.map((msg, index) => {
      const showAvatar = isFirstOfGroup(messages, index);
      const showDay = msg.day !== lastDay;
      const images = msg.images ?? (msg.image ? [msg.image] : []);
      lastDay = msg.day;
      return (
        <div key={msg.id}>
          {showDay && msg.day && (
            <div className={styles.dayDivider}>{msg.day}</div>
          )}
          <div
            className={`${styles.msgRow} ${msg.isSelf ? styles.self : styles.other}`}
          >
            {!msg.isSelf &&
              (showAvatar ? (
                <Avatar
                  src={activeConv?.targetUser.avatar || undefined}
                  size={36}
                  icon={<UserOutlined />}
                  className={styles.msgAvatar}
                  alt={activeConv?.targetUser.nickname || ""}
                />
              ) : (
                <span className={styles.avatarPlaceholder} />
              ))}
            <div className={styles.msgMain}>
              <span
                className={`${styles.msgMeta} ${msg.isSelf ? styles.selfTime : styles.otherTime}`}
              >
                {msg.time}
              </span>
              <div
                className={`${styles.msgBubble} ${msg.isSelf ? styles.bubbleSelf : styles.bubbleOther} ${msg.failed ? styles.bubbleFailed : ""} ${images.length ? styles.msgImages : ""}`}
              >
                {images.length > 0 && (
                  <div
                    className={`${styles.msgImages} ${styles.msgImagesSingle}`}
                  >
                    {images.map((url) => (
                      <img
                        key={url}
                        className={
                          images.length ? styles.msgImage : styles.msgThumb
                        }
                        src={url}
                        alt="聊天图片"
                        onClick={() => setPreviewUrl(url)}
                      />
                    ))}
                  </div>
                )}
                {msg.content && (
                  <span
                    className={`${styles.msgText} ${images.length > 0 ? styles.msgTextWithImage : ""}`}
                  >
                    {msg.content}
                  </span>
                )}
                {msg.failed && (
                  <span className={styles.failBox}>
                    <CloseCircleFilled className={styles.failIcon} />
                    <span
                      className={styles.retryText}
                      onClick={() => handleRetry(msg)}
                    >
                      重试
                    </span>
                  </span>
                )}
              </div>
              <div
                className={`${styles.msgActions} ${msg.isSelf ? styles.actionsSelf : styles.actionsOther}`}
              >
                <span
                  className={styles.actionBtn}
                  onClick={() => handleCopy(msg)}
                >
                  <CopyOutlined />
                  复制文字
                </span>
                {msg.isSelf && (
                  <Popconfirm
                    title="删除消息"
                    description="确定要删除当前消息吗?"
                    onConfirm={() => handleDelete(msg)}
                    onCancel={() => {}}
                    okText="确定"
                    cancelText="取消"
                  >
                    <span className={styles.actionBtn}>
                      <DeleteOutlined />
                      删除
                    </span>
                  </Popconfirm>
                )}
              </div>
            </div>
            {msg.isSelf &&
              (showAvatar ? (
                <Avatar
                  src={selfInfo?.avatar || undefined}
                  size={36}
                  icon={<UserOutlined />}
                  className={styles.msgAvatar}
                  alt={selfInfo?.nickname || ""}
                />
              ) : (
                <span className={styles.avatarPlaceholder} />
              ))}
          </div>
        </div>
      );
    });
  };

  // 图片组件，hover展示删除按钮
  const PreviewImageWithDelete = ({
    src,
    onDelete,
  }: {
    src: string;
    onDelete: () => void;
  }) => {
    const [hover, setHover] = useState(false);
    return (
      <div
        className={styles.imageItem}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
      >
        <Image
          className={styles.msgSrc}
          src={src}
          width={40}
          height={40}
          preview
        />
        {hover && (
          <Button
            className={styles.imageClose}
            danger
            size="small"
            icon={<CloseOutlined />}
            onClick={(e) => {
              e.stopPropagation(); // 阻止打开图片预览弹窗
              onDelete();
            }}
          />
        )}
      </div>
    );
  };
  const handleRemove = (idx: number) => {
    setPendingImages((prev) => prev.filter((_, i) => i !== idx));
  };
  return (
    <div className={styles.page}>
      <div
        className={`${styles.wrapper} ${activeConvId ? styles.chatOpen : ""}`}
      >
        {/* ============ 左侧会话列表 ============ */}
        <aside className={styles.convSider}>
          <div className={styles.convHeader}>
            <h3 className={styles.convTitle}>私信</h3>
            <Button
              size="small"
              type="primary"
              icon={<PlusOutlined />}
              onClick={() =>
                token ? setNewConvOpen(true) : message.warning("请先登录")
              }
            >
              新建私信
            </Button>
          </div>

          <Input
            className={styles.convSearch}
            placeholder="搜索用户名 / 消息"
            prefix={<SearchOutlined />}
            allowClear
            value={searchKey}
            onChange={(e) => setSearchKey(e.target.value)}
          />

          <div className={styles.convTabs}>
            <span
              className={`${styles.convTab} ${tabKey === "all" ? styles.tabActive : ""}`}
              onClick={() => setTabKey("all")}
            >
              全部会话
            </span>
            <span
              className={`${styles.convTab} ${tabKey === "unread" ? styles.tabActive : ""}`}
              onClick={() => setTabKey("unread")}
            >
              未读
              {unreadTotal > 0 && (
                <Badge
                  count={unreadTotal}
                  size="small"
                  overflowCount={99}
                  className={styles.tabBadge}
                />
              )}
            </span>
          </div>

          <div className={styles.convListWrap}>
            {convLoading && conversations.length === 0 ? (
              <div className={styles.emptyWrap}>
                <Spin />
              </div>
            ) : conversations.length === 0 ? (
              <div className={styles.emptyWrap}>
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={token ? "暂无私信" : "登录后查看私信"}
                />
              </div>
            ) : (
              conversations.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setActiveConvId(item.id)}
                  className={`${styles.convItem} ${activeConvId === item.id ? styles.active : ""}`}
                >
                  <div className={styles.convAvatarWrap}>
                    <Badge
                      dot
                      color={item.targetUser.online ? "#52c41a" : "#c9cdd4"}
                      offset={[-2, 34]}
                    >
                      <Avatar
                        src={item.targetUser.avatar || undefined}
                        size={44}
                        icon={<UserOutlined />}
                        alt={item.targetUser.nickname || ""}
                      />
                    </Badge>
                  </div>
                  <div className={styles.convItemInfo}>
                    <div className={styles.convItemTop}>
                      <span className={styles.convName}>
                        {item.targetUser.nickname || "用户"}
                      </span>
                      <span className={styles.convTime}>{item.lastTime}</span>
                    </div>
                    <div className={styles.convItemBottom}>
                      <span className={styles.convLastMsg}>
                        {item.lastMsg || "暂无消息"}
                      </span>
                      {item.unread > 0 && (
                        <Badge
                          count={item.unread}
                          size="small"
                          overflowCount={99}
                          className={styles.unreadBadge}
                        />
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* ============ 右侧聊天面板 ============ */}
        <main className={styles.chatContent}>
          {activeConv ? (
            <>
              <header className={styles.chatHeader}>
                <div className={styles.headerLeft}>
                  <button
                    type="button"
                    className={styles.backBtn}
                    aria-label="返回会话列表"
                    onClick={() => setActiveConvId(null)}
                  >
                    <ArrowLeftOutlined />
                  </button>
                  <Avatar
                    src={activeConv.targetUser.avatar || undefined}
                    size={38}
                    icon={<UserOutlined />}
                    alt={activeConv.targetUser.nickname || ""}
                  />
                  <div className={styles.headerUser}>
                    <div className={styles.headerName}>
                      {activeConv.targetUser.nickname || "用户"}
                    </div>
                    <div className={styles.headerStatus}>
                      <span
                        className={
                          activeConv.targetUser.online
                            ? styles.statusDotOnline
                            : styles.statusDotOffline
                        }
                      />
                      {activeConv.targetUser.online ? "在线" : "离线"}
                    </div>
                  </div>
                </div>
                <div className={styles.headerActions}>
                  <Button
                    size="small"
                    onClick={() =>
                      routePush(`/user/${activeConv.targetUser.id}`)
                    }
                  >
                    访问主页
                  </Button>
                  <Popconfirm
                    title="删除当前会话"
                    description="确定要删除当前会话吗?"
                    onConfirm={() => deleteConvers(activeConv.id)}
                    onCancel={() => {}}
                    okText="确定"
                    cancelText="取消"
                  >
                    <Button size="small">删除会话</Button>
                  </Popconfirm>
                </div>
              </header>

              <div ref={scrollRef} className={styles.msgWrap}>
                {msgLoading ? (
                  <div className={styles.emptyChat}>
                    <Spin />
                  </div>
                ) : messages.length === 0 ? (
                  <div className={styles.emptyChat}>
                    <div className={styles.emptyChatIcon}>
                      <MessageOutlined />
                    </div>
                    <p>发送第一条消息，开启与 TA 的对话</p>
                  </div>
                ) : (
                  renderMessages()
                )}
              </div>

              <footer className={styles.inputWrap}>
                {pendingImages.length > 0 && (
                  <div className={styles.attachWrap}>
                    {pendingImages.map((img, index) => (
                      <PreviewImageWithDelete
                        key={index}
                        src={img}
                        onDelete={() => handleRemove(index)}
                      />
                    ))}
                    <span className={styles.attachTip}>
                      图片将随文字一起发送
                    </span>
                  </div>
                )}
                <div className={styles.inputToolbar}>
                  <Popover
                    trigger="click"
                    placement="topLeft"
                    content={
                      <div className={styles.emojiGrid}>
                        {EMOJIS.map((emoji) => (
                          <span
                            key={emoji}
                            className={styles.emojiItem}
                            onClick={() => setInputText((prev) => prev + emoji)}
                          >
                            {emoji}
                          </span>
                        ))}
                      </div>
                    }
                  >
                    <button type="button" className={styles.toolBtn}>
                      <SmileOutlined />
                    </button>
                  </Popover>
                  <Upload
                    showUploadList={false}
                    accept="image/png,image/jpeg,image/webp"
                    beforeUpload={handleImageUpload}
                  >
                    <button type="button" className={styles.toolBtn}>
                      <PictureOutlined />
                    </button>
                  </Upload>
                  <span className={styles.shortcutTip}>
                    Enter 发送，Shift + Enter 换行
                  </span>
                </div>
                <div className={styles.inputRow}>
                  <Input.TextArea
                    className={styles.inputTextarea}
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={onKeyDown}
                    placeholder="输入消息..."
                    autoSize={{ minRows: 1, maxRows: 4 }}
                    maxLength={1000}
                  />
                  <Button
                    type="primary"
                    className={styles.sendBtn}
                    icon={
                      sendLoading ? <Spin size="small" /> : <SendOutlined />
                    }
                    onClick={handleSendText}
                    loading={sendLoading}
                    disabled={
                      (!inputText.trim() && !pendingImages.length) ||
                      sendLoading
                    }
                  >
                    {sendLoading ? "发送中" : "发送"}
                  </Button>
                </div>
              </footer>
            </>
          ) : (
            <div className={styles.noChat}>
              <Empty description="选择会话开始聊天" />
            </div>
          )}
        </main>
      </div>

      {/* 新建私信弹窗 */}
      <Modal
        open={newConvOpen}
        title="发起私信"
        footer={null}
        onCancel={() => setNewConvOpen(false)}
        width={420}
      >
        <Input
          placeholder="搜索用户昵称"
          prefix={<SearchOutlined />}
          allowClear
          value={userKeyword}
          onChange={(e) => setUserKeyword(e.target.value)}
          style={{ marginBottom: 12 }}
        />
        <div className={styles.userList}>
          {userLoading ? (
            <div style={{ textAlign: "center", padding: 24 }}>
              <Spin />
            </div>
          ) : filteredUsers.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="未搜索到用户"
            />
          ) : (
            filteredUsers.map((user) => (
              <div
                key={user.uid}
                className={styles.userOption}
                onClick={() => handleStartChat(user)}
              >
                <Avatar
                  src={user.avatar || undefined}
                  size={40}
                  icon={<UserOutlined />}
                  alt={user.nickname || ""}
                />
                <div className={styles.userOptionInfo}>
                  <span className={styles.userOptionName}>
                    {user.nickname || user.username}
                  </span>
                  <span className={styles.userOptionStatus}>
                    @{user.username}
                  </span>
                </div>
                <Button size="small">发私信</Button>
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* 图片预览弹窗 */}
      <Modal
        open={Boolean(previewUrl)}
        footer={null}
        title="图片预览"
        onCancel={() => setPreviewUrl(null)}
        width={640}
      >
        {previewUrl && (
          <img
            className={styles.previewImage}
            src={previewUrl}
            alt="图片预览"
          />
        )}
      </Modal>
    </div>
  );
}
