-- Times: unix seconds, UTC.

CREATE TABLE users (
  telegram_id INTEGER PRIMARY KEY,
  username    TEXT,
  first_name  TEXT NOT NULL DEFAULT '',
  photo_url   TEXT,
  role        TEXT NOT NULL DEFAULT 'passenger' CHECK (role IN ('passenger', 'driver')),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE drivers (
  user_id     INTEGER PRIMARY KEY REFERENCES users (telegram_id),
  plate       TEXT NOT NULL,
  car_model   TEXT NOT NULL,
  car_colour  TEXT NOT NULL,
  approved    INTEGER NOT NULL DEFAULT 0 CHECK (approved IN (0, 1)),
  online      INTEGER NOT NULL DEFAULT 0 CHECK (online IN (0, 1)),
  lat         REAL,
  lng         REAL,
  location_at INTEGER
);

CREATE TABLE requests (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  passenger_id       INTEGER NOT NULL REFERENCES users (telegram_id),
  from_label         TEXT NOT NULL,
  from_lat           REAL,
  from_lng           REAL,
  to_label           TEXT NOT NULL,
  to_lat             REAL,
  to_lng             REAL,
  depart_at          INTEGER NOT NULL,
  pax                INTEGER NOT NULL DEFAULT 1 CHECK (pax >= 1),
  note               TEXT,
  status             TEXT NOT NULL DEFAULT 'open'
                       CHECK (status IN ('open', 'confirmed', 'cancelled', 'expired')),
  confirmed_offer_id INTEGER REFERENCES offers (id),
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);

CREATE TABLE offers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES requests (id),
  driver_id  INTEGER NOT NULL REFERENCES drivers (user_id),
  price_rm   REAL NOT NULL CHECK (price_rm >= 0),
  eta_min    INTEGER NOT NULL CHECK (eta_min >= 0),
  status     TEXT NOT NULL DEFAULT 'active'
               CHECK (status IN ('active', 'withdrawn', 'accepted', 'void', 'cancelled')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (request_id, driver_id)
);

CREATE INDEX idx_requests_status_depart ON requests (status, depart_at);
CREATE INDEX idx_offers_request ON offers (request_id);
