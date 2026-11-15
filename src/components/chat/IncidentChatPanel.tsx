'use client';

import React from 'react';
import { io, Socket } from 'socket.io-client';
import { jwtDecode } from 'jwt-decode';
import { MessageCircle, Send, WifiOff, Loader2, Phone, PhoneMissed, Lock } from 'lucide-react';
import { API_CONFIG } from '../../config/api';
import { authFetch } from '../../lib/authFetch';
import { tr } from '@/i18n/runtime';

interface ChatMessage {
  _id: string;
  incidentId?: string;
  senderId: string;
  senderRole: string;
  content: string;
  kind?: 'TEXT' | 'CALL';
  call?: { status: 'COMPLETED' | 'MISSED' | 'REJECTED'; durationSec?: number };
  readBy: string[];
  createdAt: string;
}

type ConnectionState = 'connecting' | 'joined' | 'error';

interface IncidentChatPanelProps {
  incidentId: string;
  driverName?: string | null;
  /** Sự cố đã xử lý xong: chỉ xem lại, không nhắn thêm. */
  closed: boolean;
  /** Báo trang sự cố đã đọc hết để bỏ chấm "tin mới" ở dòng. */
  onRead?: () => void;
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

const isAdminRole = (role: string) => role.replace(/^ROLE_/, '') === 'SUPER_ADMIN';

// Tin mình gửi về lại qua cả ack lẫn 'receive_message', nên gộp theo _id để không hiện trùng.
const mergeMessages = (current: ChatMessage[], incoming: ChatMessage[]) => {
  const byId = new Map(current.map((message) => [message._id, message]));
  incoming.forEach((message) => byId.set(message._id, message));
  return [...byId.values()].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
};

const formatDuration = (seconds = 0) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

/** Admin nào gọi cũng tính là phía admin — chỉ phân biệt tài xế với quản trị viên. */
const callLogLabel = (call: NonNullable<ChatMessage['call']>, byAdmin: boolean) => {
  if (call.status === 'COMPLETED') return tr(byAdmin ? 'chat.incident.callOut' : 'chat.incident.callIn', { duration: formatDuration(call.durationSec) });
  if (call.status === 'REJECTED') return byAdmin ? tr('chat.common.driverDeclined') : tr('chat.incident.declinedDriver');
  return byAdmin ? tr('chat.common.driverNoAnswer') : tr('chat.incident.missedFromDriver');
};

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

/**
 * Hội thoại riêng giữa tài xế của sự cố và quản trị viên (chat-service, phòng
 * incident_{id}). Doanh nghiệp không thấy. Mọi admin cùng thấy một hội thoại;
 * tin của admin khác hiện bên phải như tin của mình (cùng phía "Quản trị viên").
 */
export function IncidentChatPanel({ incidentId, driverName, closed: closedProp, onRead }: IncidentChatPanelProps) {
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [historyError, setHistoryError] = React.useState<string | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = React.useState(true);
  const [connection, setConnection] = React.useState<ConnectionState>('connecting');
  const [closed, setClosed] = React.useState(closedProp);
  const [draft, setDraft] = React.useState('');
  const [isSending, setIsSending] = React.useState(false);
  const [sendError, setSendError] = React.useState<string | null>(null);
  const [myUserId] = React.useState(readMyUserId);
  const socketRef = React.useRef<Socket | null>(null);
  const listEndRef = React.useRef<HTMLDivElement | null>(null);
  const onReadRef = React.useRef(onRead);
  onReadRef.current = onRead;

  React.useEffect(() => setClosed(closedProp), [closedProp]);

  const markRead = React.useCallback(() => {
    void authFetch(`/api/v1/chat/incidents/${encodeURIComponent(incidentId)}/read`, { method: 'PATCH' })
      .then(() => onReadRef.current?.())
      .catch(() => undefined);
  }, [incidentId]);

  const loadHistory = React.useCallback(async () => {
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const response = await authFetch(`/api/v1/chat/incidents/${encodeURIComponent(incidentId)}/messages?limit=200`);
      if (!response.ok) {
        setHistoryError(
          response.status === 403 ? tr('chat.incident.forbidden') : tr('chat.common.loadFailed'),
        );
        return;
      }
      const payload = await response.json();
      setMessages((current) => mergeMessages(current, payload?.data?.items ?? []));
      if (payload?.data?.closed) setClosed(true);
      markRead();
    } catch {
      setHistoryError(tr('chat.common.loadFailed'));
    } finally {
      setIsLoadingHistory(false);
    }
  }, [incidentId, markRead]);

  React.useEffect(() => {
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
      auth: (callback) => callback({ token: readToken() }),
      transports: ['websocket'],
      autoConnect: false,
    });
    socketRef.current = socket;

