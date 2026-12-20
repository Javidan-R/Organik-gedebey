BEGIN;

CREATE TABLE IF NOT EXISTS chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  session_id varchar(255) NOT NULL UNIQUE,
  customer_name varchar(255),
  customer_email varchar(255),
  customer_phone varchar(20),
  status varchar(20) NOT NULL DEFAULT 'active',
  assigned_to uuid REFERENCES users(id),
  last_message_at timestamp,
  created_at timestamp NOT NULL DEFAULT now(),
  closed_at timestamp
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  session_id varchar(255) NOT NULL,
  text text NOT NULL,
  is_customer boolean NOT NULL DEFAULT true,
  is_admin boolean NOT NULL DEFAULT false,
  status varchar(20) NOT NULL DEFAULT 'sent',
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_session_id_idx ON chat_messages (session_id);
CREATE INDEX IF NOT EXISTS chat_messages_user_id_idx ON chat_messages (user_id);
CREATE INDEX IF NOT EXISTS chat_messages_created_at_idx ON chat_messages (created_at);
CREATE INDEX IF NOT EXISTS chat_messages_is_read_idx ON chat_messages (is_read);
CREATE INDEX IF NOT EXISTS chat_sessions_user_id_idx ON chat_sessions (user_id);
CREATE INDEX IF NOT EXISTS chat_sessions_status_idx ON chat_sessions (status);
CREATE INDEX IF NOT EXISTS chat_sessions_assigned_to_idx ON chat_sessions (assigned_to);
CREATE INDEX IF NOT EXISTS chat_sessions_last_message_at_idx ON chat_sessions (last_message_at);

COMMIT;
