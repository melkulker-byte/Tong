-- Calls between two people Tong matched, rather than friends with a link. The server holds them to stricter rules.
ALTER TABLE calls
  ADD matched bool NOT NULL DEFAULT false,
  -- "Talk to them again?", asked in private. Empty until they answer.
  ADD host_again bool,
  ADD guest_again bool;

-- Who was offered whom, even if one of them skipped. Kept for a day, so the same two don't meet twice in it.
CREATE TABLE meetings (
  one uuid NOT NULL REFERENCES players ON DELETE CASCADE,
  two uuid NOT NULL REFERENCES players ON DELETE CASCADE,
  made_at bigint NOT NULL
);
CREATE INDEX ON meetings (made_at);
