-- ============================================================
-- Bora de Filme — schema v9 DIRETO e cirúrgico
-- ------------------------------------------------------------
-- Parte do diagnóstico REAL do banco (não dos schemas antigos):
--   profiles sem last_seen_at;
--   user_titles sem title_id/comment/favorite/watched_on;
--   title_comments sem title_id/spoiler/updated_at;
--   recommendations sem title_id/read_at;
--   watch_sessions sem title_id/starts_at/updated_at/note;
--   session_members sem created_at/updated_at;
--   session_messages sem sender_id;
--   whatsapp_consents sem other_id;
--   reports sem reported_id;
--   follows já correto, com vínculos mútuos existentes.
--
-- Só adiciona colunas, faz backfill dos pares antigo/novo,
-- relaxa NOT NULL que o app não consegue preencher, recria as
-- RPCs com os parâmetros exatos do app (termo/email) e reafirma
-- policies/grants mínimos. Não apaga tabela, coluna nem dado;
-- em especial, não toca nas linhas de follows.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- tabelas que o app usa (só cria se faltarem) ----------
create table if not exists public.profiles (
  id uuid primary key,
  display_name text,
  avatar_url text,
  taste jsonb not null default '{}'::jsonb,
  invisible boolean not null default false,
  is_private boolean not null default false,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_titles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  title_id text,
  status text,
  rating numeric,
  comment text,
  favorite boolean not null default false,
  watched_on text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.follows (
  follower_id uuid not null,
  following_id uuid not null,
  created_at timestamptz not null default now()
);

create table if not exists public.recommendations (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid,
  recipient_id uuid,
  title_id text,
  message text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.watch_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid,
  title_id text,
  note text,
  starts_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.session_members (
  id uuid primary key default gen_random_uuid(),
  session_id uuid,
  user_id uuid,
  status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.session_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid,
  sender_id uuid,
  body text,
  created_at timestamptz not null default now()
);

create table if not exists public.private_contacts (
  user_id uuid,
  whatsapp text,
  updated_at timestamptz not null default now()
);

create table if not exists public.whatsapp_consents (
  owner_id uuid,
  other_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.blocks (
  blocker_id uuid,
  blocked_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid,
  reported_id uuid,
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.title_comments (
  id uuid primary key default gen_random_uuid(),
  title_id text,
  author_id uuid,
  body text,
  spoiler boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.catalog_cache (
  chave text,
  payload jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

-- ---------- colunas faltantes (direto, uma a uma) ----------
alter table public.profiles
  add column if not exists last_seen_at timestamptz;

alter table public.user_titles
  add column if not exists title_id text,
  add column if not exists comment text,
  add column if not exists favorite boolean not null default false,
  add column if not exists watched_on text;

alter table public.title_comments
  add column if not exists title_id text,
  add column if not exists spoiler boolean not null default false,
  add column if not exists updated_at timestamptz;

alter table public.recommendations
  add column if not exists title_id text,
  add column if not exists read_at timestamptz;

alter table public.watch_sessions
  add column if not exists title_id text,
  add column if not exists starts_at timestamptz,
  add column if not exists updated_at timestamptz,
  add column if not exists note text;

alter table public.session_members
  add column if not exists created_at timestamptz,
  add column if not exists updated_at timestamptz;

alter table public.session_messages
  add column if not exists sender_id uuid;

alter table public.whatsapp_consents
  add column if not exists other_id uuid;

alter table public.reports
  add column if not exists reported_id uuid;

-- Demais colunas lidas/escritas pelo app e pela função catalogo.
-- Na prática já existem no diagnóstico; ficam garantidas sem
-- depender de nenhum schema antigo ter sido aplicado.
alter table public.profiles
  add column if not exists username text,
  add column if not exists display_name text,
  add column if not exists avatar_url text,
  add column if not exists bio text,
  add column if not exists fav_movie_genres text[],
  add column if not exists fav_tv_genres text[],
  add column if not exists disliked_movie_genres text[],
  add column if not exists disliked_tv_genres text[],
  add column if not exists invisible boolean not null default false,
  add column if not exists is_private boolean not null default false,
  add column if not exists taste jsonb not null default '{}'::jsonb,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.user_titles
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists user_id uuid,
  add column if not exists tmdb_id integer,
  add column if not exists media_type text,
  add column if not exists title text,
  add column if not exists poster_path text,
  add column if not exists status text,
  add column if not exists rating numeric,
  add column if not exists review text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists is_favorite boolean,
  add column if not exists watched_at timestamptz,
  add column if not exists release_year integer,
  add column if not exists genre_ids integer[];

alter table public.follows
  add column if not exists follower_id uuid,
  add column if not exists following_id uuid,
  add column if not exists created_at timestamptz not null default now();

alter table public.recommendations
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists from_user_id uuid,
  add column if not exists to_user_id uuid,
  add column if not exists tmdb_id integer,
  add column if not exists media_type text,
  add column if not exists title text,
  add column if not exists poster_path text,
  add column if not exists message text,
  add column if not exists status text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists sender_id uuid,
  add column if not exists recipient_id uuid,
  add column if not exists seen_at timestamptz;

alter table public.watch_sessions
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists host_id uuid,
  add column if not exists tmdb_id integer,
  add column if not exists media_type text,
  add column if not exists title text,
  add column if not exists scheduled_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists description text,
  add column if not exists status text,
  add column if not exists code text;

alter table public.session_members
  add column if not exists session_id uuid,
  add column if not exists user_id uuid,
  add column if not exists joined_at timestamptz,
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists role text,
  add column if not exists status text;

alter table public.session_messages
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists session_id uuid,
  add column if not exists author_id uuid,
  add column if not exists body text,
  add column if not exists created_at timestamptz not null default now();

alter table public.private_contacts
  add column if not exists user_id uuid,
  add column if not exists whatsapp text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.whatsapp_consents
  add column if not exists owner_id uuid,
  add column if not exists friend_id uuid,
  add column if not exists status text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.blocks
  add column if not exists blocker_id uuid,
  add column if not exists blocked_id uuid,
  add column if not exists created_at timestamptz not null default now();

alter table public.reports
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists reporter_id uuid,
  add column if not exists reported_user_id uuid,
  add column if not exists content_type text,
  add column if not exists content_id text,
  add column if not exists reason text,
  add column if not exists status text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists details text;

alter table public.title_comments
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists tmdb_id integer,
  add column if not exists media_type text,
  add column if not exists author_id uuid,
  add column if not exists body text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists title text,
  add column if not exists poster_path text,
  add column if not exists rating numeric;

alter table public.catalog_cache
  add column if not exists chave text,
  add column if not exists payload jsonb not null default '{}'::jsonb,
  add column if not exists atualizado_em timestamptz not null default now();

-- ---------- NOT NULL incompatível com o que o app envia ----------
-- O app só envia as colunas novas; as legadas precisam aceitar
-- null (os espelhos abaixo preenchem quando dá).
alter table public.profiles
  alter column username drop not null,
  alter column display_name drop not null,
  alter column avatar_url drop not null,
  alter column bio drop not null,
  alter column fav_movie_genres drop not null,
  alter column fav_tv_genres drop not null,
  alter column disliked_movie_genres drop not null,
  alter column disliked_tv_genres drop not null,
  alter column taste drop not null,
  alter column last_seen_at drop not null;

alter table public.user_titles
  alter column tmdb_id drop not null,
  alter column media_type drop not null,
  alter column title drop not null,
  alter column poster_path drop not null,
  alter column status drop not null,
  alter column rating drop not null,
  alter column review drop not null,
  alter column comment drop not null,
  alter column watched_on drop not null,
  alter column is_favorite drop not null,
  alter column watched_at drop not null,
  alter column release_year drop not null,
  alter column genre_ids drop not null;

alter table public.title_comments
  alter column tmdb_id drop not null,
  alter column media_type drop not null,
  alter column title drop not null,
  alter column poster_path drop not null,
  alter column rating drop not null,
  alter column title_id drop not null,
  alter column updated_at drop not null;

alter table public.recommendations
  alter column from_user_id drop not null,
  alter column to_user_id drop not null,
  alter column tmdb_id drop not null,
  alter column media_type drop not null,
  alter column title drop not null,
  alter column poster_path drop not null,
  alter column message drop not null,
  alter column status drop not null,
  alter column seen_at drop not null,
  alter column title_id drop not null,
  alter column read_at drop not null;

alter table public.watch_sessions
  alter column tmdb_id drop not null,
  alter column media_type drop not null,
  alter column title drop not null,
  alter column scheduled_at drop not null,
  alter column description drop not null,
  alter column status drop not null,
  alter column code drop not null,
  alter column title_id drop not null,
  alter column starts_at drop not null,
  alter column updated_at drop not null,
  alter column note drop not null;

alter table public.session_members
  alter column joined_at drop not null,
  alter column role drop not null,
  alter column status drop not null,
  alter column created_at drop not null,
  alter column updated_at drop not null;

alter table public.session_messages
  alter column author_id drop not null,
  alter column sender_id drop not null,
  alter column body drop not null;

alter table public.private_contacts
  alter column whatsapp drop not null;

alter table public.whatsapp_consents
  alter column friend_id drop not null,
  alter column status drop not null,
  alter column other_id drop not null;

alter table public.reports
  alter column reported_user_id drop not null,
  alter column content_type drop not null,
  alter column content_id drop not null,
  alter column reason drop not null,
  alter column status drop not null,
  alter column details drop not null,
  alter column reported_id drop not null;

-- ---------- defaults para o que o app não envia ----------
alter table public.profiles
  alter column taste set default '{}'::jsonb,
  alter column invisible set default false,
  alter column is_private set default false,
  alter column created_at set default now(),
  alter column updated_at set default now();

alter table public.user_titles
  alter column id set default gen_random_uuid(),
  alter column favorite set default false,
  alter column created_at set default now(),
  alter column updated_at set default now();

alter table public.follows
  alter column created_at set default now();

alter table public.recommendations
  alter column id set default gen_random_uuid(),
  alter column created_at set default now();

alter table public.watch_sessions
  alter column id set default gen_random_uuid(),
  alter column created_at set default now(),
  alter column updated_at set default now();

alter table public.session_members
  alter column id set default gen_random_uuid(),
  alter column joined_at set default now(),
  alter column created_at set default now(),
  alter column updated_at set default now();

alter table public.session_messages
  alter column id set default gen_random_uuid(),
  alter column created_at set default now();

alter table public.private_contacts
  alter column updated_at set default now();

alter table public.whatsapp_consents
  alter column created_at set default now(),
  alter column updated_at set default now();

alter table public.blocks
  alter column created_at set default now();

alter table public.reports
  alter column id set default gen_random_uuid(),
  alter column created_at set default now();

alter table public.title_comments
  alter column id set default gen_random_uuid(),
  alter column spoiler set default false,
  alter column created_at set default now(),
  alter column updated_at set default now();

alter table public.catalog_cache
  alter column atualizado_em set default now();

-- ---------- backfills antigo -> novo (sem apagar nada) ----------
update public.profiles
   set taste = coalesce(taste, '{}'::jsonb),
       invisible = coalesce(invisible, false) or coalesce(is_private, false),
       is_private = coalesce(invisible, false) or coalesce(is_private, false),
       display_name = coalesce(nullif(display_name, ''), 'Cinéfilo'),
       avatar_url = coalesce(avatar_url, ''),
       updated_at = coalesce(updated_at, created_at, now());

update public.user_titles
   set title_id = 'tmdb-'
         || case when lower(media_type) in ('tv', 'series', 'serie', 'série')
                 then 'serie' else 'filme' end
         || '-' || tmdb_id::text
 where title_id is null
   and tmdb_id is not null
   and media_type is not null;

update public.user_titles
   set comment = coalesce(comment, review),
       review = coalesce(review, comment),
       favorite = coalesce(favorite, is_favorite, false),
       is_favorite = coalesce(is_favorite, favorite, false),
       status = case
         when status in ('watched', 'assistido') then 'assisti'
         when status in ('want_to_watch', 'watchlist', 'quero_assistir')
           then 'quero'
         else status
       end,
       created_at = coalesce(created_at, updated_at, now()),
       updated_at = coalesce(updated_at, created_at, now());

update public.title_comments
   set title_id = 'tmdb-'
         || case when lower(media_type) in ('tv', 'series', 'serie', 'série')
                 then 'serie' else 'filme' end
         || '-' || tmdb_id::text
 where title_id is null
   and tmdb_id is not null
   and media_type is not null;

update public.title_comments
   set spoiler = coalesce(spoiler, false),
       created_at = coalesce(created_at, updated_at, now()),
       updated_at = coalesce(updated_at, created_at, now());

update public.recommendations
   set title_id = 'tmdb-'
         || case when lower(media_type) in ('tv', 'series', 'serie', 'série')
                 then 'serie' else 'filme' end
         || '-' || tmdb_id::text
 where title_id is null
   and tmdb_id is not null
   and media_type is not null;

update public.recommendations
   set sender_id = coalesce(sender_id, from_user_id),
       from_user_id = coalesce(from_user_id, sender_id),
       recipient_id = coalesce(recipient_id, to_user_id),
       to_user_id = coalesce(to_user_id, recipient_id),
       read_at = coalesce(read_at, seen_at),
       seen_at = coalesce(seen_at, read_at),
       created_at = coalesce(created_at, now());

update public.watch_sessions
   set title_id = 'tmdb-'
         || case when lower(media_type) in ('tv', 'series', 'serie', 'série')
                 then 'serie' else 'filme' end
         || '-' || tmdb_id::text
 where title_id is null
   and tmdb_id is not null
   and media_type is not null;

update public.watch_sessions
   set starts_at = coalesce(starts_at, scheduled_at),
       scheduled_at = coalesce(scheduled_at, starts_at),
       note = coalesce(note, description),
       description = coalesce(description, note),
       created_at = coalesce(created_at, updated_at, now()),
       updated_at = coalesce(updated_at, created_at, now());

update public.session_members
   set joined_at = coalesce(joined_at, created_at, now()),
       created_at = coalesce(created_at, joined_at, now()),
       updated_at = coalesce(updated_at, created_at, joined_at, now());

update public.session_messages
   set sender_id = coalesce(sender_id, author_id),
       author_id = coalesce(author_id, sender_id),
       created_at = coalesce(created_at, now());

update public.whatsapp_consents
   set other_id = coalesce(other_id, friend_id),
       friend_id = coalesce(friend_id, other_id),
       created_at = coalesce(created_at, updated_at, now()),
       updated_at = coalesce(updated_at, created_at, now());

update public.reports
   set reported_id = coalesce(reported_id, reported_user_id),
       reported_user_id = coalesce(reported_user_id, reported_id),
       created_at = coalesce(created_at, now());

update public.private_contacts
   set updated_at = coalesce(updated_at, now());

update public.blocks
   set created_at = coalesce(created_at, now());

update public.catalog_cache
   set atualizado_em = coalesce(atualizado_em, now());

-- ---------- espelhos para inserts futuros do app ----------
-- O app escreve só as colunas novas; o trigger preenche as
-- legadas (e vice-versa) para nenhum insert tropeçar nelas.
create or replace function public.bf_v9_espelhar()
returns trigger
language plpgsql set search_path = public
as $$
begin
  -- Em UPDATE, o lado que mudou manda no outro (inclusive para
  -- null/false: desligar invisível ou apagar comentário não
  -- pode ressuscitar pelo campo legado). Em INSERT, coalesce.
  if tg_table_name = 'profiles' then
    if tg_op = 'UPDATE' and new.invisible is distinct from old.invisible
       and new.is_private is not distinct from old.is_private then
      new.is_private := coalesce(new.invisible, false);
    elsif tg_op = 'UPDATE' and new.is_private is distinct from old.is_private
       and new.invisible is not distinct from old.invisible then
      new.invisible := coalesce(new.is_private, false);
    else
      new.invisible := coalesce(new.invisible, false)
                       or coalesce(new.is_private, false);
      new.is_private := new.invisible;
    end if;
    new.taste := coalesce(new.taste, '{}'::jsonb);
  elsif tg_table_name = 'user_titles' then
    if tg_op = 'UPDATE' and new.comment is distinct from old.comment
       and new.review is not distinct from old.review then
      new.review := new.comment;
    elsif tg_op = 'UPDATE' and new.review is distinct from old.review
       and new.comment is not distinct from old.comment then
      new.comment := new.review;
    else
      new.comment := coalesce(new.comment, new.review);
      new.review := coalesce(new.review, new.comment);
    end if;
    if tg_op = 'UPDATE' and new.favorite is distinct from old.favorite
       and new.is_favorite is not distinct from old.is_favorite then
      new.is_favorite := coalesce(new.favorite, false);
    elsif tg_op = 'UPDATE' and new.is_favorite is distinct from old.is_favorite
       and new.favorite is not distinct from old.favorite then
      new.favorite := coalesce(new.is_favorite, false);
    else
      new.favorite := coalesce(new.favorite, new.is_favorite, false);
      new.is_favorite := coalesce(new.is_favorite, new.favorite, false);
    end if;
    if new.title_id is null and new.tmdb_id is not null
       and new.media_type is not null then
      new.title_id := 'tmdb-'
        || case when lower(new.media_type)
                     in ('tv', 'series', 'serie', 'série')
                then 'serie' else 'filme' end
        || '-' || new.tmdb_id::text;
    end if;
    if new.tmdb_id is null and new.title_id ~ '^tmdb-(filme|serie)-[0-9]+$' then
      new.media_type := coalesce(new.media_type,
        case when new.title_id like 'tmdb-serie-%' then 'tv' else 'movie' end);
      new.tmdb_id := split_part(new.title_id, '-', 3)::integer;
    end if;
  elsif tg_table_name = 'title_comments' then
    new.spoiler := coalesce(new.spoiler, false);
    if new.title_id is null and new.tmdb_id is not null
       and new.media_type is not null then
      new.title_id := 'tmdb-'
        || case when lower(new.media_type)
                     in ('tv', 'series', 'serie', 'série')
                then 'serie' else 'filme' end
        || '-' || new.tmdb_id::text;
    end if;
    if new.tmdb_id is null and new.title_id ~ '^tmdb-(filme|serie)-[0-9]+$' then
      new.media_type := coalesce(new.media_type,
        case when new.title_id like 'tmdb-serie-%' then 'tv' else 'movie' end);
      new.tmdb_id := split_part(new.title_id, '-', 3)::integer;
    end if;
  elsif tg_table_name = 'recommendations' then
    new.sender_id := coalesce(new.sender_id, new.from_user_id);
    new.from_user_id := coalesce(new.from_user_id, new.sender_id);
    new.recipient_id := coalesce(new.recipient_id, new.to_user_id);
    new.to_user_id := coalesce(new.to_user_id, new.recipient_id);
    if tg_op = 'UPDATE' and new.read_at is distinct from old.read_at
       and new.seen_at is not distinct from old.seen_at then
      new.seen_at := new.read_at;
    elsif tg_op = 'UPDATE' and new.seen_at is distinct from old.seen_at
       and new.read_at is not distinct from old.read_at then
      new.read_at := new.seen_at;
    else
      new.read_at := coalesce(new.read_at, new.seen_at);
      new.seen_at := coalesce(new.seen_at, new.read_at);
    end if;
    if new.title_id is null and new.tmdb_id is not null
       and new.media_type is not null then
      new.title_id := 'tmdb-'
        || case when lower(new.media_type)
                     in ('tv', 'series', 'serie', 'série')
                then 'serie' else 'filme' end
        || '-' || new.tmdb_id::text;
    end if;
    if new.tmdb_id is null and new.title_id ~ '^tmdb-(filme|serie)-[0-9]+$' then
      new.media_type := coalesce(new.media_type,
        case when new.title_id like 'tmdb-serie-%' then 'tv' else 'movie' end);
      new.tmdb_id := split_part(new.title_id, '-', 3)::integer;
    end if;
  elsif tg_table_name = 'watch_sessions' then
    if tg_op = 'UPDATE' and new.starts_at is distinct from old.starts_at
       and new.scheduled_at is not distinct from old.scheduled_at then
      new.scheduled_at := new.starts_at;
    elsif tg_op = 'UPDATE' and new.scheduled_at is distinct from old.scheduled_at
       and new.starts_at is not distinct from old.starts_at then
      new.starts_at := new.scheduled_at;
    else
      new.starts_at := coalesce(new.starts_at, new.scheduled_at);
      new.scheduled_at := coalesce(new.scheduled_at, new.starts_at);
    end if;
    if tg_op = 'UPDATE' and new.note is distinct from old.note
       and new.description is not distinct from old.description then
      new.description := new.note;
    elsif tg_op = 'UPDATE' and new.description is distinct from old.description
       and new.note is not distinct from old.note then
      new.note := new.description;
    else
      new.note := coalesce(new.note, new.description);
      new.description := coalesce(new.description, new.note);
    end if;
    if new.title_id is null and new.tmdb_id is not null
       and new.media_type is not null then
      new.title_id := 'tmdb-'
        || case when lower(new.media_type)
                     in ('tv', 'series', 'serie', 'série')
                then 'serie' else 'filme' end
        || '-' || new.tmdb_id::text;
    end if;
    if new.tmdb_id is null and new.title_id ~ '^tmdb-(filme|serie)-[0-9]+$' then
      new.media_type := coalesce(new.media_type,
        case when new.title_id like 'tmdb-serie-%' then 'tv' else 'movie' end);
      new.tmdb_id := split_part(new.title_id, '-', 3)::integer;
    end if;
  elsif tg_table_name = 'session_members' then
    new.joined_at := coalesce(new.joined_at, new.created_at, now());
    new.created_at := coalesce(new.created_at, new.joined_at, now());
  elsif tg_table_name = 'session_messages' then
    new.sender_id := coalesce(new.sender_id, new.author_id);
    new.author_id := coalesce(new.author_id, new.sender_id);
  elsif tg_table_name = 'whatsapp_consents' then
    new.other_id := coalesce(new.other_id, new.friend_id);
    new.friend_id := coalesce(new.friend_id, new.other_id);
  elsif tg_table_name = 'reports' then
    new.reported_id := coalesce(new.reported_id, new.reported_user_id);
    new.reported_user_id := coalesce(new.reported_user_id, new.reported_id);
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_v9_espelhar on public.profiles;
create trigger profiles_v9_espelhar
  before insert or update on public.profiles
  for each row execute function public.bf_v9_espelhar();
drop trigger if exists user_titles_v9_espelhar on public.user_titles;
create trigger user_titles_v9_espelhar
  before insert or update on public.user_titles
  for each row execute function public.bf_v9_espelhar();
drop trigger if exists title_comments_v9_espelhar on public.title_comments;
create trigger title_comments_v9_espelhar
  before insert or update on public.title_comments
  for each row execute function public.bf_v9_espelhar();
drop trigger if exists recommendations_v9_espelhar on public.recommendations;
create trigger recommendations_v9_espelhar
  before insert or update on public.recommendations
  for each row execute function public.bf_v9_espelhar();
drop trigger if exists watch_sessions_v9_espelhar on public.watch_sessions;
create trigger watch_sessions_v9_espelhar
  before insert or update on public.watch_sessions
  for each row execute function public.bf_v9_espelhar();
drop trigger if exists session_members_v9_espelhar on public.session_members;
create trigger session_members_v9_espelhar
  before insert or update on public.session_members
  for each row execute function public.bf_v9_espelhar();
drop trigger if exists session_messages_v9_espelhar on public.session_messages;
create trigger session_messages_v9_espelhar
  before insert or update on public.session_messages
  for each row execute function public.bf_v9_espelhar();
drop trigger if exists whatsapp_consents_v9_espelhar on public.whatsapp_consents;
create trigger whatsapp_consents_v9_espelhar
  before insert or update on public.whatsapp_consents
  for each row execute function public.bf_v9_espelhar();
drop trigger if exists reports_v9_espelhar on public.reports;
create trigger reports_v9_espelhar
  before insert or update on public.reports
  for each row execute function public.bf_v9_espelhar();

-- updated_at automático onde o app espera carimbo fresco.
create or replace function public.bf_set_updated_at()
returns trigger
language plpgsql set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.bf_set_updated_at();
drop trigger if exists user_titles_set_updated_at on public.user_titles;
create trigger user_titles_set_updated_at
  before update on public.user_titles
  for each row execute function public.bf_set_updated_at();
drop trigger if exists watch_sessions_set_updated_at on public.watch_sessions;
create trigger watch_sessions_set_updated_at
  before update on public.watch_sessions
  for each row execute function public.bf_set_updated_at();
drop trigger if exists session_members_set_updated_at on public.session_members;
create trigger session_members_set_updated_at
  before update on public.session_members
  for each row execute function public.bf_set_updated_at();
drop trigger if exists private_contacts_set_updated_at on public.private_contacts;
create trigger private_contacts_set_updated_at
  before update on public.private_contacts
  for each row execute function public.bf_set_updated_at();
drop trigger if exists whatsapp_consents_set_updated_at on public.whatsapp_consents;
create trigger whatsapp_consents_set_updated_at
  before update on public.whatsapp_consents
  for each row execute function public.bf_set_updated_at();
drop trigger if exists title_comments_set_updated_at on public.title_comments;
create trigger title_comments_set_updated_at
  before update on public.title_comments
  for each row execute function public.bf_set_updated_at();

-- ---------- unicidades para on_conflict do app ----------
-- Só cria se não houver duplicidade: duplicado não é apagado
-- nem mesclado à força; fica o NOTICE para tratar à mão.
do $$
begin
  if not exists (
    select 1 from public.profiles
     where id is not null group by id having count(*) > 1
  ) then
    create unique index if not exists profiles_id_v9_uidx
      on public.profiles (id);
  else
    raise notice 'profiles.id duplicado: unicidade v9 não criada';
  end if;

  if not exists (
    select 1 from public.user_titles
     where user_id is not null and title_id is not null
     group by user_id, title_id having count(*) > 1
  ) then
    create unique index if not exists user_titles_user_title_v9_uidx
      on public.user_titles (user_id, title_id);
  else
    raise notice 'user_titles duplicado: unicidade v9 não criada';
  end if;

  if not exists (
    select 1 from public.private_contacts
     where user_id is not null group by user_id having count(*) > 1
  ) then
    create unique index if not exists private_contacts_user_v9_uidx
      on public.private_contacts (user_id);
  else
    raise notice 'private_contacts duplicado: unicidade v9 não criada';
  end if;

  if not exists (
    select 1 from public.catalog_cache
     where chave is not null group by chave having count(*) > 1
  ) then
    create unique index if not exists catalog_cache_chave_v9_uidx
      on public.catalog_cache (chave);
  else
    raise notice 'catalog_cache duplicado: unicidade v9 não criada';
  end if;

  if not exists (
    select 1 from public.follows
     where follower_id is not null and following_id is not null
     group by follower_id, following_id having count(*) > 1
  ) then
    create unique index if not exists follows_pair_v9_uidx
      on public.follows (follower_id, following_id);
  else
    raise notice 'follows duplicado: unicidade v9 não criada';
  end if;

  if not exists (
    select 1 from public.whatsapp_consents
     where owner_id is not null and other_id is not null
     group by owner_id, other_id having count(*) > 1
  ) then
    create unique index if not exists whatsapp_consents_pair_v9_uidx
      on public.whatsapp_consents (owner_id, other_id);
  else
    raise notice 'whatsapp_consents duplicado: unicidade v9 não criada';
  end if;

  if not exists (
    select 1 from public.session_members
     where session_id is not null and user_id is not null
     group by session_id, user_id having count(*) > 1
  ) then
    create unique index if not exists session_members_pair_v9_uidx
      on public.session_members (session_id, user_id);
  else
    raise notice 'session_members duplicado: unicidade v9 não criada';
  end if;
end;
$$;

create index if not exists profiles_display_name_lower_idx
  on public.profiles (lower(display_name));
create index if not exists user_titles_user_status_idx
  on public.user_titles (user_id, status);
create index if not exists follows_following_idx
  on public.follows (following_id);
create index if not exists recommendations_recipient_idx
  on public.recommendations (recipient_id, created_at desc);
create index if not exists watch_sessions_starts_at_idx
  on public.watch_sessions (starts_at);
create index if not exists session_members_user_idx
  on public.session_members (user_id);
create index if not exists session_messages_session_idx
  on public.session_messages (session_id, created_at);
create index if not exists title_comments_title_created_idx
  on public.title_comments (title_id, created_at desc);

-- FK com o nome que o PostgREST usa no embed dos comentários.
do $$
begin
  alter table public.title_comments
    add constraint title_comments_author_id_fkey
    foreign key (author_id) references public.profiles (id)
    on delete cascade not valid;
exception
  when duplicate_object then null;
end;
$$;

-- ---------- funções: derrubar antes de recriar ----------
-- CREATE OR REPLACE não muda tipo de retorno nem nome de parâmetro
-- (ERROR 42P13: cannot change return type of existing function).
-- As RPCs reais de busca tinham outro retorno/parâmetros, então
-- TODAS as funções recriadas abaixo são derrubadas antes. Policies
-- que dependem delas saem primeiro e são recriadas na seção de
-- RLS logo depois; nenhum dado é tocado.
do $$
declare
  r record;
begin
  for r in
    select policyname, tablename
      from pg_policies
     where schemaname = 'public'
       and tablename in ('profiles', 'user_titles', 'follows',
         'recommendations', 'watch_sessions', 'session_members',
         'session_messages', 'private_contacts', 'whatsapp_consents',
         'blocks', 'reports', 'title_comments')
  loop
    execute format('drop policy if exists %I on public.%I',
                   r.policyname, r.tablename);
  end loop;
end;
$$;

drop function if exists public.bf_buscar_por_nome(text);
drop function if exists public.bf_buscar_por_email(text);
drop function if exists public.bf_normalizar_busca(text);
drop function if exists public.bf_are_mutual_follows(uuid, uuid);
drop function if exists public.bf_is_blocked_pair(uuid, uuid);
drop function if exists public.bf_is_session_member(uuid, uuid);
drop function if exists public.bf_is_session_host(uuid, uuid);

-- ---------- funções auxiliares das policies ----------
create or replace function public.bf_are_mutual_follows(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.follows
                  where follower_id = a and following_id = b)
     and exists (select 1 from public.follows
                  where follower_id = b and following_id = a);
$$;

create or replace function public.bf_is_blocked_pair(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.blocks
                  where (blocker_id = a and blocked_id = b)
                     or (blocker_id = b and blocked_id = a));
$$;

create or replace function public.bf_is_session_member(p_session uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.session_members
                  where session_id = p_session
                    and user_id = p_user
                    and status in ('invited', 'confirmed'))
      or exists (select 1 from public.watch_sessions
                  where id = p_session and host_id = p_user);
$$;

create or replace function public.bf_is_session_host(p_session uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.watch_sessions
                  where id = p_session and host_id = p_user);
$$;

-- ---------- RPCs de busca de amigos ----------
-- As reais tinham p_email/p_query; o app chama email/termo.
-- Derruba qualquer assinatura (text) e recria com o nome exato.
drop function if exists public.bf_buscar_por_nome(text);
drop function if exists public.bf_buscar_por_email(text);

create or replace function public.bf_normalizar_busca(p_texto text)
returns text
language sql immutable set search_path = ''
as $$
  select translate(
    lower(coalesce(p_texto, '')),
    'áàâãäéèêëíìîïóòôõöúùûüçñýÿ',
    'aaaaaeeeeiiiiooooouuuucnyy'
  );
$$;

create function public.bf_buscar_por_nome(termo text)
returns table (id uuid, display_name text, avatar_url text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.display_name, p.avatar_url
    from public.profiles p
   where auth.uid() is not null
     and char_length(btrim(coalesce(termo, ''))) between 2 and 80
     and p.id <> auth.uid()
     and coalesce(p.invisible, false) = false
     and coalesce(p.is_private, false) = false
     and not public.bf_is_blocked_pair(p.id, auth.uid())
     and position(
           public.bf_normalizar_busca(btrim(termo))
           in public.bf_normalizar_busca(p.display_name)
         ) > 0
   order by p.display_name asc
   limit 20;
$$;

create function public.bf_buscar_por_email(email text)
returns table (id uuid, display_name text, avatar_url text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.display_name, p.avatar_url
    from public.profiles p
    join auth.users u on u.id = p.id
   where auth.uid() is not null
     and char_length(btrim(coalesce(email, ''))) between 3 and 254
     and lower(u.email) = lower(btrim(email))
     and ((coalesce(p.invisible, false) = false
           and coalesce(p.is_private, false) = false)
          or p.id = auth.uid())
     and (p.id = auth.uid()
          or not public.bf_is_blocked_pair(p.id, auth.uid()))
   limit 1;
$$;

-- ---------- RLS + policies mínimas ----------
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

-- Policies legadas conhecidas saem para não valerem em paralelo
-- (policy permissiva antiga somaria com a nova e furaria a regra).
drop policy if exists profiles_select_visible on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists profiles_delete_own on public.profiles;
drop policy if exists user_titles_select_visible on public.user_titles;
drop policy if exists user_titles_insert_own on public.user_titles;
drop policy if exists user_titles_update_own on public.user_titles;
drop policy if exists user_titles_delete_own on public.user_titles;
drop policy if exists follows_select_visible on public.follows;
drop policy if exists follows_insert_own on public.follows;
drop policy if exists follows_delete_own on public.follows;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated using (
    id = auth.uid()
    or (coalesce(invisible, false) = false
        and coalesce(is_private, false) = false
        and not public.bf_is_blocked_pair(id, auth.uid()))
  );
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles
  for insert to authenticated with check (id = auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles
  for delete to authenticated using (id = auth.uid());

drop policy if exists user_titles_select on public.user_titles;
create policy user_titles_select on public.user_titles
  for select to authenticated using (
    user_id = auth.uid()
    or (exists (select 1 from public.profiles p
                 where p.id = user_titles.user_id
                   and coalesce(p.invisible, false) = false
                   and coalesce(p.is_private, false) = false)
        and public.bf_are_mutual_follows(user_id, auth.uid())
        and not public.bf_is_blocked_pair(user_id, auth.uid()))
  );
drop policy if exists user_titles_insert on public.user_titles;
create policy user_titles_insert on public.user_titles
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists user_titles_update on public.user_titles;
create policy user_titles_update on public.user_titles
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists user_titles_delete on public.user_titles;
create policy user_titles_delete on public.user_titles
  for delete to authenticated using (user_id = auth.uid());

-- Seguir não exige mutualidade prévia; só perfil visível,
-- sem bloqueio e sem seguir a si mesmo.
drop policy if exists follows_select on public.follows;
create policy follows_select on public.follows
  for select to authenticated using (
    follower_id = auth.uid() or following_id = auth.uid()
  );
drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows
  for insert to authenticated with check (
    follower_id = auth.uid()
    and following_id <> auth.uid()
    and exists (select 1 from public.profiles p
                 where p.id = follows.following_id
                   and coalesce(p.invisible, false) = false
                   and coalesce(p.is_private, false) = false)
    and not public.bf_is_blocked_pair(follower_id, following_id)
  );
drop policy if exists follows_delete on public.follows;
create policy follows_delete on public.follows
  for delete to authenticated using (follower_id = auth.uid());

drop policy if exists recommendations_select on public.recommendations;
create policy recommendations_select on public.recommendations
  for select to authenticated using (
    sender_id = auth.uid() or recipient_id = auth.uid()
  );
drop policy if exists recommendations_insert on public.recommendations;
create policy recommendations_insert on public.recommendations
  for insert to authenticated with check (
    sender_id = auth.uid()
    and public.bf_are_mutual_follows(sender_id, recipient_id)
    and not public.bf_is_blocked_pair(sender_id, recipient_id)
  );
drop policy if exists recommendations_update on public.recommendations;
create policy recommendations_update on public.recommendations
  for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

drop policy if exists watch_sessions_select on public.watch_sessions;
create policy watch_sessions_select on public.watch_sessions
  for select to authenticated using (
    host_id = auth.uid()
    or exists (select 1 from public.session_members m
                where m.session_id = watch_sessions.id
                  and m.user_id = auth.uid())
  );
drop policy if exists watch_sessions_insert on public.watch_sessions;
create policy watch_sessions_insert on public.watch_sessions
  for insert to authenticated with check (host_id = auth.uid());
drop policy if exists watch_sessions_update on public.watch_sessions;
create policy watch_sessions_update on public.watch_sessions
  for update to authenticated
  using (host_id = auth.uid()) with check (host_id = auth.uid());
drop policy if exists watch_sessions_delete on public.watch_sessions;
create policy watch_sessions_delete on public.watch_sessions
  for delete to authenticated using (host_id = auth.uid());

drop policy if exists session_members_select on public.session_members;
create policy session_members_select on public.session_members
  for select to authenticated using (
    user_id = auth.uid()
    or public.bf_is_session_host(session_id, auth.uid())
    or public.bf_is_session_member(session_id, auth.uid())
  );
drop policy if exists session_members_insert on public.session_members;
create policy session_members_insert on public.session_members
  for insert to authenticated with check (
    public.bf_is_session_host(session_id, auth.uid())
    and (user_id = auth.uid()
         or public.bf_are_mutual_follows(user_id, auth.uid()))
    and not public.bf_is_blocked_pair(user_id, auth.uid())
  );
drop policy if exists session_members_update on public.session_members;
create policy session_members_update on public.session_members
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists session_members_delete on public.session_members;
create policy session_members_delete on public.session_members
  for delete to authenticated using (
    (user_id = auth.uid()
     and not public.bf_is_session_host(session_id, auth.uid()))
    or (public.bf_is_session_host(session_id, auth.uid())
        and user_id <> auth.uid())
  );

drop policy if exists session_messages_select on public.session_messages;
create policy session_messages_select on public.session_messages
  for select to authenticated using (
    public.bf_is_session_member(session_id, auth.uid())
  );
drop policy if exists session_messages_insert on public.session_messages;
create policy session_messages_insert on public.session_messages
  for insert to authenticated with check (
    sender_id = auth.uid()
    and public.bf_is_session_member(session_id, auth.uid())
  );
drop policy if exists session_messages_delete on public.session_messages;
create policy session_messages_delete on public.session_messages
  for delete to authenticated using (sender_id = auth.uid());

drop policy if exists whatsapp_consents_select on public.whatsapp_consents;
create policy whatsapp_consents_select on public.whatsapp_consents
  for select to authenticated using (
    owner_id = auth.uid() or other_id = auth.uid()
  );
drop policy if exists whatsapp_consents_insert on public.whatsapp_consents;
create policy whatsapp_consents_insert on public.whatsapp_consents
  for insert to authenticated with check (
    owner_id = auth.uid()
    and public.bf_are_mutual_follows(owner_id, other_id)
    and not public.bf_is_blocked_pair(owner_id, other_id)
  );
drop policy if exists whatsapp_consents_delete on public.whatsapp_consents;
create policy whatsapp_consents_delete on public.whatsapp_consents
  for delete to authenticated using (owner_id = auth.uid());

drop policy if exists private_contacts_select on public.private_contacts;
create policy private_contacts_select on public.private_contacts
  for select to authenticated using (
    user_id = auth.uid()
    or (exists (select 1 from public.whatsapp_consents c
                 where c.owner_id = private_contacts.user_id
                   and c.other_id = auth.uid())
        and exists (select 1 from public.whatsapp_consents c2
                     where c2.owner_id = auth.uid()
                       and c2.other_id = private_contacts.user_id))
  );
drop policy if exists private_contacts_insert on public.private_contacts;
create policy private_contacts_insert on public.private_contacts
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists private_contacts_update on public.private_contacts;
create policy private_contacts_update on public.private_contacts
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists private_contacts_delete on public.private_contacts;
create policy private_contacts_delete on public.private_contacts
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists blocks_select on public.blocks;
create policy blocks_select on public.blocks
  for select to authenticated using (blocker_id = auth.uid());
drop policy if exists blocks_insert on public.blocks;
create policy blocks_insert on public.blocks
  for insert to authenticated with check (blocker_id = auth.uid());
drop policy if exists blocks_delete on public.blocks;
create policy blocks_delete on public.blocks
  for delete to authenticated using (blocker_id = auth.uid());

drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports
  for select to authenticated using (reporter_id = auth.uid());
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports
  for insert to authenticated with check (reporter_id = auth.uid());

drop policy if exists title_comments_select on public.title_comments;
create policy title_comments_select on public.title_comments
  for select to authenticated using (
    author_id = auth.uid()
    or (exists (select 1 from public.profiles p
                 where p.id = title_comments.author_id
                   and coalesce(p.invisible, false) = false
                   and coalesce(p.is_private, false) = false)
        and not public.bf_is_blocked_pair(author_id, auth.uid()))
  );
drop policy if exists title_comments_insert on public.title_comments;
create policy title_comments_insert on public.title_comments
  for insert to authenticated with check (
    author_id = auth.uid()
    and exists (select 1 from public.profiles p
                 where p.id = auth.uid()
                   and coalesce(p.invisible, false) = false
                   and coalesce(p.is_private, false) = false)
  );
drop policy if exists title_comments_update on public.title_comments;
create policy title_comments_update on public.title_comments
  for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());
drop policy if exists title_comments_delete on public.title_comments;
create policy title_comments_delete on public.title_comments
  for delete to authenticated using (author_id = auth.uid());

-- ---------- grants mínimos ----------
revoke all on table
  public.profiles, public.user_titles, public.follows,
  public.recommendations, public.watch_sessions,
  public.session_members, public.session_messages,
  public.private_contacts, public.whatsapp_consents,
  public.blocks, public.reports, public.title_comments
from public, anon;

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

revoke execute on function public.bf_are_mutual_follows(uuid, uuid) from public, anon;
revoke execute on function public.bf_is_blocked_pair(uuid, uuid) from public, anon;
revoke execute on function public.bf_is_session_member(uuid, uuid) from public, anon;
revoke execute on function public.bf_is_session_host(uuid, uuid) from public, anon;
revoke execute on function public.bf_v9_espelhar() from public, anon;
revoke execute on function public.bf_set_updated_at() from public, anon;
grant execute on function public.bf_are_mutual_follows(uuid, uuid) to authenticated;
grant execute on function public.bf_is_blocked_pair(uuid, uuid) to authenticated;
grant execute on function public.bf_is_session_member(uuid, uuid) to authenticated;
grant execute on function public.bf_is_session_host(uuid, uuid) to authenticated;

revoke all on function public.bf_normalizar_busca(text)
  from public, anon, authenticated;
revoke all on function public.bf_buscar_por_nome(text) from public, anon;
revoke all on function public.bf_buscar_por_email(text) from public, anon;
grant execute on function public.bf_buscar_por_nome(text) to authenticated;
grant execute on function public.bf_buscar_por_email(text) to authenticated;

-- ---------- realtime das tabelas que o app escuta ----------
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
begin
  alter publication supabase_realtime add table
    public.profiles, public.user_titles, public.follows,
    public.recommendations, public.watch_sessions,
    public.session_members, public.session_messages,
    public.whatsapp_consents, public.title_comments;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

-- PostgREST relê o schema na hora (colunas novas aparecem já).
notify pgrst, 'reload schema';

-- ---------- conferência ----------
select table_name, column_name, data_type, is_nullable
  from information_schema.columns
 where table_schema = 'public'
   and table_name in (
     'profiles', 'user_titles', 'follows', 'recommendations',
     'watch_sessions', 'session_members', 'session_messages',
     'private_contacts', 'whatsapp_consents', 'blocks', 'reports',
     'title_comments', 'catalog_cache'
   )
 order by table_name, ordinal_position;
