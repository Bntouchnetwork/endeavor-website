-- Comunidade: últimas avaliações publicadas, para o bloco da coluna da esquerda na página pública.
-- Só avaliações aprovadas de perfis publicados e de clientes ativos; mostra o nome de quem avaliou (já público no perfil), a nota,
-- um trecho do comentário e o perfil avaliado. Nenhum e-mail.
create or replace function public.community_latest_reviews() returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.community_on() then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object('profile_id', s.profile_id, 'profile', s.profile, 'author', s.author_name, 'rating', s.rating, 'comment', s.trecho, 'at', s.created_at) order by s.created_at desc)
    from (
      select v.profile_id, p.published->>'display_name' as profile, v.author_name, v.rating, nullif(left(btrim(coalesce(v.comment, '')), 200), '') as trecho, v.created_at
      from public.community_reviews v
      join public.community_profiles p on p.id = v.profile_id and p.enabled and p.status = 'published' and p.published is not null
      join public.clients c on c.id = p.client_id and c.status = 'active'
      where v.status = 'published'
      order by v.created_at desc limit 5) s), '[]'::jsonb) end;
$$;
revoke all on function public.community_latest_reviews() from public;
grant execute on function public.community_latest_reviews() to anon, authenticated, service_role;
