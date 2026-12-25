-- ============================================================
-- Bora de Filme — schema v7 DEFENSIVO: alinhar o banco real
-- ao app (correção urgente do seguir, 2026-12-25)
--
-- Os diagnósticos do banco implantado divergiram entre si e
-- uma aplicação anterior reverteu tudo por referenciar uma
-- coluna antiga que não existe. Por isso este arquivo:
--   * cria as tabelas do app se faltarem e adiciona TODAS as
--     colunas que o app usa, sempre com IF NOT EXISTS;
--   * NUNCA referencia coluna antiga diretamente: backfill e
--     espelho de coluna antiga só rodam via SQL dinâmico,
--     depois de confirmar a existência em
--     information_schema.columns;
--   * relaxa NOT NULL incompatível de forma genérica, via
--     pg_attribute/pg_index, sem citar coluna antiga;
--   * é aditivo e idempotente: não apaga tabela, coluna nem
--     dado. Só policies e CHECKs incompatíveis são trocados,
--     e índices únicos só nascem se não houver duplicidade.
-- Aplicar inteiro, uma vez, no SQL Editor do Supabase.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- 1. Tabelas do app (se alguma faltar) ----------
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
  user_id uuid,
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
  follower_id uuid,
  following_id uuid,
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

-- ---------- 2. Todas as colunas que o app usa ----------
-- (Se a tabela já existia com outro desenho, só entra o que
-- falta; coluna antiga nenhuma é tocada aqui.)
alter table public.profiles
  add column if not exists id uuid,
  add column if not exists display_name text not null default 'Cinéfilo',
  add column if not exists avatar_url text not null default '',
  add column if not exists taste jsonb not null default '{}'::jsonb,
  add column if not exists invisible boolean not null default false,
  add column if not exists is_private boolean not null default false,
  add column if not exists last_seen_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
alter table public.user_titles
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

-- ---------- 3. Defaults das colunas do app ----------
-- Só aplica quando o tipo confere em information_schema:
-- coluna preexistente com tipo divergente não quebra nada.
do $$
declare r record;
begin
  for r in
    select v.tabela, v.coluna, v.expressao
      from (values
        ('profiles','display_name','text',$d$'Cinéfilo'$d$),
        ('profiles','avatar_url','text',$d$''$d$),
        ('profiles','taste','jsonb',$d$'{}'::jsonb$d$),
        ('profiles','invisible','boolean','false'),
        ('profiles','is_private','boolean','false'),
        ('profiles','created_at','timestamp with time zone','now()'),
        ('profiles','updated_at','timestamp with time zone','now()'),
        ('user_titles','favorite','boolean','false'),
        ('user_titles','created_at','timestamp with time zone','now()'),
        ('user_titles','updated_at','timestamp with time zone','now()'),
        ('follows','created_at','timestamp with time zone','now()'),
        ('recommendations','id','uuid','gen_random_uuid()'),
        ('recommendations','message','text',$d$''$d$),
        ('recommendations','created_at','timestamp with time zone','now()'),
        ('watch_sessions','id','uuid','gen_random_uuid()'),
        ('watch_sessions','note','text',$d$''$d$),
        ('watch_sessions','created_at','timestamp with time zone','now()'),
        ('watch_sessions','updated_at','timestamp with time zone','now()'),
        ('session_members','status','text',$d$'invited'$d$),
        ('session_members','created_at','timestamp with time zone','now()'),
        ('session_members','updated_at','timestamp with time zone','now()'),
        ('session_messages','id','uuid','gen_random_uuid()'),
        ('session_messages','body','text',$d$''$d$),
        ('session_messages','created_at','timestamp with time zone','now()'),
        ('private_contacts','whatsapp','text',$d$''$d$),
        ('private_contacts','updated_at','timestamp with time zone','now()'),
        ('whatsapp_consents','created_at','timestamp with time zone','now()'),
        ('blocks','created_at','timestamp with time zone','now()'),
        ('reports','id','uuid','gen_random_uuid()'),
        ('reports','reason','text',$d$''$d$),
        ('reports','created_at','timestamp with time zone','now()'),
        ('title_comments','id','uuid','gen_random_uuid()'),
        ('title_comments','body','text',$d$''$d$),
        ('title_comments','spoiler','boolean','false'),
        ('title_comments','created_at','timestamp with time zone','now()'),
        ('title_comments','updated_at','timestamp with time zone','now()'),
        ('catalog_cache','payload','jsonb',$d$'{}'::jsonb$d$),
        ('catalog_cache','atualizado_em','timestamp with time zone','now()')
      ) as v(tabela, coluna, tipo, expressao)
      join information_schema.columns c
        on c.table_schema = 'public' and c.table_name = v.tabela
       and c.column_name = v.coluna and c.data_type = v.tipo
  loop
    execute format('alter table public.%I alter column %I set default %s',
                   r.tabela, r.coluna, r.expressao);
  end loop;
end $$;

