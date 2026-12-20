/** postgres.js timeout values are seconds, not milliseconds. */
export function databaseOptions(connectionString: string, environment = process.env.NODE_ENV) {
  const url = new URL(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('DATABASE_URL must use PostgreSQL');
  url.searchParams.delete('channel_binding');
  const remote = !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  // Verify remote server certificates; never silently downgrade encryption.
  const ssl = remote ? 'verify-full' as const : false;
  url.searchParams.delete('sslmode');
  const max = environment === 'production' ? 10 : environment === 'test' ? 3 : 5;
  return { url: url.toString(), options: {
    max, idle_timeout: 20, connect_timeout: 10, max_lifetime: 1_200,
    prepare: false, ssl,
    connection: { application_name: 'yaylaq', statement_timeout: 15_000 },
    onnotice: () => {},
  } };
}
