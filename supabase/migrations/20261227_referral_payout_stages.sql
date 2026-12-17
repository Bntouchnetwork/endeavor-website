-- Indicações: etapas Pagamento (depois de Proposta) e Payout enviado (depois de Concluída).
-- A comissão da abertura (parceiro e master) fica retida até a indicação chegar em Concluída.
alter table public.referrals drop constraint if exists referrals_status_check;
alter table public.referrals add constraint referrals_status_check check (status in ('submitted', 'contacted', 'proposal', 'payment', 'onboarding', 'in_process', 'completed', 'payout_sent', 'lost'));
alter table public.partner_earnings add column if not exists stripe_transfer_id text;

-- CRM -> indicação: mesma regra de antes, com as etapas novas na ordem
create or replace function public.lead_to_referral() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare v_new text; ord text[] := array['submitted','contacted','proposal','payment','onboarding','in_process','completed','payout_sent'];
begin
  if new.status is not distinct from old.status then return new; end if;
  v_new := case new.status when 'contacted' then 'contacted' when 'qualified' then 'contacted' when 'proposal' then 'proposal' when 'client' then 'onboarding' when 'lost' then 'lost' else null end;
  if v_new is null then return new; end if;
  update public.referrals r set status = v_new
   where r.lead_id = new.id and r.status <> v_new and r.status not in ('completed', 'payout_sent')
     and (v_new = 'lost' or r.status = 'lost' or array_position(ord, v_new) > coalesce(array_position(ord, r.status), 0));
  return new;
end $function$;

-- a indicação de uma comissão: a da fatura, ou a do cliente com aquele parceiro (a mais antiga)
create or replace function public.commission_referral(p_referral uuid, p_client uuid, p_partner uuid) returns uuid language sql stable security definer set search_path = public as $$
  select coalesce((select id from public.referrals where id = p_referral),
                  (select r.id from public.referrals r where p_client is not null and r.client_id = p_client and (p_partner is null or r.partner_id = p_partner) order by r.created_at limit 1));
$$;

-- Fatura da abertura paga: a indicação passa sozinha para Pagamento (só se ainda estava antes dessa etapa)
create or replace function public.invoice_referral_payment() returns trigger language plpgsql security definer set search_path = public as $$
declare rid uuid; abertura boolean;
begin
  if new.status = 'paid' and (tg_op = 'INSERT' or old.status is distinct from 'paid') and coalesce(new.total_cents, 0) > 0 then
    abertura := new.kind is distinct from 'subscription' or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(new.items) = 'array' then new.items else '[]'::jsonb end) x
                 where coalesce(x->>'recurring', '') <> 'month' and coalesce(nullif(x->>'amount_cents', '')::numeric, 0) > 0);
    if abertura then
      rid := public.commission_referral(new.referral_id, new.client_id, new.partner_id);
      if rid is not null then update public.referrals set status = 'payment' where id = rid and status in ('submitted', 'contacted', 'proposal'); end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists invoices_referral_payment on public.invoices;
create trigger invoices_referral_payment after insert or update of status on public.invoices for each row execute function public.invoice_referral_payment();

-- Retenção: comissão de abertura só pode ser marcada como paga com a indicação Concluída
create or replace function public.partner_earnings_hold() returns trigger language plpgsql security definer set search_path = public as $$
declare rid uuid; st text;
begin
  if new.status = 'paid' and old.status is distinct from 'paid' and new.kind in ('opening', 'master_opening') then
    rid := public.commission_referral(null, new.client_id, new.source_partner_id);
    if rid is not null then select status into st from public.referrals where id = rid; if st not in ('completed', 'payout_sent') then raise exception 'commission_held'; end if; end if;
  end if;
  return new;
end $$;
drop trigger if exists partner_earnings_hold on public.partner_earnings;
create trigger partner_earnings_hold before update of status on public.partner_earnings for each row execute function public.partner_earnings_hold();

create or replace function public.invoice_transfer_hold() returns trigger language plpgsql security definer set search_path = public as $$
declare rid uuid; st text;
begin
  if new.transfer_status = 'paid' and old.transfer_status in ('none', 'pending', 'failed') and new.partner_id is not null and coalesce(new.partner_amount_cents, 0) > 0 then
    rid := public.commission_referral(new.referral_id, new.client_id, new.partner_id);
    if rid is not null then select status into st from public.referrals where id = rid; if st not in ('completed', 'payout_sent') then raise exception 'commission_held'; end if; end if;
  end if;
  return new;
