'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowClockwise, DownloadSimple, MagnifyingGlass, SpinnerGap, WarningCircle } from '@phosphor-icons/react';
import { PageLayout } from '../../../../components/layout/PageLayout';
import { AuthGuard } from '../../../../components/auth/AuthGuard';
import { tr, dateLocale, TIME_ZONE } from '../../../../i18n/runtime';
import {
  LOG_LEVELS,
  downloadLogs,
  fetchLogServices,
  fetchLogs,
  type LogLevel,
  type LogResult,
  type LogServiceInfo,
} from '../../../../lib/adminLogs';

const TAIL_OPTIONS = [100, 300, 1000, 2000];
const SINCE_OPTIONS: { minutes: number | null; labelKey: 'all' | 'm15' | 'h1' | 'h6' | 'd1' | 'd7' }[] = [
  { minutes: null, labelKey: 'all' },
  { minutes: 15, labelKey: 'm15' },
  { minutes: 60, labelKey: 'h1' },
  { minutes: 360, labelKey: 'h6' },
  { minutes: 1440, labelKey: 'd1' },
  { minutes: 10080, labelKey: 'd7' },
];
const AUTO_REFRESH_MS = 5000;

const LEVEL_STYLE: Record<LogLevel, string> = {
  ERROR: 'text-red-400',
  WARN: 'text-amber-300',
  INFO: 'text-slate-200',
  DEBUG: 'text-slate-500',
  OTHER: 'text-slate-300',
};

const LEVEL_CHIP: Record<LogLevel, string> = {
  ERROR: 'border-red-400 bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  WARN: 'border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  INFO: 'border-sky-400 bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  DEBUG: 'border-slate-400 bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  OTHER: 'border-slate-400 bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
};

