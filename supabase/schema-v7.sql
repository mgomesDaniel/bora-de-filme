-- ============================================================
-- Bora de Filme — schema v7: alinhar o banco real ao app
-- (correção urgente do seguir, 2026-12-25)
--
-- Diagnóstico: o banco implantado tem outro desenho
-- (profiles.username/is_private, user_titles.media_type/
-- tmdb_id/note, recommendations.receiver_id,
-- whatsapp_consents.viewer_id, title_comments.user_id etc.)
-- e o app 0.0.6 fala o desenho dos schema*.sql
-- (profiles.taste/invisible/last_seen_at,
-- user_titles.title_id/comment/favorite/watched_on,
-- recommendations.recipient_id/title_id/read_at,
-- whatsapp_consents.other_id, title_comments.author_id/
-- title_id/spoiler...). Sem as colunas do app, o upsert de
-- profiles falhava, o perfil de quem logava podia nem
-- existir e o INSERT em follows era recusado (FK/RLS).
--
-- Este arquivo é ADITIVO e idempotente: adiciona as colunas
-- que faltam, mantém as antigas (espelhadas por trigger),
-- relaxa NOT NULL incompatíveis, cria perfis para contas
-- auth já existentes, reafirma RLS/grants/RPCs e NÃO apaga
-- tabela, coluna nem dado. Só policies e CHECKs antigos
-- incompatíveis são substituídos.
-- Aplicar inteiro, uma vez, no SQL Editor do Supabase.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- 1. Colunas que o app usa e o banco não tinha ----------
alter table public.profiles
  add column if not exists taste jsonb not null default '{}'::jsonb,
  add column if not exists invisible boolean not null default false,
  add column if not exists last_seen_at timestamptz;
alter table public.user_titles
  add column if not exists title_id text,
  add column if not exists comment text,
  add column if not exists favorite boolean not null default false,
  add column if not exists watched_on text;
alter table public.recommendations
  add column if not exists recipient_id uuid references public.profiles(id) on delete cascade,
  add column if not exists title_id text,
  add column if not exists read_at timestamptz,
  add column if not exists created_at timestamptz not null default now();
alter table public.watch_sessions
  add column if not exists title_id text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
alter table public.session_members
  add column if not exists status text not null default 'invited',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
alter table public.session_messages
  add column if not exists sender_id uuid references public.profiles(id) on delete cascade,
  add column if not exists created_at timestamptz not null default now();
alter table public.private_contacts
  add column if not exists updated_at timestamptz not null default now();
alter table public.whatsapp_consents
  add column if not exists other_id uuid references public.profiles(id) on delete cascade,
  add column if not exists created_at timestamptz not null default now();
alter table public.blocks
  add column if not exists created_at timestamptz not null default now();
alter table public.reports
  add column if not exists reported_id uuid references public.profiles(id) on delete cascade,
  add column if not exists created_at timestamptz not null default now();
alter table public.catalog_cache
  add column if not exists atualizado_em timestamptz not null default now();

-- title_comments.author_id precisa da FK com este nome exato:
-- o app embute profiles!title_comments_author_id_fkey.
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema='public' and table_name='title_comments'
                    and column_name='author_id') then
    alter table public.title_comments
      add column author_id uuid
      constraint title_comments_author_id_fkey
      references public.profiles(id) on delete cascade;
  end if;
end $$;
alter table public.title_comments
  add column if not exists title_id text,
  add column if not exists spoiler boolean not null default false,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- ---------- 2. Defaults e NOT NULL incompatíveis ----------
-- Colunas do desenho antigo que o app não envia não podem
-- barrar INSERT. Elas continuam existindo e são espelhadas.
alter table public.profiles alter column username drop not null;
alter table public.profiles alter column bio drop not null;
alter table public.profiles alter column city drop not null;
alter table public.profiles alter column state drop not null;
alter table public.profiles alter column favorite_genres drop not null;
alter table public.profiles alter column favorite_platforms drop not null;
alter table public.profiles alter column display_name set default 'Cinéfilo';
alter table public.profiles alter column avatar_url set default '';
alter table public.profiles alter column is_private set default false;
alter table public.profiles alter column created_at set default now();
alter table public.profiles alter column updated_at set default now();