-- ---------- 4. NOT NULL incompatível, de forma genérica ----------
-- Coluna que o app não envia (antiga ou opcional), sem default
-- e fora da chave primária, não pode barrar INSERT. A lista
-- abaixo é só do que o app SEMPRE envia; todo o resto é
-- descoberto via pg_attribute, sem citar coluna antiga.
do $$
declare r record;
begin
  for r in
    select c.table_name, c.column_name
      from information_schema.columns c
      join pg_class t on t.relname = c.table_name
      join pg_namespace n on n.oid = t.relnamespace
                         and n.nspname = c.table_schema
      join pg_attribute a on a.attrelid = t.oid
                         and a.attname = c.column_name
                         and not a.attisdropped
     where c.table_schema = 'public'
       and c.table_name in ('profiles','user_titles','follows',
             'recommendations','watch_sessions','session_members',
             'session_messages','private_contacts',
             'whatsapp_consents','blocks','reports',
             'title_comments','catalog_cache')
       and c.is_nullable = 'NO'
       and c.column_default is null
       and c.is_identity = 'NO'
       and c.is_generated = 'NEVER'
       and not exists (select 1 from pg_index i
                        where i.indrelid = t.oid and i.indisprimary
                          and position(' ' || a.attnum::text || ' '
                                  in ' ' || i.indkey::text || ' ') > 0)
       and not exists (
             select 1 from (values
               ('profiles','id'),('profiles','display_name'),
               ('profiles','avatar_url'),('profiles','taste'),
               ('profiles','invisible'),('profiles','is_private'),
               ('user_titles','user_id'),('user_titles','title_id'),
               ('user_titles','favorite'),
               ('follows','follower_id'),('follows','following_id'),
               ('recommendations','sender_id'),
               ('recommendations','recipient_id'),
               ('recommendations','title_id'),
               ('recommendations','message'),
               ('watch_sessions','host_id'),
               ('watch_sessions','title_id'),
               ('watch_sessions','starts_at'),
               ('session_members','session_id'),
               ('session_members','user_id'),
               ('session_members','status'),
               ('session_messages','session_id'),
               ('session_messages','sender_id'),
               ('session_messages','body'),
               ('private_contacts','user_id'),
               ('private_contacts','whatsapp'),
               ('whatsapp_consents','owner_id'),
               ('whatsapp_consents','other_id'),
               ('blocks','blocker_id'),('blocks','blocked_id'),
               ('reports','reporter_id'),('reports','reported_id'),
               ('reports','reason'),
               ('title_comments','title_id'),
               ('title_comments','author_id'),
               ('title_comments','body'),('title_comments','spoiler'),
               ('catalog_cache','chave'),('catalog_cache','payload')
             ) as req(tabela, coluna)
              where req.tabela = c.table_name
                and req.coluna = c.column_name)
  loop
    execute format('alter table public.%I alter column %I drop not null',
                   r.table_name, r.column_name);
  end loop;
end $$;

-- CHECK antigo com vocabulário diferente do app barraria os
-- valores que o app envia. Remove só o incompatível, olhando
-- a definição da constraint — nenhum dado é apagado.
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
         (t.relname = 'user_titles'
            and pg_get_constraintdef(c.oid) ilike '%status%'
            and pg_get_constraintdef(c.oid) not ilike '%assisti%')
         or (t.relname = 'follows'
            and pg_get_constraintdef(c.oid) ilike '%status%'
            and pg_get_constraintdef(c.oid) not ilike '%following%')
         or (t.relname = 'session_members'
            and pg_get_constraintdef(c.oid) ilike '%status%'
            and pg_get_constraintdef(c.oid) not ilike '%invited%')
         or (t.relname = 'reports'
            and pg_get_constraintdef(c.oid) ilike '%target_type%'
            and pg_get_constraintdef(c.oid) not ilike '%user%')
       )
  loop
    execute format('alter table public.%I drop constraint %I',
                   r.tabela, r.conname);
  end loop;
end $$;

-- Re-garantia de ordem: TODAS as colunas do app (sender_id,
-- author_id, recipient_id, other_id, reported_id, title_id
-- etc.) existem antes desta seção referenciá-las.
alter table public.profiles
  add column if not exists id uuid,
  add column if not exists display_name text not null default 'Cinéfilo',
  add column if not exists avatar_url text not null default '',
  add column if not exists taste jsonb not null default '{}'::jsonb,
  add column if not exists invisible boolean not null default false,
  add column if not exists is_private boolean not null default false,
  add column if not exists last_seen_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
alter table public.user_titles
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

-- ---------- 5. Funções auxiliares (só colunas do app) ----------
create or replace function public.bf_are_mutual_follows(a uuid, b uuid)
returns boolean language sql stable security definer
set search_path = public as $$
  select exists (select 1 from public.follows
                  where follower_id = a and following_id = b)
     and exists (select 1 from public.follows
                  where follower_id = b and following_id = a);
$$;
create or replace function public.bf_is_blocked_pair(a uuid, b uuid)
returns boolean language sql stable security definer
set search_path = public as $$
  select exists (select 1 from public.blocks
                  where (blocker_id = a and blocked_id = b)
                     or (blocker_id = b and blocked_id = a));
$$;
create or replace function public.bf_is_session_member(p_session uuid, p_user uuid)
returns boolean language sql stable security definer
set search_path = public as $$
  select exists (select 1 from public.session_members
                  where session_id = p_session and user_id = p_user
                    and status in ('invited','confirmed'))
      or exists (select 1 from public.watch_sessions
                  where id = p_session and host_id = p_user);
$$;
create or replace function public.bf_is_session_host(p_session uuid, p_user uuid)
returns boolean language sql stable security definer
set search_path = public as $$
  select exists (select 1 from public.watch_sessions
                  where id = p_session and host_id = p_user);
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

-- invisible (app) e is_private (banco real) são o mesmo fato;
-- as duas colunas foram garantidas na seção 2.
create or replace function public.bf_profiles_sync_privacy()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.invisible is distinct from old.invisible then
    new.is_private := new.invisible;
  elsif tg_op = 'UPDATE' and new.is_private is distinct from old.is_private then
    new.invisible := coalesce(new.is_private, false);
  else
    new.invisible := coalesce(new.invisible, false)
                     or coalesce(new.is_private, false);
    new.is_private := new.invisible;
  end if;
  return new;
end;
$$;
drop trigger if exists bf_profiles_sync_privacy on public.profiles;
create trigger bf_profiles_sync_privacy
  before insert or update on public.profiles
  for each row execute function public.bf_profiles_sync_privacy();

-- Re-garantia de ordem: TODAS as colunas do app (sender_id,
-- author_id, recipient_id, other_id, reported_id, title_id
-- etc.) existem antes desta seção referenciá-las.
alter table public.profiles
  add column if not exists id uuid,
  add column if not exists display_name text not null default 'Cinéfilo',
  add column if not exists avatar_url text not null default '',
  add column if not exists taste jsonb not null default '{}'::jsonb,
  add column if not exists invisible boolean not null default false,
  add column if not exists is_private boolean not null default false,
  add column if not exists last_seen_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
alter table public.user_titles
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

-- ---------- 6. Espelhos de coluna antiga (só se existir) ----------
-- Cada função de espelho é MONTADA em tempo de aplicação:
-- o trecho que cita uma coluna antiga só entra no corpo se
-- information_schema confirmar que ela existe nesta tabela.
do $$
declare
  v_body text := '';
  v_tmdb boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='user_titles'
      and column_name='tmdb_id');
  v_media boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='user_titles'
      and column_name='media_type');
  v_review boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='user_titles'
      and column_name='review');
  v_note boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='user_titles'
      and column_name='note');
  v_fav boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='user_titles'
      and column_name='is_favorite');
