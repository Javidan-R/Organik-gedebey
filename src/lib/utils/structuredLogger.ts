// src/lib/utils/structuredLogger.ts
// Advanced structured logging system with security event logging

import { logger } from '../logger';
import { logAudit } from '../audit';
export { logAudit };

// ============================================================================
// Log Level Types
// ============================================================================

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  FATAL = 4,
}

// ============================================================================
// Log Entry Structure
// ============================================================================

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: LogContext;
  stack?: string;
  requestId?: string;
  userId?: string;
  sessionId?: string;
  tags?: string[];
}

export interface LogContext {
  [key: string]: unknown;
}

// ============================================================================
// Structured Logger Class
// ============================================================================

class StructuredLogger {
  private requestId: string | null = null;
  private userId: string | null = null;
  private sessionId: string | null = null;
  private tags: string[] = [];

  /**
   * Set request context for logging
   */
  setRequestContext(context: {
    requestId?: string;
    userId?: string;
    sessionId?: string;
  }): void {
    if (context.requestId) this.requestId = context.requestId;
    if (context.userId) this.userId = context.userId;
    if (context.sessionId) this.sessionId = context.sessionId;
  }

  /**
   * Add tags to current context
   */
  addTags(...tags: string[]): void {
    this.tags.push(...tags);
  }

  /**
   * Clear current context
   */
  clearContext(): void {
    this.requestId = null;
    this.userId = null;
    this.sessionId = null;
    this.tags = [];
  }

  /**
   * Create log entry
   */
  private createLogEntry(
    level: LogLevel,
    message: string,
    context?: LogContext
  ): LogEntry {
    return {
      timestamp: new Date().toISOString(),
      level,
      message,
      context,
      stack: context?.error instanceof Error ? context.error.stack : undefined,
      requestId: this.requestId || undefined,
      userId: this.userId || undefined,
      sessionId: this.sessionId || undefined,
      tags: this.tags.length > 0 ? [...this.tags] : undefined,
    };
  }

  /**
   * Format log entry for output
   */
  private formatLogEntry(entry: LogEntry): string {
    const levelName = LogLevel[entry.level];
    let output = `[${entry.timestamp}] [${levelName}]`;
    
    if (entry.requestId) output += ` [req:${entry.requestId}]`;
    if (entry.userId) output += ` [user:${entry.userId}]`;
    if (entry.tags?.length) output += ` [tags:${entry.tags.join(',')}]`;
    
    output += ` ${entry.message}`;
    
    if (entry.context && Object.keys(entry.context).length > 0) {
      try {
        const contextCopy = { ...entry.context };
        delete contextCopy.error; // Handle error separately
        output += ' ' + JSON.stringify(contextCopy);
      } catch {
        output += ' [unstringifiable context]';
      }
    }
    
    if (entry.stack) {
      output += '\n' + entry.stack;
    }
    
    return output;
  }

  /**
   * Log at debug level
   */
  debug(message: string, context?: LogContext): void {
    const entry = this.createLogEntry(LogLevel.DEBUG, message, context);
    console.debug(this.formatLogEntry(entry));
  }

  /**
   * Log at info level
   */
  info(message: string, context?: LogContext): void {
    const entry = this.createLogEntry(LogLevel.INFO, message, context);
    console.info(this.formatLogEntry(entry));
  }

  /**
   * Log at warn level
   */
  warn(message: string, context?: LogContext): void {
    const entry = this.createLogEntry(LogLevel.WARN, message, context);
    console.warn(this.formatLogEntry(entry));
  }

  /**
   * Log at error level
   */
  error(message: string, context?: LogContext): void {
    const entry = this.createLogEntry(LogLevel.ERROR, message, context);
    console.error(this.formatLogEntry(entry));
  }

  /**
   * Log at fatal level
   */
  fatal(message: string, context?: LogContext): void {
    const entry = this.createLogEntry(LogLevel.FATAL, message, context);
    console.error(this.formatLogEntry(entry));
  }

