-- Financiamento Empresarial (Business Loan): a Endeavor atua como broker. Monta o pedido do cliente, envia aos lenders parceiros e mostra as ofertas.
-- Fase 1: só empresas da Flórida. O portal NÃO pede nem guarda SSN (decisão de 17/12/2026).

create table if not exists public.loan_settings (
  id int primary key default 1 check (id = 1),
  show_on_site boolean not null default false,          -- seção Business Loan na página principal do site
  states_open text[] not null default '{FL}',           -- estados atendidos
  req_time_in_business text, req_monthly_revenue text, req_credit text, req_other text,   -- requisitos: texto que o admin edita (vazio = não aparece)
  amount_min_cents bigint, amount_max_cents bigint,
  updated_at timestamptz not null default now()
);
insert into public.loan_settings (id) values (1) on conflict do nothing;

create table if not exists public.lenders (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  product_types text[] not null default '{}' check (product_types <@ array['loc','term','mca']),
  submit_method text check (submit_method in ('api','portal','email')),     -- vazio = a definir
  submit_target text check (char_length(submit_target) <= 300),             -- endereço do portal ou e-mail de envio (nunca senha ou chave)
  states text[] not null default '{FL}',
  active boolean not null default true,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists lenders_name_uq on public.lenders (lower(name));
insert into public.lenders (name, product_types) values ('PIRS Capital', '{}'), ('Idea Financial', '{}'), ('Bitty Advance', '{mca}') on conflict do nothing;

create table if not exists public.loan_applications (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  amount_cents bigint check (amount_cents is null or amount_cents between 100000 and 1000000000),   -- valor desejado
  product text check (product in ('loc','term','mca','unsure')),
  purpose text check (purpose in ('working_capital','equipment','inventory','expansion','payroll','refinance','marketing','other')),
  term_months int check (term_months is null or term_months between 1 and 120),
  state text,                                              -- estado da empresa quando o pedido foi criado
  status text not null default 'draft' check (status in ('draft','submitted','in_review','sent','offers','accepted','funded','declined','withdrawn')),
  company_snapshot jsonb not null default '{}',            -- dados da empresa confirmados pelo cliente (sem EIN)
  owner jsonb not null default '{}',                       -- nome, cargo, participação, e-mail e telefone (sem SSN)
  language text not null default 'en' check (language in ('en','pt','es')),
  consent_at timestamptz, admin_notes text check (char_length(admin_notes) <= 4000),
  submitted_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint loan_app_no_ssn check (not (owner ?| array['ssn','itin','social','tax_id','dob','passport']) and not (company_snapshot ?| array['ein','ssn','bank_account','routing']))
);
create index if not exists loan_app_client_ix on public.loan_applications (client_id, created_at desc);
create index if not exists loan_app_status_ix on public.loan_applications (status, created_at desc);

create table if not exists public.loan_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.loan_applications(id) on delete cascade,
  kind text not null default 'bank_statement' check (kind in ('bank_statement','other')),
  period text check (period ~ '^\d{4}-\d{2}$'),            -- mês do extrato
  path text not null unique, file_name text not null check (char_length(file_name) <= 200), size_bytes bigint,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reject_reason text check (char_length(reject_reason) <= 500),
  uploaded_by uuid default auth.uid(), created_at timestamptz not null default now(), reviewed_at timestamptz
);
create index if not exists loan_doc_app_ix on public.loan_documents (application_id);

create table if not exists public.lender_submissions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.loan_applications(id) on delete cascade,
  lender_id uuid not null references public.lenders(id),
  status text not null default 'queued' check (status in ('queued','sent','in_review','offer','declined','funded','withdrawn')),
  external_id text check (char_length(external_id) <= 120),
  response jsonb not null default '{}',
  sent_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (application_id, lender_id)
);

