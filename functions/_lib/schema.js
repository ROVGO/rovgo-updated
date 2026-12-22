// Keep these statements in lockstep with /schema.sql.
// Auto-migration uses env.DB.batch() so the owner never has to run SQL by hand.

export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  company_name TEXT NOT NULL,
  contact_name TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  sector TEXT NOT NULL,
  postal_code TEXT,
  city TEXT,
  canton TEXT,
  country TEXT NOT NULL DEFAULT 'CH',
  tier TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'pending',
  referral_code TEXT UNIQUE,
  referred_by TEXT,
  free_months_earned INTEGER NOT NULL DEFAULT 0,
  stripe_customer_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)`,
  `CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tracking_id TEXT NOT NULL UNIQUE,
  form_type TEXT NOT NULL DEFAULT 'anfrage',
  sector TEXT,
  postal_code TEXT,
  city TEXT,
  country TEXT DEFAULT 'CH',
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT,
  language TEXT NOT NULL DEFAULT 'de',
  description TEXT,
  source TEXT NOT NULL DEFAULT 'web',
  status TEXT NOT NULL DEFAULT 'received',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`,
  `CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  partner_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  expires_at TEXT,
  responded_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (request_id) REFERENCES requests(id),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
)`,
  `CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stripe_event_id TEXT NOT NULL UNIQUE,
  stripe_session_id TEXT,
  partner_id INTEGER,
  amount_chf REAL,
  currency TEXT NOT NULL DEFAULT 'CHF',
  tier TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
)`,
  `CREATE TABLE IF NOT EXISTS referrals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_partner_id INTEGER NOT NULL,
  referred_partner_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  rewarded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (referrer_partner_id) REFERENCES partners(id),
  FOREIGN KEY (referred_partner_id) REFERENCES partners(id)
)`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS idx_partners_sector ON partners(sector)`,
  `CREATE INDEX IF NOT EXISTS idx_partners_postal_code ON partners(postal_code)`,
  `CREATE INDEX IF NOT EXISTS idx_partners_status ON partners(status)`,
  `CREATE INDEX IF NOT EXISTS idx_partners_email ON partners(email)`,
  `CREATE INDEX IF NOT EXISTS idx_partners_city ON partners(city)`,
  `CREATE INDEX IF NOT EXISTS idx_partners_country ON partners(country)`,
  `CREATE INDEX IF NOT EXISTS idx_partners_sector_status ON partners(sector, status)`,
  `CREATE INDEX IF NOT EXISTS idx_requests_tracking_id ON requests(tracking_id)`,
  `CREATE INDEX IF NOT EXISTS idx_requests_sector ON requests(sector)`,
  `CREATE INDEX IF NOT EXISTS idx_requests_postal_code ON requests(postal_code)`,
  `CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status)`,
  `CREATE INDEX IF NOT EXISTS idx_requests_customer_email ON requests(customer_email)`,
  `CREATE INDEX IF NOT EXISTS idx_requests_created_at ON requests(created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_request_id ON matches(request_id)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_partner_id ON matches(partner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_status ON matches(status)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_token_hash ON matches(token_hash)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_partner_id ON payments(partner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_stripe_session_id ON payments(stripe_session_id)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status)`,
  `CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_partner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_referrals_referred ON referrals(referred_partner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_referrals_status ON referrals(status)`,
  `CREATE INDEX IF NOT EXISTS idx_rate_limits_window_start ON rate_limits(window_start)`
];

export const SQLITE_SEQUENCE_SEED = `INSERT INTO sqlite_sequence (name, seq)
SELECT 'requests', 10000
WHERE EXISTS (
  SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'
)
AND NOT EXISTS (
  SELECT 1 FROM sqlite_sequence WHERE name = 'requests'
)
AND NOT EXISTS (
  SELECT 1 FROM requests
)`;

export const REQUIRED_TABLES = [
  'partners',
  'requests',
  'matches',
  'payments',
  'referrals',
  'rate_limits'
];