    // Phòng socket.io không tồn tại qua reconnect: mỗi lần connect phải join lại và tải bù lịch sử.
    let hasConnectedBefore = false;
    socket.on('connect', () => {
      setConnection('connecting');
      socket.emit('join_room', { incidentId }, (ack: { joined: boolean; closed?: boolean }) => {
        setConnection(ack?.joined ? 'joined' : 'error');
        if (ack?.closed) setClosed(true);
      });
      if (hasConnectedBefore) void loadHistory();
      hasConnectedBefore = true;
    });
    socket.on('connect_error', () => setConnection('error'));
    socket.on('disconnect', () => setConnection('connecting'));
    socket.on('receive_message', (message: ChatMessage) => {
      if (message.incidentId !== incidentId) return;
      setMessages((current) => mergeMessages(current, [message]));
      if (message.senderId !== myUserId) markRead();
    });

    const connectTimer = window.setTimeout(() => socket.connect(), 0);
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
  }, [incidentId, myUserId, loadHistory, markRead]);

  React.useEffect(() => {
    listEndRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  const handleSend = (event: React.FormEvent) => {
    event.preventDefault();
    const content = draft.trim();
    const socket = socketRef.current;
    if (!content || !socket || connection !== 'joined' || isSending || closed) return;

    setIsSending(true);
    setSendError(null);
    socket.timeout(10_000).emit(
      'send_message',
      { incidentId, content },
      (timeoutError: Error | null, saved: ChatMessage | { error: string; message?: string }) => {
        setIsSending(false);
        if (timeoutError || !saved || 'error' in saved) {
          if (saved && 'error' in saved && saved.error === 'CLOSED') {
            setClosed(true);
          } else {
            setSendError((saved as { message?: string })?.message ?? tr('chat.incident.sendFailed'));
          }
          return;
        }
        setDraft('');
        setMessages((current) => mergeMessages(current, [saved]));
      },
    );
  };

  const canSend = !closed && connection === 'joined' && draft.trim().length > 0 && !isSending;

  return (
    <div className="flex h-full min-h-[360px] flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
        <MessageCircle size={16} className="text-blue-500" />
        <p className="flex-1 truncate text-xs font-bold text-slate-700 dark:text-slate-200">
          {driverName ? tr('chat.incident.titleNamed', { name: driverName }) : tr('chat.common.title')}
        </p>
        <span
          className={`h-2 w-2 rounded-full ${connection === 'joined' ? 'bg-emerald-400' : 'bg-slate-400'}`}
          title={connection === 'joined' ? tr('chat.common.connected') : tr('chat.common.disconnected')}
        />
      </div>

      {connection === 'error' && !closed && (
        <div className="flex items-center gap-2 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-700 dark:bg-slate-900 dark:text-amber-400">
          <WifiOff size={12} /> {tr('chat.common.offline')}
        </div>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto bg-white p-3 dark:bg-slate-900">
        {isLoadingHistory && messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-slate-400">
            <Loader2 size={20} className="animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center text-xs text-slate-400">
            <MessageCircle size={28} className="mb-2 text-slate-300" />
            {historyError ?? tr('chat.incident.empty')}
          </div>
        ) : (
          messages.map((message) => {
            const byAdmin = isAdminRole(message.senderRole);
            if (message.kind === 'CALL' && message.call) {
              const isMissed = message.call.status !== 'COMPLETED';
              return (
                <div key={message._id} className={`flex ${byAdmin ? 'justify-end' : 'justify-start'}`}>
                  <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {isMissed ? <PhoneMissed size={13} className="text-red-500" /> : <Phone size={13} className="text-emerald-600" />}
                    <span className="font-semibold">{callLogLabel(message.call, byAdmin)}</span>
                    <span className="text-[11px] text-slate-400">{formatTime(message.createdAt)}</span>
                  </div>
                </div>
              );
            }
            return (
              <div key={message._id} className={`flex ${byAdmin ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs ${
                    byAdmin
                      ? 'rounded-br-sm bg-blue-600 text-white'
                      : 'rounded-bl-sm border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                  }`}
                >
                  {byAdmin && message.senderId !== myUserId && (
                    <p className="mb-0.5 text-xs font-bold text-white/80">{tr('chat.incident.otherAdmin')}</p>
                  )}
                  <p className="whitespace-pre-wrap break-words">{message.content}</p>
                  <p className={`mt-1 text-right text-xs ${byAdmin ? 'text-white/70' : 'text-slate-400'}`}>
                    {formatTime(message.createdAt)}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {closed ? (
        <div className="flex items-center gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950">
          <Lock size={12} /> {tr('chat.incident.closed')}
        </div>
      ) : (
        <form onSubmit={handleSend} className="border-t border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
          {sendError && <p className="mb-1 px-1 text-xs text-rose-500">{sendError}</p>}
          <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  handleSend(event);
                }
              }}
              placeholder={tr('chat.incident.placeholder')}
              rows={1}
              maxLength={1000}
              className="max-h-24 min-h-9 flex-1 resize-none rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-blue-200 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={!canSend}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition-opacity disabled:opacity-40"
              aria-label={tr('chat.common.send')}
            >
              {isSending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