begin
  if v_tmdb and v_media then
    v_body := v_body || $frag$
      if new.title_id is null and new.tmdb_id is not null
         and new.media_type is not null then
        new.title_id := 'tmdb-'
          || case when new.media_type in ('tv','series','serie')
                  then 'serie' else 'filme' end
          || '-' || new.tmdb_id::text;
      end if;
      if new.title_id ~ '^tmdb-(filme|serie)-[0-9]+$' then
        new.media_type := case when split_part(new.title_id,'-',2)='serie'
                               then 'tv' else 'movie' end;
        new.tmdb_id := split_part(new.title_id,'-',3);
      end if;
    $frag$;
  end if;
  if v_review then
    v_body := v_body || $frag$
      if tg_op='UPDATE' and new.comment is distinct from old.comment then
        new.review := new.comment;
      elsif tg_op='UPDATE' and new.review is distinct from old.review then
        new.comment := new.review;
      else
        new.comment := coalesce(new.comment, new.review);
        new.review := coalesce(new.review, new.comment);
      end if;
    $frag$;
  elsif v_note then
    v_body := v_body || $frag$
      if tg_op='UPDATE' and new.comment is distinct from old.comment then
        new.note := new.comment;
      elsif tg_op='UPDATE' and new.note is distinct from old.note then
        new.comment := new.note;
      else
        new.comment := coalesce(new.comment, new.note);
        new.note := coalesce(new.note, new.comment);
      end if;
    $frag$;
  end if;
  if v_fav then
    v_body := v_body || $frag$
      if tg_op='UPDATE' and new.favorite is distinct from old.favorite then
        new.is_favorite := new.favorite;
      elsif tg_op='UPDATE'
            and new.is_favorite is distinct from old.is_favorite then
        new.favorite := coalesce(new.is_favorite, false);
      else
        new.favorite := coalesce(new.favorite, false)
                        or coalesce(new.is_favorite, false);
        new.is_favorite := new.favorite;
      end if;
    $frag$;
  end if;
  v_body := v_body || $frag$
    if new.status in ('watched','completed','seen','assistido') then
      new.status := 'assisti';
    elsif new.status in ('want_to_watch','watchlist','planned',
                         'quero_assistir') then
      new.status := 'quero';
    end if;
  $frag$;
  execute 'create or replace function public.bf_mirror_user_titles() '
       || 'returns trigger language plpgsql set search_path = public '
       || 'as $func$ begin ' || v_body || ' return new; end; $func$';
end $$;

do $$
declare
  v_body text := '';
  v_receiver boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='recommendations'
      and column_name='receiver_id');
  v_tmdb boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='recommendations'
      and column_name='tmdb_id');
  v_media boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='recommendations'
      and column_name='media_type');
begin
  if v_receiver then
    v_body := v_body || $frag$
      new.recipient_id := coalesce(new.recipient_id, new.receiver_id);
      new.receiver_id := coalesce(new.receiver_id, new.recipient_id);
    $frag$;
  end if;
  if v_tmdb and v_media then
    v_body := v_body || $frag$
      if new.title_id is null and new.tmdb_id is not null
         and new.media_type is not null then
        new.title_id := 'tmdb-'
          || case when new.media_type in ('tv','series','serie')
                  then 'serie' else 'filme' end
          || '-' || new.tmdb_id::text;
      end if;
      if new.title_id ~ '^tmdb-(filme|serie)-[0-9]+$' then
        new.media_type := case when split_part(new.title_id,'-',2)='serie'
                               then 'tv' else 'movie' end;
        new.tmdb_id := split_part(new.title_id,'-',3);
      end if;
    $frag$;
  end if;
  execute 'create or replace function public.bf_mirror_recommendations() '
       || 'returns trigger language plpgsql set search_path = public '
       || 'as $func$ begin ' || v_body || ' return new; end; $func$';
end $$;

do $$
declare
  v_body text := '';
  v_tmdb boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='watch_sessions'
      and column_name='tmdb_id');
  v_media boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='watch_sessions'
      and column_name='media_type');
begin
  if v_tmdb and v_media then
    v_body := v_body || $frag$
      if new.title_id is null and new.tmdb_id is not null
         and new.media_type is not null then
        new.title_id := 'tmdb-'
          || case when new.media_type in ('tv','series','serie')
                  then 'serie' else 'filme' end
          || '-' || new.tmdb_id::text;
      end if;
      if new.title_id ~ '^tmdb-(filme|serie)-[0-9]+$' then
        new.media_type := case when split_part(new.title_id,'-',2)='serie'
                               then 'tv' else 'movie' end;
        new.tmdb_id := split_part(new.title_id,'-',3);
      end if;
    $frag$;
  end if;
  execute 'create or replace function public.bf_mirror_watch_sessions() '
       || 'returns trigger language plpgsql set search_path = public '
       || 'as $func$ begin ' || v_body || ' return new; end; $func$';
end $$;

do $$
declare
  v_body text := '';
  v_user boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='session_messages'
      and column_name='user_id');
begin
  if v_user then
    v_body := v_body || $frag$
      new.sender_id := coalesce(new.sender_id, new.user_id);
      new.user_id := coalesce(new.user_id, new.sender_id);
    $frag$;
  end if;
  execute 'create or replace function public.bf_mirror_session_messages() '
       || 'returns trigger language plpgsql set search_path = public '
       || 'as $func$ begin ' || v_body || ' return new; end; $func$';
end $$;

do $$
declare
  v_body text := '';
  v_viewer boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='whatsapp_consents'
      and column_name='viewer_id');
begin
  if v_viewer then
    v_body := v_body || $frag$
      new.other_id := coalesce(new.other_id, new.viewer_id);
      new.viewer_id := coalesce(new.viewer_id, new.other_id);
    $frag$;
  end if;
  execute 'create or replace function public.bf_mirror_whatsapp_consents() '
       || 'returns trigger language plpgsql set search_path = public '
       || 'as $func$ begin ' || v_body || ' return new; end; $func$';
