import type { Socket } from 'socket.io-client';

/*
 * Cuộc gọi thoại WebRTC theo đơn giữa doanh nghiệp và tài xế. chat-service chỉ
 * làm signaling (đổ chuông, chuyển offer/answer/ICE); âm thanh đi P2P giữa hai
 * máy. Bản này dùng chung logic với app tài xế (src/call/callClient.ts bên
 * vector-driver-app) — sửa bên nào thì sửa luôn bên kia.
 */

export type CallParty = 'BUSINESS' | 'DRIVER' | 'ADMIN';
export type CallPhase = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'active' | 'ended';

export interface CallState {
  phase: CallPhase;
  callId: string | null;
  /** Cuộc gọi theo đơn (doanh nghiệp ↔ tài xế) — có đúng một trong orderId / incidentId. */
  orderId: string | null;
  orderCode: string | null;
  /** Cuộc gọi theo sự cố (tài xế ↔ quản trị viên). */
  incidentId: string | null;
  /** "INC-xxxxxx". */
  incidentCode: string | null;
  direction: 'outgoing' | 'incoming' | null;
  /** Tên bên kia nếu biết (tài xế gọi tới thì là tên tài xế). */
  peerName: string | null;
  connectedAt: number | null;
  muted: boolean;
  /** Chỉ có nghĩa khi media hỗ trợ đổi loa (app tài xế native). */
  speakerOn: boolean;
  /** Lý do kết thúc hiện vài giây trước khi về idle. */
  endMessage: string | null;
}

type IceServer = { urls: string | string[]; username?: string; credential?: string };

type Signal =
  | { type: 'offer' | 'answer'; sdp: string }
  | { type: 'candidate'; candidate: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null } };

type CallErrorAck = { error: string; message?: string };

type CallTarget = Pick<CallState, 'orderId' | 'orderCode' | 'incidentId' | 'incidentCode'>;

/* Kiểu tối thiểu để chạy được cả với WebRTC của trình duyệt lẫn react-native-webrtc. */
export interface MediaTrackLike {
  enabled: boolean;
  stop(): void;
}
export interface MediaStreamLike {
  getTracks(): MediaTrackLike[];
  getAudioTracks(): MediaTrackLike[];
}
export interface PeerConnectionLike {
  addTrack(track: any, stream: any): unknown;
  createOffer(options?: any): Promise<any>;
  createAnswer(options?: any): Promise<any>;
  setLocalDescription(description: any): Promise<void>;
  setRemoteDescription(description: any): Promise<void>;
  addIceCandidate(candidate: any): Promise<void>;
  addEventListener(type: string, listener: (event: any) => void): void;
  close(): void;
  readonly remoteDescription: unknown;
  readonly iceConnectionState: string;
}

export interface CallMedia {
  createPeerConnection(iceServers: IceServer[]): PeerConnectionLike;
  /** Ném lỗi nếu người dùng không cho dùng micro. */
  getMicrophone(): Promise<MediaStreamLike>;
  playRemote(stream: unknown): void;
  stopRemote(): void;
  startRinging(kind: 'incoming' | 'outgoing'): void;
  stopRinging(): void;
  /** Đổi loa ngoài/loa trong; trình duyệt không có nên để trống. */
  speaker?: { initial: boolean; set(on: boolean): void };
}

