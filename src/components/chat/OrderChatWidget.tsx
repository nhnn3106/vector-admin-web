'use client';

import React from 'react';
import { io, Socket } from 'socket.io-client';
import { jwtDecode } from 'jwt-decode';
import { MessageCircle, Send, X, WifiOff, Loader2, Phone, PhoneMissed } from 'lucide-react';
import { API_CONFIG } from '../../config/api';
import { authFetch } from '../../lib/authFetch';

interface ChatMessage {
  _id: string;
  orderId: string;
  /** Id người dùng IAM của người gửi. */
  senderId: string;
  senderRole: string;
  content: string;
  /** CALL = dòng nhật ký cuộc gọi thoại, người gửi là người gọi. */
  kind?: 'TEXT' | 'CALL';
  call?: { status: 'COMPLETED' | 'MISSED' | 'REJECTED'; durationSec?: number };
  readBy: string[];
  createdAt: string;
}

type ConnectionState = 'connecting' | 'joined' | 'error';

interface OrderChatWidgetProps {
  orderId: string;
  orderCode?: string;
}

const readToken = () => (typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null);

const readMyUserId = (): string | null => {
  const token = readToken();
  if (!token) return null;
  try {
    return jwtDecode<{ sub?: string }>(token).sub ?? null;
  } catch {
    return null;
  }
};

// Tin mình gửi về lại qua cả ack lẫn 'receive_message' (server phát cho cả
// phòng), nên gộp theo _id để không hiện trùng.
const mergeMessages = (current: ChatMessage[], incoming: ChatMessage[]) => {
  const byId = new Map(current.map((message) => [message._id, message]));
  incoming.forEach((message) => byId.set(message._id, message));
  return [...byId.values()].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
};

const senderLabel = (role: string) => {
  const normalized = role.replace(/^ROLE_/, '');
  if (normalized === 'DRIVER') return 'Tài xế';
  if (normalized === 'SUPER_ADMIN' || normalized === 'DISPATCHER') return 'Điều phối viên';
  return 'Doanh nghiệp';
};

const formatDuration = (seconds = 0) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

const callLogLabel = (call: NonNullable<ChatMessage['call']>, isMine: boolean) => {
  if (call.status === 'COMPLETED') return `${isMine ? 'Cuộc gọi đi' : 'Cuộc gọi đến'} · ${formatDuration(call.durationSec)}`;
  if (call.status === 'REJECTED') return isMine ? 'Tài xế đã từ chối cuộc gọi' : 'Bạn đã từ chối cuộc gọi';
  return isMine ? 'Tài xế không nghe máy' : 'Cuộc gọi nhỡ';
};

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

/**
 * Chat theo đơn giữa doanh nghiệp và (các) tài xế đang giữ kiện của đơn, qua
 * chat-service. Nút mở nằm trong panel theo dõi đơn; socket giữ kết nối suốt
 * lúc panel mở để số tin chưa đọc trên nút cập nhật ngay cả khi khung đang đóng.
 */