end $$;

do $$
declare
  v_body text := '';
  v_user boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='title_comments'
      and column_name='user_id');
  v_tmdb boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='title_comments'
      and column_name='tmdb_id');
  v_media boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='title_comments'
      and column_name='media_type');
begin
  if v_user then
    v_body := v_body || $frag$
      new.author_id := coalesce(new.author_id, new.user_id);
      new.user_id := coalesce(new.user_id, new.author_id);
    $frag$;
  end if;
  if v_tmdb and v_media then
    v_body := v_body || $frag$
      if new.title_id is null and new.tmdb_id is not null
         and new.media_type is not null then
        new.title_id := 'tmdb-'
          || case when new.media_type in ('tv','series','serie')
                  then 'serie' else 'filme' end
          || '-' || new.tmdb_id::text;
      end if;
      if new.title_id ~ '^tmdb-(filme|serie)-[0-9]+$' then
        new.media_type := case when split_part(new.title_id,'-',2)='serie'
                               then 'tv' else 'movie' end;
        new.tmdb_id := split_part(new.title_id,'-',3);
      end if;
    $frag$;
  end if;
  execute 'create or replace function public.bf_mirror_title_comments() '
       || 'returns trigger language plpgsql set search_path = public '
       || 'as $func$ begin ' || v_body || ' return new; end; $func$';
end $$;

do $$
declare
  v_body text := '';
  v_target boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='reports'
      and column_name='target_id');
  v_type boolean := exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='reports'
      and column_name='target_type');
begin
  if v_target then
    v_body := v_body || $frag$
      new.reported_id := coalesce(new.reported_id, new.target_id);
      new.target_id := coalesce(new.target_id, new.reported_id);
    $frag$;
  end if;
  if v_type then
    v_body := v_body || $frag$
      new.target_type := coalesce(new.target_type, 'user');
    $frag$;
  end if;
  execute 'create or replace function public.bf_mirror_reports() '
       || 'returns trigger language plpgsql set search_path = public '
       || 'as $func$ begin ' || v_body || ' return new; end; $func$';
end $$;

drop trigger if exists bf_mirror_user_titles on public.user_titles;
create trigger bf_mirror_user_titles
  before insert or update on public.user_titles
  for each row execute function public.bf_mirror_user_titles();
drop trigger if exists bf_mirror_recommendations on public.recommendations;
create trigger bf_mirror_recommendations
  before insert or update on public.recommendations
  for each row execute function public.bf_mirror_recommendations();
drop trigger if exists bf_mirror_watch_sessions on public.watch_sessions;
create trigger bf_mirror_watch_sessions
  before insert or update on public.watch_sessions
  for each row execute function public.bf_mirror_watch_sessions();
drop trigger if exists bf_mirror_session_messages on public.session_messages;
create trigger bf_mirror_session_messages
  before insert or update on public.session_messages
  for each row execute function public.bf_mirror_session_messages();
drop trigger if exists bf_mirror_whatsapp_consents on public.whatsapp_consents;
create trigger bf_mirror_whatsapp_consents
  before insert or update on public.whatsapp_consents
  for each row execute function public.bf_mirror_whatsapp_consents();
drop trigger if exists bf_mirror_title_comments on public.title_comments;
create trigger bf_mirror_title_comments
  before insert or update on public.title_comments
  for each row execute function public.bf_mirror_title_comments();
drop trigger if exists bf_mirror_reports on public.reports;
create trigger bf_mirror_reports
  before insert or update on public.reports
  for each row execute function public.bf_mirror_reports();

-- updated_at automático (coluna garantida na seção 2).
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

-- Bloquear corta follows/WhatsApp nos dois sentidos
-- (só colunas do app; o backfill abaixo preenche other_id).
create or replace function public.bf_on_block()
returns trigger language plpgsql security definer
set search_path = public as $$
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
create trigger blocks_cut_ties after insert on public.blocks
  for each row execute function public.bf_on_block();

