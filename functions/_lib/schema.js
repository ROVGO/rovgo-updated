// Keep these statements in lockstep with /schema.sql.
// Live rovgo-db already has `requests` and `providers` without the newer columns.
// Auto-migration therefore runs CREATE TABLE, then ALTER TABLE, then CREATE INDEX.
// schema_meta.schema_version is written only after a successful migration so
// older live databases never skip needed column additions.

export const SCHEMA_VERSION = '7';

export const SCHEMA_META_DDL = `CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`;

export const CREATE_TABLE_STATEMENTS = [
  SCHEMA_META_DDL,
  `CREATE TABLE IF NOT EXISTS providers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  category TEXT NOT NULL,
  city TEXT NOT NULL,
  country TEXT DEFAULT 'CH',
  is_founding_member INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  slug TEXT,
  contact_name TEXT,
  sector TEXT,
  postal_code TEXT,
  canton TEXT,
  tier TEXT DEFAULT 'free',
  status TEXT DEFAULT 'active',
  subscription_status TEXT DEFAULT 'free',
  stripe_customer_id TEXT,
  referral_code TEXT,
  referred_by TEXT,
  free_months_earned INTEGER DEFAULT 0,
  gold_partner INTEGER DEFAULT 0,
  subscription_free_until TEXT,
  source_platform TEXT DEFAULT 'rovgo',
  ecosystem_user_id TEXT,
  updated_at TEXT,
  locked_price REAL,
  locked_currency TEXT DEFAULT 'CHF',
  partner_role TEXT DEFAULT 'provider',
  treuhaender_reward_granted INTEGER DEFAULT 0
)`,
  `CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT,
  category TEXT NOT NULL DEFAULT 'general',
  city TEXT NOT NULL DEFAULT 'Switzerland',
  description TEXT NOT NULL DEFAULT '',
  status TEXT DEFAULT 'open',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  tracking_id TEXT,
  form_type TEXT DEFAULT 'anfrage',
  sector TEXT,
  postal_code TEXT,
  country TEXT DEFAULT 'CH',
  language TEXT DEFAULT 'de',
  lang TEXT DEFAULT 'de',
  source TEXT DEFAULT 'web',
  source_platform TEXT DEFAULT 'rovgo',
  ecosystem_user_id TEXT,
  canton TEXT
)`,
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
  gold_partner INTEGER NOT NULL DEFAULT 0,
  subscription_free_until TEXT,
  stripe_customer_id TEXT,
  source_platform TEXT DEFAULT 'rovgo',
  ecosystem_user_id TEXT,
  subscription_status TEXT DEFAULT 'free',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  locked_price REAL,
  locked_currency TEXT DEFAULT 'CHF',
  partner_role TEXT DEFAULT 'provider',
  treuhaender_reward_granted INTEGER DEFAULT 0,
  iban TEXT,
  street TEXT,
  address TEXT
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
  source_platform TEXT DEFAULT 'rovgo',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
)`,
  `CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER,
  provider_id INTEGER,
  email TEXT,
  stripe_customer_id TEXT,
  stripe_session_id TEXT,
  tier TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  amount_chf REAL,
  source_platform TEXT NOT NULL DEFAULT 'rovgo',
  free_until TEXT,
  gold_partner INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT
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
  `CREATE TABLE IF NOT EXISTS gold_partner_rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_partner_id INTEGER NOT NULL,
  reward_index INTEGER NOT NULL,
  months INTEGER NOT NULL DEFAULT 3,
  days INTEGER NOT NULL DEFAULT 90,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(referrer_partner_id, reward_index),
  FOREIGN KEY (referrer_partner_id) REFERENCES partners(id)
)`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
)`,
  `CREATE TABLE IF NOT EXISTS outreach_leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_name TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  sector TEXT,
  postal_code TEXT,
  city TEXT,
  canton TEXT,
  country TEXT DEFAULT 'CH',
  lawful_basis TEXT,
  unsubscribed INTEGER NOT NULL DEFAULT 0,
  unsubscribed_at TEXT,
  unsubscribe_token_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT
)`,
  `CREATE TABLE IF NOT EXISTS outreach_suppressions (
  email TEXT PRIMARY KEY,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`,
  `CREATE TABLE IF NOT EXISTS outreach_deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  outreach_lead_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  skip_reason TEXT,
  partner_id INTEGER,
  claimed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(request_id, outreach_lead_id)
)`,
  `CREATE TABLE IF NOT EXISTS outreach_unsubscribe_tokens (
  token_hash TEXT PRIMARY KEY,
  outreach_lead_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`,
  `CREATE TABLE IF NOT EXISTS pricing_config (
  tier TEXT PRIMARY KEY,
  price_chf REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'CHF',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)`,
  `CREATE TABLE IF NOT EXISTS request_dedup (
  dedup_key TEXT PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  signature_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
)`,
  `CREATE TABLE IF NOT EXISTS treuhaender_rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL UNIQUE,
  days INTEGER NOT NULL DEFAULT 90,
  granted_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
)`,
  `CREATE TABLE IF NOT EXISTS partner_magic_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
)`,
  `CREATE TABLE IF NOT EXISTS work_certificates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  verification_code TEXT NOT NULL UNIQUE,
  order_tracking_id TEXT NOT NULL,
  partner_id INTEGER NOT NULL,
  partner_slug TEXT,
  partner_email TEXT,
  company_name TEXT,
  customer_name TEXT,
  service_description TEXT,
  completion_date TEXT,
  warranty_months INTEGER NOT NULL DEFAULT 24,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
)`,
  `CREATE TABLE IF NOT EXISTS verified_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_tracking_id TEXT NOT NULL,
  partner_email TEXT,
  partner_slug TEXT NOT NULL,
  rating INTEGER NOT NULL,
  comment TEXT,
  reviewer_display_name TEXT,
  verified INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(order_tracking_id, partner_slug)
)`
];

export const ALTER_STATEMENTS = [
  `ALTER TABLE requests ADD COLUMN tracking_id TEXT`,
  `ALTER TABLE requests ADD COLUMN form_type TEXT DEFAULT 'anfrage'`,
  `ALTER TABLE requests ADD COLUMN sector TEXT`,
  `ALTER TABLE requests ADD COLUMN postal_code TEXT`,
  `ALTER TABLE requests ADD COLUMN country TEXT DEFAULT 'CH'`,
  `ALTER TABLE requests ADD COLUMN language TEXT DEFAULT 'de'`,
  `ALTER TABLE requests ADD COLUMN lang TEXT DEFAULT 'de'`,
  `ALTER TABLE requests ADD COLUMN source TEXT DEFAULT 'web'`,
  `ALTER TABLE requests ADD COLUMN source_platform TEXT DEFAULT 'rovgo'`,
  `ALTER TABLE requests ADD COLUMN ecosystem_user_id TEXT`,
  `ALTER TABLE providers ADD COLUMN slug TEXT`,
  `ALTER TABLE providers ADD COLUMN contact_name TEXT`,
  `ALTER TABLE providers ADD COLUMN sector TEXT`,
  `ALTER TABLE providers ADD COLUMN postal_code TEXT`,
  `ALTER TABLE providers ADD COLUMN canton TEXT`,
  `ALTER TABLE providers ADD COLUMN tier TEXT DEFAULT 'free'`,
  `ALTER TABLE providers ADD COLUMN status TEXT DEFAULT 'active'`,
  `ALTER TABLE providers ADD COLUMN subscription_status TEXT DEFAULT 'free'`,
  `ALTER TABLE providers ADD COLUMN stripe_customer_id TEXT`,
  `ALTER TABLE providers ADD COLUMN referral_code TEXT`,
  `ALTER TABLE providers ADD COLUMN referred_by TEXT`,
  `ALTER TABLE providers ADD COLUMN free_months_earned INTEGER DEFAULT 0`,
  `ALTER TABLE providers ADD COLUMN gold_partner INTEGER DEFAULT 0`,
  `ALTER TABLE providers ADD COLUMN subscription_free_until TEXT`,
  `ALTER TABLE providers ADD COLUMN source_platform TEXT DEFAULT 'rovgo'`,
  `ALTER TABLE providers ADD COLUMN ecosystem_user_id TEXT`,
  `ALTER TABLE providers ADD COLUMN updated_at TEXT`,
  `ALTER TABLE partners ADD COLUMN source_platform TEXT DEFAULT 'rovgo'`,
  `ALTER TABLE partners ADD COLUMN ecosystem_user_id TEXT`,
  `ALTER TABLE partners ADD COLUMN subscription_status TEXT DEFAULT 'free'`,
  `ALTER TABLE partners ADD COLUMN gold_partner INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE partners ADD COLUMN subscription_free_until TEXT`,
  `ALTER TABLE payments ADD COLUMN source_platform TEXT DEFAULT 'rovgo'`,
  `ALTER TABLE subscriptions ADD COLUMN free_until TEXT`,
  `ALTER TABLE subscriptions ADD COLUMN gold_partner INTEGER DEFAULT 0`,
  `ALTER TABLE requests ADD COLUMN canton TEXT`,
  `ALTER TABLE providers ADD COLUMN locked_price REAL`,
  `ALTER TABLE providers ADD COLUMN locked_currency TEXT DEFAULT 'CHF'`,
  `ALTER TABLE providers ADD COLUMN partner_role TEXT DEFAULT 'provider'`,
  `ALTER TABLE providers ADD COLUMN treuhaender_reward_granted INTEGER DEFAULT 0`,
  `ALTER TABLE partners ADD COLUMN locked_price REAL`,
  `ALTER TABLE partners ADD COLUMN locked_currency TEXT DEFAULT 'CHF'`,
  `ALTER TABLE partners ADD COLUMN partner_role TEXT DEFAULT 'provider'`,
  `ALTER TABLE partners ADD COLUMN treuhaender_reward_granted INTEGER DEFAULT 0`,
  `ALTER TABLE partners ADD COLUMN iban TEXT`,
  `ALTER TABLE partners ADD COLUMN street TEXT`,
  `ALTER TABLE partners ADD COLUMN address TEXT`
];

export const BACKFILL_STATEMENTS = [
  `UPDATE requests SET sector = category WHERE (sector IS NULL OR sector = '') AND category IS NOT NULL AND category != ''`,
  `UPDATE requests SET lang = language WHERE (lang IS NULL OR lang = '') AND language IS NOT NULL AND language != ''`,
  `UPDATE requests SET source_platform = 'rovgo' WHERE source_platform IS NULL OR source_platform = ''`,
  `UPDATE providers SET sector = category WHERE (sector IS NULL OR sector = '') AND category IS NOT NULL AND category != ''`,
  `UPDATE providers SET status = 'active' WHERE status IS NULL OR status = ''`,
  `UPDATE providers SET source_platform = 'rovgo' WHERE source_platform IS NULL OR source_platform = ''`,
  `UPDATE providers SET subscription_status = COALESCE(NULLIF(subscription_status, ''), NULLIF(tier, ''), 'free') WHERE subscription_status IS NULL OR subscription_status = ''`,
  `UPDATE providers SET partner_role = 'provider' WHERE partner_role IS NULL OR partner_role = ''`,
  `UPDATE partners SET partner_role = 'provider' WHERE partner_role IS NULL OR partner_role = ''`,
  `UPDATE providers SET locked_currency = 'CHF' WHERE locked_currency IS NULL OR locked_currency = ''`,
  `UPDATE partners SET locked_currency = 'CHF' WHERE locked_currency IS NULL OR locked_currency = ''`,
  `INSERT OR IGNORE INTO pricing_config (tier, price_chf, currency) VALUES ('tier1', 29, 'CHF')`,
  `INSERT OR IGNORE INTO pricing_config (tier, price_chf, currency) VALUES ('tier2', 14, 'CHF')`,
  `INSERT OR IGNORE INTO pricing_config (tier, price_chf, currency) VALUES ('tier3', 7, 'CHF')`
];

export const INDEX_STATEMENTS = [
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
  `CREATE INDEX IF NOT EXISTS idx_requests_category ON requests(category)`,
  `CREATE INDEX IF NOT EXISTS idx_providers_email ON providers(email)`,
  `CREATE INDEX IF NOT EXISTS idx_providers_category ON providers(category)`,
  `CREATE INDEX IF NOT EXISTS idx_providers_city ON providers(city)`,
  `CREATE INDEX IF NOT EXISTS idx_providers_country ON providers(country)`,
  `CREATE INDEX IF NOT EXISTS idx_providers_sector ON providers(sector)`,
  `CREATE INDEX IF NOT EXISTS idx_providers_postal_code ON providers(postal_code)`,
  `CREATE INDEX IF NOT EXISTS idx_providers_status ON providers(status)`,
  `CREATE INDEX IF NOT EXISTS idx_providers_ecosystem_user_id ON providers(ecosystem_user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_request_id ON matches(request_id)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_partner_id ON matches(partner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_status ON matches(status)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_token_hash ON matches(token_hash)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_partner_id ON payments(partner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_stripe_session_id ON payments(stripe_session_id)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status)`,
  `CREATE INDEX IF NOT EXISTS idx_subscriptions_email ON subscriptions(email)`,
  `CREATE INDEX IF NOT EXISTS idx_subscriptions_partner_id ON subscriptions(partner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status)`,
  `CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_partner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_referrals_referred ON referrals(referred_partner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_referrals_status ON referrals(status)`,
  `CREATE INDEX IF NOT EXISTS idx_gold_partner_rewards_referrer ON gold_partner_rewards(referrer_partner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_rate_limits_window_start ON rate_limits(window_start)`,
  `CREATE INDEX IF NOT EXISTS idx_outreach_leads_email ON outreach_leads(email)`,
  `CREATE INDEX IF NOT EXISTS idx_outreach_leads_postal ON outreach_leads(postal_code)`,
  `CREATE INDEX IF NOT EXISTS idx_outreach_leads_canton ON outreach_leads(canton)`,
  `CREATE INDEX IF NOT EXISTS idx_outreach_deliveries_request ON outreach_deliveries(request_id)`,
  `CREATE INDEX IF NOT EXISTS idx_outreach_deliveries_lead ON outreach_deliveries(outreach_lead_id)`,
  `CREATE INDEX IF NOT EXISTS idx_requests_canton ON requests(canton)`,
  `CREATE INDEX IF NOT EXISTS idx_outreach_unsubscribe_lead ON outreach_unsubscribe_tokens(outreach_lead_id)`,
  `CREATE INDEX IF NOT EXISTS idx_request_dedup_created_at ON request_dedup(created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_partners_partner_role ON partners(partner_role)`,
  `CREATE INDEX IF NOT EXISTS idx_providers_partner_role ON providers(partner_role)`,
  `CREATE INDEX IF NOT EXISTS idx_partner_magic_links_partner ON partner_magic_links(partner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_partner_magic_links_hash ON partner_magic_links(token_hash)`,
  `CREATE INDEX IF NOT EXISTS idx_work_certificates_code ON work_certificates(verification_code)`,
  `CREATE INDEX IF NOT EXISTS idx_work_certificates_order ON work_certificates(order_tracking_id)`,
  `CREATE INDEX IF NOT EXISTS idx_verified_reviews_slug ON verified_reviews(partner_slug)`,
  `CREATE INDEX IF NOT EXISTS idx_verified_reviews_order ON verified_reviews(order_tracking_id)`
];

export const SCHEMA_STATEMENTS = [
  ...CREATE_TABLE_STATEMENTS,
  ...ALTER_STATEMENTS,
  ...INDEX_STATEMENTS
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
  'schema_meta',
  'providers',
  'partners',
  'requests',
  'matches',
  'payments',
  'subscriptions',
  'referrals',
  'gold_partner_rewards',
  'rate_limits',
  'outreach_leads',
  'outreach_suppressions',
  'outreach_deliveries',
  'outreach_unsubscribe_tokens',
  'pricing_config',
  'request_dedup',
  'treuhaender_rewards',
  'partner_magic_links',
  'work_certificates',
  'verified_reviews'
];
