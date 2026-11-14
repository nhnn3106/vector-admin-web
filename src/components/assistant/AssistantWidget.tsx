'use client';

import React from 'react';
import {
  History,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
  ChevronLeft,
  Paperclip,
  FileSpreadsheet,
  FileImage,
  Download,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { authFetch } from '../../lib/authFetch';
import {
  AssistantActionView,
  AttachmentSummary,
  DOCUMENT_FILE_PATTERN,
  downloadAssistantFile,
  TABLE_FILE_PATTERN,
  uploadAttachment,
} from '../../lib/assistant-actions';
import { AssistantMarkdown } from './AssistantMarkdown';
import { AssistantActionCard } from './AssistantActionCard';
import { AssistantReportCard, AssistantReportRef } from './AssistantReportCard';
import { AttachmentPreviewModal } from './AttachmentPreviewModal';

export type AssistantScope = 'BUSINESS' | 'ADMIN';

interface AssistantMessage {
  _id?: string;
  role: 'user' | 'assistant';
  content: string;
  toolsUsed?: string[];
  createdAt?: string;
  /** File người dùng đính kèm vào lượt hỏi (DOCUMENT = ảnh/PDF). */
  attachments?: { id: string; fileName: string; kind?: 'TABLE' | 'DOCUMENT' }[];
  /** Thẻ nháp (tạo đơn...) AI soạn trong lượt trả lời — chỉ thực hiện khi người dùng bấm nút trên thẻ. */
  actionIds?: string[];
  /** File trợ lý tạo ra để tải về. */
  files?: { id: string; fileName: string }[];
  /** Thẻ báo cáo tài chính (bảng kê theo kỳ, có nút tải Excel). */
  reports?: AssistantReportRef[];
  /** Tin lỗi chỉ hiển thị phía client, không lưu trên server. */
  isError?: boolean;
}

type PendingAttachment = { key: string; fileName: string; status: 'uploading' | 'ready' | 'error'; file?: AttachmentSummary; error?: string };

interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}

const API_BASE = '/api/v1/chat/assistant';

const SUGGESTIONS: Record<AssistantScope, string[]> = {
  BUSINESS: [
    'Các đơn đang giao của tôi hiện ra sao?',
    'Tạo đơn: 2 thùng 30x40x50cm 8kg giao chị Lan 0901234567, 12 Nguyễn Trãi Q1, người nhận trả phí',
    'Tháng này tôi tốn bao nhiêu tiền ship, COD về ví đủ chưa?',
    'Tổng hợp đơn 7 ngày qua theo ngày',
  ],
  ADMIN: [
    'Có đơn nào đang bị trễ (DELAYED) không?',
    'Liệt kê các lệnh rút tiền đang chờ duyệt',
    'Đơn mới tạo gần nhất chưa có tài xế',
    'Duyệt hồ sơ KYC tài xế ở trang nào?',
  ],
};

const storageKey = (scope: AssistantScope) => `vector.assistant.conversation.${scope}`;

// localStorage chỉ để nhớ cuộc trò chuyện đang mở; có thể bị chặn (chế độ ẩn danh) nên luôn bọc try/catch.
const readStoredConversation = (scope: AssistantScope) => {
  try {
    return localStorage.getItem(storageKey(scope));
  } catch {
    return null;
  }
};

const storeConversation = (scope: AssistantScope, id: string | null) => {
  try {
    if (id) localStorage.setItem(storageKey(scope), id);
    else localStorage.removeItem(storageKey(scope));
  } catch {
    // bỏ qua
  }
};

const readError = async (response: Response, fallback: string) => {
  const payload = await response.json().catch(() => null);
  const message = payload?.message;
  return (Array.isArray(message) ? message[0] : message) || fallback;
};

const indexActions = (list: AssistantActionView[]) =>
  Object.fromEntries(list.map((action) => [action.id, action])) as Record<string, AssistantActionView>;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

/**
 * Nút trợ lý AI nổi ở góc phải dưới, dùng chung cho web doanh nghiệp và admin.
 * Backend: chat-service `/api/v1/chat/assistant/*` — agent Gemini gọi các tool
 * đọc dữ liệu bằng chính token của người dùng, nên chỉ thấy đúng phần họ được xem.
 */