-- Anti-spam de comentários (30/hora), como no schema-v3.
create or replace function public.bf_title_comment_rate_limit()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  if (select count(*) from public.title_comments
       where author_id = new.author_id
         and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Muitos comentários em pouco tempo. Espere um pouco e tente de novo.';
  end if;
  return new;
end;
$$;
drop trigger if exists title_comments_rate_limit on public.title_comments;
create trigger title_comments_rate_limit
  before insert on public.title_comments
  for each row execute function public.bf_title_comment_rate_limit();
revoke execute on function public.bf_set_updated_at() from public, anon;
revoke execute on function public.bf_on_block() from public, anon;
revoke execute on function public.bf_title_comment_rate_limit() from public, anon;

-- Re-garantia de ordem: TODAS as colunas do app (sender_id,
-- author_id, recipient_id, other_id, reported_id, title_id
-- etc.) existem antes desta seção referenciá-las.
alter table public.profiles
  add column if not exists id uuid,
  add column if not exists display_name text not null default 'Cinéfilo',
  add column if not exists avatar_url text not null default '',
  add column if not exists taste jsonb not null default '{}'::jsonb,
  add column if not exists invisible boolean not null default false,
  add column if not exists is_private boolean not null default false,
  add column if not exists last_seen_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
alter table public.user_titles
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

-- ---------- 7. Backfill (só quando a coluna antiga existe) ----------
-- NULL antigo em coluna do app vira o default esperado.
update public.profiles set
  display_name = coalesce(display_name, 'Cinéfilo'),
  avatar_url = coalesce(avatar_url, ''),
  taste = coalesce(taste, '{}'::jsonb),
  invisible = coalesce(invisible, false),
  is_private = coalesce(is_private, false),
  created_at = coalesce(created_at, now()),
  updated_at = coalesce(updated_at, now())
 where display_name is null or avatar_url is null or taste is null
    or invisible is null or is_private is null
    or created_at is null or updated_at is null;
update public.user_titles set
  favorite = coalesce(favorite, false),
  created_at = coalesce(created_at, now()),
  updated_at = coalesce(updated_at, now())
 where favorite is null or created_at is null or updated_at is null;
update public.follows set created_at = coalesce(created_at, now())
 where created_at is null;
update public.recommendations set
  message = coalesce(message, ''),
  created_at = coalesce(created_at, now())
 where message is null or created_at is null;
update public.watch_sessions set
  note = coalesce(note, ''),
  created_at = coalesce(created_at, now()),
  updated_at = coalesce(updated_at, now())
 where note is null or created_at is null or updated_at is null;
update public.session_members set
  status = coalesce(status, 'invited'),
  created_at = coalesce(created_at, now()),
  updated_at = coalesce(updated_at, now())
 where status is null or created_at is null or updated_at is null;
update public.session_messages set
  body = coalesce(body, ''),
  created_at = coalesce(created_at, now())
 where body is null or created_at is null;
update public.private_contacts set
  whatsapp = coalesce(whatsapp, ''),
  updated_at = coalesce(updated_at, now())
 where whatsapp is null or updated_at is null;
update public.whatsapp_consents
   set created_at = coalesce(created_at, now()) where created_at is null;
update public.blocks
   set created_at = coalesce(created_at, now()) where created_at is null;
update public.reports set
  reason = coalesce(reason, ''),
  created_at = coalesce(created_at, now())
 where reason is null or created_at is null;
update public.title_comments set
  body = coalesce(body, ''),
  spoiler = coalesce(spoiler, false),
  created_at = coalesce(created_at, now()),
  updated_at = coalesce(updated_at, now())
 where body is null or spoiler is null
    or created_at is null or updated_at is null;
update public.catalog_cache set
  payload = coalesce(payload, '{}'::jsonb),
  atualizado_em = coalesce(atualizado_em, now())
 where payload is null or atualizado_em is null;
update public.profiles
   set invisible = coalesce(invisible, false) or coalesce(is_private, false),
       is_private = coalesce(invisible, false) or coalesce(is_private, false)
 where coalesce(invisible, false) is distinct from coalesce(is_private, false);

do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='user_titles'
                and column_name='tmdb_id')
     and exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='user_titles'
                and column_name='media_type') then
    execute $sql$
      update public.user_titles
         set title_id = 'tmdb-'
             || case when media_type in ('tv','series','serie')
                     then 'serie' else 'filme' end
             || '-' || tmdb_id::text
       where title_id is null and tmdb_id is not null
         and media_type is not null
    $sql$;
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='user_titles'
                and column_name='review') then
    execute $sql$
      update public.user_titles set comment = review
       where (comment is null or comment = '') and review is not null
    $sql$;
  elsif exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='user_titles'
                and column_name='note') then
    execute $sql$
      update public.user_titles set comment = note
       where (comment is null or comment = '') and note is not null
    $sql$;
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='user_titles'
                and column_name='is_favorite') then
    execute $sql$
      update public.user_titles set favorite = true
       where coalesce(is_favorite, false) and not coalesce(favorite, false)
    $sql$;
  end if;
end $$;
update public.user_titles set status = 'assisti'
 where status in ('watched','completed','seen','assistido');
update public.user_titles set status = 'quero'
 where status in ('want_to_watch','watchlist','planned','quero_assistir');

do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='recommendations'
                and column_name='receiver_id') then
    execute $sql$
      update public.recommendations set recipient_id = receiver_id
       where recipient_id is null and receiver_id is not null
    $sql$;
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='recommendations'
                and column_name='tmdb_id')
     and exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='recommendations'
                and column_name='media_type') then
    execute $sql$
      update public.recommendations
         set title_id = 'tmdb-'
             || case when media_type in ('tv','series','serie')
                     then 'serie' else 'filme' end
             || '-' || tmdb_id::text
       where title_id is null and tmdb_id is not null
         and media_type is not null
    $sql$;
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='watch_sessions'
                and column_name='tmdb_id')
     and exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='watch_sessions'
                and column_name='media_type') then
    execute $sql$
      update public.watch_sessions
         set title_id = 'tmdb-'
             || case when media_type in ('tv','series','serie')
                     then 'serie' else 'filme' end
             || '-' || tmdb_id::text
       where title_id is null and tmdb_id is not null
         and media_type is not null
    $sql$;
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='session_messages'
                and column_name='user_id') then
    execute $sql$
      update public.session_messages set sender_id = user_id
       where sender_id is null and user_id is not null
    $sql$;
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='whatsapp_consents'
                and column_name='viewer_id') then
    execute $sql$
      update public.whatsapp_consents set other_id = viewer_id
       where other_id is null and viewer_id is not null
    $sql$;
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='title_comments'
                and column_name='user_id') then
    execute $sql$
      update public.title_comments set author_id = user_id
       where author_id is null and user_id is not null
    $sql$;
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='title_comments'
                and column_name='tmdb_id')
     and exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='title_comments'
                and column_name='media_type') then
    execute $sql$
      update public.title_comments
         set title_id = 'tmdb-'
             || case when media_type in ('tv','series','serie')
                     then 'serie' else 'filme' end
             || '-' || tmdb_id::text
       where title_id is null and tmdb_id is not null
         and media_type is not null
    $sql$;
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='reports'
                and column_name='target_id') then
    execute $sql$
      update public.reports set reported_id = target_id
       where reported_id is null and target_id is not null
    $sql$;
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='reports'
                and column_name='target_type') then
    execute $sql$
      update public.reports set target_type = 'user'
       where target_type is null
    $sql$;
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema='public' and table_name='catalog_cache'
                and column_name='criado_em') then
    execute $sql$
      update public.catalog_cache
         set atualizado_em = coalesce(criado_em, atualizado_em, now())
    $sql$;
  end if;
end $$;

-- Perfil para toda conta auth existente que ainda não tem
-- (causa provável do seguir recusado: FK/RLS sem perfil).
-- Só colunas do app; coluna antiga obrigatória já foi
-- relaxada genericamente na seção 4.
insert into public.profiles
  (id, display_name, avatar_url, taste, invisible, is_private)
