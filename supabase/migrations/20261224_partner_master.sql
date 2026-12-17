-- Parceiros em dois níveis: Partner e Master Partner (um nível só), comissão do master na abertura e comissão do parceiro na mensalidade (12 primeiros meses).
alter table public.partners
  add column if not exists is_master boolean not null default false,
  add column if not exists master_id uuid references public.partners(id) on delete set null,
  add column if not exists master_pct numeric not null default 5 check (master_pct >= 0 and master_pct <= 100),
  add column if not exists monthly_pct numeric not null default 10 check (monthly_pct >= 0 and monthly_pct <= 100),
  add column if not exists invite_code text unique;
alter table public.partners drop constraint if exists partners_master_not_self;
alter table public.partners add constraint partners_master_not_self check (master_id is null or master_id <> id);
create index if not exists partners_master_idx on public.partners (master_id);

-- Um nível só: quem tem master não é master; o master não fica embaixo de ninguém. O master ganha um código de convite.
create or replace function public.partner_master_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.master_id is not null then
    if new.is_master then raise exception 'master_cannot_have_master'; end if;
    if not exists (select 1 from public.partners m where m.id = new.master_id and m.is_master and m.master_id is null) then raise exception 'master_invalid'; end if;
  end if;
  if new.is_master and new.invite_code is null then new.invite_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12); end if;
  return new;
end $$;
drop trigger if exists partners_master_guard on public.partners;
create trigger partners_master_guard before insert or update of is_master, master_id on public.partners for each row execute function public.partner_master_guard();
-- deixou de ser master: os parceiros dele ficam sem master
create or replace function public.partner_master_unlink() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.is_master and not new.is_master then update public.partners set master_id = null where master_id = new.id; end if;
  return null;
end $$;
drop trigger if exists partners_master_unlink on public.partners;
create trigger partners_master_unlink after update of is_master on public.partners for each row execute function public.partner_master_unlink();

-- Comissões fora da fatura do parceiro: abertura comprada pela loja, parte do master e mensalidade.
create table if not exists public.partner_earnings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  partner_id uuid not null references public.partners(id) on delete restrict,
  kind text not null check (kind in ('opening', 'master_opening', 'monthly')),
  source_partner_id uuid references public.partners(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  invoice_id uuid references public.invoices(id) on delete set null,
  stripe_subscription_id text,
  base_cents integer not null check (base_cents >= 0),
  pct numeric not null check (pct >= 0 and pct <= 100),
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'usd',
  status text not null default 'pending' check (status in ('pending', 'paid', 'void')),
  paid_at timestamptz, paid_by text, note text check (note is null or char_length(note) <= 500),
  unique (invoice_id, kind, partner_id)
);
create index if not exists partner_earnings_partner_idx on public.partner_earnings (partner_id, created_at desc);
create index if not exists partner_earnings_sub_idx on public.partner_earnings (stripe_subscription_id, kind);
alter table public.partner_earnings enable row level security;
drop policy if exists pe_admin on public.partner_earnings;
create policy pe_admin on public.partner_earnings for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists pe_partner_read on public.partner_earnings;
create policy pe_partner_read on public.partner_earnings for select to authenticated using (partner_id = public.my_partner_id());
revoke all on public.partner_earnings from anon;

