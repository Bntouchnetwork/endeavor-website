-- Serviços por empresa: cada compra (pacote ou add-on) fica ligada a uma empresa da conta.
-- A linha sem empresa (compra antiga) vale para a primeira empresa da conta.
alter table public.client_services add column if not exists company_id uuid references public.companies(id) on delete set null;
alter table public.store_orders add column if not exists company_id uuid references public.companies(id) on delete set null;
update public.client_services s set company_id = (select c.id from public.companies c where c.client_id = s.client_id order by c.created_at limit 1) where s.company_id is null;
alter table public.client_services drop constraint if exists client_services_client_id_product_code_key;
alter table public.client_services add constraint client_services_client_product_company_key unique nulls not distinct (client_id, product_code, company_id);
create index if not exists client_services_company_idx on public.client_services (company_id);
