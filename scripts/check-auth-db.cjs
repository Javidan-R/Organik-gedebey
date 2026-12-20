// Read-only diagnosis. Do not print credentials, database URLs or account records.
const { databaseClient, databaseErrorCode } = require('./lib/dev-database.cjs');
(async () => {
  const sql = databaseClient();
  try {
    await sql.begin('read only', async tx => {
      const columns = await tx`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'users'`;
      const present = new Set(columns.map(row => row.column_name));
      const missing = ['id', 'email', 'role', 'password_hash', 'token_version', 'is_active', 'is_blocked'].filter(name => !present.has(name));
      console.log('Missing auth columns:', missing.length ? missing.join(', ') : 'none');
      if (missing.length) process.exitCode = 1;
      else {
        const email = process.env.DEV_ADMIN_EMAIL || process.env.SEED_ADMIN_EMAIL;
        if (email) {
          const rows = await tx`select id from users where lower(email) = ${email.toLowerCase().trim()} limit 1`;
          console.log('Configured development admin exists:', rows.length > 0);
          console.log('Configured admin uses Yaylaq branding:', /@yaylaq\./i.test(email));
        }
      }
    });
  } finally { await sql.end({ timeout: 1 }); }
})().catch(error => { console.error('Auth DB probe failed:', databaseErrorCode(error)); process.exitCode = 1; });