-- Fatura paga: registra as comissões. Fatura anulada: anula o que ainda não foi pago.
create or replace function public.invoice_partner_earnings() returns trigger language plpgsql security definer set search_path = public as $$
declare p public.partners; m public.partners; pid uuid; rec integer; onet integer; base integer; n integer; primeira timestamptz; manut boolean;
begin
  if new.status = 'paid' and (tg_op = 'INSERT' or old.status is distinct from 'paid') then
    pid := new.partner_id;
    if pid is null then select r.partner_id into pid from public.referrals r where r.client_id = new.client_id and r.partner_id is not null order by r.created_at limit 1; end if;
    if pid is null then return new; end if;
    select * into p from public.partners where id = pid;
    if not found or p.program_status <> 'approved' then return new; end if;
    if p.master_id is not null then select * into m from public.partners where id = p.master_id and is_master and program_status = 'approved' and status <> 'suspended'; end if;
    select coalesce(sum(case when x->>'recurring' = 'month' then coalesce(nullif(x->>'amount_cents', '')::numeric, 0) * coalesce(nullif(x->>'quantity', '')::numeric, 1) else 0 end), 0)::integer
      into rec from jsonb_array_elements(case when jsonb_typeof(new.items) = 'array' then new.items else '[]'::jsonb end) x;
    rec := least(greatest(rec, 0), greatest(coalesce(new.total_cents, 0), 0));
    onet := greatest(coalesce(new.total_cents, 0) - rec, 0);
    if new.partner_id is not null then
      -- a comissão do parceiro já está na própria fatura; aqui entra só a parte do master, sobre a mesma base
      base := case when coalesce(new.partner_pct, 0) > 0 then round(coalesce(new.partner_amount_cents, 0) * 100.0 / new.partner_pct)::integer else onet end;
      if m.id is not null and base > 0 and m.master_pct > 0 then
        insert into public.partner_earnings (partner_id, kind, source_partner_id, client_id, invoice_id, base_cents, pct, amount_cents, currency)
        values (m.id, 'master_opening', p.id, new.client_id, new.id, base, m.master_pct, round(base * m.master_pct / 100.0)::integer, coalesce(new.currency, 'usd')) on conflict do nothing;
      end if;
    elsif new.kind = 'subscription' then
      -- compra pela loja: a primeira fatura traz a abertura (itens únicos) e a mensalidade (itens mensais)
      if onet > 0 then
        if coalesce(p.default_share_pct, 0) > 0 then
          insert into public.partner_earnings (partner_id, kind, source_partner_id, client_id, invoice_id, stripe_subscription_id, base_cents, pct, amount_cents, currency)
          values (p.id, 'opening', p.id, new.client_id, new.id, new.stripe_subscription_id, onet, p.default_share_pct, round(onet * p.default_share_pct / 100.0)::integer, coalesce(new.currency, 'usd')) on conflict do nothing;
        end if;
        if m.id is not null and m.master_pct > 0 then
          insert into public.partner_earnings (partner_id, kind, source_partner_id, client_id, invoice_id, stripe_subscription_id, base_cents, pct, amount_cents, currency)
          values (m.id, 'master_opening', p.id, new.client_id, new.id, new.stripe_subscription_id, onet, m.master_pct, round(onet * m.master_pct / 100.0)::integer, coalesce(new.currency, 'usd')) on conflict do nothing;
        end if;
      end if;
      -- mensalidade de manutenção (não vale para assinatura só de add-on): 12 primeiros meses, só para o parceiro que indicou
      manut := not exists (select 1 from public.client_services cs where cs.stripe_subscription_id = new.stripe_subscription_id and new.stripe_subscription_id is not null)
            or exists (select 1 from public.client_services cs join public.store_products sp on sp.code = cs.product_code where cs.stripe_subscription_id = new.stripe_subscription_id and sp.kind = 'package');
      if rec > 0 and p.monthly_pct > 0 and manut then
        select count(*), min(created_at) into n, primeira from public.partner_earnings
         where partner_id = p.id and kind = 'monthly' and status <> 'void' and client_id = new.client_id and stripe_subscription_id is not distinct from new.stripe_subscription_id;
        if n < 12 and (primeira is null or coalesce(new.paid_at, now()) < primeira + interval '12 months 10 days') then
          insert into public.partner_earnings (partner_id, kind, source_partner_id, client_id, invoice_id, stripe_subscription_id, base_cents, pct, amount_cents, currency)
          values (p.id, 'monthly', p.id, new.client_id, new.id, new.stripe_subscription_id, rec, p.monthly_pct, round(rec * p.monthly_pct / 100.0)::integer, coalesce(new.currency, 'usd')) on conflict do nothing;
        end if;
      end if;
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'paid' and new.status in ('void', 'uncollectible') then
    update public.partner_earnings set status = 'void', note = coalesce(note, 'Fatura anulada') where invoice_id = new.id and status = 'pending';
  end if;
  return new;
