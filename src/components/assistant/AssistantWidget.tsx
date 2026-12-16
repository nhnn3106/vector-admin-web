'use client';

import React from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { floatingPanelMotion } from '@/lib/motion';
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
import { tr } from '@/i18n/runtime';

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
    tr('assistant.widget.suggest.biz1'),
    tr('assistant.widget.suggest.biz2'),
    tr('assistant.widget.suggest.biz3'),
    tr('assistant.widget.suggest.biz4'),
  ],
  ADMIN: [
    tr('assistant.widget.suggest.admin1'),
    tr('assistant.widget.suggest.admin2'),
    tr('assistant.widget.suggest.admin3'),
    tr('assistant.widget.suggest.admin4'),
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
  // Tăng mỗi lần đổi/mở cuộc trò chuyện. Yêu cầu gửi tin đang bay của cuộc cũ
  // thấy số này đã đổi thì bỏ qua kết quả, không đè lên cuộc mới đang xem.
  const conversationEpochRef = React.useRef(0);

  const openConversation = React.useCallback(
    async (id: string) => {
      conversationEpochRef.current += 1;
      setIsSending(false);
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
    // Cuộc cũ có thể còn đang chờ trả lời: nhả nút gửi cho cuộc mới (câu trả lời
    // cũ vẫn được server lưu, xem lại trong lịch sử).
    conversationEpochRef.current += 1;
    setIsSending(false);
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
        setFileError(tr('assistant.widget.fileTypes'));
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
    const content = text.trim() || (sentAttachments.length ? tr('assistant.widget.sentFile') : '');
    if (!content || isSending || isUploading) return;
    const epoch = conversationEpochRef.current;
    const isStale = () => conversationEpochRef.current !== epoch;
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
        throw new Error(await readError(response, tr('assistant.widget.busy')));
      }
      const payload = await response.json();
      if (isStale()) return;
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
      if (isStale()) return;
      // Câu hỏi không được lưu khi lỗi: bỏ tin vừa thêm và trả lại nội dung + file vào ô nhập.
      setMessages((current) => [
        ...current.slice(0, -1),
        { role: 'assistant', content: (error as Error).message, isError: true },
      ]);
      setDraft(text);
      setAttachments(sentAttachments);
    } finally {
      if (!isStale()) setIsSending(false);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(draft);
    }
  };

  const scopeLabel = scope === 'ADMIN' ? tr('assistant.widget.scopeAdmin') : tr('assistant.widget.scopeBusiness');

  return (
    <>
      <AnimatePresence>
      {isOpen && (
        // Motion giữ opacity/transform (mở, đóng); CSS chỉ transition width/height (phóng to).
        <m.section
          {...floatingPanelMotion}
          role="dialog"
          aria-label={tr('assistant.widget.panelAria')}
          className={`fixed bottom-24 right-4 sm:right-6 z-[60] flex origin-bottom-right flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl transition-[width,height] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${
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
                aria-label={tr('assistant.widget.back')}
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
                {view === 'history' ? tr('assistant.widget.history') : tr('assistant.widget.name')}
              </p>
              <p className="truncate text-xs text-white/75">{scopeLabel}</p>
            </div>
            {view === 'chat' && (
              <button
                type="button"
                onClick={() => void loadHistory()}
                aria-label={tr('assistant.widget.history')}
                title={tr('assistant.widget.history')}
                className="rounded-lg p-1.5 hover:bg-white/15"
              >
                <History size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsExpanded((value) => !value)}
              aria-label={isExpanded ? tr('assistant.widget.collapseAria') : tr('assistant.widget.expandAria')}
              title={isExpanded ? tr('assistant.widget.collapse') : tr('assistant.widget.expand')}
              className="hidden rounded-lg p-1.5 hover:bg-white/15 sm:block"
            >
              {isExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button
              type="button"
              onClick={startNewConversation}
              aria-label={tr('assistant.widget.newChat')}
              title={tr('assistant.widget.newChat')}
              className="rounded-lg p-1.5 hover:bg-white/15"
            >
              <Plus size={18} />
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label={tr('assistant.widget.closeAria')}
              title={tr('assistant.widget.close')}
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
                  {tr('assistant.widget.noHistory')}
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
                        aria-label={tr('assistant.widget.deleteChat', { title: item.title })}
                        title={tr('assistant.widget.delete')}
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
                      <p className="text-base font-semibold">{tr('assistant.widget.hello')}</p>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {tr('assistant.widget.intro')}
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
                          <p className="mb-1 text-xs text-slate-400">{tr('assistant.widget.toolsUsed')} {message.toolsUsed.join(', ')}</p>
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
                                    title={tr('assistant.card.viewOriginal')}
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
                            <Download size={14} /> {tr('assistant.widget.download', { file: file.fileName })}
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
                      aria-label={tr('assistant.widget.typing')}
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
                            · {tr('assistant.widget.rows', { count: item.file.sheets.reduce((sum, sheet) => sum + sheet.rowCount, 0) })}
                          </span>
                        )}
                        {item.status === 'error' && <span>· {item.error}</span>}
                        <button
                          type="button"
                          onClick={() => setAttachments((current) => current.filter((other) => other.key !== item.key))}
                          aria-label={tr('assistant.widget.removeFile', { file: item.fileName })}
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
                    aria-label={tr('assistant.widget.attach')}
                    title={tr('assistant.widget.attachHint')}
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
                    placeholder={tr('assistant.widget.placeholder')}
                    className="max-h-32 min-h-[24px] flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-slate-400 [field-sizing:content]"
                  />
                  <button
                    type="submit"
                    disabled={(!draft.trim() && !readyAttachments.length) || isSending || isUploading}
                    aria-label={tr('assistant.widget.send')}
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
                  >
                    {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                  </button>
                </div>
                <p className="mt-1.5 text-center text-xs text-slate-400">
                  {tr('assistant.widget.disclaimer')}
                </p>
              </form>
            </>
          )}
        </m.section>
      )}
      </AnimatePresence>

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
        aria-label={isOpen ? tr('assistant.widget.closeAi') : tr('assistant.widget.openAi')}
        aria-expanded={isOpen}
        title={tr('assistant.widget.aiTitle')}
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[60] flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-slate-900/20 transition-[background-color,transform] hover:bg-blue-700 active:scale-95"
      >
        {isOpen ? <X size={24} /> : <Sparkles size={24} />}
      </button>
    </>
  );
}