export function OrderChatWidget({ orderId, orderCode }: OrderChatWidgetProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [historyError, setHistoryError] = React.useState<string | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = React.useState(true);
  const [connection, setConnection] = React.useState<ConnectionState>('connecting');
  const [draft, setDraft] = React.useState('');
  const [isSending, setIsSending] = React.useState(false);
  const [myUserId] = React.useState(readMyUserId);
  const socketRef = React.useRef<Socket | null>(null);
  const listEndRef = React.useRef<HTMLDivElement | null>(null);
  const isOpenRef = React.useRef(isOpen);
  isOpenRef.current = isOpen;

  const markRead = React.useCallback(() => {
    void authFetch(`/api/v1/chat/orders/${encodeURIComponent(orderId)}/read`, { method: 'PATCH' }).catch(() => undefined);
    if (!myUserId) return;
    setMessages((current) =>
      current.some((message) => !message.readBy.includes(myUserId))
        ? current.map((message) =>
            message.readBy.includes(myUserId) ? message : { ...message, readBy: [...message.readBy, myUserId] },
          )
        : current,
    );
  }, [orderId, myUserId]);

  const loadHistory = React.useCallback(async () => {
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const response = await authFetch(`/api/v1/chat/orders/${encodeURIComponent(orderId)}/messages?limit=200`);
      if (!response.ok) {
        setHistoryError(
          response.status === 403
            ? 'Bạn không có quyền xem cuộc trò chuyện của đơn này.'
            : 'Không tải được tin nhắn. Thử lại sau.',
        );
        return;
      }
      const payload = await response.json();
      const items: ChatMessage[] = payload?.data?.items ?? [];
      setMessages((current) => mergeMessages(current, items));
    } catch {
      setHistoryError('Không tải được tin nhắn. Thử lại sau.');
    } finally {
      setIsLoadingHistory(false);
    }
  }, [orderId]);

  React.useEffect(() => {
    // Đổi sang đơn khác thì bỏ hội thoại của đơn cũ.
    setMessages([]);
    setDraft('');
    void loadHistory();
  }, [loadHistory]);

  React.useEffect(() => {
    if (!readToken()) {
      setConnection('error');
      return;
    }

    const socket: Socket = io(API_CONFIG.gatewayUrl, {
      path: API_CONFIG.chatSocketPath,
      // Callback thay vì object tĩnh: mỗi lần (re)connect đọc lại token mới nhất.
      auth: (callback) => callback({ token: readToken() }),
      transports: ['websocket'],
      autoConnect: false,
    });
    socketRef.current = socket;

    // Phòng socket.io không tồn tại qua reconnect: mỗi lần connect phải join
    // lại, và tải lại lịch sử để bù tin đến trong lúc mất kết nối.
    let hasConnectedBefore = false;
    socket.on('connect', () => {
      setConnection('connecting');
      socket.emit('join_room', { orderId }, (ack: { joined: boolean }) => {
        setConnection(ack?.joined ? 'joined' : 'error');
      });
      if (hasConnectedBefore) void loadHistory();
      hasConnectedBefore = true;
    });
    socket.on('connect_error', () => setConnection('error'));
    socket.on('disconnect', () => setConnection('connecting'));
    socket.on('receive_message', (message: ChatMessage) => {
      if (message.orderId !== orderId) return;
      setMessages((current) => mergeMessages(current, [message]));
      if (isOpenRef.current && message.senderId !== myUserId) markRead();
    });

    const connectTimer = window.setTimeout(() => socket.connect(), 0);

    // Chrome đóng cứng WebSocket khi trang vào bfcache (back/forward); component
    // không unmount nên phải tự bắt pageshow để nối lại.
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) socket.connect();
    };
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      window.clearTimeout(connectTimer);
      window.removeEventListener('pageshow', handlePageShow);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [orderId, myUserId, loadHistory, markRead]);

  const unreadCount = myUserId
    ? messages.filter((message) => message.senderId !== myUserId && !message.readBy.includes(myUserId)).length
    : 0;

  React.useEffect(() => {
    if (isOpen && unreadCount > 0) markRead();
  }, [isOpen, unreadCount, markRead]);

  React.useEffect(() => {
    if (isOpen) listEndRef.current?.scrollIntoView({ block: 'end' });
  }, [isOpen, messages.length]);

  const handleSend = (event: React.FormEvent) => {
    event.preventDefault();
    const content = draft.trim();
    const socket = socketRef.current;
    if (!content || !socket || connection !== 'joined' || isSending) return;

    setIsSending(true);
    socket.timeout(10_000).emit(
      'send_message',
      { orderId, content },
      (timeoutError: Error | null, saved: ChatMessage | { error: string }) => {
        setIsSending(false);
        if (timeoutError || !saved || 'error' in saved) {
          setConnection('error');
          return;
        }
        setDraft('');
        setMessages((current) => mergeMessages(current, [saved]));
      },
    );
  };

  const canSend = connection === 'joined' && draft.trim().length > 0 && !isSending;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="relative flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-blue-700 transition-colors hover:bg-slate-50"
      >
        <MessageCircle size={18} />
        Nhắn tin với tài xế
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-red-500 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fixed bottom-4 right-4 z-50 flex h-[min(520px,calc(100vh-2rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border-strong/40 bg-white shadow-2xl">
          <div className="flex items-center gap-3 bg-brand-navy px-4 py-3 text-white">
            <MessageCircle size={20} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Nhắn tin với tài xế</p>
              {orderCode && <p className="truncate text-xs text-white/70">Đơn {orderCode}</p>}
            </div>
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${connection === 'joined' ? 'bg-emerald-400' : 'bg-slate-400'}`}
              title={connection === 'joined' ? 'Đã kết nối' : 'Chưa kết nối'}
            />
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-full p-1 transition-colors hover:bg-white/10"
              aria-label="Đóng khung chat"
            >
              <X size={18} />
            </button>
          </div>

          {connection === 'error' && (
            <div className="flex items-center gap-2 bg-white px-4 py-2 text-xs font-semibold text-amber-700">
              <WifiOff size={14} /> Mất kết nối chat. Tin nhắn chưa gửi được.
            </div>
          )}

          <div className="flex-1 space-y-2 overflow-y-auto bg-slate-50 p-4">
            {isLoadingHistory && messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-slate-400">
                <Loader2 size={22} className="animate-spin" />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center text-sm text-slate-muted">
                <MessageCircle size={32} className="mb-2 text-slate-300" />
                {historyError ?? 'Chưa có tin nhắn nào cho đơn này.'}
              </div>
            ) : (
              messages.map((message) => {
                const isMine = message.senderId === myUserId;
                if (message.kind === 'CALL' && message.call) {
                  const isMissed = message.call.status !== 'COMPLETED';
                  return (
                    <div key={message._id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                      <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-heading">
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-full ${
                            isMissed ? 'bg-white text-red-700 border border-slate-200' : 'bg-white text-emerald-700 border border-slate-200'
                          }`}
                        >
                          {isMissed ? <PhoneMissed size={14} /> : <Phone size={14} />}
                        </span>
                        <span className="font-semibold">{callLogLabel(message.call, isMine)}</span>
                        <span className="text-[11px] text-slate-400">{formatTime(message.createdAt)}</span>
                      </div>
                    </div>
                  );
                }
                return (
                  <div key={message._id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                        isMine
                          ? 'rounded-br-sm bg-blue-600 text-white'
                          : 'rounded-bl-sm border border-slate-200 bg-white text-slate-heading'
                      }`}
                    >
                      {!isMine && (
                        <p className="mb-0.5 text-xs font-bold text-slate-500">{senderLabel(message.senderRole)}</p>
                      )}
                      <p className="whitespace-pre-wrap break-words">{message.content}</p>
                      <p className={`mt-1 text-right text-xs ${isMine ? 'text-white/70' : 'text-slate-400'}`}>
                        {formatTime(message.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={listEndRef} />
          </div>

          <form onSubmit={handleSend} className="flex items-end gap-2 border-t border-slate-200 bg-white p-3">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  handleSend(event);
                }
              }}
              placeholder="Nhập tin nhắn..."
              rows={1}
              maxLength={1000}
              className="max-h-28 min-h-10 flex-1 resize-none rounded-2xl bg-slate-100 px-4 py-2.5 text-sm text-slate-heading outline-none focus:ring-2 focus:ring-blue-200"
            />
            <button
              type="submit"
              disabled={!canSend}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition-opacity disabled:opacity-40"
              aria-label="Gửi"
            >
              {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
