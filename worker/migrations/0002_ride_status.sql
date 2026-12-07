-- M2: bot PM permission + live ride status from the accepted driver.

ALTER TABLE users ADD COLUMN bot_started INTEGER NOT NULL DEFAULT 0;

-- Absolute arrival time (unix s) set by the accepted driver; latest driver message (<= 140 chars).
ALTER TABLE requests ADD COLUMN driver_eta_at INTEGER;
ALTER TABLE requests ADD COLUMN driver_message TEXT;
ALTER TABLE requests ADD COLUMN driver_message_at INTEGER;
