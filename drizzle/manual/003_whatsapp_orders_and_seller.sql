BEGIN;

ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'SELLER';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE oid = to_regtype('notification_type')) THEN
    ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'ORDER_CREATED';
  END IF;
END $$;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS whatsapp_handoff_at timestamp;
CREATE INDEX IF NOT EXISTS orders_whatsapp_handoff_idx
  ON orders (whatsapp_handoff_at DESC, id DESC)
  WHERE whatsapp_handoff_at IS NOT NULL;

ALTER TABLE whatsapp_messages
  ADD COLUMN IF NOT EXISTS media_content_type varchar(100),
  ADD COLUMN IF NOT EXISTS message_sid varchar(100);

COMMIT;