alter table public.follows alter column status set default 'following';
alter table public.follows alter column status drop not null;
alter table public.follows alter column created_at set default now();

alter table public.user_titles alter column media_type drop not null;
alter table public.user_titles alter column tmdb_id drop not null;
alter table public.user_titles alter column title drop not null;
alter table public.user_titles alter column poster_path drop not null;
alter table public.user_titles alter column note drop not null;
alter table public.user_titles alter column status drop not null;
alter table public.user_titles alter column added_at set default now();
alter table public.user_titles alter column updated_at set default now();

alter table public.recommendations alter column receiver_id drop not null;
alter table public.recommendations alter column media_type drop not null;
alter table public.recommendations alter column tmdb_id drop not null;
alter table public.recommendations alter column title drop not null;
alter table public.recommendations alter column poster_path drop not null;
alter table public.recommendations alter column message set default '';

alter table public.watch_sessions alter column media_type drop not null;
alter table public.watch_sessions alter column tmdb_id drop not null;
alter table public.watch_sessions alter column title drop not null;
alter table public.watch_sessions alter column poster_path drop not null;
alter table public.watch_sessions alter column location_type drop not null;
alter table public.watch_sessions alter column location_detail drop not null;
alter table public.watch_sessions alter column capacity drop not null;
alter table public.watch_sessions alter column note set default '';

alter table public.session_members alter column joined_at set default now();
alter table public.session_messages alter column user_id drop not null;
alter table public.title_comments alter column user_id drop not null;
alter table public.title_comments alter column media_type drop not null;
alter table public.title_comments alter column tmdb_id drop not null;
alter table public.title_comments alter column parent_id drop not null;
alter table public.title_comments alter column edited_at drop not null;
alter table public.title_comments alter column deleted_at drop not null;
alter table public.whatsapp_consents alter column viewer_id drop not null;
alter table public.reports alter column target_type drop not null;
alter table public.reports alter column target_id drop not null;
alter table public.reports alter column details drop not null;
alter table public.reports alter column reason set default '';
alter table public.catalog_cache alter column criado_em set default now();

-- ids gerados pelo banco onde o app espera retorno com id.
alter table public.recommendations alter column id set default gen_random_uuid();
alter table public.watch_sessions alter column id set default gen_random_uuid();
alter table public.session_messages alter column id set default gen_random_uuid();
alter table public.title_comments alter column id set default gen_random_uuid();
alter table public.reports alter column id set default gen_random_uuid();

-- CHECKs antigos de status/tipo com vocabulário diferente do
-- app barrariam 'quero'/'assisti'/'invited'/'following'.
-- Remove só CHECK incompatível; nenhum dado é apagado.
do $$
declare r record;
begin
  for r in
    select c.conname, t.relname as tabela,
           pg_get_constraintdef(c.oid) as definicao
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
     where n.nspname = 'public' and c.contype = 'c'
       and (
         (t.relname='user_titles' and pg_get_constraintdef(c.oid) ilike '%status%'
            and pg_get_constraintdef(c.oid) not ilike '%assisti%')
         or (t.relname='follows' and pg_get_constraintdef(c.oid) ilike '%status%'
            and pg_get_constraintdef(c.oid) not ilike '%following%')
         or (t.relname='session_members' and pg_get_constraintdef(c.oid) ilike '%status%'
            and pg_get_constraintdef(c.oid) not ilike '%invited%')
         or (t.relname='reports' and pg_get_constraintdef(c.oid) ilike '%target_type%'
            and pg_get_constraintdef(c.oid) not ilike '%user%')
       )
  loop
    execute format('alter table public.%I drop constraint %I', r.tabela, r.conname);
  end loop;
end $$;

-- ---------- 3. Funções auxiliares e espelhos ----------
create or replace function public.bf_are_mutual_follows(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.follows where follower_id=a and following_id=b)
     and exists (select 1 from public.follows where follower_id=b and following_id=a);
$$;
create or replace function public.bf_is_blocked_pair(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks
                  where (blocker_id=a and blocked_id=b)
                     or (blocker_id=b and blocked_id=a));
$$;
create or replace function public.bf_is_session_member(p_session uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.session_members
                  where session_id=p_session and user_id=p_user
                    and status in ('invited','confirmed'))
      or exists (select 1 from public.watch_sessions
                  where id=p_session and host_id=p_user);
