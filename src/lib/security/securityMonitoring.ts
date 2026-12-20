// src/lib/security/securityMonitoring.ts
// Security monitoring and alerting system

import { logger } from '@/lib/logger';
import { logSecurityEvent } from '@/lib/utils/structuredLogger';
import { logAudit } from '@/lib/audit';

// ============================================================================
// Security Event Types
// ============================================================================

export interface SecurityEvent {
  id: string;
  type: SecurityEventType;
  severity: 'low' | 'medium' | 'high' | 'critical';
  timestamp: Date;
  userId?: string;
  ipAddress?: string;
  userAgent?: string;
  resource?: string;
  details: Record<string, unknown>;
  resolved: boolean;
}

export type SecurityEventType =
  | 'AUTH_FAILURE'
  | 'AUTH_SUCCESS'
  | 'AUTHORIZATION_FAILURE'
  | 'CSRF_VIOLATION'
  | 'RATE_LIMIT_EXCEEDED'
  | 'SQL_INJECTION_ATTEMPT'
  | 'XSS_ATTEMPT'
  | 'DATA_EXFILTRATION_ATTEMPT'
  | 'MALFORMED_REQUEST'
  | 'SUSPICIOUS_ACTIVITY'
  | 'PRIVILEGE_ESCALATION_ATTEMPT'
  | 'BRUTE_FORCE_DETECTED'
  | 'SESSION_HIJACKING_ATTEMPT'
  | 'ABNORMAL_BEHAVIOR';

// ============================================================================
// Alert Configuration
// ============================================================================

export interface AlertConfig {
  enabled: boolean;
  threshold: number;
  windowMs: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  notifyChannels: ('email' | 'slack' | 'pagerduty' | 'webhook')[];
}

export const DEFAULT_ALERT_CONFIGS: Record<SecurityEventType, AlertConfig> = {
  AUTH_FAILURE: {
    enabled: true,
    threshold: 5,
    windowMs: 5 * 60 * 1000, // 5 minutes
    severity: 'medium',
    notifyChannels: ['email'],
  },
  AUTHORIZATION_FAILURE: {
    enabled: true,
    threshold: 3,
    windowMs: 10 * 60 * 1000, // 10 minutes
    severity: 'high',
    notifyChannels: ['email', 'slack'],
  },
  CSRF_VIOLATION: {
    enabled: true,
    threshold: 3,
    windowMs: 10 * 60 * 1000,
    severity: 'high',
    notifyChannels: ['email', 'slack'],
  },
  RATE_LIMIT_EXCEEDED: {
    enabled: true,
    threshold: 10,
    windowMs: 5 * 60 * 1000,
    severity: 'medium',
    notifyChannels: ['email'],
  },
  SQL_INJECTION_ATTEMPT: {
    enabled: true,
    threshold: 1,
    windowMs: 60 * 60 * 1000, // 1 hour
    severity: 'critical',
    notifyChannels: ['email', 'slack', 'pagerduty'],
  },
  XSS_ATTEMPT: {
    enabled: true,
    threshold: 1,
    windowMs: 60 * 60 * 1000,
    severity: 'critical',
    notifyChannels: ['email', 'slack', 'pagerduty'],
  },
  DATA_EXFILTRATION_ATTEMPT: {
    enabled: true,
    threshold: 1,
    windowMs: 60 * 60 * 1000,
    severity: 'critical',
    notifyChannels: ['email', 'slack', 'pagerduty'],
  },
  MALFORMED_REQUEST: {
    enabled: true,
    threshold: 20,
    windowMs: 5 * 60 * 1000,
    severity: 'low',
    notifyChannels: [],
  },
  SUSPICIOUS_ACTIVITY: {
    enabled: true,
    threshold: 5,
    windowMs: 10 * 60 * 1000,
    severity: 'medium',
    notifyChannels: ['email'],
  },
  PRIVILEGE_ESCALATION_ATTEMPT: {
    enabled: true,
    threshold: 1,
    windowMs: 60 * 60 * 1000,
    severity: 'critical',
    notifyChannels: ['email', 'slack', 'pagerduty'],
  },
  BRUTE_FORCE_DETECTED: {
    enabled: true,
    threshold: 10,
    windowMs: 5 * 60 * 1000,
    severity: 'high',
    notifyChannels: ['email', 'slack'],
  },
  SESSION_HIJACKING_ATTEMPT: {
    enabled: true,
    threshold: 1,
    windowMs: 60 * 60 * 1000,
    severity: 'critical',
    notifyChannels: ['email', 'slack', 'pagerduty'],
  },
  ABNORMAL_BEHAVIOR: {
    enabled: true,
    threshold: 5,
    windowMs: 15 * 60 * 1000,
    severity: 'medium',
    notifyChannels: ['email'],
  },
  AUTH_SUCCESS: {
    enabled: false,
    threshold: 100,
    windowMs: 60 * 60 * 1000,
    severity: 'low',
    notifyChannels: [],
  },
};

