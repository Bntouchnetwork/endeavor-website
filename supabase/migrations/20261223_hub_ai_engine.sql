-- HUB AI: o motor de IA passa a morar no projeto da Endeavor (esquema privado hub, papel hub_app; nada exposto pela API de dados).
-- Igual às migrações do repositório HUB-AI, sem as tabelas legadas e sem o gatilho em auth.users (na Endeavor todo cliente novo é um usuário).
-- Roda dentro de uma transação (SET LOCAL).
CREATE SCHEMA IF NOT EXISTS hub;
SET LOCAL search_path TO hub;
 CREATE TABLE approval_requests ( id VARCHAR(32) NOT NULL, kind VARCHAR(32) NOT NULL, company_id VARCHAR(32), reference_id VARCHAR(64) NOT NULL, summary TEXT NOT NULL, payload JSONB NOT NULL, status VARCHAR(20) NOT NULL, decided_by VARCHAR(64) NOT NULL, decided_at TIMESTAMPTZ, decision_note TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id) );
 CREATE INDEX ix_approval_requests_company_id ON approval_requests (company_id);
 CREATE TABLE audit_logs ( id SERIAL NOT NULL, at TIMESTAMPTZ NOT NULL, actor_type VARCHAR(20) NOT NULL, actor_id VARCHAR(64) NOT NULL, action VARCHAR(80) NOT NULL, entity_type VARCHAR(40) NOT NULL, entity_id VARCHAR(64) NOT NULL, company_id VARCHAR(32), ip VARCHAR(64) NOT NULL, details JSONB NOT NULL, PRIMARY KEY (id) );
 CREATE INDEX ix_audit_logs_action ON audit_logs (action);
 CREATE INDEX ix_audit_logs_company_id ON audit_logs (company_id);
 CREATE INDEX ix_audit_logs_at ON audit_logs (at);
 CREATE TABLE companies ( id VARCHAR(32) NOT NULL, name VARCHAR(200) NOT NULL, dba VARCHAR(200) NOT NULL, website VARCHAR(255) NOT NULL, email VARCHAR(255) NOT NULL, business_category VARCHAR(80) NOT NULL, status VARCHAR(20) NOT NULL, suspended_reason VARCHAR(255) NOT NULL, billing_mode VARCHAR(32) NOT NULL, billing_contact VARCHAR(200) NOT NULL, billing_email VARCHAR(255) NOT NULL, billing_address TEXT NOT NULL, payment_method VARCHAR(60) NOT NULL, pricing_plan_key VARCHAR(32), stripe_customer_id VARCHAR(80) NOT NULL, is_group_company BOOLEAN NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id) );
 CREATE TABLE cost_alerts ( id SERIAL NOT NULL, company_id VARCHAR(32) NOT NULL, platform_id VARCHAR(32), level VARCHAR(16) NOT NULL, message TEXT NOT NULL, at TIMESTAMPTZ NOT NULL, acknowledged BOOLEAN NOT NULL, PRIMARY KEY (id) );
 CREATE INDEX ix_cost_alerts_company_id ON cost_alerts (company_id);
 CREATE TABLE execution_requests ( id VARCHAR(40) NOT NULL, idempotency_key VARCHAR(120), company_id VARCHAR(32) NOT NULL, platform_id VARCHAR(32) NOT NULL, api_key_id VARCHAR(32) NOT NULL, external_user_id VARCHAR(120) NOT NULL, orchestrator_id VARCHAR(32) NOT NULL, agent_id VARCHAR(32) NOT NULL, provider_id VARCHAR(32) NOT NULL, model_name VARCHAR(120) NOT NULL, status VARCHAR(24) NOT NULL, input_payload JSONB NOT NULL, output_text TEXT NOT NULL, error TEXT NOT NULL, latency_ms INTEGER NOT NULL, created_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id), UNIQUE (api_key_id, idempotency_key) );
 CREATE INDEX ix_execution_requests_created_at ON execution_requests (created_at);
 CREATE INDEX ix_execution_requests_company_id ON execution_requests (company_id);
 CREATE INDEX ix_execution_requests_api_key_id ON execution_requests (api_key_id);
 CREATE INDEX ix_execution_requests_platform_id ON execution_requests (platform_id);
 CREATE TABLE memory_messages ( id SERIAL NOT NULL, company_id VARCHAR(32) NOT NULL, platform_id VARCHAR(32) NOT NULL, session_id VARCHAR(120) NOT NULL, role VARCHAR(20) NOT NULL, content TEXT NOT NULL, at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id) );
 CREATE INDEX ix_memory_messages_platform_id ON memory_messages (platform_id);
 CREATE INDEX ix_memory_messages_company_id ON memory_messages (company_id);
 CREATE INDEX ix_memory_messages_session_id ON memory_messages (session_id);
 CREATE TABLE pricing_plans ( id VARCHAR(32) NOT NULL, plan_key VARCHAR(32) NOT NULL, version INTEGER NOT NULL, is_current BOOLEAN NOT NULL, name VARCHAR(120) NOT NULL, plan_type VARCHAR(32) NOT NULL, markup_pct NUMERIC(18, 6) NOT NULL, monthly_fee NUMERIC(18, 6) NOT NULL, included_usage NUMERIC(18, 6) NOT NULL, tax_pct NUMERIC(18, 6) NOT NULL, rules JSONB NOT NULL, description TEXT NOT NULL, effective_from TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id) );
 CREATE INDEX ix_pricing_plans_plan_key ON pricing_plans (plan_key);
 CREATE TABLE providers ( id VARCHAR(32) NOT NULL, name VARCHAR(120) NOT NULL, provider_type VARCHAR(32) NOT NULL, endpoint VARCHAR(255) NOT NULL, api_key_enc TEXT, api_key_last4 VARCHAR(8) NOT NULL, default_model VARCHAR(120) NOT NULL, status VARCHAR(32) NOT NULL, last_test_at TIMESTAMPTZ, last_test_message TEXT NOT NULL, consecutive_failures INTEGER NOT NULL, extra JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id) );
 CREATE TABLE settings ( key VARCHAR(80) NOT NULL, value JSONB NOT NULL, PRIMARY KEY (key) );
 CREATE TABLE usage_records ( id VARCHAR(32) NOT NULL, request_id VARCHAR(40) NOT NULL, call_seq INTEGER NOT NULL, company_id VARCHAR(32) NOT NULL, platform_id VARCHAR(32) NOT NULL, api_key_id VARCHAR(32) NOT NULL, agent_id VARCHAR(32) NOT NULL, orchestrator_id VARCHAR(32) NOT NULL, provider_id VARCHAR(32) NOT NULL, provider_type VARCHAR(32) NOT NULL, model_name VARCHAR(120) NOT NULL, occurred_at TIMESTAMPTZ NOT NULL, input_tokens INTEGER NOT NULL, output_tokens INTEGER NOT NULL, cached_tokens INTEGER NOT NULL, images INTEGER NOT NULL, audio_minutes NUMERIC(18, 6) NOT NULL, embedding_tokens INTEGER NOT NULL, tool_calls INTEGER NOT NULL, price_id VARCHAR(32), unit_prices JSONB NOT NULL, provider_cost NUMERIC(18, 6) NOT NULL, billable_amount NUMERIC(18, 6) NOT NULL, pricing_plan_id VARCHAR(32), usage_source VARCHAR(24) NOT NULL, cost_status VARCHAR(16) NOT NULL, execution_status VARCHAR(24) NOT NULL, environment VARCHAR(16) NOT NULL, invoice_id VARCHAR(32), PRIMARY KEY (id), CONSTRAINT uq_usage_request_seq UNIQUE (request_id, call_seq) );
 CREATE INDEX ix_usage_records_model_name ON usage_records (model_name);
 CREATE INDEX ix_usage_records_platform_id ON usage_records (platform_id);
 CREATE INDEX ix_usage_records_request_id ON usage_records (request_id);
 CREATE INDEX ix_usage_records_invoice_id ON usage_records (invoice_id);
 CREATE INDEX ix_usage_records_provider_id ON usage_records (provider_id);
 CREATE INDEX ix_usage_records_company_id ON usage_records (company_id);
 CREATE INDEX ix_usage_records_occurred_at ON usage_records (occurred_at);
 CREATE INDEX ix_usage_company_time ON usage_records (company_id, occurred_at);
 CREATE INDEX ix_usage_records_agent_id ON usage_records (agent_id);
 CREATE TABLE ai_models ( id VARCHAR(32) NOT NULL, provider_id VARCHAR(32) NOT NULL, model_name VARCHAR(120) NOT NULL, display_name VARCHAR(160) NOT NULL, capabilities JSONB NOT NULL, capability_score INTEGER NOT NULL, speed_score INTEGER NOT NULL, context_window INTEGER NOT NULL, is_active BOOLEAN NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id), UNIQUE (provider_id, model_name), FOREIGN KEY(provider_id) REFERENCES providers (id) ON DELETE CASCADE );
 CREATE INDEX ix_ai_models_provider_id ON ai_models (provider_id);
 CREATE TABLE invoices ( id VARCHAR(32) NOT NULL, number VARCHAR(40) NOT NULL, company_id VARCHAR(32) NOT NULL, kind VARCHAR(20) NOT NULL, period_start DATE NOT NULL, period_end DATE NOT NULL, status VARCHAR(20) NOT NULL, currency VARCHAR(3) NOT NULL, pricing_plan_id VARCHAR(32), provider_cost NUMERIC(18, 6) NOT NULL, usage_amount NUMERIC(18, 6) NOT NULL, subscription_amount NUMERIC(18, 6) NOT NULL, fees_amount NUMERIC(18, 6) NOT NULL, adjustments_amount NUMERIC(18, 6) NOT NULL, subtotal NUMERIC(18, 6) NOT NULL, tax_amount NUMERIC(18, 6) NOT NULL, total NUMERIC(18, 6) NOT NULL, amount_paid NUMERIC(18, 6) NOT NULL, due_date DATE, approved_by VARCHAR(64) NOT NULL, approved_at TIMESTAMPTZ, sent_at TIMESTAMPTZ, stripe_invoice_id VARCHAR(80) NOT NULL, quickbooks_id VARCHAR(80) NOT NULL, notes TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id), UNIQUE (number), FOREIGN KEY(company_id) REFERENCES companies (id) );
 CREATE INDEX ix_invoices_company_id ON invoices (company_id);
 CREATE TABLE platforms ( id VARCHAR(32) NOT NULL, company_id VARCHAR(32) NOT NULL, name VARCHAR(200) NOT NULL, slug VARCHAR(80) NOT NULL, description TEXT NOT NULL, domain VARCHAR(80) NOT NULL, base_url VARCHAR(255) NOT NULL, webhook_url VARCHAR(255) NOT NULL, connection_status VARCHAR(32) NOT NULL, status VARCHAR(20) NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id), FOREIGN KEY(company_id) REFERENCES companies (id), UNIQUE (slug) );
 CREATE INDEX ix_platforms_company_id ON platforms (company_id);
 CREATE TABLE reconciliations ( id VARCHAR(32) NOT NULL, provider_id VARCHAR(32) NOT NULL, period VARCHAR(7) NOT NULL, hub_requests INTEGER NOT NULL, hub_calculated_cost NUMERIC(18, 6) NOT NULL, provider_billed_amount NUMERIC(18, 6) NOT NULL, discounts NUMERIC(18, 6) NOT NULL, rounding NUMERIC(18, 6) NOT NULL, extra_fees NUMERIC(18, 6) NOT NULL, other_adjustments NUMERIC(18, 6) NOT NULL, difference NUMERIC(18, 6) NOT NULL, status VARCHAR(20) NOT NULL, finalized_by VARCHAR(64) NOT NULL, notes TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id), UNIQUE (provider_id, period), FOREIGN KEY(provider_id) REFERENCES providers (id) );
 CREATE INDEX ix_reconciliations_provider_id ON reconciliations (provider_id);
   CREATE TABLE api_keys ( id VARCHAR(32) NOT NULL, company_id VARCHAR(32) NOT NULL, platform_id VARCHAR(32) NOT NULL, name VARCHAR(120) NOT NULL, prefix VARCHAR(24) NOT NULL, key_hash VARCHAR(128) NOT NULL, scopes JSONB NOT NULL, allowed_agent_ids JSONB NOT NULL, rate_limit_per_minute INTEGER NOT NULL, monthly_spend_limit NUMERIC(18, 6), daily_request_limit INTEGER, status VARCHAR(20) NOT NULL, expires_at TIMESTAMPTZ, last_used_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ, rotated_to_id VARCHAR(32), created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id), FOREIGN KEY(company_id) REFERENCES companies (id), FOREIGN KEY(platform_id) REFERENCES platforms (id), UNIQUE (key_hash) );
 CREATE INDEX ix_api_keys_platform_id ON api_keys (platform_id);
 CREATE INDEX ix_api_keys_prefix ON api_keys (prefix);
 CREATE INDEX ix_api_keys_company_id ON api_keys (company_id);
 CREATE TABLE budgets ( id VARCHAR(32) NOT NULL, company_id VARCHAR(32) NOT NULL, platform_id VARCHAR(32), monthly_budget NUMERIC(18, 6), daily_limit NUMERIC(18, 6), hard_limit NUMERIC(18, 6), alert_thresholds JSONB NOT NULL, auto_suspend BOOLEAN NOT NULL, measure VARCHAR(20) NOT NULL, alerts_sent JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id), UNIQUE (company_id, platform_id), FOREIGN KEY(company_id) REFERENCES companies (id), FOREIGN KEY(platform_id) REFERENCES platforms (id) );
 CREATE INDEX ix_budgets_company_id ON budgets (company_id);
 CREATE TABLE invoice_lines ( id SERIAL NOT NULL, invoice_id VARCHAR(32) NOT NULL, line_type VARCHAR(20) NOT NULL, platform_id VARCHAR(32) NOT NULL, platform_name VARCHAR(200) NOT NULL, provider_type VARCHAR(32) NOT NULL, model_name VARCHAR(120) NOT NULL, description VARCHAR(300) NOT NULL, requests INTEGER NOT NULL, input_tokens INTEGER NOT NULL, output_tokens INTEGER NOT NULL, provider_cost NUMERIC(18, 6) NOT NULL, amount NUMERIC(18, 6) NOT NULL, PRIMARY KEY (id), FOREIGN KEY(invoice_id) REFERENCES invoices (id) ON DELETE CASCADE );
 CREATE INDEX ix_invoice_lines_invoice_id ON invoice_lines (invoice_id);
 CREATE TABLE model_prices ( id VARCHAR(32) NOT NULL, model_id VARCHAR(32) NOT NULL, input_per_mtok NUMERIC(18, 6) NOT NULL, output_per_mtok NUMERIC(18, 6) NOT NULL, cached_input_per_mtok NUMERIC(18, 6) NOT NULL, per_image NUMERIC(18, 6) NOT NULL, per_audio_minute NUMERIC(18, 6) NOT NULL, per_tool_call NUMERIC(18, 6) NOT NULL, effective_from TIMESTAMPTZ NOT NULL, effective_to TIMESTAMPTZ, source VARCHAR(255) NOT NULL, created_by VARCHAR(64) NOT NULL, PRIMARY KEY (id), FOREIGN KEY(model_id) REFERENCES ai_models (id) ON DELETE CASCADE );
 CREATE INDEX ix_model_prices_model_id ON model_prices (model_id);
 CREATE TABLE orchestrators ( id VARCHAR(32) NOT NULL, kind VARCHAR(20) NOT NULL, platform_id VARCHAR(32), company_id VARCHAR(32), name VARCHAR(160) NOT NULL, description TEXT NOT NULL, routing_strategy VARCHAR(20) NOT NULL, default_agent_id VARCHAR(32), rules JSONB NOT NULL, status VARCHAR(20) NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id), FOREIGN KEY(platform_id) REFERENCES platforms (id), FOREIGN KEY(company_id) REFERENCES companies (id) );
 CREATE INDEX ix_orchestrators_company_id ON orchestrators (company_id);
 CREATE INDEX ix_orchestrators_platform_id ON orchestrators (platform_id);
  CREATE TABLE payments ( id VARCHAR(32) NOT NULL, invoice_id VARCHAR(32), company_id VARCHAR(32) NOT NULL, amount NUMERIC(18, 6) NOT NULL, currency VARCHAR(3) NOT NULL, method VARCHAR(32) NOT NULL, source VARCHAR(20) NOT NULL, external_id VARCHAR(120), status VARCHAR(20) NOT NULL, paid_at TIMESTAMPTZ NOT NULL, recorded_by VARCHAR(64) NOT NULL, notes TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id), FOREIGN KEY(invoice_id) REFERENCES invoices (id), FOREIGN KEY(company_id) REFERENCES companies (id), UNIQUE (external_id) );
 CREATE INDEX ix_payments_invoice_id ON payments (invoice_id);
 CREATE INDEX ix_payments_company_id ON payments (company_id);
 CREATE TABLE tools ( id VARCHAR(32) NOT NULL, name VARCHAR(160) NOT NULL, slug VARCHAR(80) NOT NULL, description TEXT NOT NULL, tool_type VARCHAR(32) NOT NULL, platform_id VARCHAR(32), endpoint VARCHAR(255) NOT NULL, auth_header_enc TEXT, input_schema JSONB NOT NULL, status VARCHAR(32) NOT NULL, unit_cost NUMERIC(18, 6) NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id), UNIQUE (slug), FOREIGN KEY(platform_id) REFERENCES platforms (id) );
    CREATE TABLE agents ( id VARCHAR(32) NOT NULL, orchestrator_id VARCHAR(32) NOT NULL, platform_id VARCHAR(32) NOT NULL, company_id VARCHAR(32) NOT NULL, slug VARCHAR(80) NOT NULL, name VARCHAR(160) NOT NULL, description TEXT NOT NULL, system_prompt TEXT NOT NULL, intents JSONB NOT NULL, model_ids JSONB NOT NULL, routing_strategy VARCHAR(20), tool_ids JSONB NOT NULL, temperature NUMERIC(4, 2) NOT NULL, max_output_tokens INTEGER NOT NULL, requires_human_review BOOLEAN NOT NULL, guardrails JSONB NOT NULL, use_knowledge BOOLEAN NOT NULL, status VARCHAR(20) NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id), UNIQUE (platform_id, slug), FOREIGN KEY(orchestrator_id) REFERENCES orchestrators (id), FOREIGN KEY(platform_id) REFERENCES platforms (id), FOREIGN KEY(company_id) REFERENCES companies (id) );
 CREATE INDEX ix_agents_company_id ON agents (company_id);
 CREATE INDEX ix_agents_orchestrator_id ON agents (orchestrator_id);
 CREATE INDEX ix_agents_platform_id ON agents (platform_id);
 CREATE TABLE knowledge_docs ( id VARCHAR(32) NOT NULL, company_id VARCHAR(32) NOT NULL, platform_id VARCHAR(32), agent_id VARCHAR(32), title VARCHAR(200) NOT NULL, content TEXT NOT NULL, tags JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (id), FOREIGN KEY(company_id) REFERENCES companies (id), FOREIGN KEY(platform_id) REFERENCES platforms (id), FOREIGN KEY(agent_id) REFERENCES agents (id) );
 CREATE INDEX ix_knowledge_docs_platform_id ON knowledge_docs (platform_id);
 CREATE INDEX ix_knowledge_docs_company_id ON knowledge_docs (company_id);