create table if not exists public.loan_offers (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.lender_submissions(id) on delete cascade,
  product text check (product in ('loc','term','mca')),
  amount_cents bigint not null check (amount_cents > 0),
  total_cost_cents bigint check (total_cost_cents is null or total_cost_cents >= 0),     -- custo total do financiamento (quanto paga além do valor recebido)
  factor_rate numeric(6,4) check (factor_rate is null or factor_rate between 1 and 3),
  rate_pct numeric(6,3) check (rate_pct is null or rate_pct between 0 and 400),
  term_months int check (term_months is null or term_months between 1 and 120),
  payment_frequency text check (payment_frequency in ('daily','weekly','biweekly','monthly')),
  payment_cents bigint check (payment_cents is null or payment_cents >= 0),
  visible boolean not null default false,                 -- o cliente só vê a oferta depois que o admin libera
  status text not null default 'offered' check (status in ('offered','chosen','declined','expired','funded')),
  expires_on date, notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists loan_offer_sub_ix on public.loan_offers (submission_id);

create table if not exists public.loan_waitlist (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  user_id uuid default auth.uid(),
  name text, email text, phone text check (char_length(phone) <= 30), state text, language text,
  created_at timestamptz not null default now(),
  unique (client_id, company_id)
);

do $$ declare t text; begin
  foreach t in array array['loan_settings','lenders','loan_applications','lender_submissions','loan_offers'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- RLS em todas as tabelas. O cliente só lê o que é dele; toda escrita do cliente passa pelas funções abaixo.
alter table public.loan_settings enable row level security;
alter table public.lenders enable row level security;
alter table public.loan_applications enable row level security;
alter table public.loan_documents enable row level security;
alter table public.lender_submissions enable row level security;
alter table public.loan_offers enable row level security;
alter table public.loan_waitlist enable row level security;

do $$ declare t text; begin
  foreach t in array array['loan_settings','lenders','loan_applications','loan_documents','lender_submissions','loan_offers','loan_waitlist'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_admin', t);
  end loop;
end $$;
drop policy if exists loan_settings_read on public.loan_settings;
create policy loan_settings_read on public.loan_settings for select to authenticated using (true);
drop policy if exists loan_app_owner_read on public.loan_applications;
create policy loan_app_owner_read on public.loan_applications for select to authenticated using (public.my_client_role(client_id) = 'owner');
drop policy if exists loan_doc_owner_read on public.loan_documents;
create policy loan_doc_owner_read on public.loan_documents for select to authenticated
  using (exists (select 1 from public.loan_applications a where a.id = application_id and public.my_client_role(a.client_id) = 'owner'));
drop policy if exists loan_wait_owner_read on public.loan_waitlist;
create policy loan_wait_owner_read on public.loan_waitlist for select to authenticated using (public.my_client_role(client_id) = 'owner');
-- lenders, lender_submissions e loan_offers: só o admin lê direto. O cliente vê as ofertas liberadas pela função loan_my_offers.

revoke all on public.loan_settings, public.lenders, public.loan_applications, public.loan_documents, public.lender_submissions, public.loan_offers, public.loan_waitlist from anon;
grant select, insert, update, delete on public.loan_settings, public.lenders, public.loan_applications, public.loan_documents, public.lender_submissions, public.loan_offers, public.loan_waitlist to authenticated;

-- Bucket privado dos extratos: <client_id>/<application_id>/<arquivo>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('loan-docs', 'loan-docs', false, 15728640, array['application/pdf','image/png','image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.loan_can_upload(p_name text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.loan_applications a
    where a.id = public.try_uuid((storage.foldername(p_name))[2]) and a.client_id = public.try_uuid((storage.foldername(p_name))[1])
      and a.status = 'draft' and public.my_client_role(a.client_id) = 'owner');
$$;
create or replace function public.loan_can_read(p_name text) returns boolean language sql stable security definer set search_path = public as $$
  select public.my_client_role(public.try_uuid((storage.foldername(p_name))[1])) = 'owner';
$$;
drop policy if exists loan_docs_admin on storage.objects;
create policy loan_docs_admin on storage.objects for all to authenticated using (bucket_id = 'loan-docs' and public.is_admin()) with check (bucket_id = 'loan-docs' and public.is_admin());
drop policy if exists loan_docs_owner_insert on storage.objects;
create policy loan_docs_owner_insert on storage.objects for insert to authenticated with check (bucket_id = 'loan-docs' and public.loan_can_upload(name));
drop policy if exists loan_docs_owner_read on storage.objects;
create policy loan_docs_owner_read on storage.objects for select to authenticated using (bucket_id = 'loan-docs' and public.loan_can_read(name));
drop policy if exists loan_docs_owner_delete on storage.objects;
create policy loan_docs_owner_delete on storage.objects for delete to authenticated using (bucket_id = 'loan-docs' and public.loan_can_upload(name));

-- Estado atendido?
create or replace function public.loan_state_open(p_state text) returns boolean language sql stable security definer set search_path = public as $$
  select upper(btrim(coalesce(p_state, ''))) = any (select upper(x) from public.loan_settings s, unnest(s.states_open) x where s.id = 1)
      or (lower(btrim(coalesce(p_state, ''))) = 'florida' and exists (select 1 from public.loan_settings s where s.id = 1 and 'FL' = any (s.states_open)));
$$;

-- Salva o rascunho (cria ou atualiza). Só o dono da conta; só empresa de estado atendido; nunca aceita SSN.
create or replace function public.loan_save(p_id uuid, p_company uuid, p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare co record; v_id uuid; v_owner jsonb; v_snap jsonb;
begin
  select c.* into co from public.companies c where c.id = p_company;
  if co.id is null or coalesce(public.my_client_role(co.client_id), '') <> 'owner' then raise exception 'not_allowed'; end if;
  if not public.loan_state_open(co.state) then raise exception 'state_not_served'; end if;
  v_owner := coalesce(p->'owner', '{}'::jsonb);
  v_owner := jsonb_build_object('name', left(v_owner->>'name', 120), 'title', left(v_owner->>'title', 80), 'ownership_pct', left(v_owner->>'ownership_pct', 6),
                                'email', left(v_owner->>'email', 160), 'phone', left(v_owner->>'phone', 30));
  v_snap := jsonb_build_object('legal_name', co.legal_name, 'entity_type', co.entity_type, 'state', co.state, 'formation_date', co.formation_date, 'address', co.address,
                               'confirmed', coalesce((p->>'company_confirmed')::boolean, false));
  if p_id is null then
    insert into public.loan_applications (client_id, company_id, user_id, state, amount_cents, product, purpose, term_months, owner, company_snapshot, language)
    values (co.client_id, co.id, auth.uid(), upper(btrim(co.state)), nullif(p->>'amount_cents', '')::bigint, nullif(p->>'product', ''), nullif(p->>'purpose', ''), nullif(p->>'term_months', '')::int, v_owner, v_snap, coalesce(nullif(p->>'language', ''), 'en'))
    returning id into v_id;
  else
    update public.loan_applications a set company_id = co.id, state = upper(btrim(co.state)), amount_cents = nullif(p->>'amount_cents', '')::bigint, product = nullif(p->>'product', ''), purpose = nullif(p->>'purpose', ''),
      term_months = nullif(p->>'term_months', '')::int, owner = v_owner, company_snapshot = v_snap, language = coalesce(nullif(p->>'language', ''), a.language)
    where a.id = p_id and a.client_id = co.client_id and a.status = 'draft' returning a.id into v_id;
    if v_id is null then raise exception 'not_draft'; end if;
  end if;
  return v_id;
end $$;

-- Registra um extrato já enviado ao bucket.
create or replace function public.loan_doc_add(p_app uuid, p_period text, p_path text, p_name text, p_size bigint) returns uuid language plpgsql security definer set search_path = public as $$
declare a record; v_id uuid;
begin
  select * into a from public.loan_applications where id = p_app;
  if a.id is null or coalesce(public.my_client_role(a.client_id), '') <> 'owner' then raise exception 'not_allowed'; end if;
  if a.status <> 'draft' then raise exception 'not_draft'; end if;
  if p_path not like a.client_id::text || '/' || a.id::text || '/%' then raise exception 'bad_path'; end if;
  if (select count(*) from public.loan_documents where application_id = p_app) >= 12 then raise exception 'too_many_files'; end if;
  insert into public.loan_documents (application_id, kind, period, path, file_name, size_bytes) values (p_app, 'bank_statement', p_period, p_path, left(p_name, 200), p_size) returning id into v_id;
  return v_id;
end $$;
create or replace function public.loan_doc_remove(p_doc uuid) returns text language plpgsql security definer set search_path = public as $$
declare d record;
begin
  select d2.id, d2.path, a.client_id, a.status into d from public.loan_documents d2 join public.loan_applications a on a.id = d2.application_id where d2.id = p_doc;
  if d.id is null or coalesce(public.my_client_role(d.client_id), '') <> 'owner' then raise exception 'not_allowed'; end if;
  if d.status <> 'draft' then raise exception 'not_draft'; end if;
  delete from public.loan_documents where id = p_doc;
  return d.path;
end $$;

-- Envia o pedido: confere estado, campos, os 4 meses de extrato e o consentimento.
create or replace function public.loan_submit(p_app uuid, p_consent boolean) returns text language plpgsql security definer set search_path = public as $$
declare a record; v_name text;
begin
  select * into a from public.loan_applications where id = p_app for update;
  if a.id is null or coalesce(public.my_client_role(a.client_id), '') <> 'owner' then raise exception 'not_allowed'; end if;
  if a.status <> 'draft' then raise exception 'not_draft'; end if;
  if not public.loan_state_open(a.state) then raise exception 'state_not_served'; end if;
  if a.amount_cents is null or a.purpose is null then raise exception 'missing_request'; end if;
  if not coalesce((a.company_snapshot->>'confirmed')::boolean, false) then raise exception 'missing_company'; end if;
  if coalesce(btrim(a.owner->>'name'), '') = '' or coalesce(btrim(a.owner->>'email'), '') = '' or coalesce(btrim(a.owner->>'phone'), '') = '' then raise exception 'missing_owner'; end if;
  if (select count(distinct period) from public.loan_documents where application_id = p_app and kind = 'bank_statement') < 4 then raise exception 'missing_statements'; end if;
  if not coalesce(p_consent, false) then raise exception 'missing_consent'; end if;
  update public.loan_applications set status = 'submitted', submitted_at = now(), consent_at = now() where id = p_app;
  select legal_name into v_name from public.companies where id = a.company_id;
  insert into public.admin_events (kind, title, body, link)
  values ('loan_new', left('Novo pedido de financiamento: ' || coalesce(v_name, ''), 300), 'Valor desejado: US$ ' || to_char(a.amount_cents / 100, 'FM999G999G999'), '#/financiamento?id=' || p_app::text);
  return 'submitted';
end $$;

create or replace function public.loan_withdraw(p_app uuid) returns text language plpgsql security definer set search_path = public as $$
declare a record;
begin
  select * into a from public.loan_applications where id = p_app for update;
  if a.id is null or coalesce(public.my_client_role(a.client_id), '') <> 'owner' then raise exception 'not_allowed'; end if;
  if a.status in ('funded', 'withdrawn', 'declined') then raise exception 'not_allowed'; end if;
  if a.status = 'draft' then delete from public.loan_applications where id = p_app; return 'deleted'; end if;
  update public.loan_applications set status = 'withdrawn' where id = p_app;
  insert into public.admin_events (kind, title, link) values ('loan_withdrawn', 'Pedido de financiamento retirado pelo cliente', '#/financiamento?id=' || p_app::text);
  return 'withdrawn';
end $$;

-- Lista de espera para estados ainda não atendidos.
create or replace function public.loan_waitlist_join(p_company uuid, p_phone text, p_language text) returns text language plpgsql security definer set search_path = public as $$
declare co record; cl record; v_new boolean;
begin
  select * into co from public.companies where id = p_company;
  if co.id is null or coalesce(public.my_client_role(co.client_id), '') <> 'owner' then raise exception 'not_allowed'; end if;
  select * into cl from public.clients where id = co.client_id;
  insert into public.loan_waitlist (client_id, company_id, user_id, name, email, phone, state, language)
  values (co.client_id, co.id, auth.uid(), cl.name, coalesce(auth.jwt()->>'email', cl.primary_email), left(nullif(btrim(p_phone), ''), 30), upper(btrim(coalesce(co.state, ''))), p_language)
  on conflict (client_id, company_id) do update set phone = coalesce(excluded.phone, public.loan_waitlist.phone), state = excluded.state
  returning (xmax = 0) into v_new;
  if v_new then insert into public.admin_events (kind, title, body, link) values ('loan_waitlist', left('Lista de espera do financiamento: ' || coalesce(co.legal_name, ''), 300), 'Estado: ' || coalesce(co.state, '?'), '#/financiamento?tab=espera'); end if;
  return 'ok';
end $$;

-- Ofertas liberadas para o cliente comparar (com o nome do lender).
create or replace function public.loan_my_offers(p_app uuid) returns table (id uuid, lender text, product text, amount_cents bigint, total_cost_cents bigint, factor_rate numeric, rate_pct numeric, term_months int,
  payment_frequency text, payment_cents bigint, status text, expires_on date, notes text) language sql stable security definer set search_path = public as $$
  select o.id, l.name, o.product, o.amount_cents, o.total_cost_cents, o.factor_rate, o.rate_pct, o.term_months, o.payment_frequency, o.payment_cents, o.status, o.expires_on, o.notes
  from public.loan_offers o join public.lender_submissions s on s.id = o.submission_id join public.lenders l on l.id = s.lender_id join public.loan_applications a on a.id = s.application_id
  where a.id = p_app and o.visible and public.my_client_role(a.client_id) = 'owner' order by o.created_at;
$$;

-- O cliente escolhe uma oferta. A assinatura e a liberação acontecem com o lender.
create or replace function public.loan_offer_choose(p_offer uuid) returns text language plpgsql security definer set search_path = public as $$
declare o record;
begin
  select o2.id, o2.status, o2.visible, s.application_id, a.client_id, a.status as app_status into o
  from public.loan_offers o2 join public.lender_submissions s on s.id = o2.submission_id join public.loan_applications a on a.id = s.application_id where o2.id = p_offer for update of o2;
  if o.id is null or not o.visible or coalesce(public.my_client_role(o.client_id), '') <> 'owner' then raise exception 'not_allowed'; end if;
  if o.status <> 'offered' or o.app_status not in ('offers', 'sent', 'in_review', 'submitted') then raise exception 'not_available'; end if;
  update public.loan_offers set status = 'chosen' where id = p_offer;
  update public.loan_applications set status = 'accepted' where id = o.application_id;
  insert into public.admin_events (kind, title, link) values ('loan_offer_chosen', 'O cliente escolheu uma oferta de financiamento', '#/financiamento?id=' || o.application_id::text);
  return 'chosen';
end $$;

-- Site público: a seção só aparece quando o admin liga; mostra os requisitos que o admin escreveu.
create or replace function public.loan_public_info() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('show', s.show_on_site, 'states', s.states_open, 'req_time_in_business', s.req_time_in_business, 'req_monthly_revenue', s.req_monthly_revenue,
    'req_credit', s.req_credit, 'req_other', s.req_other, 'amount_min_cents', s.amount_min_cents, 'amount_max_cents', s.amount_max_cents) from public.loan_settings s where s.id = 1;
$$;

revoke all on function public.loan_can_upload(text), public.loan_can_read(text), public.loan_state_open(text), public.loan_save(uuid, uuid, jsonb), public.loan_doc_add(uuid, text, text, text, bigint), public.loan_doc_remove(uuid),
  public.loan_submit(uuid, boolean), public.loan_withdraw(uuid), public.loan_waitlist_join(uuid, text, text), public.loan_my_offers(uuid), public.loan_offer_choose(uuid), public.loan_public_info() from public, anon;
grant execute on function public.loan_can_upload(text), public.loan_can_read(text), public.loan_state_open(text), public.loan_save(uuid, uuid, jsonb), public.loan_doc_add(uuid, text, text, text, bigint), public.loan_doc_remove(uuid),
  public.loan_submit(uuid, boolean), public.loan_withdraw(uuid), public.loan_waitlist_join(uuid, text, text), public.loan_my_offers(uuid), public.loan_offer_choose(uuid) to authenticated;
grant execute on function public.loan_public_info() to anon, authenticated;
