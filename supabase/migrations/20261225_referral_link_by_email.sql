-- Cliente que compra direto pela loja não passa pelo lead: liga a indicação ao cliente pelo e-mail (a mais antiga ainda sem cliente),
-- para a comissão do parceiro (e do master dele) ser registrada quando a fatura for paga.
create or replace function public.client_link_referral_email() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.primary_email is not null and not exists (select 1 from public.referrals where client_id = new.id) then
    update public.referrals set client_id = new.id
     where id = (select r.id from public.referrals r where r.client_id is null and r.status <> 'lost' and lower(r.email) = lower(new.primary_email) order by r.created_at limit 1);
  end if;
  return new;
end $$;
drop trigger if exists clients_link_referral_email on public.clients;
create trigger clients_link_referral_email after insert or update of primary_email on public.clients for each row execute function public.client_link_referral_email();
revoke all on function public.client_link_referral_email() from public, anon, authenticated;
