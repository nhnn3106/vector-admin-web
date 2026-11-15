'use client';

import React from 'react';
import { io, Socket } from 'socket.io-client';
import { Mic, MicOff, Phone, PhoneIncoming, PhoneOff } from 'lucide-react';
import { API_CONFIG } from '../../config/api';
import { CallClient, CallState } from '../../lib/call/callClient';
import { createBrowserCallMedia } from '../../lib/call/browserCallMedia';
import { tr } from '@/i18n/runtime';

/** Tài xế nhắn/gọi trong hội thoại sự cố — chỉ admin nhận (phòng support_admins của chat-service). */
export interface IncidentMessageEvent {
  incidentId: string;
  message: { _id: string; senderId: string; senderRole: string; content: string; kind?: 'TEXT' | 'CALL'; createdAt: string };
}

interface CallContextValue {
  state: CallState;
  /** Gọi thoại cho (các) tài xế của đơn; peerName chỉ để hiện trong khung gọi. */
  startCall: (orderId: string, orderCode?: string | null, peerName?: string | null) => void;
  /** Admin gọi tài xế của sự cố. */
  startIncidentCall: (incidentId: string, incidentCode?: string | null, peerName?: string | null) => void;
  /** Nghe tin tài xế gửi trong mọi hội thoại sự cố (trả hàm huỷ đăng ký). */
  subscribeIncidentMessages: (listener: (event: IncidentMessageEvent) => void) => () => void;
}

const CallContext = React.createContext<CallContextValue | null>(null);

/** null khi trang không nằm trong CallProvider (vd. trang đăng nhập) — khi đó ẩn nút gọi. */
export const useCall = () => React.useContext(CallContext);

const readToken = () => (typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null);

const IDLE_STATE: CallState = {
  phase: 'idle',
  callId: null,
  orderId: null,
  orderCode: null,
  incidentId: null,
  incidentCode: null,
  direction: null,
  peerName: null,
  connectedAt: null,
  muted: false,
  speakerOn: false,
  endMessage: null,
};

/**
 * Giữ một socket chat-service suốt phiên để nghe máy khi tài xế gọi tới ở bất
 * kỳ trang nào (doanh nghiệp: /dashboard, admin: /admin), và hiện khung cuộc gọi nổi.
 */
