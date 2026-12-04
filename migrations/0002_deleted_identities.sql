-- For a day after someone deletes their account, the same email or GitHub
-- account can't open a new one. Otherwise deleting would reset the daily
-- posting limits, which count by account. Only hashes are kept, and rows are
-- pruned once they expire.
CREATE TABLE deleted_identities (
  key_hash TEXT PRIMARY KEY,
  until INTEGER NOT NULL
);
