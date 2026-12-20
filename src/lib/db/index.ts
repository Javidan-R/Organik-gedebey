// Compatibility entry point: all imports share the same pool and schema.
export { db, db as default, sqlClient, closeDb } from '../db';
export type { DB, Transaction } from '../db';
