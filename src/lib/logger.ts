// src/lib/logger.ts

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  FATAL = 4,
}

/** Redact credentials and serialize errors before any log transport sees them. */
export function sanitizeLogContext(value: unknown, seen = new WeakSet<object>(), depth = 0): unknown {
  if (typeof value === 'string') return value.replace(/(postgres(?:ql)?:\/\/)[^@\s]+@/gi, '$1[REDACTED]@');
  if (value === null || typeof value !== 'object') return typeof value === 'bigint' ? value.toString() : value;
  if (depth > 6) return '[Max depth]';
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  if (value instanceof Error) return {
    name: value.name, message: sanitizeLogContext(value.message, seen, depth + 1),
    ...(process.env.NODE_ENV !== 'production' ? { stack: sanitizeLogContext(value.stack, seen, depth + 1) } : {}),
    ...('code' in value ? { code: value.code } : {}),
  };
  if (Array.isArray(value)) return value.map(item => sanitizeLogContext(item, seen, depth + 1));
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key,
    /password|secret|token|authorization|cookie|database.?url|api.?key/i.test(key) ? '[REDACTED]' : sanitizeLogContext(item, seen, depth + 1),
  ]));
}

class Logger {
  private minLevel: LogLevel;

  constructor() {
    this.minLevel =
      process.env.NODE_ENV === 'production'
        ? LogLevel.INFO
        : LogLevel.DEBUG;
  }

  private shouldLog(level: LogLevel): boolean {
    return level >= this.minLevel;
  }

  private format(level: LogLevel, message: string, context?: unknown): string {
    const levelName = LogLevel[level];
    const timestamp = new Date().toISOString();
    let output = `[${timestamp}] [${levelName}] ${message}`;
    if (context !== undefined) {
      try {
        output += ' ' + JSON.stringify(sanitizeLogContext(context));
      } catch {
        output += ' [unstringifiable context]';
      }
    }
    return output;
  }

  debug(message: string, context?: unknown): void {
    if (!this.shouldLog(LogLevel.DEBUG)) return;
    console.debug(this.format(LogLevel.DEBUG, message, context));
  }

  info(message: string, context?: unknown): void {
    if (!this.shouldLog(LogLevel.INFO)) return;
    console.info(this.format(LogLevel.INFO, message, context));
  }

  warn(message: string, context?: unknown): void {
    if (!this.shouldLog(LogLevel.WARN)) return;
    console.warn(this.format(LogLevel.WARN, message, context));
  }

  error(message: string, context?: unknown): void {
    if (!this.shouldLog(LogLevel.ERROR)) return;
    console.error(this.format(LogLevel.ERROR, message, context));
  }

  fatal(message: string, context?: unknown): void {
    if (!this.shouldLog(LogLevel.FATAL)) return;
    console.error(this.format(LogLevel.FATAL, message, context));
  }
}

export const logger = new Logger();