$$;
create or replace function public.bf_is_session_host(p_session uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.watch_sessions where id=p_session and host_id=p_user);
$$;
revoke execute on function public.bf_are_mutual_follows(uuid,uuid) from public, anon;
revoke execute on function public.bf_is_blocked_pair(uuid,uuid) from public, anon;
revoke execute on function public.bf_is_session_member(uuid,uuid) from public, anon;
revoke execute on function public.bf_is_session_host(uuid,uuid) from public, anon;
grant execute on function public.bf_are_mutual_follows(uuid,uuid) to authenticated;
grant execute on function public.bf_is_blocked_pair(uuid,uuid) to authenticated;
grant execute on function public.bf_is_session_member(uuid,uuid) to authenticated;
grant execute on function public.bf_is_session_host(uuid,uuid) to authenticated;

create or replace function public.bf_set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end;
$$;

-- invisible (app) e is_private (banco real) são o mesmo fato.
create or replace function public.bf_profiles_sync_privacy()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.invisible is distinct from old.invisible then
    new.is_private := new.invisible;
  elsif tg_op = 'UPDATE' and new.is_private is distinct from old.is_private then
    new.invisible := coalesce(new.is_private, false);
  else
    new.invisible := coalesce(new.invisible,false) or coalesce(new.is_private,false);
    new.is_private := new.invisible;
  end if;
  return new;
end;
$$;
drop trigger if exists bf_profiles_sync_privacy on public.profiles;
create trigger bf_profiles_sync_privacy before insert or update on public.profiles
  for each row execute function public.bf_profiles_sync_privacy();

-- Espelho genérico das colunas duplas (desenho antigo x app).
create or replace function public.bf_mirror_user_titles()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.title_id is null and new.tmdb_id is not null then
    new.title_id := 'tmdb-' || case when new.media_type in ('tv','series','serie')
                                   then 'serie' else 'filme' end
                    || '-' || new.tmdb_id::text;
  end if;
  if new.title_id ~ '^tmdb-(filme|serie)-[0-9]+$' then
    new.media_type := case when split_part(new.title_id,'-',2)='serie'
                           then 'tv' else 'movie' end;
    new.tmdb_id := split_part(new.title_id,'-',3);
  end if;
  if tg_op='UPDATE' and new.comment is distinct from old.comment then
    new.note := new.comment;
  elsif tg_op='UPDATE' and new.note is distinct from old.note then
    new.comment := new.note;
  else
    new.comment := coalesce(new.comment, new.note);
    new.note := coalesce(new.note, new.comment);
  end if;
  return new;
end;
$$;
create or replace function public.bf_mirror_recommendations()
returns trigger language plpgsql set search_path = public as $$
begin
  new.recipient_id := coalesce(new.recipient_id, new.receiver_id);
  new.receiver_id := coalesce(new.receiver_id, new.recipient_id);
  if new.title_id is null and new.tmdb_id is not null then
    new.title_id := 'tmdb-' || case when new.media_type in ('tv','series','serie')
                                   then 'serie' else 'filme' end || '-' || new.tmdb_id::text;
  end if;
  if new.title_id ~ '^tmdb-(filme|serie)-[0-9]+$' then
    new.media_type := case when split_part(new.title_id,'-',2)='serie' then 'tv' else 'movie' end;
    new.tmdb_id := split_part(new.title_id,'-',3);
  end if;
  return new;
end;
$$;
create or replace function public.bf_mirror_watch_sessions()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.title_id is null and new.tmdb_id is not null then
    new.title_id := 'tmdb-' || case when new.media_type in ('tv','series','serie')
                                   then 'serie' else 'filme' end || '-' || new.tmdb_id::text;
  end if;
  if new.title_id ~ '^tmdb-(filme|serie)-[0-9]+$' then
    new.media_type := case when split_part(new.title_id,'-',2)='serie' then 'tv' else 'movie' end;
    new.tmdb_id := split_part(new.title_id,'-',3);
  end if;
  return new;
end;
$$;
create or replace function public.bf_mirror_session_messages()
returns trigger language plpgsql set search_path = public as $$
begin
  new.sender_id := coalesce(new.sender_id, new.user_id);
  new.user_id := coalesce(new.user_id, new.sender_id);
  return new;