// ============================================================================
// Security Monitor
// ============================================================================

export class SecurityMonitor {
  private events: SecurityEvent[] = [];
  private eventCounts = new Map<string, number[]>();
  private alertConfigs: Record<SecurityEventType, AlertConfig>;

  constructor(customConfigs?: Partial<Record<SecurityEventType, AlertConfig>>) {
    this.alertConfigs = {
      ...DEFAULT_ALERT_CONFIGS,
      ...customConfigs,
    };
  }

  /**
   * Record security event
   */
  async recordEvent(event: Omit<SecurityEvent, 'id' | 'timestamp' | 'resolved'>): Promise<void> {
    const securityEvent: SecurityEvent = {
      ...event,
      id: crypto.randomUUID(),
      timestamp: new Date(),
      resolved: false,
    };

    this.events.push(securityEvent);

    // Track event counts for alerting
    const key = `${event.type}:${event.userId || 'anonymous'}`;
    if (!this.eventCounts.has(key)) {
      this.eventCounts.set(key, []);
    }
    this.eventCounts.get(key)!.push(Date.now());

    // Check if alert should be triggered
    await this.checkAlertThreshold(securityEvent);

    // Log to audit
    await logAudit({
      user: event.userId ? {
        id: event.userId,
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
      action: event.type,
      resource: 'SECURITY',
      details: { ...event.details, resource: event.resource },
      ipAddress: event.ipAddress,
      userAgent: event.userAgent,
      success: event.type.includes('SUCCESS'),
      errorMessage: event.type,
    });

    logger.info('Security event recorded', {
      type: event.type,
      severity: event.severity,
      userId: event.userId,
    });
  }

  /**
   * Check if alert threshold is exceeded
   */
  private async checkAlertThreshold(event: SecurityEvent): Promise<void> {
    const config = this.alertConfigs[event.type];
    if (!config.enabled) return;

    const key = `${event.type}:${event.userId || 'anonymous'}`;
    const timestamps = this.eventCounts.get(key) || [];
    const now = Date.now();

    // Filter events within window
    const recentEvents = timestamps.filter(t => now - t < config.windowMs);

    if (recentEvents.length >= config.threshold) {
      await this.triggerAlert(event, config, recentEvents.length);
    }
  }

  /**
   * Trigger security alert
   */
  private async triggerAlert(
    event: SecurityEvent,
    config: AlertConfig,
    count: number
  ): Promise<void> {
    const alertMessage = `Security Alert: ${event.type} threshold exceeded (${count} events in ${config.windowMs / 1000}s)`;

    logger.error(alertMessage, {
      type: event.type,
      severity: config.severity,
      count,
      userId: event.userId,
      ipAddress: event.ipAddress,
    });

    // Send notifications based on configured channels
    for (const channel of config.notifyChannels) {
      await this.sendNotification(channel, {
        type: event.type,
        severity: config.severity,
        count,
        event,
        message: alertMessage,
      });
    }

    // Mark events as resolved
    this.markEventsResolved(event.type, event.userId);
  }

  /**
   * Send notification through configured channel
   */
  private async sendNotification(
    channel: string,
    alert: {
      type: SecurityEventType;
      severity: string;
      count: number;
      event: SecurityEvent;
      message: string;
    }
  ): Promise<void> {
    try {
      switch (channel) {
        case 'email':
          await this.sendEmailAlert(alert);
          break;
        case 'slack':
          await this.sendSlackAlert(alert);
          break;
        case 'pagerduty':
          await this.sendPagerDutyAlert(alert);
          break;
        case 'webhook':
          await this.sendWebhookAlert(alert);
          break;
      }
    } catch (error) {
      logger.error(`Failed to send ${channel} alert`, { error });
    }
  }

  /**
   * Send email alert
   */
  private async sendEmailAlert(alert: {
    type: SecurityEventType;
    severity: string;
    count: number;
    event: SecurityEvent;
    message: string;
  }): Promise<void> {
    // Implement email sending logic
    logger.info('Email alert sent', { alert });
  }

  /**
   * Send Slack alert
   */
  private async sendSlackAlert(alert: {
    type: SecurityEventType;
    severity: string;
    count: number;
    event: SecurityEvent;
    message: string;
  }): Promise<void> {
    // Implement Slack webhook logic
    logger.info('Slack alert sent', { alert });
  }

  /**
   * Send PagerDuty alert
   */
  private async sendPagerDutyAlert(alert: {
    type: SecurityEventType;
    severity: string;
    count: number;
    event: SecurityEvent;
    message: string;
  }): Promise<void> {
    // Implement PagerDuty API logic
    logger.info('PagerDuty alert sent', { alert });
  }

  /**
   * Send webhook alert
   */
  private async sendWebhookAlert(alert: {
    type: SecurityEventType;
    severity: string;
    count: number;
    event: SecurityEvent;
    message: string;
  }): Promise<void> {
    const webhookUrl = process.env.SECURITY_WEBHOOK_URL;
    if (!webhookUrl) return;

    try {
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(alert),
      });
    } catch (error) {
      logger.error('Failed to send webhook alert', { error });
    }
  }

  /**
   * Mark events as resolved
   */
  markEventsResolved(type: SecurityEventType, userId?: string): void {
    for (const event of this.events) {
      if (event.type === type && (!userId || event.userId === userId)) {
        event.resolved = true;
      }
    }
  }

  /**
   * Get security events
   */
  getEvents(filters?: {
    type?: SecurityEventType;
    userId?: string;
    severity?: string;
    resolved?: boolean;
    startTime?: Date;
    endTime?: Date;
  }): SecurityEvent[] {
    let filtered = [...this.events];

    if (filters?.type) {
      filtered = filtered.filter(e => e.type === filters.type);
    }

    if (filters?.userId) {
      filtered = filtered.filter(e => e.userId === filters.userId);
    }

    if (filters?.severity) {
      filtered = filtered.filter(e => e.severity === filters.severity);
    }

    if (filters?.resolved !== undefined) {
      filtered = filtered.filter(e => e.resolved === filters.resolved);
    }

    if (filters?.startTime) {
      filtered = filtered.filter(e => e.timestamp >= filters.startTime!);
    }

    if (filters?.endTime) {
      filtered = filtered.filter(e => e.timestamp <= filters.endTime!);
    }

    return filtered.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  /**
   * Get security statistics
   */
  getStatistics(): {
    totalEvents: number;
    byType: Record<SecurityEventType, number>;
    bySeverity: Record<string, number>;
    unresolved: number;
    last24Hours: number;
  } {
    const now = new Date();
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const byType: Record<SecurityEventType, number> = {} as any;
    const bySeverity: Record<string, number> = {};

    for (const event of this.events) {
      byType[event.type] = (byType[event.type] || 0) + 1;
      bySeverity[event.severity] = (bySeverity[event.severity] || 0) + 1;
    }

    return {
      totalEvents: this.events.length,
      byType,
      bySeverity,
      unresolved: this.events.filter(e => !e.resolved).length,
      last24Hours: this.events.filter(e => e.timestamp >= last24Hours).length,
    };
  }

  /**
   * Clean up old events
   */
  cleanupOldEvents(retentionDays: number = 30): number {
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    const initialSize = this.events.length;

    this.events = this.events.filter(e => e.timestamp >= cutoff);

    // Clean up event counts
    for (const [key, timestamps] of this.eventCounts.entries()) {
      this.eventCounts.set(
        key,
        timestamps.filter(t => t >= cutoff.getTime())
      );
    }

    const cleaned = initialSize - this.events.length;
    if (cleaned > 0) {
      logger.info('Old security events cleaned up', { count: cleaned });
    }

    return cleaned;
  }
}

// ============================================================================
// Export singleton instance
// ============================================================================

export const securityMonitor = new SecurityMonitor();

// ============================================================================
// Cleanup interval
// ============================================================================

if (typeof process !== 'undefined') {
  // Clean up old events every day
  setInterval(() => {
    securityMonitor.cleanupOldEvents();
  }, 24 * 60 * 60 * 1000);
}