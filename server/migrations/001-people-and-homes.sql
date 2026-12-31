-- Times are milliseconds since 1970. Secrets are stored as SHA-256 hashes.

CREATE TABLE person (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('da', 'en')),
  created_at INTEGER NOT NULL
) STRICT;

CREATE TABLE passkey (
  id TEXT PRIMARY KEY, -- The credential id, chosen by the device
  person_id TEXT NOT NULL REFERENCES person ON DELETE CASCADE,
  public_key BLOB NOT NULL,
  counter INTEGER NOT NULL,
  transports TEXT NOT NULL, -- JSON array
  created_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL
) STRICT;
CREATE INDEX passkey_person ON passkey (person_id);

CREATE TABLE recovery_code (
  hash TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person ON DELETE CASCADE
) STRICT;
CREATE INDEX recovery_code_person ON recovery_code (person_id);

CREATE TABLE session (
  hash TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person ON DELETE CASCADE,
  last_seen_at INTEGER NOT NULL
) STRICT;
CREATE INDEX session_person ON session (person_id);

CREATE TABLE home (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('house', 'apartment')),
  created_at INTEGER NOT NULL
) STRICT;

CREATE TABLE membership (
  home_id TEXT NOT NULL REFERENCES home ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES person ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (home_id, person_id)
) STRICT;
CREATE INDEX membership_person ON membership (person_id);
CREATE UNIQUE INDEX one_owner_per_home ON membership (home_id) WHERE role = 'owner';

CREATE TABLE invitation (
  hash TEXT PRIMARY KEY,
  home_id TEXT REFERENCES home ON DELETE CASCADE, -- NULL: start a new home
  created_by TEXT REFERENCES person ON DELETE CASCADE, -- NULL: made on the server
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX invitation_home ON invitation (home_id);
CREATE INDEX invitation_creator ON invitation (created_by);