end;
$$;
create or replace function public.bf_mirror_whatsapp_consents()
returns trigger language plpgsql set search_path = public as $$
begin
  new.other_id := coalesce(new.other_id, new.viewer_id);
  new.viewer_id := coalesce(new.viewer_id, new.other_id);
  return new;
end;
$$;
create or replace function public.bf_mirror_title_comments()
returns trigger language plpgsql set search_path = public as $$
begin
  new.author_id := coalesce(new.author_id, new.user_id);
  new.user_id := coalesce(new.user_id, new.author_id);
  if new.title_id is null and new.tmdb_id is not null then
    new.title_id := 'tmdb-' || case when new.media_type in ('tv','series','serie')
                                   then 'serie' else 'filme' end || '-' || new.tmdb_id::text;
  end if;
  if new.title_id ~ '^tmdb-(filme|serie)-[0-9]+$' then
    new.media_type := case when split_part(new.title_id,'-',2)='serie' then 'tv' else 'movie' end;
    new.tmdb_id := split_part(new.title_id,'-',3);
  end if;
  return new;
end;
$$;
create or replace function public.bf_mirror_reports()
returns trigger language plpgsql set search_path = public as $$
begin
  new.reported_id := coalesce(new.reported_id, new.target_id);
  new.target_id := coalesce(new.target_id, new.reported_id);
  new.target_type := coalesce(new.target_type, 'user');
  return new;
end;
$$;

drop trigger if exists bf_mirror_user_titles on public.user_titles;
create trigger bf_mirror_user_titles before insert or update on public.user_titles
  for each row execute function public.bf_mirror_user_titles();
drop trigger if exists bf_mirror_recommendations on public.recommendations;
create trigger bf_mirror_recommendations before insert or update on public.recommendations
  for each row execute function public.bf_mirror_recommendations();
drop trigger if exists bf_mirror_watch_sessions on public.watch_sessions;
create trigger bf_mirror_watch_sessions before insert or update on public.watch_sessions
  for each row execute function public.bf_mirror_watch_sessions();
drop trigger if exists bf_mirror_session_messages on public.session_messages;
create trigger bf_mirror_session_messages before insert or update on public.session_messages
  for each row execute function public.bf_mirror_session_messages();
drop trigger if exists bf_mirror_whatsapp_consents on public.whatsapp_consents;
create trigger bf_mirror_whatsapp_consents before insert or update on public.whatsapp_consents
  for each row execute function public.bf_mirror_whatsapp_consents();
drop trigger if exists bf_mirror_title_comments on public.title_comments;
create trigger bf_mirror_title_comments before insert or update on public.title_comments
  for each row execute function public.bf_mirror_title_comments();
drop trigger if exists bf_mirror_reports on public.reports;
create trigger bf_mirror_reports before insert or update on public.reports
  for each row execute function public.bf_mirror_reports();

-- updated_at automático.
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.bf_set_updated_at();
drop trigger if exists user_titles_set_updated_at on public.user_titles;
create trigger user_titles_set_updated_at before update on public.user_titles
  for each row execute function public.bf_set_updated_at();
drop trigger if exists watch_sessions_set_updated_at on public.watch_sessions;
create trigger watch_sessions_set_updated_at before update on public.watch_sessions
  for each row execute function public.bf_set_updated_at();
drop trigger if exists session_members_set_updated_at on public.session_members;
create trigger session_members_set_updated_at before update on public.session_members
  for each row execute function public.bf_set_updated_at();
drop trigger if exists private_contacts_set_updated_at on public.private_contacts;
create trigger private_contacts_set_updated_at before update on public.private_contacts
  for each row execute function public.bf_set_updated_at();
drop trigger if exists title_comments_set_updated_at on public.title_comments;
create trigger title_comments_set_updated_at before update on public.title_comments
  for each row execute function public.bf_set_updated_at();

-- Bloquear corta follows/WhatsApp nos dois sentidos.
create or replace function public.bf_on_block()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.follows
   where (follower_id=new.blocker_id and following_id=new.blocked_id)
      or (follower_id=new.blocked_id and following_id=new.blocker_id);
  delete from public.whatsapp_consents
   where (owner_id=new.blocker_id and coalesce(other_id,viewer_id)=new.blocked_id)
      or (owner_id=new.blocked_id and coalesce(other_id,viewer_id)=new.blocker_id);
  return new;