const timeFormat = new Intl.DateTimeFormat(dateLocale, {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function formatTime(iso: string | null) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  // Ghép tay "dd/MM HH:mm:ss": format() của vi-VN đặt giờ trước ngày và dùng dấu "-".
  const part = Object.fromEntries(timeFormat.formatToParts(date).map((p) => [p.type, p.value]));
  return `${part.day}/${part.month} ${part.hour}:${part.minute}:${part.second}`;
}

const selectClass =
  'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

function LogViewer() {
  const [services, setServices] = useState<LogServiceInfo[]>([]);
  const [service, setService] = useState('');
  const [tail, setTail] = useState(300);
  const [sinceMinutes, setSinceMinutes] = useState<number | null>(60);
  const [levels, setLevels] = useState<LogLevel[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [wrap, setWrap] = useState(true);
  const [result, setResult] = useState<LogResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  useEffect(() => {
    fetchLogServices()
      .then((list) => {
        setServices(list);
        setService((current) => current || list.find((item) => item.service === 'iam-service')?.service || list[0]?.service || '');
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const load = useCallback(async () => {
    if (!service) return;
    setLoading(true);
    try {
      setResult(await fetchLogs(service, { tail, sinceMinutes: sinceMinutes ?? undefined, levels, search }));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [service, tail, sinceMinutes, levels, search]);

  useEffect(() => {
    stickToBottom.current = true;
    load();
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(load, AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, [autoRefresh, load]);

  // Giữ cuộn ở cuối (dòng mới nhất) trừ khi admin đang cuộn lên đọc dòng cũ.
  useEffect(() => {
    const box = scrollRef.current;
    if (box && stickToBottom.current) box.scrollTop = box.scrollHeight;
  }, [result]);

  const counts = useMemo(() => {
    const map: Record<LogLevel, number> = { ERROR: 0, WARN: 0, INFO: 0, DEBUG: 0, OTHER: 0 };
    result?.lines.forEach((line) => (map[line.level] += 1));
    return map;
  }, [result]);

  const current = services.find((item) => item.service === service);

  const toggleLevel = (level: LogLevel) =>
    setLevels((prev) => (prev.includes(level) ? prev.filter((value) => value !== level) : [...prev, level]));

  return (
    <PageLayout
      variant="admin"
      title={tr('adminLogs.title')}
      description={tr('adminLogs.description')}
      contentClassName="space-y-4"
      actions={
        <>
          <button
            type="button"
            onClick={() => result && downloadLogs(result)}
            disabled={!result?.lines.length}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <DownloadSimple size={16} /> {tr('adminLogs.download')}
          </button>
          <button
            type="button"
            onClick={load}
            disabled={loading || !service}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {loading ? <SpinnerGap size={16} className="animate-spin" /> : <ArrowClockwise size={16} />}
            {tr('adminLogs.refresh')}
          </button>
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
          {tr('adminLogs.service')}
          <select value={service} onChange={(e) => setService(e.target.value)} className={selectClass}>
            {services.map((item) => (
              <option key={item.service} value={item.service}>
                {item.service}
                {item.state !== 'running' ? ` (${item.state})` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
          {tr('adminLogs.since')}
          <select
            value={sinceMinutes ?? ''}
            onChange={(e) => setSinceMinutes(e.target.value ? Number(e.target.value) : null)}
            className={selectClass}
          >
            {SINCE_OPTIONS.map((option) => (
              <option key={option.labelKey} value={option.minutes ?? ''}>
                {tr(`adminLogs.sinceOption.${option.labelKey}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
          {tr('adminLogs.tail')}
          <select value={tail} onChange={(e) => setTail(Number(e.target.value))} className={selectClass}>
            {TAIL_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {tr('adminLogs.tailOption', { count: value })}
              </option>
            ))}
          </select>
        </label>
        <form
          className="flex min-w-[14rem] flex-1 flex-col gap-1 text-xs font-semibold text-slate-500"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(searchInput);
          }}
        >
          {tr('adminLogs.search')}
          <div className="relative">
            <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onBlur={() => setSearch(searchInput)}
              placeholder={tr('adminLogs.searchPlaceholder')}
              className={`${selectClass} w-full pl-9`}
            />
          </div>
        </form>
        <div className="flex flex-col gap-2 text-sm text-slate-600 dark:text-slate-300">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />
            {tr('adminLogs.autoRefresh')}
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={wrap} onChange={(e) => setWrap(e.target.checked)} />
            {tr('adminLogs.wrap')}
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-500">{tr('adminLogs.levels')}</span>
        {LOG_LEVELS.map((level) => {
          const active = levels.includes(level);
          return (
            <button
              key={level}
              type="button"
              onClick={() => toggleLevel(level)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                active ? LEVEL_CHIP[level] : 'border-slate-300 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {level} · {counts[level]}
            </button>
          );
        })}
        {current && (
          <span className="ml-auto text-xs text-slate-500">
            {current.container} · {current.status}
            {result ? ` · ${tr('adminLogs.shown', { shown: result.lines.length, scanned: result.scanned })}` : ''}
          </span>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          <WarningCircle size={18} className="mt-0.5 shrink-0" /> {error}
        </div>
      )}

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const box = e.currentTarget;
          stickToBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
        }}
        className="h-[calc(100vh-22rem)] min-h-[20rem] overflow-auto rounded-2xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-5"
      >
        {!result?.lines.length ? (
          <p className="p-4 text-slate-500">{loading ? tr('adminLogs.loading') : tr('adminLogs.empty')}</p>
        ) : (
          result.lines.map((line, index) => (
            <div
              key={`${line.time}-${index}`}
              className={`flex gap-3 rounded px-1 hover:bg-white/5 ${line.level === 'ERROR' ? 'bg-red-500/10' : ''}`}
            >
              <span className="shrink-0 select-none text-slate-500">{formatTime(line.time)}</span>
              <span className={`${wrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'} ${LEVEL_STYLE[line.level]}`}>
                {line.text}
              </span>
            </div>
          ))
        )}
      </div>
    </PageLayout>
  );
}

export default function AdminLogsPage() {
  return (
    <AuthGuard roles={['SUPER_ADMIN']}>
      <LogViewer />
    </AuthGuard>
  );
}
