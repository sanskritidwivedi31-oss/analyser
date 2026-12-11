-- RetailPulse PostgreSQL / Supabase Database Schema
-- Separates authentication users from business customer records and enforces
-- idempotency, foreign keys, auditability, and privacy boundaries.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Application Auth Users (Google OAuth / Identity)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  oauth_provider VARCHAR(32) NOT NULL DEFAULT 'google',
  oauth_subject VARCHAR(255) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  avatar_url TEXT,
  role VARCHAR(32) NOT NULL DEFAULT 'analyst' CHECK (role IN ('owner', 'admin', 'analyst', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Businesses / Workspaces
CREATE TABLE IF NOT EXISTS businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name VARCHAR(255) NOT NULL,
  default_currency CHAR(3) NOT NULL DEFAULT 'INR',
  business_timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Customers (Strictly separated from authentication users)
CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(64) PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(32),
  acquisition_source VARCHAR(64) NOT NULL,
  consent_granted BOOLEAN NOT NULL DEFAULT TRUE,
  consent_recorded_at TIMESTAMPTZ,
  registration_date DATE NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'anonymized')),
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source_type VARCHAR(24) NOT NULL DEFAULT 'Manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_customer_business_email UNIQUE (business_id, email)
);
CREATE INDEX IF NOT EXISTS idx_customers_business_phone ON customers (business_id, phone);
CREATE INDEX IF NOT EXISTS idx_customers_business_reg ON customers (business_id, registration_date);

-- 4. Products
CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(64) PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sku VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(120) NOT NULL,
  description TEXT,
  unit_purchase_cost NUMERIC(12, 2) NOT NULL CHECK (unit_purchase_cost >= 0),
  unit_selling_price NUMERIC(12, 2) NOT NULL CHECK (unit_selling_price > 0),
  current_stock INTEGER NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
  min_stock_threshold INTEGER NOT NULL DEFAULT 0 CHECK (min_stock_threshold >= 0),
  launch_date DATE NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_product_business_sku UNIQUE (business_id, sku)
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products (business_id, category);

-- 5. Integrations (Credentials stored server-side via encrypted vault / env, never exposed to client)
CREATE TABLE IF NOT EXISTS integrations (
  id VARCHAR(64) PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  provider_key VARCHAR(64) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  category VARCHAR(64) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'disconnected' CHECK (status IN ('connected', 'disconnected', 'disabled', 'error')),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  sync_frequency VARCHAR(32) NOT NULL DEFAULT '15m',
  endpoint_reference TEXT,
  last_sync_at TIMESTAMPTZ,
  records_imported INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_integration_provider UNIQUE (business_id, provider_key)
);

-- 6. Sales (Line/order-level sales metrics linked to product and customer)
CREATE TABLE IF NOT EXISTS sales (
  id VARCHAR(64) PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  product_id VARCHAR(64) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  customer_id VARCHAR(64) REFERENCES customers(id) ON DELETE SET NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price > 0),
  discount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  tax NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax >= 0),
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount > 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  recorded_fx_rate NUMERIC(10, 4),
  occurred_at_utc TIMESTAMPTZ NOT NULL,
  original_timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  source_type VARCHAR(24) NOT NULL DEFAULT 'Manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sales_business_date ON sales (business_id, occurred_at_utc);
CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales (business_id, customer_id);