end $$;
drop trigger if exists invoices_partner_earnings on public.invoices;
create trigger invoices_partner_earnings after insert or update of status on public.invoices for each row execute function public.invoice_partner_earnings();

-- Portal do parceiro: as comissões dele (o master não vê o nome do cliente do outro parceiro)
create or replace function public.partner_earnings_list()
returns table (id uuid, created_at timestamptz, kind text, source_partner text, client_label text, base_cents integer, pct numeric, amount_cents integer, currency text, status text, paid_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.id, e.created_at, e.kind, case when e.kind = 'master_opening' then coalesce(nullif(sp.company, ''), sp.name) end,
         case when e.kind = 'master_opening' then null else c.name end, e.base_cents, e.pct, e.amount_cents, e.currency, e.status, e.paid_at
    from public.partner_earnings e left join public.partners sp on sp.id = e.source_partner_id left join public.clients c on c.id = e.client_id
   where e.partner_id = public.my_partner_id() and public.my_partner_id() is not null
   order by e.created_at desc limit 500;
$$;
-- Portal do Master: os parceiros dele, com números e etapas das indicações, sem nome nem documento de cliente
create or replace function public.master_overview() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me public.partners; mes timestamptz := date_trunc('month', now());
begin
  select * into me from public.partners where id = public.my_partner_id();
  if not found or not me.is_master then return null; end if;
  return jsonb_build_object('invite_code', me.invite_code, 'master_pct', me.master_pct,
    'pending_cents', (select coalesce(sum(amount_cents), 0) from public.partner_earnings where partner_id = me.id and kind = 'master_opening' and status = 'pending'),
    'paid_cents', (select coalesce(sum(amount_cents), 0) from public.partner_earnings where partner_id = me.id and kind = 'master_opening' and status = 'paid'),
    'partners', coalesce((select jsonb_agg(x order by x->>'name') from (
      select jsonb_build_object('id', p.id, 'name', p.name, 'company', p.company, 'status', p.status, 'program_status', p.program_status, 'since', p.created_at,
        'month', (select count(*) from public.referrals r where r.partner_id = p.id and r.created_at >= mes),
        'open', (select count(*) from public.referrals r where r.partner_id = p.id and r.status not in ('completed', 'lost')),
        'done', (select count(*) from public.referrals r where r.partner_id = p.id and r.status = 'completed'),
        'earned_cents', (select coalesce(sum(e.amount_cents), 0) from public.partner_earnings e where e.partner_id = me.id and e.source_partner_id = p.id and e.kind = 'master_opening' and e.status <> 'void'),
        'referrals', coalesce((select jsonb_agg(jsonb_build_object('status', r.status, 'created_at', r.created_at, 'service', r.service) order by r.created_at desc) from (select * from public.referrals r2 where r2.partner_id = p.id order by r2.created_at desc limit 30) r), '[]'::jsonb)) x
      from public.partners p where p.master_id = me.id) s), '[]'::jsonb));
end $$;
revoke all on function public.partner_earnings_list() from public, anon; grant execute on function public.partner_earnings_list() to authenticated;
revoke all on function public.master_overview() from public, anon; grant execute on function public.master_overview() to authenticated;
revoke all on function public.invoice_partner_earnings() from public, anon, authenticated;
revoke all on function public.partner_master_guard() from public, anon, authenticated;
revoke all on function public.partner_master_unlink() from public, anon, authenticated;

-- Excluir parceiro: comissão registrada (não anulada) também conta como pendência
create or replace function public.partner_open_commissions(p_partner uuid) returns integer language sql stable security definer set search_path = public as $$
  select (select count(*) from public.invoices i
           where i.partner_id = p_partner and coalesce(i.partner_amount_cents, 0) > 0
             and (i.status in ('draft', 'open') or (i.status = 'paid' and i.transfer_status in ('none', 'scheduled', 'pending', 'failed'))))::int
       + (select count(*) from public.partner_earnings e where e.partner_id = p_partner and e.status <> 'void')::int
$$;
