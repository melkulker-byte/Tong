-- Times are milliseconds since 1970, UTC. Days are local day numbers since 1970.
CREATE TABLE players (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  token_hash bytea NOT NULL UNIQUE,
  tz int NOT NULL DEFAULT 0,
  adult_at bigint NOT NULL,
  created_at bigint NOT NULL
);

CREATE TABLE calls (
  id uuid PRIMARY KEY,
  code text NOT NULL UNIQUE,
  mission_id text NOT NULL,
  host uuid REFERENCES players ON DELETE SET NULL,
  guest uuid REFERENCES players ON DELETE SET NULL,
  host_records bool NOT NULL DEFAULT false,
  guest_records bool NOT NULL DEFAULT false,
  host_spoke bigint NOT NULL DEFAULT 0,
  guest_spoke bigint NOT NULL DEFAULT 0,
  goals jsonb NOT NULL DEFAULT '[]',
  created_at bigint NOT NULL,
  started_at bigint,
  ended_at bigint
);

CREATE TABLE moments (
  id uuid PRIMARY KEY,
  player_id uuid NOT NULL REFERENCES players ON DELETE CASCADE,
  situation_id text,
  call_id uuid REFERENCES calls ON DELETE SET NULL,
  created_at bigint NOT NULL,
  body jsonb NOT NULL,
  UNIQUE (player_id, situation_id)
);
CREATE INDEX ON moments (player_id, created_at);

-- Answers already counted, so a phone can resend them safely.
CREATE TABLE seen_events (
  player_id uuid NOT NULL REFERENCES players ON DELETE CASCADE,
  id uuid NOT NULL,
  PRIMARY KEY (player_id, id)
);

CREATE TABLE activity (
  player_id uuid NOT NULL REFERENCES players ON DELETE CASCADE,
  day bigint NOT NULL,
  spoken_ms bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, day)
);

CREATE TABLE helps (
  call_id uuid NOT NULL REFERENCES calls ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES players ON DELETE CASCADE,
  moment_id uuid NOT NULL REFERENCES moments ON DELETE CASCADE,
  at_ms bigint NOT NULL,
  PRIMARY KEY (call_id, moment_id)
);

CREATE TABLE recaps (
  call_id uuid NOT NULL REFERENCES calls ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES players ON DELETE CASCADE,
  created_at bigint NOT NULL,
  body jsonb NOT NULL,
  PRIMARY KEY (call_id, player_id)
);

CREATE TABLE jobs (
  call_id uuid PRIMARY KEY REFERENCES calls ON DELETE CASCADE,
  run_at bigint NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  done_at bigint,
  error text
);

CREATE TABLE blocks (
  blocker uuid NOT NULL REFERENCES players ON DELETE CASCADE,
  blocked uuid NOT NULL REFERENCES players ON DELETE CASCADE,
  PRIMARY KEY (blocker, blocked)
);

CREATE TABLE reports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  call_id uuid REFERENCES calls ON DELETE SET NULL,
  reporter uuid REFERENCES players ON DELETE SET NULL,
  reported uuid REFERENCES players ON DELETE SET NULL,
  reason text NOT NULL,
  created_at bigint NOT NULL
);