  /**
   * Performance measurement
   */
  async measure<T>(
    operation: string,
    fn: () => Promise<T>,
    thresholdMs: number = 1000
  ): Promise<T> {
    const startTime = Date.now();
    
    try {
      this.debug(`Starting: ${operation}`);
      const result = await fn();
      const duration = Date.now() - startTime;
      
      if (duration > thresholdMs) {
        this.warn(`Slow operation: ${operation}`, { duration, threshold: thresholdMs });
      } else {
        this.debug(`Completed: ${operation}`, { duration });
      }
      
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      this.error(`Failed: ${operation}`, { 
        duration, 
        error: error instanceof Error ? error : new Error(String(error)) 
      });
      throw error;
    }
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

export const structuredLogger = new StructuredLogger();

// ============================================================================
// Convenience Functions
// ============================================================================

export function logApiRequest(
  method: string,
  path: string,
  context?: LogContext
): void {
  structuredLogger.info(`${method} ${path}`, {
    ...context,
    tags: ['api', 'request'],
  });
}

export function logApiResponse(
  method: string,
  path: string,
  statusCode: number,
  duration: number,
  context?: LogContext
): void {
  const level = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';
  
  structuredLogger[level](`${method} ${path} - ${statusCode}`, {
    ...context,
    statusCode,
    duration,
    tags: ['api', 'response'],
  });
}

export function logDatabaseQuery(
  query: string,
  duration: number,
  success: boolean,
  context?: LogContext
): void {
  const level = !success ? 'error' : duration > 1000 ? 'warn' : 'debug';
  
  structuredLogger[level](`Database query`, {
    query: query.substring(0, 100), // Truncate long queries
    duration,
    success,
    ...context,
    tags: ['database', 'query'],
  });
}

export function logCacheOperation(
  operation: 'get' | 'set' | 'delete' | 'invalidate',
  key: string,
  hit: boolean,
  context?: LogContext
): void {
  structuredLogger.debug(`Cache ${operation}`, {
    key,
    hit,
    ...context,
    tags: ['cache', operation],
  });
}

export function logAuthEvent(
  event: 'login' | 'logout' | 'register' | 'password_reset' | 'token_refresh',
  userId?: string,
  context?: LogContext
): void {
  // This function is deprecated, use logAuthenticationEvent instead
  logAuthenticationEvent(
    event.toUpperCase() as Uppercase<typeof event>,
    userId,
    context
  );
}

export function logBusinessEvent(
  event: string,
  entityType: string,
  entityId: string,
  context?: LogContext
): void {
  structuredLogger.info(`Business event: ${event}`, {
    entityType,
    entityId,
    ...context,
    tags: ['business', event, entityType],
  });
}

// ============================================================================
// Security Event Logging
// ============================================================================

export function logSecurityEvent(
  event: 'AUTH_FAILURE' | 'AUTH_SUCCESS' | 'AUTHORIZATION_FAILURE' | 'CSRF_VIOLATION' | 
        'RATE_LIMIT_EXCEEDED' | 'SQL_INJECTION_ATTEMPT' | 'XSS_ATTEMPT' | 
        'DATA_EXFILTRATION_ATTEMPT' | 'MALFORMED_REQUEST' | 'SUSPICIOUS_ACTIVITY' | 'SESSION_ROTATION',
  context?: LogContext & {
    userId?: string;
    ipAddress?: string;
    userAgent?: string;
    resource?: string;
    severity?: 'low' | 'medium' | 'high' | 'critical';
  }
): void {
  const severity = context?.severity || 'medium';
  const level = severity === 'critical' || severity === 'high' ? 'error' : 
                severity === 'medium' ? 'warn' : 'info';
  
  structuredLogger[level](`Security event: ${event}`, {
    ...context,
    tags: ['security', event, severity],
  });

  // Automatically log to audit log for critical security events
  if (severity === 'high' || severity === 'critical') {
    logAudit({
      user: context?.userId ? {
        id: context.userId,
        email: 'unknown',
        name: 'System',
        role: 'SYSTEM',
        type: 'admin',
      } : {
        id: null,
        email: 'anonymous',
        name: 'Anonymous',
        role: 'ANONYMOUS',
        type: 'customer',
      },
      action: event,
      resource: 'SECURITY',
      details: context,
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
      success: event.includes('SUCCESS'),
      errorMessage: event,
    }).catch(err => logger.error('Failed to log security event to audit', { error: err }));
  }
}

export function logAuthenticationEvent(
  event: 'LOGIN' | 'LOGOUT' | 'REGISTER' | 'PASSWORD_CHANGE' | 'PASSWORD_RESET' | 'TOKEN_REFRESH' | 'LOGIN_FAILURE',
  userId?: string,
  context?: LogContext & {
    ipAddress?: string;
    userAgent?: string;
    success?: boolean;
    failureReason?: string;
  }
): void {
  const level = event.includes('FAILURE') ? 'warn' : 'info';
  
  structuredLogger[level](`Auth event: ${event}`, {
    userId,
    ...context,
    tags: ['auth', event],
  });

  // Log authentication events to audit
  logAudit({
    user: userId ? {
      id: userId,
      email: 'unknown',
      name: 'System',
      role: 'SYSTEM',
      type: 'admin',
    } : {
      id: null,
      email: 'anonymous',
      name: 'Anonymous',
      role: 'ANONYMOUS',
      type: 'customer',
    },
    action: event,
    resource: 'AUTH',
    details: {
      ...context,
      failureReason: context?.failureReason,
    },
    ipAddress: context?.ipAddress,
    userAgent: context?.userAgent,
    success: context?.success !== false,
    errorMessage: context?.failureReason,
  }).catch(err => logger.error('Failed to log auth event to audit', { error: err }));
}

export function logRateLimitEvent(
  identifier: string,
  limit: number,
  window: number,
  context?: LogContext & {
    ipAddress?: string;
    userAgent?: string;
    endpoint?: string;
  }
): void {
  structuredLogger.warn('Rate limit exceeded', {
    identifier,
    limit,
    window,
    ...context,
    tags: ['security', 'rate_limit'],
  });

  logAudit({
    user: {
      id: null,
      email: 'anonymous',
      name: 'Anonymous',
      role: 'ANONYMOUS',
      type: 'customer',
    },
    action: 'RATE_LIMIT_EXCEEDED',
    resource: 'SECURITY',
    details: {
      identifier,
      limit,
      window,
      endpoint: context?.endpoint,
    },
    ipAddress: context?.ipAddress,
    userAgent: context?.userAgent,
    success: false,
    errorMessage: 'Rate limit exceeded',
  }).catch(err => logger.error('Failed to log rate limit event to audit', { error: err }));
}

// ============================================================================
// Error Context Builder
// ============================================================================

export function buildErrorContext(error: unknown, additionalContext?: LogContext): LogContext {
  const context: LogContext = { ...additionalContext };
  
  if (error instanceof Error) {
    context.error = error;
    context.errorMessage = error.message;
    context.errorType = error.constructor.name;
  } else {
    context.error = new Error(String(error));
    context.errorMessage = String(error);
  }
  
  return context;
}

// ============================================================================
// Performance Monitoring
// ============================================================================

export class PerformanceMonitor {
  private metrics = new Map<string, number[]>();

  record(operation: string, duration: number): void {
    if (!this.metrics.has(operation)) {
      this.metrics.set(operation, []);
    }
    
    const measurements = this.metrics.get(operation)!;
    measurements.push(duration);
    
    // Keep only last 100 measurements
    if (measurements.length > 100) {
      measurements.shift();
    }
  }

  getStats(operation: string): {
    count: number;
    avg: number;
    min: number;
    max: number;
    p50: number;
    p95: number;
    p99: number;
  } | null {
    const measurements = this.metrics.get(operation);
    if (!measurements || measurements.length === 0) {
      return null;
    }

    const sorted = [...measurements].sort((a, b) => a - b);
    const count = sorted.length;
    
    return {
      count,
      avg: sorted.reduce((a, b) => a + b, 0) / count,
      min: sorted[0],
      max: sorted[count - 1],
      p50: sorted[Math.floor(count * 0.5)],
      p95: sorted[Math.floor(count * 0.95)],
      p99: sorted[Math.floor(count * 0.99)],
    };
  }

  getAllStats(): Record<string, ReturnType<typeof this.getStats>> {
    const stats: Record<string, ReturnType<typeof this.getStats>> = {};
    
    for (const operation of this.metrics.keys()) {
      stats[operation] = this.getStats(operation);
    }
    
    return stats;
  }

  reset(): void {
    this.metrics.clear();
  }
}

export const performanceMonitor = new PerformanceMonitor();