-- 7. Transactions (Payment, settlement & idempotency ledger)
CREATE TABLE IF NOT EXISTS transactions (
  id VARCHAR(64) PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sale_id VARCHAR(64) REFERENCES sales(id) ON DELETE SET NULL,
  integration_id VARCHAR(64) REFERENCES integrations(id) ON DELETE SET NULL,
  external_transaction_id VARCHAR(128),
  idempotency_key VARCHAR(128) NOT NULL,
  payment_method VARCHAR(64) NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  recorded_fx_rate NUMERIC(10, 4),
  return_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (return_amount >= 0),
  status VARCHAR(24) NOT NULL CHECK (status IN ('completed', 'pending', 'failed', 'cancelled', 'refunded', 'partial_return')),
  occurred_at_utc TIMESTAMPTZ NOT NULL,
  original_timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  source_type VARCHAR(24) NOT NULL DEFAULT 'Manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tx_idempotency UNIQUE (business_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_tx_business_status_date ON transactions (business_id, status, occurred_at_utc);

-- 8. Expenses
CREATE TABLE IF NOT EXISTS expenses (
  id VARCHAR(64) PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  category VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  payment_method VARCHAR(64) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'pending', 'void')),
  occurred_at_utc TIMESTAMPTZ NOT NULL,
  original_timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  source_type VARCHAR(24) NOT NULL DEFAULT 'Manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_expenses_business_date ON expenses (business_id, occurred_at_utc);

-- 9. Product Demand (Strictly separated from completed sales)
CREATE TABLE IF NOT EXISTS product_demand (
  id VARCHAR(64) PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  product_id VARCHAR(64) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  customer_id VARCHAR(64) REFERENCES customers(id) ON DELETE SET NULL,
  demand_type VARCHAR(32) NOT NULL DEFAULT 'request' CHECK (demand_type IN ('purchase', 'inquiry', 'request', 'cart_add', 'wishlist', 'unfulfilled_order', 'marketplace')),
  demand_source VARCHAR(48) NOT NULL,
  quantity_requested INTEGER NOT NULL CHECK (quantity_requested > 0),
  quantity_fulfilled INTEGER NOT NULL DEFAULT 0 CHECK (quantity_fulfilled >= 0 AND quantity_fulfilled <= quantity_requested),
  inquiry_count INTEGER NOT NULL DEFAULT 0 CHECK (inquiry_count >= 0),
  demand_status VARCHAR(24) NOT NULL CHECK (demand_status IN ('fulfilled', 'partial', 'unfulfilled', 'pending')),
  occurred_at_utc TIMESTAMPTZ NOT NULL,
  source_type VARCHAR(24) NOT NULL DEFAULT 'Manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_demand_product_date ON product_demand (business_id, product_id, occurred_at_utc);

-- 10. Automation Rules
CREATE TABLE IF NOT EXISTS automation_rules (
  id VARCHAR(64) PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  trigger_event VARCHAR(64) NOT NULL,
  action_summary TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  execution_status VARCHAR(24) NOT NULL DEFAULT 'idle' CHECK (execution_status IN ('idle', 'success', 'failed', 'skipped')),
  last_executed_at TIMESTAMPTZ,
  success_count INTEGER NOT NULL DEFAULT 0,
  failure_count INTEGER NOT NULL DEFAULT 0,
  last_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Automation Execution Logs
CREATE TABLE IF NOT EXISTS automation_execution_logs (
  id VARCHAR(64) PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  rule_id VARCHAR(64) REFERENCES automation_rules(id) ON DELETE SET NULL,
  integration_id VARCHAR(64) REFERENCES integrations(id) ON DELETE SET NULL,
  event_id VARCHAR(128) NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('processed', 'failed', 'pending', 'duplicate_skipped')),
  error_message TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  payload_summary JSONB,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_rule_event_once UNIQUE (business_id, rule_id, event_id)
);
CREATE INDEX IF NOT EXISTS idx_logs_business_status ON automation_execution_logs (business_id, status, executed_at DESC);

-- 12. Synchronization History
CREATE TABLE IF NOT EXISTS synchronization_history (
  id VARCHAR(64) PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  integration_id VARCHAR(64) REFERENCES integrations(id) ON DELETE SET NULL,
  sync_mode VARCHAR(24) NOT NULL CHECK (sync_mode IN ('manual', 'scheduled', 'webhook', 'retry', 'import')),
  records_received INTEGER NOT NULL DEFAULT 0,
  records_processed INTEGER NOT NULL DEFAULT 0,
  records_failed INTEGER NOT NULL DEFAULT 0,
  duplicates_skipped INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(24) NOT NULL CHECK (status IN ('success', 'partial', 'failed')),
  error_summary TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);
