-- The only person who can take the other seat, when it was saved for them after an earlier talk.
ALTER TABLE calls ADD saved_for uuid REFERENCES players ON DELETE SET NULL;
