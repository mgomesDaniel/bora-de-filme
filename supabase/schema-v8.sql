-- ============================================================
-- Bora de Filme — schema v8 SIMPLES e direto
-- ------------------------------------------------------------
-- Alinha o banco real ao app com comandos diretos:
-- CREATE TABLE IF NOT EXISTS + ADD COLUMN IF NOT EXISTS.
-- Sem SQL dinâmico, sem apagar tabela/coluna/dado.
-- Pode rodar de novo: policies nomeadas são recriadas iguais.
--
-- Diagnóstico que motivou esta versão:
--   profiles sem taste/last_seen_at/updated_at;
--   user_titles sem title_id/comment/favorite/watched_on e
--   com tmdb_id/media_type/status NOT NULL atrapalhando;
--   follows já no formato do app.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- tabelas (só cria se faltarem) ----------
create table if not exists public.profiles (
  id uuid primary key,
  display_name text not null default 'Cinéfilo',
  avatar_url text not null default '',
  taste jsonb not null default '{}'::jsonb,
  invisible boolean not null default false,
  is_private boolean not null default false,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_titles (
  user_id uuid not null,
  title_id text,
  status text,
  rating int,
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
  message text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.watch_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid,
  title_id text,
  note text not null default '',
  starts_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.session_members (
  session_id uuid,
  user_id uuid,
  status text not null default 'invited',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.session_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid,
  sender_id uuid,
  body text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.private_contacts (
  user_id uuid,
  whatsapp text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.whatsapp_consents (
  owner_id uuid,
  other_id uuid,
  created_at timestamptz not null default now()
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
  reason text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.title_comments (
  id uuid primary key default gen_random_uuid(),
  title_id text,
  author_id uuid,
  body text not null default '',
  spoiler boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.catalog_cache (
  chave text,
  payload jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

-- ---------- colunas que o app usa ----------
alter table public.profiles
  add column if not exists id uuid,
  add column if not exists username text,
  add column if not exists display_name text not null default 'Cinéfilo',
  add column if not exists avatar_url text not null default '',
  add column if not exists bio text,
  add column if not exists taste jsonb not null default '{}'::jsonb,
  add column if not exists invisible boolean not null default false,
  add column if not exists is_private boolean not null default false,
  add column if not exists last_seen_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.user_titles
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists user_id uuid,
  add column if not exists title_id text,
  add column if not exists status text,
  add column if not exists rating int,
  add column if not exists comment text,
  add column if not exists favorite boolean not null default false,
  add column if not exists watched_on text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.follows
  add column if not exists follower_id uuid,
  add column if not exists following_id uuid,
  add column if not exists created_at timestamptz not null default now();

alter table public.recommendations
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists sender_id uuid,
  add column if not exists recipient_id uuid,
  add column if not exists title_id text,
  add column if not exists message text not null default '',
  add column if not exists read_at timestamptz,
  add column if not exists created_at timestamptz not null default now();

alter table public.watch_sessions
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists host_id uuid,
  add column if not exists title_id text,
  add column if not exists note text not null default '',
  add column if not exists starts_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.session_members
  add column if not exists session_id uuid,
  add column if not exists user_id uuid,
  add column if not exists status text not null default 'invited',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.session_messages
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists session_id uuid,
  add column if not exists sender_id uuid,
  add column if not exists body text not null default '',
  add column if not exists created_at timestamptz not null default now();

alter table public.private_contacts
  add column if not exists user_id uuid,
  add column if not exists whatsapp text not null default '',
  add column if not exists updated_at timestamptz not null default now();

alter table public.whatsapp_consents
  add column if not exists owner_id uuid,
  add column if not exists other_id uuid,
  add column if not exists created_at timestamptz not null default now();

alter table public.blocks
  add column if not exists blocker_id uuid,
  add column if not exists blocked_id uuid,
  add column if not exists created_at timestamptz not null default now();

alter table public.reports
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists reporter_id uuid,
  add column if not exists reported_id uuid,
  add column if not exists reason text not null default '',
  add column if not exists created_at timestamptz not null default now();

alter table public.title_comments
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists title_id text,
  add column if not exists author_id uuid,
  add column if not exists body text not null default '',
  add column if not exists spoiler boolean not null default false,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.catalog_cache
  add column if not exists chave text,
  add column if not exists payload jsonb not null default '{}'::jsonb,
  add column if not exists atualizado_em timestamptz not null default now();

-- ---------- NOT NULL incompatível com o app ----------
-- O app não envia username/bio nem as colunas antigas de
-- user_titles; status/rating/comment/watched_on podem ser null.
alter table public.profiles
  alter column username drop not null,
  alter column bio drop not null,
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
  alter column watched_on drop not null;

alter table public.recommendations
  alter column read_at drop not null;

-- ---------- defaults para colunas que o app não envia ----------
alter table public.recommendations
  alter column id set default gen_random_uuid(),
  alter column created_at set default now();
alter table public.watch_sessions
  alter column id set default gen_random_uuid(),
  alter column created_at set default now(),
  alter column updated_at set default now();
alter table public.session_members
  alter column created_at set default now(),
  alter column updated_at set default now();
alter table public.session_messages
  alter column id set default gen_random_uuid(),
  alter column created_at set default now();
alter table public.private_contacts
  alter column updated_at set default now();
alter table public.whatsapp_consents
  alter column created_at set default now();
alter table public.blocks
  alter column created_at set default now();
alter table public.reports
  alter column id set default gen_random_uuid(),
  alter column created_at set default now();
alter table public.title_comments
  alter column id set default gen_random_uuid(),
  alter column created_at set default now(),
  alter column updated_at set default now();
alter table public.catalog_cache
  alter column atualizado_em set default now();

-- ---------- backfill leve, sem apagar nada ----------
update public.profiles
   set taste = coalesce(taste, '{}'::jsonb),
       invisible = coalesce(invisible, false) or coalesce(is_private, false),
       is_private = coalesce(invisible, false) or coalesce(is_private, false),
       display_name = coalesce(nullif(display_name, ''), 'Cinéfilo'),
       avatar_url = coalesce(avatar_url, ''),
       updated_at = coalesce(updated_at, created_at, now());

update public.user_titles
   set title_id = 'tmdb-'
         || case when media_type in ('tv', 'series', 'serie')
                 then 'serie' else 'filme' end
         || '-' || tmdb_id::text
 where title_id is null
   and tmdb_id is not null
   and media_type is not null;

update public.user_titles
   set comment = review
 where comment is null
   and review is not null;

update public.user_titles
   set status = case
         when status in ('watched', 'assistido', 'assisti') then 'assisti'
         when status in ('want_to_watch', 'watchlist', 'quero_assistir', 'quero')
           then 'quero'
         else status
       end,
       favorite = coalesce(favorite, false),
       updated_at = coalesce(updated_at, created_at, now());

-- ---------- unicidades para on_conflict do app ----------
create unique index if not exists profiles_id_v8_uidx
  on public.profiles (id);
create unique index if not exists user_titles_user_title_v8_uidx
  on public.user_titles (user_id, title_id);
create unique index if not exists private_contacts_user_v8_uidx
  on public.private_contacts (user_id);
create unique index if not exists catalog_cache_chave_v8_uidx
  on public.catalog_cache (chave);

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
-- Se já existir, mantém a existente.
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

-- ---------- funções auxiliares ----------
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
drop trigger if exists title_comments_set_updated_at on public.title_comments;
create trigger title_comments_set_updated_at
  before update on public.title_comments
  for each row execute function public.bf_set_updated_at();

-- Bloquear corta follows e consentimentos dos dois sentidos.
create or replace function public.bf_on_block()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.follows
   where (follower_id = new.blocker_id and following_id = new.blocked_id)
      or (follower_id = new.blocked_id and following_id = new.blocker_id);
  delete from public.whatsapp_consents
   where (owner_id = new.blocker_id and other_id = new.blocked_id)
      or (owner_id = new.blocked_id and other_id = new.blocker_id);
  return new;
end;
$$;

drop trigger if exists blocks_cut_ties on public.blocks;
create trigger blocks_cut_ties
  after insert on public.blocks
  for each row execute function public.bf_on_block();

-- ---------- RPCs de busca de amigos ----------
-- Parâmetros EXATOS do app: termo e email.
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
revoke execute on function public.bf_set_updated_at() from public, anon;
revoke execute on function public.bf_on_block() from public, anon;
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

-- ---------- realtime (se a publicação existir) ----------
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