select u.id,
       left(coalesce(nullif(u.raw_user_meta_data->>'full_name',''),
                     nullif(u.raw_user_meta_data->>'name',''),
                     'Cinéfilo'), 80),
       case when length(coalesce(u.raw_user_meta_data->>'avatar_url',
                                 u.raw_user_meta_data->>'picture','')) <= 500
            then coalesce(u.raw_user_meta_data->>'avatar_url',
                          u.raw_user_meta_data->>'picture','')
            else '' end,
       '{}'::jsonb, false, false
  from auth.users u
 where not exists (select 1 from public.profiles p where p.id = u.id);

-- E perfil automático em todo login novo.
create or replace function public.bf_criar_perfil_auth()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  insert into public.profiles
    (id, display_name, avatar_url, taste, invisible, is_private)
  select new.id,
          left(coalesce(nullif(new.raw_user_meta_data->>'full_name',''),
                        nullif(new.raw_user_meta_data->>'name',''),
                        'Cinéfilo'), 80),
          case when length(coalesce(new.raw_user_meta_data->>'avatar_url',
                                     new.raw_user_meta_data->>'picture','')) <= 500
               then coalesce(new.raw_user_meta_data->>'avatar_url',
                             new.raw_user_meta_data->>'picture','')
               else '' end,
          '{}'::jsonb, false, false
   where not exists (select 1 from public.profiles p where p.id = new.id);
  return new;
end;
$$;
revoke execute on function public.bf_criar_perfil_auth() from public, anon;
drop trigger if exists bf_criar_perfil_auth on auth.users;
create trigger bf_criar_perfil_auth after insert on auth.users
  for each row execute function public.bf_criar_perfil_auth();

-- Re-garantia de ordem: TODAS as colunas do app (sender_id,
-- author_id, recipient_id, other_id, reported_id, title_id
-- etc.) existem antes desta seção referenciá-las.
alter table public.profiles
  add column if not exists id uuid,
  add column if not exists display_name text not null default 'Cinéfilo',
  add column if not exists avatar_url text not null default '',
  add column if not exists taste jsonb not null default '{}'::jsonb,
  add column if not exists invisible boolean not null default false,
  add column if not exists is_private boolean not null default false,
  add column if not exists last_seen_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
alter table public.user_titles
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

-- ---------- 8. Unicidades (só sem duplicidade) ----------
-- O PostgREST usa on_conflict em profiles(id),
-- user_titles(user_id,title_id) e private_contacts(user_id).
-- Se já houver linha duplicada, o índice é pulado com aviso
-- em vez de reverter a migração inteira (nada é apagado).
do $$
declare r record; v_dup boolean;
begin
  for r in
    select * from (values
      ('bf_profiles_id_uidx','profiles','id',null),
      ('bf_user_titles_user_title_uidx','user_titles','user_id','title_id'),
      ('bf_private_contacts_user_uidx','private_contacts','user_id',null),
      ('bf_follows_pair_uidx','follows','follower_id','following_id'),
      ('bf_session_members_pair_uidx','session_members','session_id','user_id'),
      ('bf_whatsapp_consents_pair_uidx','whatsapp_consents','owner_id','other_id'),
      ('bf_blocks_pair_uidx','blocks','blocker_id','blocked_id'),
      ('bf_catalog_cache_chave_uidx','catalog_cache','chave',null)
    ) as v(indice, tabela, coluna1, coluna2)
  loop
    -- NULL repetido não impede índice único nem on_conflict.
    execute format(
      'select exists (select 1 from public.%I where %I is not null%s '
      || 'group by %I%s having count(*) > 1)',
      r.tabela, r.coluna1,
      case when r.coluna2 is null then ''
           else format(' and %I is not null', r.coluna2) end,
      r.coluna1,
      case when r.coluna2 is null then ''
           else format(', %I', r.coluna2) end)
      into v_dup;
    if v_dup then
      raise notice 'schema v7: índice % pulado (duplicidade em %)',
        r.indice, r.tabela;
    else
      execute format('create unique index if not exists %I '
                     || 'on public.%I (%I%s)',
                     r.indice, r.tabela, r.coluna1,
                     case when r.coluna2 is null then ''
                          else format(', %I', r.coluna2) end);
    end if;
  end loop;
end $$;
create index if not exists bf_title_comments_title_created_idx
  on public.title_comments(title_id, created_at desc);
create index if not exists bf_recommendations_recipient_idx
  on public.recommendations(recipient_id, created_at desc);
create index if not exists bf_session_messages_session_idx
  on public.session_messages(session_id, created_at);

-- Re-garantia de ordem: TODAS as colunas do app (sender_id,
-- author_id, recipient_id, other_id, reported_id, title_id
-- etc.) existem antes desta seção referenciá-las.
alter table public.profiles
  add column if not exists id uuid,
  add column if not exists display_name text not null default 'Cinéfilo',
  add column if not exists avatar_url text not null default '',
  add column if not exists taste jsonb not null default '{}'::jsonb,
  add column if not exists invisible boolean not null default false,
  add column if not exists is_private boolean not null default false,
  add column if not exists last_seen_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
alter table public.user_titles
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

