-- Parceiros: estado (sigla quando o país tem lista: EUA e Brasil; texto nos outros) e país guardado pelo código (US, BR…).
alter table public.partners add column if not exists state text check (state is null or char_length(state) <= 80);
update public.partners set country = 'US' where lower(country) in ('united states', 'estados unidos', 'usa', 'eua');
update public.partners set country = 'BR' where lower(country) in ('brazil', 'brasil');