export function AssistantWidget({ scope }: { scope: AssistantScope }) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [view, setView] = React.useState<'chat' | 'history'>('chat');
  const [conversationId, setConversationId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<AssistantMessage[]>([]);
  const [conversations, setConversations] = React.useState<ConversationSummary[]>([]);
  const [draft, setDraft] = React.useState('');
  const [isSending, setIsSending] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [actions, setActions] = React.useState<Record<string, AssistantActionView>>({});
  const [attachments, setAttachments] = React.useState<PendingAttachment[]>([]);
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [previewFile, setPreviewFile] = React.useState<{ id: string; fileName: string } | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const hasRestoredRef = React.useRef(false);
  const listEndRef = React.useRef<HTMLDivElement | null>(null);
  const inputRef = React.useRef<HTMLTextAreaElement | null>(null);

  const openConversation = React.useCallback(
    async (id: string) => {
      setIsLoading(true);
      try {
        const response = await authFetch(`${API_BASE}/conversations/${encodeURIComponent(id)}`);
        if (!response.ok) {
          // Cuộc cũ đã bị xoá hoặc thuộc tài khoản khác: bắt đầu cuộc mới.
          storeConversation(scope, null);
          setConversationId(null);
          setMessages([]);
          return;
        }
        const payload = await response.json();
        setConversationId(id);
        setMessages(payload?.data?.messages ?? []);
        setActions(indexActions(payload?.data?.actions ?? []));
        storeConversation(scope, id);
      } catch {
        setMessages([]);
      } finally {
        setIsLoading(false);
        setView('chat');
      }
    },
    [scope],
  );

  // Lần mở đầu tiên: khôi phục cuộc trò chuyện dang dở.
  React.useEffect(() => {
    if (!isOpen || hasRestoredRef.current) return;
    hasRestoredRef.current = true;
    const storedId = readStoredConversation(scope);
    if (storedId) void openConversation(storedId);
  }, [isOpen, scope, openConversation]);

  React.useEffect(() => {
    if (isOpen && view === 'chat') {
      listEndRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [messages, isSending, isOpen, view]);

  React.useEffect(() => {
    if (isOpen && view === 'chat') inputRef.current?.focus();
  }, [isOpen, view]);

  const loadHistory = async () => {
    setView('history');
    setIsLoading(true);
    try {
      const response = await authFetch(`${API_BASE}/conversations`);
      const payload = await response.json().catch(() => null);
      setConversations(response.ok ? payload?.data ?? [] : []);
    } finally {
      setIsLoading(false);
    }
  };

  const startNewConversation = () => {
    storeConversation(scope, null);
    setConversationId(null);
    setMessages([]);
    setActions({});
    setAttachments([]);
    setView('chat');
  };

  const updateAction = React.useCallback((next: AssistantActionView) => {
    setActions((current) => ({ ...current, [next.id]: next }));
  }, []);

  const addFiles = async (files: FileList | null) => {
    setFileError(null);
    const list = Array.from(files ?? []).slice(0, 3 - attachments.length);
    for (const file of list) {
      const key = `${file.name}-${file.size}-${Date.now()}`;
      if (!TABLE_FILE_PATTERN.test(file.name) && !DOCUMENT_FILE_PATTERN.test(file.name)) {
        setFileError('Chỉ nhận Excel (.xlsx), CSV, ảnh JPG/PNG/WEBP hoặc PDF.');
        continue;
      }
      setAttachments((current) => [...current, { key, fileName: file.name, status: 'uploading' }]);
      try {
        const uploaded = await uploadAttachment(file);
        setAttachments((current) =>
          current.map((item) => (item.key === key ? { ...item, status: 'ready', file: uploaded } : item)),
        );
      } catch (error) {
        setAttachments((current) =>
          current.map((item) => (item.key === key ? { ...item, status: 'error', error: (error as Error).message } : item)),
        );
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const download = (file: { id: string; fileName: string }) => {
    setFileError(null);
    downloadAssistantFile(file.id, file.fileName).catch((error) => setFileError((error as Error).message));
  };

  const deleteConversation = async (id: string) => {
    const response = await authFetch(`${API_BASE}/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!response.ok) return;
    setConversations((current) => current.filter((item) => item.id !== id));
    if (id === conversationId) startNewConversation();
  };

  const readyAttachments = attachments.filter((item) => item.status === 'ready' && item.file);
  const isUploading = attachments.some((item) => item.status === 'uploading');

  const send = async (text: string) => {
    const sentAttachments = readyAttachments;
    const content = text.trim() || (sentAttachments.length ? 'Tôi gửi file này.' : '');
    if (!content || isSending || isUploading) return;
    setDraft('');
    setAttachments([]);
    setIsSending(true);
    setMessages((current) => [
      ...current.filter((message) => !message.isError),
      {
        role: 'user',
        content,
        attachments: sentAttachments.map((item) => ({ id: item.file!.id, fileName: item.file!.fileName, kind: item.file!.kind })),
      },
    ]);

    try {
      const response = await authFetch(`${API_BASE}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: conversationId ?? undefined,
          content,
          attachmentIds: sentAttachments.map((item) => item.file!.id),
        }),
      });
      if (!response.ok) {
        throw new Error(await readError(response, 'Trợ lý AI đang bận, vui lòng thử lại.'));
      }
      const payload = await response.json();
      const data = payload?.data as {
        conversationId: string;
        message: AssistantMessage;
        actions?: AssistantActionView[];
      };
      setConversationId(data.conversationId);
      storeConversation(scope, data.conversationId);
      setMessages((current) => [...current, data.message]);
      if (data.actions?.length) {
        setActions((current) => ({ ...current, ...indexActions(data.actions ?? []) }));
        // Thẻ có bảng nhiều đơn cần khung rộng hơn.
        if (data.actions.some((action) => action.type === 'CREATE_ORDERS_BATCH')) setIsExpanded(true);
      }
    } catch (error) {
      // Câu hỏi không được lưu khi lỗi: bỏ tin vừa thêm và trả lại nội dung + file vào ô nhập.
      setMessages((current) => [
        ...current.slice(0, -1),
        { role: 'assistant', content: (error as Error).message, isError: true },
      ]);
      setDraft(text);
      setAttachments(sentAttachments);
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(draft);
    }
  };

  const scopeLabel = scope === 'ADMIN' ? 'Hỗ trợ quản trị & điều phối' : 'Hỗ trợ doanh nghiệp';

  return (
    <>
      {isOpen && (
        <section
          role="dialog"
          aria-label="Trợ lý AI Vector"
          className={`fixed bottom-24 right-4 sm:right-6 z-[60] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl transition-[width,height] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${
            isExpanded
              ? 'h-[min(760px,calc(100dvh-8rem))] w-[min(720px,calc(100vw-2rem))]'
              : 'h-[min(620px,calc(100dvh-8rem))] w-[min(400px,calc(100vw-2rem))]'
          }`}
        >
          {/* Header */}
          <header className="flex items-center gap-3 bg-brand-navy px-4 py-3 text-white">
            {view === 'history' ? (
              <button
                type="button"
                onClick={() => setView('chat')}
                aria-label="Quay lại cuộc trò chuyện"
                className="rounded-lg p-1.5 hover:bg-white/15"
              >
                <ChevronLeft size={18} />
              </button>
            ) : (
              <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Sparkles size={18} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight">
                {view === 'history' ? 'Lịch sử trò chuyện' : 'Trợ lý Vector'}
              </p>
              <p className="truncate text-xs text-white/75">{scopeLabel}</p>
            </div>
            {view === 'chat' && (
              <button
                type="button"
                onClick={() => void loadHistory()}
                aria-label="Lịch sử trò chuyện"
                title="Lịch sử trò chuyện"
                className="rounded-lg p-1.5 hover:bg-white/15"
              >
                <History size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsExpanded((value) => !value)}
              aria-label={isExpanded ? 'Thu nhỏ khung trợ lý' : 'Mở rộng khung trợ lý'}
              title={isExpanded ? 'Thu nhỏ' : 'Mở rộng'}
              className="hidden rounded-lg p-1.5 hover:bg-white/15 sm:block"
            >
              {isExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button
              type="button"
              onClick={startNewConversation}
              aria-label="Cuộc trò chuyện mới"
              title="Cuộc trò chuyện mới"
              className="rounded-lg p-1.5 hover:bg-white/15"
            >
              <Plus size={18} />
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Đóng trợ lý"
              title="Đóng"
              className="rounded-lg p-1.5 hover:bg-white/15"
            >
              <X size={18} />
            </button>
          </header>

          {view === 'history' ? (
            <div className="flex-1 overflow-y-auto p-3">
              {isLoading ? (
                <div className="flex justify-center py-10 text-slate-400">
                  <Loader2 size={20} className="animate-spin" />
                </div>
              ) : conversations.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Chưa có cuộc trò chuyện nào.
                </p>
              ) : (
                <ul className="space-y-1">
                  {conversations.map((item) => (
                    <li key={item.id} className="group flex items-center gap-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => void openConversation(item.id)}
                        className="min-w-0 flex-1 px-3 py-2.5 text-left"
                      >
                        <p
                          className={`truncate text-sm ${
                            item.id === conversationId ? 'font-semibold text-blue-600 dark:text-blue-400' : 'font-medium'
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-400">{formatDate(item.updatedAt)}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteConversation(item.id)}
                        aria-label={`Xoá cuộc trò chuyện ${item.title}`}
                        title="Xoá"
                        className="mr-2 rounded-lg p-1.5 text-slate-400 opacity-0 hover:bg-slate-50 hover:text-red-500 focus:opacity-100 group-hover:opacity-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      >
                        <Trash2 size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <>
              {/* Messages */}
              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-4 dark:bg-slate-950/40">
                {isLoading ? (
                  <div className="flex justify-center py-10 text-slate-400">
                    <Loader2 size={20} className="animate-spin" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex min-h-full flex-col justify-end gap-4">
                    <div>
                      <p className="text-base font-semibold">Xin chào</p>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Tôi có thể tra cứu dữ liệu thật trên hệ thống và hướng dẫn bạn thao tác. Thử hỏi:
                      </p>
                    </div>
                    <div className="flex flex-col gap-2">
                      {SUGGESTIONS[scope].map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => void send(suggestion)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:bg-blue-500/10"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((message, index) => (
                    <div
                      key={message._id ?? `local-${index}`}
                      className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className={message.actionIds?.length || message.reports?.length ? 'w-full' : 'max-w-[85%]'}>
                        {message.role === 'assistant' && !!message.toolsUsed?.length && (
                          <p className="mb-1 text-xs text-slate-400">Đã tra cứu: {message.toolsUsed.join(', ')}</p>
                        )}
                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                            message.role === 'user'
                              ? 'rounded-br-md bg-blue-600 text-white whitespace-pre-wrap'
                              : message.isError
                                ? 'rounded-bl-md border border-slate-200 bg-white text-red-700 dark:border-slate-700 dark:bg-slate-900 dark:text-red-300'
                                : 'rounded-bl-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                          }`}
                        >
                          {message.role === 'assistant' && !message.isError ? (
                            <AssistantMarkdown text={message.content} />
                          ) : (
                            message.content
                          )}
                          {!!message.attachments?.length && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {message.attachments.map((file) =>
                                file.kind === 'DOCUMENT' ? (
                                  <button
                                    key={file.id}
                                    type="button"
                                    title="Xem file gốc"
                                    onClick={() => setPreviewFile(file)}
                                    className="inline-flex items-center gap-1 rounded-md bg-white/20 px-1.5 py-0.5 text-[11px] hover:bg-white/30"
                                  >
                                    <FileImage size={12} /> {file.fileName}
                                  </button>
                                ) : (
                                  <span
                                    key={file.id}
                                    className="inline-flex items-center gap-1 rounded-md bg-white/20 px-1.5 py-0.5 text-[11px]"
                                  >
                                    <FileSpreadsheet size={12} /> {file.fileName}
                                  </span>
                                ),
                              )}
                            </div>
                          )}
                        </div>
                        {message.files?.map((file) => (
                          <button
                            key={file.id}
                            type="button"
                            onClick={() => download(file)}
                            className="mt-1.5 flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300"
                          >
                            <Download size={14} /> Tải {file.fileName}
                          </button>
                        ))}
                        {message.reports?.map((report) => (
                          <AssistantReportCard key={`${report.fromDate}-${report.toDate}`} report={report} />
                        ))}
                        {message.actionIds?.map((id) =>
                          actions[id] ? <AssistantActionCard key={id} action={actions[id]} onChange={updateAction} /> : null,
                        )}
                      </div>
                    </div>
                  ))
                )}
                {isSending && (
                  <div className="flex justify-start">
                    <div
                      className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900"
                      aria-label="Trợ lý đang trả lời"
                    >
                      {[0, 150, 300].map((delay) => (
                        <span
                          key={delay}
                          className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400"
                          style={{ animationDelay: `${delay}ms` }}
                        />
                      ))}
                    </div>
                  </div>
                )}
                <div ref={listEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void send(draft);
                }}
                className="border-t border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
              >
                {(attachments.length > 0 || fileError) && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {attachments.map((item) => (
                      <span
                        key={item.key}
                        title={item.error}
                        className={`inline-flex max-w-full items-center gap-1 rounded-lg px-2 py-1 text-xs ${
                          item.status === 'error'
                            ? 'bg-white text-red-700 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-red-400'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {item.status === 'uploading' ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : DOCUMENT_FILE_PATTERN.test(item.fileName) ? (
                          <FileImage size={12} />
                        ) : (
                          <FileSpreadsheet size={12} />
                        )}
                        <span className="truncate">{item.fileName}</span>
                        {item.status === 'ready' && item.file && item.file.kind !== 'DOCUMENT' && (
                          <span className="text-slate-400">
                            · {item.file.sheets.reduce((sum, sheet) => sum + sheet.rowCount, 0)} dòng
                          </span>
                        )}
                        {item.status === 'error' && <span>· {item.error}</span>}
                        <button
                          type="button"
                          onClick={() => setAttachments((current) => current.filter((other) => other.key !== item.key))}
                          aria-label={`Bỏ file ${item.fileName}`}
                          className="ml-0.5 rounded p-0.5 hover:bg-black/10"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}
                    {fileError && <p className="w-full text-xs text-red-600">{fileError}</p>}
                  </div>
                )}
                <div className="flex items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-blue-400 dark:border-slate-700 dark:bg-slate-800">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp,.pdf,application/pdf"
                    multiple
                    hidden
                    onChange={(event) => void addFiles(event.target.files)}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={attachments.length >= 3 || isSending}
                    aria-label="Đính kèm file"
                    title="Đính kèm Excel/CSV (tối đa 2 MB) hoặc ảnh/PDF phiếu gửi hàng (tối đa 5 MB)"
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 disabled:opacity-40 dark:hover:bg-slate-700"
                  >
                    <Paperclip size={16} />
                  </button>
                  <textarea
                    ref={inputRef}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={handleKeyDown}
                    rows={1}
                    maxLength={2000}
                    placeholder="Hỏi trợ lý..."
                    className="max-h-32 min-h-[24px] flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-slate-400 [field-sizing:content]"
                  />
                  <button
                    type="submit"
                    disabled={(!draft.trim() && !readyAttachments.length) || isSending || isUploading}
                    aria-label="Gửi"
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
                  >
                    {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                  </button>
                </div>
                <p className="mt-1.5 text-center text-xs text-slate-400">
                  AI có thể nhầm lẫn — hãy kiểm tra lại số liệu quan trọng.
                </p>
              </form>
            </>
          )}
        </section>
      )}

      {previewFile && (
        <AttachmentPreviewModal
          fileId={previewFile.id}
          fileName={previewFile.fileName}
          onClose={() => setPreviewFile(null)}
        />
      )}

      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? 'Đóng trợ lý AI' : 'Mở trợ lý AI'}
        aria-expanded={isOpen}
        title="Trợ lý AI"
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[60] flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-slate-900/20 transition-[background-color,transform] hover:bg-blue-700 active:scale-95"
      >
        {isOpen ? <X size={24} /> : <Sparkles size={24} />}
      </button>
    </>
  );
}
