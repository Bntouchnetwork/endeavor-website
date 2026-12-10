-- Pacote "Só por link": fora do site, comprável pelo endereço direto do carrinho
alter table public.store_products drop constraint store_products_status_check;
alter table public.store_products add constraint store_products_status_check
  check (status = any (array['active','coming_soon','hidden','link']) and (status <> 'link' or kind = 'package'));
