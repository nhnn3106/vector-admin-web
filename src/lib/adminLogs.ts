import { authFetch } from './authFetch';
import { tr } from '../i18n/runtime';

/** Đọc log container hệ thống (api-gateway: AdminLogsController, chỉ SUPER_ADMIN). */

export type LogLevel = 'ERROR' | 'WARN' | 'INFO' | 'DEBUG' | 'OTHER';
export const LOG_LEVELS: LogLevel[] = ['ERROR', 'WARN', 'INFO', 'DEBUG', 'OTHER'];

export type LogServiceInfo = {
  service: string;
  container: string;
  state: string;
  status: string;
};

export type LogLine = {
  time: string | null;
  stream: 'stdout' | 'stderr';
  level: LogLevel;
  text: string;
};

export type LogResult = {
  service: string;
  container: string;
  lines: LogLine[];
  scanned: number;
};

export type LogQuery = {
  tail: number;
  sinceMinutes?: number;
  levels: LogLevel[];
  search: string;
};

const BASE = '/api/v1/admin/logs';

export class LogApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function readJson<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      response.status === 403
        ? tr('adminLogs.error.forbidden')
        : payload?.message || tr('adminLogs.error.loadFailed');
    throw new LogApiError(message, response.status);
  }
  return payload as T;
}

export async function fetchLogServices(): Promise<LogServiceInfo[]> {
  const result = await readJson<{ services: LogServiceInfo[] }>(await authFetch(BASE));
  return result.services;
}

export async function fetchLogs(service: string, query: LogQuery): Promise<LogResult> {
  const params = new URLSearchParams({ tail: String(query.tail) });
  if (query.sinceMinutes) params.set('sinceMinutes', String(query.sinceMinutes));
  if (query.levels.length) params.set('level', query.levels.join(','));
  if (query.search.trim()) params.set('q', query.search.trim());
  return readJson(await authFetch(`${BASE}/${encodeURIComponent(service)}?${params}`));
}

/** Tải log đang xem thành file .log (văn bản thuần, mỗi dòng một bản ghi). */
export function downloadLogs(result: LogResult) {
  const content = result.lines
    .map((line) => `${line.time ?? ''} [${line.stream}] ${line.text}`)
    .join('\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${result.service}-${new Date().toISOString().replace(/[:.]/g, '-')}.log`;
  anchor.click();
  URL.revokeObjectURL(url);
}
