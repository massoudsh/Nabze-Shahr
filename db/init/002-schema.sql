-- Lead intake storage. Runs after 001-app-role.sh on a fresh volume.
-- Constraints repeat the API rules so a compromised client cannot store junk.

CREATE TABLE leads (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at   timestamptz NOT NULL DEFAULT now(),
  full_name    text NOT NULL CHECK (char_length(full_name) BETWEEN 3 AND 120),
  organization text NOT NULL CHECK (char_length(organization) BETWEEN 2 AND 160),
  role         text CHECK (role IS NULL OR char_length(role) BETWEEN 1 AND 80),
  mobile       text NOT NULL CHECK (mobile ~ '^09[0-9]{9}$'),
  email        text CHECK (email IS NULL OR (char_length(email) <= 254 AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$')),
  phone        text CHECK (phone IS NULL OR phone ~ '^0[1-8][0-9]{9}$'),
  message      text CHECK (message IS NULL OR char_length(message) <= 1000),
  consent      boolean NOT NULL CHECK (consent),
  user_agent   text CHECK (user_agent IS NULL OR char_length(user_agent) <= 300)
);

CREATE INDEX leads_created_at_idx ON leads (created_at DESC);

COMMENT ON TABLE leads IS 'Demo requests from the landing page. Contains personal data: restrict reads and expire regularly.';

-- The API can only append. No SELECT, UPDATE, or DELETE.
GRANT INSERT ON leads TO nabz_app;
