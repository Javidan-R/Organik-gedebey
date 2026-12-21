import bcrypt from 'bcryptjs';
import postgres from 'postgres';

async function bootstrapAdmin() {
  const { DATABASE_URL, BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD } = process.env;
  const email = BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();

  if (!DATABASE_URL) throw new Error('DATABASE_URL is required.');
  if (!email || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Set BOOTSTRAP_ADMIN_EMAIL to a valid email address.');
  }
  if (!BOOTSTRAP_ADMIN_PASSWORD || BOOTSTRAP_ADMIN_PASSWORD.length < 16 ||
      Buffer.byteLength(BOOTSTRAP_ADMIN_PASSWORD, 'utf8') > 72) {
    throw new Error('Use a password of at least 16 characters and at most 72 UTF-8 bytes.');
  }

  const passwordHash = await bcrypt.hash(BOOTSTRAP_ADMIN_PASSWORD, 12);
  const sql = postgres(DATABASE_URL, { max: 1, connect_timeout: 8 });

  try {
    await sql.begin(async tx => {
      await tx`SET LOCAL lock_timeout = '5s'`;
      await tx`LOCK TABLE public.users IN SHARE ROW EXCLUSIVE MODE`;

      const [existing] = await tx`
        SELECT EXISTS (
          SELECT 1 FROM public.users WHERE role IN ('ADMIN', 'SUPERADMIN')
        ) AS has_admin
      `;
      if (existing.has_admin) throw new Error('An administrator already exists.');

      const [created] = await tx`
        INSERT INTO public.users (
          email, password_hash, first_name, last_name, role, is_email_verified
        )
        VALUES (${email}, ${passwordHash}, 'Yaylaq', 'Admin', 'SUPERADMIN', true)
        ON CONFLICT (email) DO NOTHING
        RETURNING id
      `;
      if (!created) throw new Error('The email is already associated with a user.');
    });
    console.log('Initial administrator created.');
  } finally {
    await sql.end({ timeout: 2 });
  }
}

bootstrapAdmin().catch(error => {
  console.error('Admin bootstrap failed:', error.code ?? error.message);
  process.exitCode = 1;
});
