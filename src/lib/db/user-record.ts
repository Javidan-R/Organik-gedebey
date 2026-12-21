/** Authentication secrets never belong in administration API responses. */
export function userRecord<T extends { passwordHash?: unknown; tokenVersion?: unknown }>(record: T) {
  const { passwordHash: _passwordHash, tokenVersion: _tokenVersion, ...publicRecord } = record;
  return publicRecord;
}