const IDLE: CallState = {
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

const ACK_TIMEOUT_MS = 15_000;
/** Đã nhấc máy mà quá lâu chưa có âm thanh thì coi như hai máy không nối P2P được. */
const CONNECT_TIMEOUT_MS = 20_000;
/** ICE "disconnected" có thể tự hồi lại khi đổi mạng; quá hạn này mới cắt. */
const DISCONNECTED_GRACE_MS = 10_000;
const ENDED_DISPLAY_MS = 2_500;

const END_MESSAGES: Record<string, string> = {
  REJECTED: 'Người nhận đã từ chối cuộc gọi.',
  NO_ANSWER: 'Không có người nghe máy.',
  CANCELED: 'Người gọi đã huỷ cuộc gọi.',
  HANGUP: 'Cuộc gọi đã kết thúc.',
  DISCONNECTED: 'Mất kết nối với người bên kia.',
};

const MIC_DENIED = 'Chưa được cấp quyền micro nên không gọi được.';
const NO_AUDIO_PATH = 'Không truyền được âm thanh giữa hai máy (mạng có thể chặn kết nối trực tiếp).';

export class CallClient {
  private state: CallState = IDLE;
  private readonly listeners = new Set<() => void>();
  private pc: PeerConnectionLike | null = null;
  private localStream: MediaStreamLike | null = null;
  private iceServers: IceServer[] = [];
  private pendingCandidates: Signal[] = [];
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private disconnectedTimer: ReturnType<typeof setTimeout> | null = null;
  private endTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly socket: Socket,
    private readonly media: CallMedia,
  ) {
    socket.on('call_incoming', this.onIncoming);
    socket.on('call_accepted', this.onAccepted);
    socket.on('call_signal', this.onSignal);
    socket.on('call_ended', this.onEnded);
    socket.on('disconnect', this.onSocketDisconnect);
  }

  dispose(): void {
    if (this.isBusy()) this.emitHangup();
    this.socket.off('call_incoming', this.onIncoming);
    this.socket.off('call_accepted', this.onAccepted);
    this.socket.off('call_signal', this.onSignal);
    this.socket.off('call_ended', this.onEnded);
    this.socket.off('disconnect', this.onSocketDisconnect);
    this.teardown();
    if (this.endTimer) clearTimeout(this.endTimer);
    this.listeners.clear();
  }

  getState = (): CallState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Đang có cuộc gọi (đổ chuông/đang nối/đang nói) — không nhận thêm cuộc khác. */
  isBusy(): boolean {
    return this.state.phase !== 'idle' && this.state.phase !== 'ended';
  }

  /** Gọi bên kia của đơn (doanh nghiệp gọi tài xế hoặc ngược lại). */
  async start(orderId: string, orderCode?: string | null, peerName?: string | null): Promise<void> {
    await this.startTo({ orderId, orderCode: orderCode ?? null, incidentId: null, incidentCode: null }, peerName);
  }

  /** Gọi bên kia của sự cố (admin gọi tài xế, hoặc tài xế gọi mọi admin đang online). */
  async startIncident(incidentId: string, incidentCode?: string | null, peerName?: string | null): Promise<void> {
    await this.startTo({ orderId: null, orderCode: null, incidentId, incidentCode: incidentCode ?? null }, peerName);
  }

  private async startTo(target: CallTarget, peerName?: string | null): Promise<void> {
    if (this.isBusy()) return;
    if (!this.socket.connected) {
      this.finish('Chưa kết nối được máy chủ cuộc gọi. Thử lại sau.');
      return;
    }
    this.set({
      ...IDLE,
      ...target,
      phase: 'outgoing',
      direction: 'outgoing',
      peerName: peerName ?? null,
      speakerOn: this.media.speaker?.initial ?? false,
    });
    const sameTarget = () => this.state.orderId === target.orderId && this.state.incidentId === target.incidentId;

    let microphone: MediaStreamLike;
    try {
      microphone = await this.media.getMicrophone();
    } catch {
      if (this.state.phase === 'outgoing') this.finish(MIC_DENIED);
      return;
    }
    // Đã bấm huỷ trong lúc trình duyệt/hệ điều hành hỏi quyền micro.
    if (this.state.phase !== 'outgoing' || !sameTarget()) {
      microphone.getTracks().forEach((track) => track.stop());
      return;
    }
    this.localStream = microphone;

    this.socket
      .timeout(ACK_TIMEOUT_MS)
      .emit(
        'call_invite',
        target.incidentId ? { incidentId: target.incidentId } : { orderId: target.orderId },
        (timeoutError: Error | null, ack: { callId: string; iceServers: IceServer[]; calleeName?: string } | CallErrorAck) => {
          const stillCalling = this.state.phase === 'outgoing' && sameTarget() && !this.state.callId;
          if (!stillCalling) {
            // Huỷ trước khi máy chủ kịp trả callId: máy bên kia đã đổ chuông, phải cúp hộ.
            if (!timeoutError && ack && !('error' in ack)) this.socket.emit('call_hangup', { callId: ack.callId });
            return;
          }
          if (timeoutError || !ack || 'error' in ack) {
            this.finish((ack as CallErrorAck)?.message ?? 'Không gọi được lúc này. Thử lại sau.');
            return;
          }
          this.iceServers = ack.iceServers ?? [];
          this.set({ callId: ack.callId, peerName: this.state.peerName ?? ack.calleeName ?? null });
          this.media.startRinging('outgoing');
        },
      );
  }

  async accept(): Promise<void> {
    const { callId, phase } = this.state;
    if (phase !== 'incoming' || !callId) return;
    this.media.stopRinging();
    this.set({ phase: 'connecting' });

    let microphone: MediaStreamLike;
    try {
      microphone = await this.media.getMicrophone();
    } catch {
      if (this.state.callId !== callId) return;
      this.socket.emit('call_reject', { callId });
      this.finish(MIC_DENIED);
      return;
    }
    if (this.state.callId !== callId || this.state.phase !== 'connecting') {
      microphone.getTracks().forEach((track) => track.stop());
      return;
    }
    this.localStream = microphone;

    this.socket
      .timeout(ACK_TIMEOUT_MS)
      .emit('call_accept', { callId }, (timeoutError: Error | null, ack: { iceServers: IceServer[] } | CallErrorAck) => {
        if (this.state.callId !== callId) return;
        if (timeoutError || !ack || 'error' in ack) {
          this.finish((ack as CallErrorAck)?.message ?? 'Cuộc gọi đã kết thúc.');
          return;
        }
        // Người gọi là bên tạo offer; bên nghe dựng sẵn peer connection để chờ.
        this.createPeerConnection(ack.iceServers ?? this.iceServers);
      });
  }

  reject(): void {
    const { callId, phase } = this.state;
    if (phase !== 'incoming' || !callId) return;
    this.socket.emit('call_reject', { callId });
    this.teardown();
    this.set(IDLE);
  }

  hangup(): void {
    if (!this.isBusy()) return;
    this.emitHangup();
    this.finish(this.state.connectedAt ? END_MESSAGES.HANGUP : 'Đã huỷ cuộc gọi.');
  }

  canToggleSpeaker(): boolean {
    return !!this.media.speaker;
  }

  toggleSpeaker(): void {
    const speakerOn = !this.state.speakerOn;
    this.media.speaker?.set(speakerOn);
    this.set({ speakerOn });
  }

  toggleMute(): void {
    const muted = !this.state.muted;
    this.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    this.set({ muted });
  }

  private onIncoming = (payload: {
    callId: string;
    orderId?: string;
    orderCode?: string;
    incidentId?: string;
    incidentCode?: string;
    callerParty: CallParty;
    callerName?: string;
    iceServers: IceServer[];
  }) => {
    if (this.isBusy()) {
      this.socket.emit('call_reject', { callId: payload.callId });
      return;
    }
    if (this.endTimer) clearTimeout(this.endTimer);
    this.iceServers = payload.iceServers ?? [];
    this.set({
      ...IDLE,
      phase: 'incoming',
      callId: payload.callId,
      orderId: payload.orderId ?? null,
      orderCode: payload.orderCode ?? null,
      incidentId: payload.incidentId ?? null,
      incidentCode: payload.incidentCode ?? null,
      direction: 'incoming',
      peerName: payload.callerName ?? null,
      speakerOn: this.media.speaker?.initial ?? false,
    });
    this.media.startRinging('incoming');
  };

  private onAccepted = async ({ callId }: { callId: string }) => {
    if (callId !== this.state.callId || this.state.phase !== 'outgoing') return;
    this.media.stopRinging();
    this.set({ phase: 'connecting' });
    const pc = this.createPeerConnection(this.iceServers);
    try {
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      this.sendSignal({ type: 'offer', sdp: offer.sdp });
    } catch {
      this.hangupWith(NO_AUDIO_PATH);
    }
  };

  private onSignal = async ({ callId, signal }: { callId: string; signal: Signal }) => {
    const pc = this.pc;
    if (callId !== this.state.callId || !pc || !signal) return;
    try {
      if (signal.type === 'offer') {
        await pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
        await this.flushCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendSignal({ type: 'answer', sdp: answer.sdp });
      } else if (signal.type === 'answer') {
        await pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
        await this.flushCandidates();
      } else if (signal.type === 'candidate') {
        // Candidate có thể tới trước offer/answer — giữ lại tới khi có remote description.
        if (!pc.remoteDescription) {
          this.pendingCandidates.push(signal);
        } else {
          await pc.addIceCandidate(signal.candidate);
        }
      }
    } catch {
      if (signal.type !== 'candidate') this.hangupWith(NO_AUDIO_PATH);
    }
  };

  private onEnded = ({ callId, reason }: { callId: string; reason: string }) => {
    if (callId !== this.state.callId) return;
    if (reason === 'ANSWERED_ELSEWHERE' || (reason === 'REJECTED' && this.state.direction === 'incoming')) {
      this.teardown();
      this.set(IDLE);
      return;
    }
    const message =
      reason === 'CANCELED' && this.state.direction === 'incoming'
        ? 'Cuộc gọi nhỡ.'
        : (END_MESSAGES[reason] ?? END_MESSAGES.HANGUP);
    this.finish(message);
  };

  private onSocketDisconnect = () => {
    // chat-service tự kết thúc cuộc gọi khi socket của một đầu rớt.
    if (this.isBusy()) this.finish('Mất kết nối máy chủ, cuộc gọi đã ngắt.');
  };

  private createPeerConnection(iceServers: IceServer[]): PeerConnectionLike {
    this.pc?.close();
    const pc = this.media.createPeerConnection(iceServers);
    this.pc = pc;
    this.pendingCandidates = [];

    const stream = this.localStream;
    stream?.getTracks().forEach((track) => pc.addTrack(track, stream));
    this.media.speaker?.set(this.state.speakerOn);

    pc.addEventListener('icecandidate', (event) => {
      const candidate = event?.candidate;
      if (!candidate?.candidate) return;
      this.sendSignal({
        type: 'candidate',
        candidate: {
          candidate: candidate.candidate,
          sdpMid: candidate.sdpMid ?? null,
          sdpMLineIndex: candidate.sdpMLineIndex ?? null,
        },
      });
    });
    pc.addEventListener('track', (event) => {
      const remote = event?.streams?.[0];
      if (remote) this.media.playRemote(remote);
    });
    pc.addEventListener('iceconnectionstatechange', () => {
      if (this.pc !== pc) return;
      const iceState = pc.iceConnectionState;
      if (iceState === 'connected' || iceState === 'completed') {
        this.clearConnectTimers();
        if (this.state.phase === 'connecting') this.set({ phase: 'active', connectedAt: Date.now() });
      } else if (iceState === 'failed') {
        this.hangupWith(NO_AUDIO_PATH);
      } else if (iceState === 'disconnected' && !this.disconnectedTimer) {
        this.disconnectedTimer = setTimeout(() => this.hangupWith(END_MESSAGES.DISCONNECTED), DISCONNECTED_GRACE_MS);
      }
    });

    this.connectTimer = setTimeout(() => {
      if (this.state.phase === 'connecting') this.hangupWith(NO_AUDIO_PATH);
    }, CONNECT_TIMEOUT_MS);
    return pc;
  }

  private async flushCandidates(): Promise<void> {
    const pending = this.pendingCandidates;
    this.pendingCandidates = [];
    for (const signal of pending) {
      if (signal.type === 'candidate') await this.pc?.addIceCandidate(signal.candidate).catch(() => undefined);
    }
  }

  private sendSignal(signal: Signal): void {
    if (this.state.callId) this.socket.emit('call_signal', { callId: this.state.callId, signal });
  }

  private hangupWith(message: string): void {
    if (!this.isBusy()) return;
    this.emitHangup();
    this.finish(message);
  }

  private emitHangup(): void {
    const { callId, direction } = this.state;
    if (!callId) return;
    // Bên nghe cúp lúc còn đang xin quyền micro (máy chủ chưa ghi nhận nghe máy)
    // thì phải từ chối; máy chủ bỏ qua lệnh nào không khớp trạng thái.
    if (direction === 'incoming') this.socket.emit('call_reject', { callId });
    this.socket.emit('call_hangup', { callId });
  }

  /** Dọn tài nguyên và hiện lý do kết thúc một lúc rồi về idle. */
  private finish(message: string): void {
    this.teardown();
    this.set({ phase: 'ended', endMessage: message });
    if (this.endTimer) clearTimeout(this.endTimer);
    this.endTimer = setTimeout(() => {
      this.endTimer = null;
      if (this.state.phase === 'ended') this.set(IDLE);
    }, ENDED_DISPLAY_MS);
  }

  private teardown(): void {
    this.media.stopRinging();
    this.media.stopRemote();
    this.clearConnectTimers();
    this.pc?.close();
    this.pc = null;
    this.pendingCandidates = [];
    this.localStream?.getTracks().forEach((track) => track.stop());
    this.localStream = null;
  }

  private clearConnectTimers(): void {
    if (this.connectTimer) clearTimeout(this.connectTimer);
    if (this.disconnectedTimer) clearTimeout(this.disconnectedTimer);
    this.connectTimer = null;
    this.disconnectedTimer = null;
  }

  private set(patch: Partial<CallState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }
}