REVOKE ALL ON SCHEMA hub FROM PUBLIC;
REVOKE ALL ON SCHEMA hub FROM anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA hub FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA hub FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA hub FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA hub REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA hub REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA hub REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hub_app') THEN
    CREATE ROLE hub_app NOLOGIN NOINHERIT;
  END IF;
END $$;
ALTER ROLE hub_app SET search_path = hub;
ALTER ROLE hub_app SET statement_timeout = '30s';
ALTER ROLE hub_app SET idle_in_transaction_session_timeout = '60s';
GRANT USAGE ON SCHEMA hub TO hub_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA hub TO hub_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA hub TO hub_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA hub GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO hub_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA hub GRANT USAGE, SELECT ON SEQUENCES TO hub_app;
REVOKE UPDATE, DELETE ON hub.audit_logs FROM hub_app;
REVOKE DELETE ON hub.usage_records FROM hub_app;
REVOKE DELETE ON hub.invoices FROM hub_app;
REVOKE DELETE ON hub.payments FROM hub_app;
REVOKE DELETE ON hub.model_prices FROM hub_app;
REVOKE DELETE ON hub.pricing_plans FROM hub_app;
CREATE OR REPLACE FUNCTION hub.block_audit_mutation() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END $$;
REVOKE ALL ON FUNCTION hub.block_audit_mutation() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON hub.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable BEFORE UPDATE OR DELETE ON hub.audit_logs FOR EACH ROW EXECUTE FUNCTION hub.block_audit_mutation();
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'hub' LOOP
    EXECUTE format('ALTER TABLE hub.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    EXECUTE format('DROP POLICY IF EXISTS hub_app_access ON hub.%I', t.tablename);
    EXECUTE format('CREATE POLICY hub_app_access ON hub.%I AS PERMISSIVE FOR ALL TO hub_app USING (true) WITH CHECK (true)', t.tablename);
  END LOOP;
END $$;
 CREATE INDEX IF NOT EXISTS ix_budgets_platform_id ON hub.budgets (platform_id);
CREATE INDEX IF NOT EXISTS ix_knowledge_docs_agent_id ON hub.knowledge_docs (agent_id);
CREATE INDEX IF NOT EXISTS ix_tools_platform_id ON hub.tools (platform_id);
 create table hub.profiles ( id uuid primary key references auth.users (id) on delete cascade, email text not null unique, name text not null default '', role text not null default 'pending' check (role in ('pending','super_admin','admin','finance','operator','viewer','company_admin')), company_id varchar(32) references hub.companies (id), is_active boolean not null default true, last_login_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check (role <> 'company_admin' or company_id is not null) );
create index ix_profiles_company_id on hub.profiles (company_id);
alter table hub.profiles enable row level security;
create policy hub_app_all on hub.profiles for all to hub_app using (true) with check (true);
grant select, insert, update on hub.profiles to hub_app;
 grant hub_app to postgres;
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'hub_key_pepper') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'hub_key_pepper', 'Endeavor Hub AI API key pepper');
  end if;
end $$;
 comment on column hub.providers.api_key_enc is 'Supabase Vault secret id (uuid) holding the provider API key';
comment on column hub.tools.auth_header_enc is 'Supabase Vault secret id (uuid) holding the tool auth header';