-- ---------- 9. FKs que faltarem (condicionais) ----------
-- Só cria FK se os tipos conferem, se a coluna referenciada
-- é única e se ainda não há FK na coluna. NOT VALID: linha
-- antiga órfã não reverte a migração; linha nova é barrada.
-- title_comments_author_id_fkey precisa deste nome exato:
-- o app embute profiles!title_comments_author_id_fkey.
do $$
declare r record; v_ok boolean;
begin
  for r in
    select * from (values
      ('bf_profiles_id_fkey','profiles','id','auth','users','id',false),
      ('bf_user_titles_user_fkey','user_titles','user_id','public','profiles','id',false),
      ('bf_follows_follower_fkey','follows','follower_id','public','profiles','id',false),
      ('bf_follows_following_fkey','follows','following_id','public','profiles','id',false),
      ('bf_recommendations_sender_fkey','recommendations','sender_id','public','profiles','id',false),
      ('bf_recommendations_recipient_fkey','recommendations','recipient_id','public','profiles','id',false),
      ('bf_watch_sessions_host_fkey','watch_sessions','host_id','public','profiles','id',false),
      ('bf_session_members_session_fkey','session_members','session_id','public','watch_sessions','id',false),
      ('bf_session_members_user_fkey','session_members','user_id','public','profiles','id',false),
      ('bf_session_messages_session_fkey','session_messages','session_id','public','watch_sessions','id',false),
      ('bf_session_messages_sender_fkey','session_messages','sender_id','public','profiles','id',false),
      ('bf_private_contacts_user_fkey','private_contacts','user_id','public','profiles','id',false),
      ('bf_whatsapp_consents_owner_fkey','whatsapp_consents','owner_id','public','profiles','id',false),
      ('bf_whatsapp_consents_other_fkey','whatsapp_consents','other_id','public','profiles','id',false),
      ('bf_blocks_blocker_fkey','blocks','blocker_id','public','profiles','id',false),
      ('bf_blocks_blocked_fkey','blocks','blocked_id','public','profiles','id',false),
      ('bf_reports_reporter_fkey','reports','reporter_id','public','profiles','id',false),
      ('bf_reports_reported_fkey','reports','reported_id','public','profiles','id',false),
      ('title_comments_author_id_fkey','title_comments','author_id','public','profiles','id',true)
    ) as v(constraint_nome, tabela, coluna, ref_schema, ref_tabela,
           ref_coluna, nome_exato)
  loop
    select
      -- tipos iguais dos dois lados
      exists (select 1
                from information_schema.columns a
                join information_schema.columns b
                  on b.table_schema = r.ref_schema
                 and b.table_name = r.ref_tabela
                 and b.column_name = r.ref_coluna
                 and b.data_type = a.data_type
                 and b.udt_name = a.udt_name
               where a.table_schema = 'public'
                 and a.table_name = r.tabela
                 and a.column_name = r.coluna)
      -- coluna referenciada única (PK ou índice único simples)
      and exists (select 1
                    from pg_class t
                    join pg_namespace n on n.oid = t.relnamespace
                    join pg_attribute a on a.attrelid = t.oid
                                       and a.attname = r.ref_coluna
                    join pg_index i on i.indrelid = t.oid
                                   and i.indisunique
                                   and i.indpred is null
                                   and i.indkey::text = a.attnum::text
                   where n.nspname = r.ref_schema
                     and t.relname = r.ref_tabela)
      -- ainda não há FK (ou, no nome exato, não há ESTA FK)
      and not exists (select 1
                        from pg_constraint c
                        join pg_class t on t.oid = c.conrelid
                        join pg_namespace n on n.oid = t.relnamespace
                        join pg_attribute a on a.attrelid = t.oid
                                           and a.attname = r.coluna
                       where n.nspname = 'public'
                         and t.relname = r.tabela
                         and c.contype = 'f'
                         and a.attnum = any (c.conkey)
                         and (not r.nome_exato
                              or c.conname = r.constraint_nome))
      and not exists (select 1 from pg_constraint c
                        join pg_class t on t.oid = c.conrelid
                        join pg_namespace n on n.oid = t.relnamespace
                       where n.nspname = 'public'
                         and t.relname = r.tabela
                         and c.conname = r.constraint_nome)
      into v_ok;
    if v_ok then
      execute format(
        'alter table public.%I add constraint %I foreign key (%I) '
        || 'references %I.%I (%I) on delete cascade not valid',
        r.tabela, r.constraint_nome, r.coluna,
        r.ref_schema, r.ref_tabela, r.ref_coluna);
    end if;
  end loop;
end $$;

-- ---------- 10. RPCs de busca (parâmetros termo/email) ----------
create or replace function public.bf_normalizar_busca(p_texto text)
returns text language sql immutable set search_path = '' as $$
  select translate(lower(coalesce(p_texto,'')),
    'áàâãäéèêëíìîïóòôõöúùûüçñýÿ', 'aaaaaeeeeiiiiooooouuuucnyy');
$$;
-- DROP antes: a versão implantada pode ter parâmetro com
-- outro nome; CREATE OR REPLACE não troca nome de parâmetro.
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
revoke all on function public.bf_normalizar_busca(text)
  from public, anon, authenticated;
revoke all on function public.bf_buscar_por_nome(text) from public, anon;
revoke all on function public.bf_buscar_por_email(text) from public, anon;
grant execute on function public.bf_buscar_por_nome(text) to authenticated;
grant execute on function public.bf_buscar_por_email(text) to authenticated;

-- Re-garantia de ordem: TODAS as colunas do app (sender_id,
-- author_id, recipient_id, other_id, reported_id, title_id
-- etc.) existem antes desta seção referenciá-las.
alter table public.profiles
  add column if not exists id uuid,
  add column if not exists display_name text not null default 'Cinéfilo',
  add column if not exists avatar_url text not null default '',
  add column if not exists taste jsonb not null default '{}'::jsonb,
  add column if not exists invisible boolean not null default false,
  add column if not exists is_private boolean not null default false,
  add column if not exists last_seen_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
alter table public.user_titles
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

-- ---------- 11. RLS: substituir policies antigas ----------
-- Policy antiga desconhecida pode bloquear o app; todas as
-- das tabelas do app são recriadas só com colunas do app.
do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies
            where schemaname = 'public' and tablename in
              ('profiles','user_titles','follows','recommendations',
               'watch_sessions','session_members','session_messages',
               'private_contacts','whatsapp_consents','blocks',
               'reports','title_comments','catalog_cache')
  loop
    execute format('drop policy %I on public.%I',
                   r.policyname, r.tablename);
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

create policy profiles_select on public.profiles
  for select to authenticated using (
  id = auth.uid()
  or (coalesce(invisible,false)=false and coalesce(is_private,false)=false
      and not public.bf_is_blocked_pair(id, auth.uid())));
create policy profiles_insert on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_delete on public.profiles
  for delete to authenticated using (id = auth.uid());

create policy user_titles_select on public.user_titles
  for select to authenticated using (
  user_id = auth.uid()
  or (exists (select 1 from public.profiles p
               where p.id = user_titles.user_id
                 and coalesce(p.invisible,false)=false
                 and coalesce(p.is_private,false)=false)
      and public.bf_are_mutual_follows(user_id, auth.uid())
      and not public.bf_is_blocked_pair(user_id, auth.uid())));
create policy user_titles_insert on public.user_titles
  for insert to authenticated with check (user_id = auth.uid());
