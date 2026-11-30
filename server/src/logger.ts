export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 99,
};

/** Read on every call so tests and operators can change LOG_LEVEL at runtime. */
function currentMinLevel(): number {
  const raw = (process.env.LOG_LEVEL || 'info').trim().toLowerCase() as LogLevel;
  return LEVEL_RANK[raw] ?? LEVEL_RANK.info;
}

function formatMeta(meta?: Record<string, unknown>): string {
  if (!meta) return '';
  const parts: string[] = [];
  for (const [key, value] of Object.entries(meta)) {
    if (value === undefined) continue;
    if (typeof value === 'string') {
      parts.push(`${key}=${JSON.stringify(value.replace(/\s+/g, ' ').trim())}`);
    } else if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
      parts.push(`${key}=${String(value)}`);
    } else {
      parts.push(`${key}=${JSON.stringify(value)}`);
    }
  }
  return parts.length > 0 ? ` ${parts.join(' ')}` : '';
}

function writeLog(
  level: Exclude<LogLevel, 'silent'>,
  scope: string,
  message: string,
  meta?: Record<string, unknown>,
): void {
  if (LEVEL_RANK[level] < currentMinLevel()) return;
  const line = `${new Date().toISOString()} [${level.toUpperCase()}] [${scope}] ${message}${formatMeta(meta)}`;
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function formatError(err: unknown): string {
  if (err instanceof Error) {
    const cause = err.cause;
    if (cause !== undefined && cause !== null) {
      const causeMsg = cause instanceof Error ? cause.message : String(cause);
      if (causeMsg) return `${err.message} (cause: ${causeMsg})`;
    }
    return err.message;
  }
  return String(err);
}

export const logger = {
  debug: (scope: string, message: string, meta?: Record<string, unknown>) =>
    writeLog('debug', scope, message, meta),
  info: (scope: string, message: string, meta?: Record<string, unknown>) =>
    writeLog('info', scope, message, meta),
  warn: (scope: string, message: string, meta?: Record<string, unknown>) =>
    writeLog('warn', scope, message, meta),
  error: (scope: string, message: string, meta?: Record<string, unknown>) =>
    writeLog('error', scope, message, meta),
};
