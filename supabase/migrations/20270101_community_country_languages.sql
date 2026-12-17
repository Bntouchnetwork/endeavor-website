-- Comunidade: país e idiomas de atendimento no perfil; a área de atuação passa a ser um código de uma lista fechada de segmentos
-- (mortgage, commercial_finance, accounting, legal, real_estate, insurance, logistics, marketing_tech, consulting, other).
-- O nome do segmento, do país e dos idiomas sai no idioma de quem vê (no site).

alter table public.community_profiles
  add column if not exists country text check (country is null or country ~ '^[A-Z]{2}$'),                        -- código ISO de duas letras
  add column if not exists languages text[] not null default '{}' check (languages <@ array['pt', 'en', 'es']);   -- idiomas de atendimento

create or replace function public.community_snapshot(p public.community_profiles) returns jsonb language sql immutable as $$
  select jsonb_build_object('kind', p.kind, 'display_name', p.display_name, 'headline', p.headline, 'bio', p.bio, 'area', p.area, 'city', p.city, 'state', p.state,
    'website', p.website, 'photo_path', p.photo_path, 'logo_path', p.logo_path, 'banner_path', p.banner_path,
    'phone', p.phone, 'address', p.address, 'zip', p.zip, 'license', p.license, 'whatsapp', p.whatsapp,
    'country', p.country, 'languages', to_jsonb(coalesce(p.languages, '{}')));
$$;

-- perfis já publicados: a versão publicada ganha os campos novos, para um salvamento sem mudança não virar "alteração a aprovar"
update public.community_profiles set published = jsonb_build_object('country', country, 'languages', to_jsonb(coalesce(languages, '{}'))) || published where published is not null and not (published ? 'languages');

create or replace function public.community_save(p_client uuid, p jsonb) returns public.community_profiles language plpgsql security definer set search_path = public as $$
declare r public.community_profiles; v_on boolean := coalesce((p->>'enabled')::boolean, false); v_site text := nullif(btrim(coalesce(p->>'website', '')), ''); v_name text; v_was text; v_changed boolean;
  v_path text;
begin
  if public.my_client_role(p_client) is distinct from 'owner' then raise exception 'forbidden'; end if;
  if v_site is not null and v_site !~* '^https?://' then v_site := 'https://' || v_site; end if;
  -- as imagens têm de estar na pasta do próprio cliente
  foreach v_path in array array[p->>'photo_path', p->>'logo_path', p->>'banner_path'] loop
    if v_path is not null and v_path <> '' and v_path !~ ('^' || p_client::text || '/[A-Za-z0-9._-]+$') then raise exception 'bad_image'; end if;
  end loop;
  insert into public.community_profiles (client_id) values (p_client) on conflict (client_id) do nothing;
  select * into r from public.community_profiles where client_id = p_client for update;
  v_was := r.status;
  r.kind := case when p->>'kind' = 'professional' then 'professional' else 'company' end;
  r.display_name := nullif(left(btrim(coalesce(p->>'display_name', '')), 120), '');
  r.headline := nullif(left(btrim(coalesce(p->>'headline', '')), 160), '');
  r.bio := nullif(left(btrim(coalesce(p->>'bio', '')), 1500), '');
  r.area := nullif(left(btrim(coalesce(p->>'area', '')), 80), '');
  r.city := nullif(left(btrim(coalesce(p->>'city', '')), 80), '');
  r.state := nullif(left(btrim(coalesce(p->>'state', '')), 40), '');
  r.website := v_site;
  -- campos de contato: quem ainda manda o formulário antigo (sem essas chaves) não apaga o que já estava gravado
  if p ? 'phone' then r.phone := nullif(left(btrim(coalesce(p->>'phone', '')), 30), ''); end if;
  if p ? 'address' then r.address := nullif(left(btrim(coalesce(p->>'address', '')), 160), ''); end if;
  if p ? 'zip' then r.zip := nullif(left(btrim(coalesce(p->>'zip', '')), 12), ''); end if;
  if p ? 'license' then r.license := nullif(left(btrim(coalesce(p->>'license', '')), 80), ''); end if;
  if p ? 'whatsapp' then r.whatsapp := nullif(left(btrim(coalesce(p->>'whatsapp', '')), 30), ''); end if;
  if p ? 'country' then r.country := case when upper(btrim(coalesce(p->>'country', ''))) ~ '^[A-Z]{2}$' then upper(btrim(p->>'country')) else null end; end if;
  if p ? 'languages' then
    r.languages := coalesce((select array_agg(v order by array_position(array['pt', 'en', 'es'], v)) from (select distinct v from jsonb_array_elements_text(case when jsonb_typeof(p->'languages') = 'array' then p->'languages' else '[]'::jsonb end) v where v in ('pt', 'en', 'es')) s), '{}');
  end if;
  r.photo_path := nullif(p->>'photo_path', ''); r.logo_path := nullif(p->>'logo_path', ''); r.banner_path := nullif(p->>'banner_path', '');
  if v_on and (r.display_name is null or char_length(r.display_name) < 2) then raise exception 'name_required'; end if;
  if v_on and not coalesce((p->>'terms')::boolean, false) and r.terms_accepted_at is null then raise exception 'terms_required'; end if;
  if v_on and r.terms_accepted_at is null then r.terms_accepted_at := now(); end if;
  v_changed := r.published is null or public.community_snapshot(r) is distinct from r.published;
  r.enabled := v_on;
  if not v_on then
    r.status := case when r.status = 'hidden' then 'hidden' else 'draft' end; r.pending_changes := false;
  elsif r.status = 'hidden' then
    r.pending_changes := v_changed;                             -- oculto pelo admin continua oculto
  elsif r.status = 'published' and r.published is not null then
    r.pending_changes := v_changed;
  else
    r.status := 'pending'; r.pending_changes := false;
  end if;
  update public.community_profiles set kind = r.kind, display_name = r.display_name, headline = r.headline, bio = r.bio, area = r.area, city = r.city, state = r.state, website = r.website,
    phone = r.phone, address = r.address, zip = r.zip, license = r.license, whatsapp = r.whatsapp, country = r.country, languages = r.languages,
    photo_path = r.photo_path, logo_path = r.logo_path, banner_path = r.banner_path, enabled = r.enabled, terms_accepted_at = r.terms_accepted_at, status = r.status, pending_changes = r.pending_changes, updated_at = now()
    where id = r.id returning * into r;
  if v_on and (r.status = 'pending' and v_was is distinct from 'pending' or (r.pending_changes and v_changed)) then
    select name into v_name from public.clients where id = p_client;
    insert into public.admin_events (kind, title, body, link) values ('community_profile', left(case when r.status = 'pending' then 'Comunidade: perfil novo para aprovar · ' else 'Comunidade: perfil alterado para aprovar · ' end || coalesce(r.display_name, v_name, ''), 300), coalesce(v_name, ''), '#/comunidade');
  end if;
  return r;
end $$;

-- GlobalNet Mortgage: segmento "Financiamento imobiliário", país Estados Unidos e os três idiomas (pedido de 17/12/2026); publica direto
update public.community_profiles set area = 'mortgage', country = 'US', languages = array['pt', 'en', 'es'] where client_id = 'ce5ec319-cb01-4eee-8df6-64718b5d5d99';
update public.community_profiles p set published = public.community_snapshot(p), pending_changes = false, reviewed_at = now(), reviewed_by = 'pedido no chat (17/12/2026)'
where p.client_id = 'ce5ec319-cb01-4eee-8df6-64718b5d5d99' and p.status = 'published';
