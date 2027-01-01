-- ROVGO.CH Cloudflare D1 schema (binding: DB)
-- Idempotent: safe to apply more than once.
-- Live rovgo-db already contains `requests` and `providers`. CREATE TABLE IF NOT EXISTS
-- leaves those tables in place; application ensureSchema() then ADD COLUMNs and indexes.
-- Apply with: wrangler d1 execute <DATABASE_NAME> --file=./schema.sql

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS providers (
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
  treuhaender_reward_granted INTEGER DEFAULT 0,
  telegram_chat_id TEXT,
  whatsapp_webhook_url TEXT,
  instant_alerts_enabled INTEGER DEFAULT 0,
  strikes_count INTEGER DEFAULT 0,
  suspended_until TEXT,
  banned INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS requests (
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
  canton TEXT,
  recurrence TEXT DEFAULT 'once'
);

CREATE TABLE IF NOT EXISTS partners (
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
  address TEXT,
  telegram_chat_id TEXT,
  whatsapp_webhook_url TEXT,
  instant_alerts_enabled INTEGER DEFAULT 0,
  strikes_count INTEGER DEFAULT 0,
  suspended_until TEXT,
  banned INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS matches (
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
);

CREATE TABLE IF NOT EXISTS payments (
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
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER,
  provider_id INTEGER,
  email TEXT,
  stripe_customer_id TEXT,
  stripe_session_id TEXT,
  stripe_subscription_id TEXT,
  tier TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  amount_chf REAL,
  currency TEXT NOT NULL DEFAULT 'CHF',
  source_platform TEXT NOT NULL DEFAULT 'rovgo',
  free_until TEXT,
  gold_partner INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS referrals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_partner_id INTEGER NOT NULL,
  referred_partner_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  rewarded INTEGER NOT NULL DEFAULT 0,
  bonus_months INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (referrer_partner_id) REFERENCES partners(id),
  FOREIGN KEY (referred_partner_id) REFERENCES partners(id)
);

CREATE TABLE IF NOT EXISTS gold_partner_rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_partner_id INTEGER NOT NULL,
  reward_index INTEGER NOT NULL,
  months INTEGER NOT NULL DEFAULT 3,
  days INTEGER NOT NULL DEFAULT 90,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(referrer_partner_id, reward_index),
  FOREIGN KEY (referrer_partner_id) REFERENCES partners(id)
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS live_search_rate_events (
  ip_hash TEXT NOT NULL,
  occurred_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS outreach_leads (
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
  updated_at TEXT,
  nudge_sent_at TEXT,
  nudge_token_hash TEXT
);

CREATE TABLE IF NOT EXISTS outreach_suppressions (
  email TEXT PRIMARY KEY,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS outreach_deliveries (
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
);

CREATE TABLE IF NOT EXISTS outreach_unsubscribe_tokens (
  token_hash TEXT PRIMARY KEY,
  outreach_lead_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pricing_config (
  tier TEXT PRIMARY KEY,
  price_chf REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'CHF',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS request_dedup (
  dedup_key TEXT PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  signature_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS treuhaender_rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL UNIQUE,
  days INTEGER NOT NULL DEFAULT 90,
  granted_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
);

CREATE TABLE IF NOT EXISTS partner_magic_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
);

CREATE TABLE IF NOT EXISTS lead_otp_challenges (
  id TEXT PRIMARY KEY,
  otp_hash TEXT NOT NULL,
  payload_enc TEXT NOT NULL,
  email_hash TEXT NOT NULL,
  idempotency_hash TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS affiliate_api_keys (
  partner_id INTEGER PRIMARY KEY,
  key_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
);

CREATE TABLE IF NOT EXISTS paid_leads (
  id TEXT PRIMARY KEY,
  otp_challenge_id TEXT NOT NULL UNIQUE,
  tracking_id TEXT NOT NULL UNIQUE,
  profession_id TEXT NOT NULL,
  sector TEXT NOT NULL,
  city_slug TEXT NOT NULL,
  city TEXT NOT NULL,
  postal_code TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'CH',
  public_summary TEXT NOT NULL,
  budget_range TEXT NOT NULL DEFAULT '',
  identity_enc TEXT NOT NULL,
  referrer_partner_id INTEGER,
  unlock_count INTEGER NOT NULL DEFAULT 0,
  verified_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lead_unlocks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id TEXT NOT NULL,
  partner_id INTEGER NOT NULL,
  stripe_session_id TEXT UNIQUE,
  checkout_url TEXT,
  stripe_event_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  unlocked_at TEXT,
  UNIQUE(lead_id, partner_id),
  FOREIGN KEY (lead_id) REFERENCES paid_leads(id),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
);

CREATE TABLE IF NOT EXISTS vip_city_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL,
  city_slug TEXT NOT NULL,
  profession_id TEXT NOT NULL,
  stripe_session_id TEXT UNIQUE,
  checkout_url TEXT,
  stripe_subscription_id TEXT,
  previous_tier TEXT,
  previous_subscription_status TEXT,
  status TEXT NOT NULL DEFAULT 'reserved',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(partner_id, city_slug, profession_id),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
);

CREATE TABLE IF NOT EXISTS vip_waitlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL,
  city_slug TEXT NOT NULL,
  profession_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(partner_id, city_slug, profession_id),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
);

CREATE TABLE IF NOT EXISTS work_certificates (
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
);

CREATE TABLE IF NOT EXISTS verified_reviews (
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
);

CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_tracking_id TEXT NOT NULL,
  partner_id INTEGER NOT NULL,
  partner_email TEXT,
  customer_name TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  customer_address TEXT,
  proposed_slots_json TEXT NOT NULL,
  confirmed_slot TEXT,
  status TEXT NOT NULL DEFAULT 'proposed',
  booking_token_hash TEXT NOT NULL UNIQUE,
  reminder_24h_sent_at TEXT,
  reminder_12h_sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (partner_id) REFERENCES partners(id)
);

CREATE TABLE IF NOT EXISTS retention_notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL,
  notice_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(partner_id, notice_type, period_key)
);

CREATE TABLE IF NOT EXISTS partner_weekly_digests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL,
  iso_week TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(partner_id, iso_week)
);

CREATE TABLE IF NOT EXISTS strike_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_tracking_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_email_hash TEXT,
  target_phone_hash TEXT,
  target_label TEXT,
  reporter_type TEXT,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  resulting_strike_level INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS banned_identities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  identity_hash TEXT NOT NULL UNIQUE,
  identity_type TEXT NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_partners_sector ON partners(sector);
CREATE INDEX IF NOT EXISTS idx_partners_postal_code ON partners(postal_code);
CREATE INDEX IF NOT EXISTS idx_partners_status ON partners(status);
CREATE INDEX IF NOT EXISTS idx_partners_email ON partners(email);
CREATE INDEX IF NOT EXISTS idx_partners_city ON partners(city);
CREATE INDEX IF NOT EXISTS idx_partners_country ON partners(country);
CREATE INDEX IF NOT EXISTS idx_partners_sector_status ON partners(sector, status);

CREATE INDEX IF NOT EXISTS idx_requests_tracking_id ON requests(tracking_id);
CREATE INDEX IF NOT EXISTS idx_requests_sector ON requests(sector);
CREATE INDEX IF NOT EXISTS idx_requests_postal_code ON requests(postal_code);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_customer_email ON requests(customer_email);
CREATE INDEX IF NOT EXISTS idx_requests_created_at ON requests(created_at);
CREATE INDEX IF NOT EXISTS idx_requests_category ON requests(category);

CREATE INDEX IF NOT EXISTS idx_providers_email ON providers(email);
CREATE INDEX IF NOT EXISTS idx_providers_category ON providers(category);
CREATE INDEX IF NOT EXISTS idx_providers_city ON providers(city);
CREATE INDEX IF NOT EXISTS idx_providers_country ON providers(country);
CREATE INDEX IF NOT EXISTS idx_providers_sector ON providers(sector);
CREATE INDEX IF NOT EXISTS idx_providers_postal_code ON providers(postal_code);
CREATE INDEX IF NOT EXISTS idx_providers_status ON providers(status);
CREATE INDEX IF NOT EXISTS idx_providers_ecosystem_user_id ON providers(ecosystem_user_id);

CREATE INDEX IF NOT EXISTS idx_matches_request_id ON matches(request_id);
CREATE INDEX IF NOT EXISTS idx_matches_partner_id ON matches(partner_id);
CREATE INDEX IF NOT EXISTS idx_matches_status ON matches(status);
CREATE INDEX IF NOT EXISTS idx_matches_token_hash ON matches(token_hash);

CREATE INDEX IF NOT EXISTS idx_payments_partner_id ON payments(partner_id);
CREATE INDEX IF NOT EXISTS idx_payments_stripe_session_id ON payments(stripe_session_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

CREATE INDEX IF NOT EXISTS idx_subscriptions_email ON subscriptions(email);
CREATE INDEX IF NOT EXISTS idx_subscriptions_partner_id ON subscriptions(partner_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_stripe_subscription ON subscriptions(stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL AND stripe_subscription_id != '';

CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_partner_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referred ON referrals(referred_partner_id);
CREATE INDEX IF NOT EXISTS idx_referrals_status ON referrals(status);

CREATE INDEX IF NOT EXISTS idx_gold_partner_rewards_referrer ON gold_partner_rewards(referrer_partner_id);

CREATE INDEX IF NOT EXISTS idx_rate_limits_window_start ON rate_limits(window_start);
CREATE INDEX IF NOT EXISTS idx_live_search_rate_events_ip_time ON live_search_rate_events(ip_hash, occurred_at);
CREATE INDEX IF NOT EXISTS idx_live_search_rate_events_time ON live_search_rate_events(occurred_at);
CREATE INDEX IF NOT EXISTS idx_paid_leads_referrer ON paid_leads(referrer_partner_id);
CREATE INDEX IF NOT EXISTS idx_outreach_leads_email ON outreach_leads(email);
CREATE INDEX IF NOT EXISTS idx_outreach_leads_postal ON outreach_leads(postal_code);
CREATE INDEX IF NOT EXISTS idx_outreach_leads_canton ON outreach_leads(canton);
CREATE INDEX IF NOT EXISTS idx_outreach_deliveries_request ON outreach_deliveries(request_id);
CREATE INDEX IF NOT EXISTS idx_outreach_deliveries_lead ON outreach_deliveries(outreach_lead_id);
CREATE INDEX IF NOT EXISTS idx_requests_canton ON requests(canton);
CREATE INDEX IF NOT EXISTS idx_outreach_unsubscribe_lead ON outreach_unsubscribe_tokens(outreach_lead_id);
CREATE INDEX IF NOT EXISTS idx_request_dedup_created_at ON request_dedup(created_at);
CREATE INDEX IF NOT EXISTS idx_partners_partner_role ON partners(partner_role);
CREATE INDEX IF NOT EXISTS idx_providers_partner_role ON providers(partner_role);
CREATE INDEX IF NOT EXISTS idx_partner_magic_links_partner ON partner_magic_links(partner_id);
CREATE INDEX IF NOT EXISTS idx_partner_magic_links_hash ON partner_magic_links(token_hash);
CREATE INDEX IF NOT EXISTS idx_lead_otp_email_created ON lead_otp_challenges(email_hash, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_lead_otp_idempotency ON lead_otp_challenges(idempotency_hash) WHERE idempotency_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_paid_leads_city_profession ON paid_leads(city_slug, profession_id, verified_at);
CREATE INDEX IF NOT EXISTS idx_lead_unlocks_lead_status ON lead_unlocks(lead_id, status);
CREATE INDEX IF NOT EXISTS idx_vip_city_slots_city_profession ON vip_city_slots(city_slug, profession_id, status);
CREATE INDEX IF NOT EXISTS idx_vip_waitlist_city_profession ON vip_waitlist(city_slug, profession_id, created_at);
CREATE INDEX IF NOT EXISTS idx_work_certificates_code ON work_certificates(verification_code);
CREATE INDEX IF NOT EXISTS idx_work_certificates_order ON work_certificates(order_tracking_id);
CREATE INDEX IF NOT EXISTS idx_verified_reviews_slug ON verified_reviews(partner_slug);
CREATE INDEX IF NOT EXISTS idx_verified_reviews_order ON verified_reviews(order_tracking_id);
CREATE INDEX IF NOT EXISTS idx_appointments_tracking ON appointments(order_tracking_id);
CREATE INDEX IF NOT EXISTS idx_appointments_partner ON appointments(partner_id);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);
CREATE INDEX IF NOT EXISTS idx_appointments_token ON appointments(booking_token_hash);
CREATE INDEX IF NOT EXISTS idx_retention_notices_partner ON retention_notices(partner_id);
CREATE INDEX IF NOT EXISTS idx_partner_weekly_digests_partner ON partner_weekly_digests(partner_id);
CREATE INDEX IF NOT EXISTS idx_strike_reports_status ON strike_reports(status);
CREATE INDEX IF NOT EXISTS idx_strike_reports_order ON strike_reports(order_tracking_id);
CREATE INDEX IF NOT EXISTS idx_banned_identities_hash ON banned_identities(identity_hash);
CREATE INDEX IF NOT EXISTS idx_partners_banned ON partners(banned);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_number TEXT NOT NULL,
  partner_slug TEXT NOT NULL,
  rating INTEGER NOT NULL,
  comment TEXT,
  author_initials TEXT,
  approved INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(request_number, partner_slug)
);

CREATE TABLE IF NOT EXISTS owner_weekly_digests (
  iso_week TEXT PRIMARY KEY,
  sent_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS agent_idempotency (
  idempotency_key TEXT PRIMARY KEY,
  tracking_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  partner_id INTEGER NOT NULL,
  match_id INTEGER,
  price_chf REAL NOT NULL,
  price_kind TEXT NOT NULL DEFAULT 'fixed',
  price_basis TEXT NOT NULL DEFAULT 'once',
  earliest_date TEXT,
  note TEXT,
  notice_terms TEXT,
  status TEXT NOT NULL DEFAULT 'submitted',
  token_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT,
  UNIQUE(request_id, partner_id)
);

CREATE TABLE IF NOT EXISTS deals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference TEXT NOT NULL,
  request_id INTEGER NOT NULL,
  partner_id INTEGER NOT NULL,
  offer_id INTEGER,
  customer_email TEXT,
  partner_email TEXT,
  price_chf REAL,
  price_kind TEXT,
  price_basis TEXT,
  earliest_date TEXT,
  notice_terms TEXT,
  mode TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  settlement TEXT NOT NULL DEFAULT 'direct',
  payment_ref TEXT,
  subscription_deadline TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  customer_fee_minor INTEGER DEFAULT 0,
  partner_fee_minor INTEGER DEFAULT 0,
  fee_currency TEXT DEFAULT 'CHF',
  customer_paid INTEGER DEFAULT 0,
  partner_paid INTEGER DEFAULT 0,
  customer_session_id TEXT,
  partner_session_id TEXT,
  commission_deadline TEXT,
  basis_note TEXT,
  estimated_hours REAL
);

CREATE TABLE IF NOT EXISTS customer_earning_models (
  email TEXT PRIMARY KEY,
  earning_model TEXT NOT NULL DEFAULT 'commission',
  locked_until TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS commission_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deal_id INTEGER NOT NULL,
  side TEXT NOT NULL,
  stripe_session_id TEXT NOT NULL UNIQUE,
  amount_minor INTEGER,
  currency TEXT NOT NULL DEFAULT 'CHF',
  status TEXT NOT NULL DEFAULT 'paid',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_outreach_leads_nudge ON outreach_leads(nudge_sent_at);
CREATE INDEX IF NOT EXISTS idx_requests_recurrence ON requests(recurrence);
CREATE INDEX IF NOT EXISTS idx_reviews_slug ON reviews(partner_slug);
CREATE INDEX IF NOT EXISTS idx_reviews_request ON reviews(request_number);
CREATE INDEX IF NOT EXISTS idx_reviews_approved ON reviews(approved);
CREATE INDEX IF NOT EXISTS idx_agent_idempotency_tracking ON agent_idempotency(tracking_id);
CREATE INDEX IF NOT EXISTS idx_offers_request ON offers(request_id);
CREATE INDEX IF NOT EXISTS idx_offers_partner ON offers(partner_id);
CREATE INDEX IF NOT EXISTS idx_deals_request ON deals(request_id);
CREATE INDEX IF NOT EXISTS idx_deals_partner ON deals(partner_id);
CREATE INDEX IF NOT EXISTS idx_deals_status ON deals(status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_deals_active_request ON deals(request_id) WHERE status IN ('completed', 'awaiting_subscription', 'awaiting_commission');
CREATE INDEX IF NOT EXISTS idx_commission_payments_deal ON commission_payments(deal_id);
CREATE INDEX IF NOT EXISTS idx_requests_matching_mode ON requests(matching_mode);

INSERT OR IGNORE INTO pricing_config (tier, price_chf, currency) VALUES
  ('tier1', 29, 'CHF'),
  ('tier2', 14, 'CHF'),
  ('tier3', 7, 'CHF');

-- Live databases receive additive columns through application ensureSchema():
-- ALTER TABLE requests ADD COLUMN recurrence TEXT DEFAULT 'once'
-- ALTER TABLE referrals ADD COLUMN bonus_months INTEGER NOT NULL DEFAULT 1
-- ALTER TABLE requests ADD COLUMN escalated_at TEXT
-- ALTER TABLE requests ADD COLUMN matching_mode TEXT
-- ALTER TABLE requests ADD COLUMN profession TEXT
-- ALTER TABLE requests ADD COLUMN remote_service INTEGER DEFAULT 0
-- ALTER TABLE requests ADD COLUMN match_round INTEGER DEFAULT 0
-- ALTER TABLE requests ADD COLUMN match_widened_at TEXT
-- ALTER TABLE requests ADD COLUMN still_searching_notified_at TEXT
-- ALTER TABLE requests ADD COLUMN search_closed_at TEXT
-- ALTER TABLE requests ADD COLUMN offers_notified_count INTEGER DEFAULT 0
-- ALTER TABLE requests ADD COLUMN offers_followup_sent_at TEXT
-- ALTER TABLE requests ADD COLUMN customer_token_hash TEXT
-- ALTER TABLE partners ADD COLUMN professions TEXT
-- ALTER TABLE partners ADD COLUMN receive_requests INTEGER DEFAULT 0
-- ALTER TABLE providers ADD COLUMN professions TEXT
-- ALTER TABLE providers ADD COLUMN receive_requests INTEGER DEFAULT 0
-- ALTER TABLE matches ADD COLUMN round INTEGER DEFAULT 1
-- ALTER TABLE matches ADD COLUMN distance_km REAL
-- ALTER TABLE partners ADD COLUMN earning_model TEXT DEFAULT 'subscription'
-- ALTER TABLE partners ADD COLUMN earning_model_until TEXT
-- ALTER TABLE partners ADD COLUMN commission_rate_percent REAL
-- ALTER TABLE providers ADD COLUMN earning_model TEXT DEFAULT 'subscription'
-- ALTER TABLE providers ADD COLUMN earning_model_until TEXT
-- ALTER TABLE providers ADD COLUMN commission_rate_percent REAL
-- ALTER TABLE deals ADD COLUMN customer_fee_minor INTEGER DEFAULT 0
-- ALTER TABLE deals ADD COLUMN partner_fee_minor INTEGER DEFAULT 0
-- ALTER TABLE deals ADD COLUMN fee_currency TEXT DEFAULT 'CHF'
-- ALTER TABLE deals ADD COLUMN customer_paid INTEGER DEFAULT 0
-- ALTER TABLE deals ADD COLUMN partner_paid INTEGER DEFAULT 0
-- ALTER TABLE deals ADD COLUMN customer_session_id TEXT
-- ALTER TABLE deals ADD COLUMN partner_session_id TEXT
-- ALTER TABLE deals ADD COLUMN commission_deadline TEXT
-- ALTER TABLE deals ADD COLUMN basis_note TEXT
-- ALTER TABLE deals ADD COLUMN estimated_hours REAL
-- ALTER TABLE offers ADD COLUMN estimated_hours REAL

-- Tracking IDs start at 10001. sqlite_sequence is created on the first AUTOINCREMENT insert.
-- Application code also assigns tracking_id = max(10000, current max) + 1.
INSERT INTO sqlite_sequence (name, seq)
SELECT 'requests', 10000
WHERE EXISTS (
  SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'
)
AND NOT EXISTS (
  SELECT 1 FROM sqlite_sequence WHERE name = 'requests'
)
AND NOT EXISTS (
  SELECT 1 FROM requests
);