export function CallProvider({ children }: { children: React.ReactNode }) {
  const [client, setClient] = React.useState<CallClient | null>(null);
  const incidentListeners = React.useRef(new Set<(event: IncidentMessageEvent) => void>());

  React.useEffect(() => {
    if (!readToken()) return;
    const socket: Socket = io(API_CONFIG.gatewayUrl, {
      path: API_CONFIG.chatSocketPath,
      auth: (callback) => callback({ token: readToken() }),
      transports: ['websocket'],
    });
    const callClient = new CallClient(socket, createBrowserCallMedia());
    setClient(callClient);
    const listeners = incidentListeners.current;
    socket.on('incident_message', (event: IncidentMessageEvent) => listeners.forEach((listener) => listener(event)));

    // Chrome đóng cứng WebSocket khi trang vào bfcache; provider không unmount nên tự nối lại.
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) socket.connect();
    };
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      callClient.dispose();
      socket.disconnect();
      setClient(null);
    };
  }, []);

  const state = React.useSyncExternalStore(
    client?.subscribe ?? noopSubscribe,
    client?.getState ?? getIdleState,
    getIdleState,
  );

  const startCall = React.useCallback(
    (orderId: string, orderCode?: string | null, peerName?: string | null) => {
      void client?.start(orderId, orderCode, peerName);
    },
    [client],
  );

  const startIncidentCall = React.useCallback(
    (incidentId: string, incidentCode?: string | null, peerName?: string | null) => {
      void client?.startIncident(incidentId, incidentCode, peerName);
    },
    [client],
  );

  const subscribeIncidentMessages = React.useCallback((listener: (event: IncidentMessageEvent) => void) => {
    const listeners = incidentListeners.current;
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const value = React.useMemo(
    () => ({ state, startCall, startIncidentCall, subscribeIncidentMessages }),
    [state, startCall, startIncidentCall, subscribeIncidentMessages],
  );

  return (
    <CallContext.Provider value={value}>
      {children}
      {client && state.phase !== 'idle' && <CallOverlay client={client} state={state} />}
    </CallContext.Provider>
  );
}

const noopSubscribe = () => () => undefined;
const getIdleState = () => IDLE_STATE;

function useElapsed(connectedAt: number | null) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!connectedAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [connectedAt]);
  if (!connectedAt) return null;
  const seconds = Math.max(0, Math.floor((now - connectedAt) / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function CallOverlay({ client, state }: { client: CallClient; state: CallState }) {
  const elapsed = useElapsed(state.connectedAt);
  const peer = state.peerName ? tr('ui.call.driverNamed', { name: state.peerName }) : tr('ui.call.driver');

  let status: string;
  switch (state.phase) {
    case 'incoming':
      status = tr('ui.call.incoming');
      break;
    case 'outgoing':
      status = state.callId ? tr('ui.call.ringing') : tr('ui.call.calling');
      break;
    case 'connecting':
      status = tr('ui.call.connecting');
      break;
    case 'active':
      status = elapsed ?? '00:00';
      break;
    default:
      status = state.endMessage ?? tr('lib.call.end.HANGUP');
  }

  return (
    <div
      role="dialog"
      aria-label={tr('ui.call.voiceCall')}
      className="fixed bottom-4 left-1/2 z-[60] w-[min(360px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl bg-brand-navy text-white shadow-2xl"
    >
      <div className="flex items-center gap-3 px-4 pt-4">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/10 ${
            state.phase === 'incoming' ? 'animate-pulse' : ''
          }`}
        >
          {state.phase === 'incoming' ? <PhoneIncoming size={22} /> : <Phone size={22} />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{peer}</p>
          {state.orderCode && <p className="truncate text-xs text-white/70">{tr('ui.call.order', { code: state.orderCode })}</p>}
          {state.incidentCode && <p className="truncate text-xs text-white/70">{tr('ui.call.incident', { code: state.incidentCode })}</p>}
          <p className="mt-0.5 text-xs font-semibold text-emerald-300" aria-live="polite">
            {status}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center gap-4 px-4 py-4">
        {state.phase === 'incoming' ? (
          <>
            <button
              type="button"
              onClick={() => client.reject()}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500 transition-colors hover:bg-red-600"
              aria-label={tr('ui.call.decline')}
              title={tr('ui.call.decline')}
            >
              <PhoneOff size={20} />
            </button>
            <button
              type="button"
              onClick={() => void client.accept()}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 transition-colors hover:bg-emerald-600"
              aria-label={tr('ui.call.answer')}
              title={tr('ui.call.answer')}
            >
              <Phone size={20} />
            </button>
          </>
        ) : state.phase === 'ended' ? null : (
          <>
            {(state.phase === 'connecting' || state.phase === 'active') && (
              <button
                type="button"
                onClick={() => client.toggleMute()}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
                  state.muted ? 'bg-white text-brand-navy' : 'bg-white/10 hover:bg-white/20'
                }`}
                aria-label={state.muted ? tr('ui.call.unmute') : tr('ui.call.mute')}
                title={state.muted ? tr('ui.call.unmute') : tr('ui.call.mute')}
              >
                {state.muted ? <MicOff size={20} /> : <Mic size={20} />}
              </button>
            )}
            <button
              type="button"
              onClick={() => client.hangup()}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500 transition-colors hover:bg-red-600"
              aria-label={tr('ui.call.hangUp')}
              title={tr('ui.call.hangUp')}
            >
              <PhoneOff size={20} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