end;
$$;
drop trigger if exists blocks_cut_ties on public.blocks;
create trigger blocks_cut_ties after insert on public.blocks
  for each row execute function public.bf_on_block();

-- Anti-spam de comentários (30/hora), como no schema-v3.
create or replace function public.bf_title_comment_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.title_comments
       where coalesce(author_id,user_id)=coalesce(new.author_id,new.user_id)
         and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Muitos comentários em pouco tempo. Espere um pouco e tente de novo.';
  end if;
  return new;
end;
$$;
drop trigger if exists title_comments_rate_limit on public.title_comments;
create trigger title_comments_rate_limit before insert on public.title_comments
  for each row execute function public.bf_title_comment_rate_limit();
revoke execute on function public.bf_set_updated_at() from public, anon;
revoke execute on function public.bf_on_block() from public, anon;
revoke execute on function public.bf_title_comment_rate_limit() from public, anon;

-- ---------- 4. Backfill sem apagar nada ----------
update public.profiles set invisible = coalesce(is_private,false)
 where invisible is distinct from coalesce(is_private,false);
update public.user_titles set title_id = title_id where title_id is null and tmdb_id is not null;
update public.recommendations set recipient_id = recipient_id where recipient_id is null;
update public.watch_sessions set title_id = title_id where title_id is null and tmdb_id is not null;
update public.session_messages set sender_id = sender_id where sender_id is null;
update public.whatsapp_consents set other_id = other_id where other_id is null;
update public.title_comments set author_id = author_id where author_id is null;
update public.reports set reported_id = reported_id where reported_id is null;
update public.catalog_cache set atualizado_em = coalesce(criado_em, now());

-- Perfil para toda conta auth existente que ainda não tem
-- (era a causa provável do seguir recusado: FK sem perfil).
insert into public.profiles (id, username, display_name, avatar_url, is_private, invisible, taste)
select u.id, null,
       left(coalesce(nullif(u.raw_user_meta_data->>'full_name',''),
                     nullif(u.raw_user_meta_data->>'name',''), 'Cinéfilo'), 80),
       case when length(coalesce(u.raw_user_meta_data->>'avatar_url',
                                  u.raw_user_meta_data->>'picture','')) <= 500
            then coalesce(u.raw_user_meta_data->>'avatar_url',
                          u.raw_user_meta_data->>'picture','') else '' end,
       false, false, '{}'::jsonb
  from auth.users u
 where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

-- E perfil automático em todo login novo.
create or replace function public.bf_criar_perfil_auth()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, display_name, avatar_url, is_private, invisible, taste)
  values (new.id, null,
          left(coalesce(nullif(new.raw_user_meta_data->>'full_name',''),
                        nullif(new.raw_user_meta_data->>'name',''), 'Cinéfilo'), 80),
          case when length(coalesce(new.raw_user_meta_data->>'avatar_url',
                                     new.raw_user_meta_data->>'picture','')) <= 500
               then coalesce(new.raw_user_meta_data->>'avatar_url',
                             new.raw_user_meta_data->>'picture','') else '' end,
          false, false, '{}'::jsonb)
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.bf_criar_perfil_auth() from public, anon;
drop trigger if exists bf_criar_perfil_auth on auth.users;
create trigger bf_criar_perfil_auth after insert on auth.users
  for each row execute function public.bf_criar_perfil_auth();

-- ---------- 5. Unicidades que o PostgREST usa (on_conflict) ----------
create unique index if not exists bf_profiles_id_uidx on public.profiles(id);
create unique index if not exists bf_user_titles_user_title_uidx
  on public.user_titles(user_id, title_id);
create unique index if not exists bf_private_contacts_user_uidx
  on public.private_contacts(user_id);
create unique index if not exists bf_follows_pair_uidx
  on public.follows(follower_id, following_id);
create unique index if not exists bf_session_members_pair_uidx
  on public.session_members(session_id, user_id);
create unique index if not exists bf_whatsapp_consents_pair_uidx
  on public.whatsapp_consents(owner_id, other_id);
create unique index if not exists bf_blocks_pair_uidx
  on public.blocks(blocker_id, blocked_id);