end $$;
drop trigger if exists invoices_transfer_hold on public.invoices;
create trigger invoices_transfer_hold before update of transfer_status on public.invoices for each row execute function public.invoice_transfer_hold();

-- Payout enviado: indicação Concluída e a comissão de abertura do parceiro que indicou toda paga
create or replace function public.referral_payout_check(p_referral uuid) returns void language plpgsql security definer set search_path = public as $$
declare r public.referrals; tem integer; falta integer;
begin
  select * into r from public.referrals where id = p_referral;
  if not found or r.status <> 'completed' then return; end if;
  select count(*), count(*) filter (where pago is not true) into tem, falta from (
    select i.transfer_status = 'paid' as pago from public.invoices i
     where i.partner_id = r.partner_id and coalesce(i.partner_amount_cents, 0) > 0 and i.status = 'paid' and (i.referral_id = r.id or (i.referral_id is null and r.client_id is not null and i.client_id = r.client_id))
    union all
    select e.status = 'paid' from public.partner_earnings e
     where e.partner_id = r.partner_id and e.kind = 'opening' and e.status <> 'void' and r.client_id is not null and e.client_id = r.client_id) x;
  if tem > 0 and falta = 0 then update public.referrals set status = 'payout_sent' where id = r.id and status = 'completed'; end if;
end $$;
create or replace function public.commission_paid_check() returns trigger language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if tg_table_name = 'invoices' then
    if new.transfer_status = 'paid' and old.transfer_status is distinct from 'paid' then rid := public.commission_referral(new.referral_id, new.client_id, new.partner_id); end if;
  elsif tg_table_name = 'partner_earnings' then
    if new.status = 'paid' and old.status is distinct from 'paid' and new.kind = 'opening' then rid := public.commission_referral(null, new.client_id, new.partner_id); end if;
  else
    if new.status = 'completed' and old.status is distinct from 'completed' then rid := new.id; end if;
  end if;
  if rid is not null then perform public.referral_payout_check(rid); end if;
  return null;
end $$;
drop trigger if exists invoices_commission_paid on public.invoices;
create trigger invoices_commission_paid after update of transfer_status on public.invoices for each row execute function public.commission_paid_check();
drop trigger if exists partner_earnings_commission_paid on public.partner_earnings;
create trigger partner_earnings_commission_paid after update of status on public.partner_earnings for each row execute function public.commission_paid_check();
drop trigger if exists referrals_commission_paid on public.referrals;
create trigger referrals_commission_paid after update of status on public.referrals for each row execute function public.commission_paid_check();

-- Portal do Master: indicação com payout enviado conta como concluída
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
        'open', (select count(*) from public.referrals r where r.partner_id = p.id and r.status not in ('completed', 'payout_sent', 'lost')),
        'done', (select count(*) from public.referrals r where r.partner_id = p.id and r.status in ('completed', 'payout_sent')),
        'earned_cents', (select coalesce(sum(e.amount_cents), 0) from public.partner_earnings e where e.partner_id = me.id and e.source_partner_id = p.id and e.kind = 'master_opening' and e.status <> 'void'),
        'referrals', coalesce((select jsonb_agg(jsonb_build_object('status', r.status, 'created_at', r.created_at, 'service', r.service) order by r.created_at desc) from (select * from public.referrals r2 where r2.partner_id = p.id order by r2.created_at desc limit 30) r), '[]'::jsonb)) x
      from public.partners p where p.master_id = me.id) s), '[]'::jsonb));
end $$;
revoke all on function public.commission_referral(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.referral_payout_check(uuid) from public, anon, authenticated;
revoke all on function public.invoice_referral_payment() from public, anon, authenticated;
revoke all on function public.partner_earnings_hold() from public, anon, authenticated;
revoke all on function public.invoice_transfer_hold() from public, anon, authenticated;
revoke all on function public.commission_paid_check() from public, anon, authenticated;
revoke all on function public.master_overview() from public, anon; grant execute on function public.master_overview() to authenticated;
