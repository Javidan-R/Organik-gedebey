BEGIN;
-- Existing installations must resolve duplicate owners explicitly before this migration.
CREATE UNIQUE INDEX IF NOT EXISTS users_single_owner_idx
  ON users (role) WHERE role = 'SUPERADMIN';
COMMIT;