create unique index if not exists bf_catalog_cache_chave_uidx
  on public.catalog_cache(chave);
create index if not exists bf_title_comments_title_created_idx
  on public.title_comments(title_id, created_at desc);
create index if not exists bf_recommendations_recipient_idx
  on public.recommendations(recipient_id, created_at desc);
create index if not exists bf_session_messages_session_idx
  on public.session_messages(session_id, created_at);

-- ---------- 6. RPCs de busca (parâmetros termo/email) ----------
create or replace function public.bf_normalizar_busca(p_texto text)
returns text language sql immutable set search_path = '' as $$
  select translate(lower(coalesce(p_texto,'')),
    'áàâãäéèêëíìîïóòôõöúùûüçñýÿ', 'aaaaaeeeeiiiiooooouuuucnyy');
$$;
-- DROP antes: a versão implantada pode ter parâmetro com
-- outro nome (p_termo/p_email); CREATE OR REPLACE não troca
-- nome de parâmetro. Recriar com termo/email, como o app chama.
drop function if exists public.bf_buscar_por_nome(text);
create function public.bf_buscar_por_nome(termo text)
returns table (id uuid, display_name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.avatar_url
    from public.profiles p
   where auth.uid() is not null
     and char_length(btrim(coalesce(termo,''))) between 2 and 80
     and p.id <> auth.uid()
     and coalesce(p.invisible,false) = false
     and coalesce(p.is_private,false) = false
     and not public.bf_is_blocked_pair(p.id, auth.uid())
     and position(public.bf_normalizar_busca(btrim(termo))
                  in public.bf_normalizar_busca(p.display_name)) > 0
   order by p.display_name asc
   limit 20;
$$;
drop function if exists public.bf_buscar_por_email(text);
create function public.bf_buscar_por_email(email text)
returns table (id uuid, display_name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.avatar_url
    from public.profiles p
    join auth.users u on u.id = p.id
   where auth.uid() is not null
     and char_length(btrim(coalesce(email,''))) between 3 and 254
     and lower(u.email) = lower(btrim(email))
     and ((coalesce(p.invisible,false)=false
           and coalesce(p.is_private,false)=false) or p.id = auth.uid())
     and (p.id = auth.uid()
          or not public.bf_is_blocked_pair(p.id, auth.uid()))
   limit 1;
$$;
revoke all on function public.bf_normalizar_busca(text) from public, anon, authenticated;
revoke all on function public.bf_buscar_por_nome(text) from public, anon;
revoke all on function public.bf_buscar_por_email(text) from public, anon;
grant execute on function public.bf_buscar_por_nome(text) to authenticated;
grant execute on function public.bf_buscar_por_email(text) to authenticated;

-- ---------- 7. RLS: substituir policies antigas ----------
-- Policy antiga desconhecida (permissiva ou restritiva) pode
-- bloquear o app; todas as das tabelas do app são recriadas.
do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies
            where schemaname='public' and tablename in
              ('profiles','user_titles','follows','recommendations',
               'watch_sessions','session_members','session_messages',
               'private_contacts','whatsapp_consents','blocks',
               'reports','title_comments','catalog_cache')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

alter table public.profiles enable row level security;
alter table public.user_titles enable row level security;
alter table public.follows enable row level security;
alter table public.recommendations enable row level security;
alter table public.watch_sessions enable row level security;
alter table public.session_members enable row level security;
alter table public.session_messages enable row level security;
alter table public.private_contacts enable row level security;
alter table public.whatsapp_consents enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.title_comments enable row level security;
alter table public.catalog_cache enable row level security;

create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid()
  or (coalesce(invisible,false)=false and coalesce(is_private,false)=false
      and not public.bf_is_blocked_pair(id, auth.uid())));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_delete on public.profiles for delete to authenticated
  using (id = auth.uid());

create policy user_titles_select on public.user_titles for select to authenticated using (
  user_id = auth.uid()
  or (exists (select 1 from public.profiles p where p.id=user_titles.user_id
                and coalesce(p.invisible,false)=false
                and coalesce(p.is_private,false)=false)
      and public.bf_are_mutual_follows(user_id, auth.uid())
      and not public.bf_is_blocked_pair(user_id, auth.uid())));
create policy user_titles_insert on public.user_titles for insert to authenticated
  with check (user_id = auth.uid());
create policy user_titles_update on public.user_titles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy user_titles_delete on public.user_titles for delete to authenticated
  using (user_id = auth.uid());

-- Seguir NÃO exige mutualidade: alvo visível, sem bloqueio,
-- sem seguir a si mesmo. É o primeiro follow que cria a amizade.
create policy follows_select on public.follows for select to authenticated using (
  follower_id = auth.uid() or following_id = auth.uid());
create policy follows_insert on public.follows for insert to authenticated with check (
  follower_id = auth.uid()
  and following_id <> auth.uid()
  and exists (select 1 from public.profiles p where p.id=follows.following_id
                and coalesce(p.invisible,false)=false
                and coalesce(p.is_private,false)=false)
  and not public.bf_is_blocked_pair(follower_id, following_id));
create policy follows_delete on public.follows for delete to authenticated
  using (follower_id = auth.uid());

create policy recommendations_select on public.recommendations for select to authenticated using (
  sender_id = auth.uid() or coalesce(recipient_id,receiver_id) = auth.uid());
create policy recommendations_insert on public.recommendations for insert to authenticated with check (
  sender_id = auth.uid()
  and public.bf_are_mutual_follows(sender_id, coalesce(recipient_id,receiver_id))
  and not public.bf_is_blocked_pair(sender_id, coalesce(recipient_id,receiver_id)));
create policy recommendations_update on public.recommendations for update to authenticated
  using (coalesce(recipient_id,receiver_id) = auth.uid())
  with check (coalesce(recipient_id,receiver_id) = auth.uid());

create policy watch_sessions_select on public.watch_sessions for select to authenticated using (
  host_id = auth.uid()
  or exists (select 1 from public.session_members m
              where m.session_id=watch_sessions.id and m.user_id=auth.uid()));
create policy watch_sessions_insert on public.watch_sessions for insert to authenticated
  with check (host_id = auth.uid());
create policy watch_sessions_update on public.watch_sessions for update to authenticated
  using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy watch_sessions_delete on public.watch_sessions for delete to authenticated
  using (host_id = auth.uid());

create policy session_members_select on public.session_members for select to authenticated using (
  user_id = auth.uid()
  or public.bf_is_session_host(session_id, auth.uid())
  or public.bf_is_session_member(session_id, auth.uid()));
create policy session_members_insert on public.session_members for insert to authenticated with check (
  public.bf_is_session_host(session_id, auth.uid())
  and (user_id = auth.uid() or public.bf_are_mutual_follows(user_id, auth.uid()))
  and not public.bf_is_blocked_pair(user_id, auth.uid()));
create policy session_members_update on public.session_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy session_members_delete on public.session_members for delete to authenticated using (
  (user_id = auth.uid() and not public.bf_is_session_host(session_id, auth.uid()))
  or (public.bf_is_session_host(session_id, auth.uid()) and user_id <> auth.uid()));

create policy session_messages_select on public.session_messages for select to authenticated using (
  public.bf_is_session_member(session_id, auth.uid()));
create policy session_messages_insert on public.session_messages for insert to authenticated with check (
  coalesce(sender_id,user_id) = auth.uid()
  and public.bf_is_session_member(session_id, auth.uid()));
create policy session_messages_delete on public.session_messages for delete to authenticated
  using (coalesce(sender_id,user_id) = auth.uid());

create policy whatsapp_consents_select on public.whatsapp_consents for select to authenticated using (
  owner_id = auth.uid() or coalesce(other_id,viewer_id) = auth.uid());
create policy whatsapp_consents_insert on public.whatsapp_consents for insert to authenticated with check (
  owner_id = auth.uid()
  and public.bf_are_mutual_follows(owner_id, coalesce(other_id,viewer_id))
  and not public.bf_is_blocked_pair(owner_id, coalesce(other_id,viewer_id)));
create policy whatsapp_consents_delete on public.whatsapp_consents for delete to authenticated
  using (owner_id = auth.uid());

create policy private_contacts_select on public.private_contacts for select to authenticated using (
  user_id = auth.uid()
  or (exists (select 1 from public.whatsapp_consents c
               where c.owner_id=private_contacts.user_id
                 and coalesce(c.other_id,c.viewer_id)=auth.uid())
      and exists (select 1 from public.whatsapp_consents c2
                   where c2.owner_id=auth.uid()
                     and coalesce(c2.other_id,c2.viewer_id)=private_contacts.user_id)));
create policy private_contacts_insert on public.private_contacts for insert to authenticated
  with check (user_id = auth.uid());
create policy private_contacts_update on public.private_contacts for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy private_contacts_delete on public.private_contacts for delete to authenticated
  using (user_id = auth.uid());

create policy blocks_select on public.blocks for select to authenticated
  using (blocker_id = auth.uid());
create policy blocks_insert on public.blocks for insert to authenticated
  with check (blocker_id = auth.uid() and blocked_id <> auth.uid());
create policy blocks_delete on public.blocks for delete to authenticated
  using (blocker_id = auth.uid());

create policy reports_select on public.reports for select to authenticated
  using (reporter_id = auth.uid());
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = auth.uid()
              and coalesce(reported_id,target_id) <> auth.uid());

