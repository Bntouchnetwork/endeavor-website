-- Comunidade: todas as avaliações publicadas (tela "Ver todas" da página pública), das mais novas para as mais antigas.
-- Só avaliações aprovadas, de perfis publicados e de clientes ativos; nenhum e-mail. Limite de 300.
create or replace function public.community_reviews_all() returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.community_on() then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'profile_id', s.profile_id, 'profile', s.profile, 'author', s.author_name, 'rating', s.rating, 'comment', s.trecho, 'at', s.created_at) order by s.created_at desc)
    from (
      select v.id, v.profile_id, p.published->>'display_name' as profile, v.author_name, v.rating, nullif(left(btrim(coalesce(v.comment, '')), 600), '') as trecho, v.created_at
      from public.community_reviews v
      join public.community_profiles p on p.id = v.profile_id and p.enabled and p.status = 'published' and p.published is not null
      join public.clients c on c.id = p.client_id and c.status = 'active'
      where v.status = 'published'
      order by v.created_at desc limit 300) s), '[]'::jsonb) end;
$$;
revoke all on function public.community_reviews_all() from public;
grant execute on function public.community_reviews_all() to anon, authenticated, service_role;