create policy user_titles_update on public.user_titles
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy user_titles_delete on public.user_titles
  for delete to authenticated using (user_id = auth.uid());

-- Seguir NÃO exige mutualidade: alvo visível, sem bloqueio,
-- sem seguir a si mesmo. É o primeiro follow que cria a amizade.
create policy follows_select on public.follows
  for select to authenticated using (
  follower_id = auth.uid() or following_id = auth.uid());
create policy follows_insert on public.follows
  for insert to authenticated with check (
  follower_id = auth.uid()
  and following_id <> auth.uid()
  and exists (select 1 from public.profiles p
               where p.id = follows.following_id
                 and coalesce(p.invisible,false)=false
                 and coalesce(p.is_private,false)=false)
  and not public.bf_is_blocked_pair(follower_id, following_id));
create policy follows_delete on public.follows
  for delete to authenticated using (follower_id = auth.uid());

create policy recommendations_select on public.recommendations
  for select to authenticated using (
  sender_id = auth.uid() or recipient_id = auth.uid());
create policy recommendations_insert on public.recommendations
  for insert to authenticated with check (
  sender_id = auth.uid()
  and public.bf_are_mutual_follows(sender_id, recipient_id)
  and not public.bf_is_blocked_pair(sender_id, recipient_id));
create policy recommendations_update on public.recommendations
  for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

create policy watch_sessions_select on public.watch_sessions
  for select to authenticated using (
  host_id = auth.uid()
  or exists (select 1 from public.session_members m
              where m.session_id = watch_sessions.id
                and m.user_id = auth.uid()));
create policy watch_sessions_insert on public.watch_sessions
  for insert to authenticated with check (host_id = auth.uid());
create policy watch_sessions_update on public.watch_sessions
  for update to authenticated
  using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy watch_sessions_delete on public.watch_sessions
  for delete to authenticated using (host_id = auth.uid());

create policy session_members_select on public.session_members
  for select to authenticated using (
  user_id = auth.uid()
  or public.bf_is_session_host(session_id, auth.uid())
  or public.bf_is_session_member(session_id, auth.uid()));
create policy session_members_insert on public.session_members
  for insert to authenticated with check (
  public.bf_is_session_host(session_id, auth.uid())
  and (user_id = auth.uid()
       or public.bf_are_mutual_follows(user_id, auth.uid()))
  and not public.bf_is_blocked_pair(user_id, auth.uid()));
create policy session_members_update on public.session_members
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy session_members_delete on public.session_members
  for delete to authenticated using (
  (user_id = auth.uid()
   and not public.bf_is_session_host(session_id, auth.uid()))
  or (public.bf_is_session_host(session_id, auth.uid())
      and user_id <> auth.uid()));

create policy session_messages_select on public.session_messages
  for select to authenticated using (
  public.bf_is_session_member(session_id, auth.uid()));
create policy session_messages_insert on public.session_messages
  for insert to authenticated with check (
  sender_id = auth.uid()
  and public.bf_is_session_member(session_id, auth.uid()));
create policy session_messages_delete on public.session_messages
  for delete to authenticated using (sender_id = auth.uid());

create policy whatsapp_consents_select on public.whatsapp_consents
  for select to authenticated using (
  owner_id = auth.uid() or other_id = auth.uid());
create policy whatsapp_consents_insert on public.whatsapp_consents
  for insert to authenticated with check (
  owner_id = auth.uid()
  and public.bf_are_mutual_follows(owner_id, other_id)
  and not public.bf_is_blocked_pair(owner_id, other_id));
create policy whatsapp_consents_delete on public.whatsapp_consents
  for delete to authenticated using (owner_id = auth.uid());

create policy private_contacts_select on public.private_contacts
  for select to authenticated using (
  user_id = auth.uid()
  or (exists (select 1 from public.whatsapp_consents c
               where c.owner_id = private_contacts.user_id
                 and c.other_id = auth.uid())
      and exists (select 1 from public.whatsapp_consents c2
                   where c2.owner_id = auth.uid()
                     and c2.other_id = private_contacts.user_id)));
create policy private_contacts_insert on public.private_contacts
  for insert to authenticated with check (user_id = auth.uid());
create policy private_contacts_update on public.private_contacts
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy private_contacts_delete on public.private_contacts
  for delete to authenticated using (user_id = auth.uid());

create policy blocks_select on public.blocks
  for select to authenticated using (blocker_id = auth.uid());
create policy blocks_insert on public.blocks
  for insert to authenticated
  with check (blocker_id = auth.uid() and blocked_id <> auth.uid());
create policy blocks_delete on public.blocks
  for delete to authenticated using (blocker_id = auth.uid());

create policy reports_select on public.reports
  for select to authenticated using (reporter_id = auth.uid());
create policy reports_insert on public.reports
  for insert to authenticated
  with check (reporter_id = auth.uid() and reported_id <> auth.uid());

create policy title_comments_select on public.title_comments
  for select to authenticated using (
  author_id = auth.uid()
  or (exists (select 1 from public.profiles p
               where p.id = title_comments.author_id
                 and coalesce(p.invisible,false)=false
                 and coalesce(p.is_private,false)=false)
      and not public.bf_is_blocked_pair(author_id, auth.uid())));
create policy title_comments_insert on public.title_comments
  for insert to authenticated with check (
  author_id = auth.uid()
  and exists (select 1 from public.profiles p where p.id = auth.uid()
                and coalesce(p.invisible,false)=false
                and coalesce(p.is_private,false)=false));
create policy title_comments_update on public.title_comments
  for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid()
  and exists (select 1 from public.profiles p where p.id = auth.uid()
                and coalesce(p.invisible,false)=false
                and coalesce(p.is_private,false)=false));
create policy title_comments_delete on public.title_comments
  for delete to authenticated using (author_id = auth.uid());
-- catalog_cache: sem policy pública de propósito (só service_role).

-- ---------- 12. Grants mínimos ----------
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

-- ---------- 13. Realtime ----------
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
      execute format(
        'alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
              when undefined_object then null;
    end;
  end loop;
end $$;

-- Conferência final (só leitura): contas auth x perfis.
select (select count(*) from auth.users) as contas_auth,
       (select count(*) from public.profiles) as perfis,
       (select count(*) from public.follows) as follows;