create policy title_comments_select on public.title_comments for select to authenticated using (
  coalesce(author_id,user_id) = auth.uid()
  or (exists (select 1 from public.profiles p
               where p.id=coalesce(title_comments.author_id,title_comments.user_id)
                 and coalesce(p.invisible,false)=false
                 and coalesce(p.is_private,false)=false)
      and not public.bf_is_blocked_pair(
            coalesce(author_id,user_id), auth.uid())));
create policy title_comments_insert on public.title_comments for insert to authenticated with check (
  coalesce(author_id,user_id) = auth.uid()
  and exists (select 1 from public.profiles p where p.id=auth.uid()
                and coalesce(p.invisible,false)=false
                and coalesce(p.is_private,false)=false));
create policy title_comments_update on public.title_comments for update to authenticated
  using (coalesce(author_id,user_id) = auth.uid())
  with check (coalesce(author_id,user_id) = auth.uid()
  and exists (select 1 from public.profiles p where p.id=auth.uid()
                and coalesce(p.invisible,false)=false
                and coalesce(p.is_private,false)=false));
create policy title_comments_delete on public.title_comments for delete to authenticated
  using (coalesce(author_id,user_id) = auth.uid());
-- catalog_cache: sem policy pública de propósito (só service_role).

-- ---------- 8. Grants mínimos ----------
revoke all on table public.profiles, public.user_titles, public.follows,
  public.recommendations, public.watch_sessions, public.session_members,
  public.session_messages, public.private_contacts,
  public.whatsapp_consents, public.blocks, public.reports,
  public.title_comments from public, anon;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.user_titles to authenticated;
