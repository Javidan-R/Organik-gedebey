import { db, sqlClient, closeDb, type Transaction } from '../db';

interface ConnectionStats {
  totalConnections: number; activeConnections: number; idleConnections: number; waitingClients: number;
  totalQueries: number; failedQueries: number; averageQueryTime: number;
}
/** Legacy facade over the shared application pool; no background timers or process handlers. */
class DatabaseConnectionManager {
  private totalQueries = 0;
  private failedQueries = 0;
  private activeOperations = 0;
  private totalDuration = 0;
  async initialize() { await this.withMonitoring('initialize', async () => { await sqlClient`select 1`; }); }
  getDatabase() { return db; }
  getStats(): ConnectionStats {
    return {
      // Driver internals are not public; activeConnections counts monitored operations only.
      totalConnections: 0, activeConnections: this.activeOperations, idleConnections: 0, waitingClients: 0,
      totalQueries: this.totalQueries, failedQueries: this.failedQueries,
      averageQueryTime: this.totalQueries ? this.totalDuration / this.totalQueries : 0,
    };
  }
  async withMonitoring<T>(_operation: string, fn: () => Promise<T>): Promise<T> {
    const started = performance.now(); this.activeOperations++;
    try { return await fn(); }
    catch (error) { this.failedQueries++; throw error; }
    finally { this.activeOperations--; this.totalQueries++; this.totalDuration += performance.now() - started; }
  }
  transaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> { return this.withMonitoring('transaction', () => db.transaction(fn)); }
  async close() { await closeDb(); }
  async healthCheck() {
    try {
      await this.withMonitoring('health', async () => {
        // Resolve release-critical columns and relations even when their tables are empty.
        await sqlClient`SELECT
          (SELECT token_version FROM users LIMIT 0),
          (SELECT base_price FROM products LIMIT 0),
          (SELECT terms_version FROM fresh_reservations LIMIT 0),
          (SELECT supplier FROM retail_entries LIMIT 0),
          (SELECT reason FROM retail_audit LIMIT 0),
          (SELECT date FROM retail_daily_snapshots LIMIT 0)`;
      });
      return { status: 'healthy' as const, stats: this.getStats(), timestamp: new Date().toISOString() };
    } catch {
      return { status: 'unhealthy' as const, stats: this.getStats(), timestamp: new Date().toISOString() };
    }
  }
}
const manager = new DatabaseConnectionManager();
export function getConnectionManager() { return manager; }
export function initializeDatabase() { return manager.initialize(); }
export function getDb() { return db; }
export function withTransaction<T>(fn: (tx: Transaction) => Promise<T>) { return manager.transaction(fn); }
export function withMonitoring<T>(operation: string, fn: () => Promise<T>) { return manager.withMonitoring(operation, fn); }
export function getDatabaseStats() { return manager.getStats(); }
export function closeDatabase() { return manager.close(); }
export function databaseHealthCheck() { return manager.healthCheck(); }
export async function getLegacyDb() { return db; }