grant select, insert, delete on public.follows to authenticated;
grant select, insert, update on public.recommendations to authenticated;
grant select, insert, update, delete on public.watch_sessions to authenticated;
grant select, insert, update, delete on public.session_members to authenticated;
grant select, insert, delete on public.session_messages to authenticated;
grant select, insert, update, delete on public.private_contacts to authenticated;
grant select, insert, delete on public.whatsapp_consents to authenticated;
grant select, insert, delete on public.blocks to authenticated;
grant select, insert on public.reports to authenticated;
grant select, insert, update, delete on public.title_comments to authenticated;
revoke all on public.catalog_cache from public, anon, authenticated;
grant select, insert, update, delete on public.catalog_cache to service_role;

-- ---------- 9. Realtime ----------
alter table public.profiles replica identity full;
alter table public.user_titles replica identity full;
alter table public.follows replica identity full;
alter table public.recommendations replica identity full;
alter table public.watch_sessions replica identity full;
alter table public.session_members replica identity full;
alter table public.session_messages replica identity full;
alter table public.whatsapp_consents replica identity full;
alter table public.title_comments replica identity full;
do $$
declare t text;
begin
  foreach t in array array['profiles','user_titles','follows',
    'recommendations','watch_sessions','session_members',
    'session_messages','whatsapp_consents','title_comments']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
              when undefined_object then null;
    end;
  end loop;
end $$;

-- Conferência final (só leitura): contas auth x perfis.
select (select count(*) from auth.users) as contas_auth,
       (select count(*) from public.profiles) as perfis,
       (select count(*) from public.follows) as follows;
