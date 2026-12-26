-- Bora de Filme — schema v14 CURTO: sync completo (0.0.128)
-- Garante colunas que o app usa, relaxa NOT NULL legado que
-- recusava insert, unicidades dos upserts e espelho
-- invisible/is_private. Aditivo; não apaga dados.
alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists taste jsonb;
alter table public.profiles add column if not exists invisible boolean not null default false;
alter table public.profiles add column if not exists is_private boolean not null default false;
alter table public.profiles add column if not exists last_seen_at timestamptz;
alter table public.profiles add column if not exists updated_at timestamptz;
update public.profiles set invisible = is_private where invisible is distinct from is_private and is_private;
update public.profiles set is_private = invisible where is_private is distinct from invisible and invisible;
alter table public.user_titles add column if not exists title_id text;
alter table public.user_titles add column if not exists status text;
alter table public.user_titles add column if not exists rating integer;
alter table public.user_titles add column if not exists comment text;
alter table public.user_titles add column if not exists favorite boolean not null default false;
alter table public.user_titles add column if not exists watched_on text;
alter table public.user_titles add column if not exists progresso_temporada integer;
alter table public.user_titles add column if not exists progresso_episodio integer;
alter table public.user_titles add column if not exists updated_at timestamptz;
alter table public.recommendations add column if not exists sender_id uuid;
alter table public.recommendations add column if not exists recipient_id uuid;
alter table public.recommendations add column if not exists title_id text;
alter table public.recommendations add column if not exists message text;
alter table public.recommendations add column if not exists read_at timestamptz;
alter table public.watch_sessions add column if not exists host_id uuid;
alter table public.watch_sessions add column if not exists title_id text;
alter table public.watch_sessions add column if not exists starts_at timestamptz;
alter table public.watch_sessions add column if not exists note text;
alter table public.session_messages add column if not exists sender_id uuid;
alter table public.session_messages add column if not exists body text;
alter table public.title_comments add column if not exists title_id text;
alter table public.title_comments add column if not exists author_id uuid;
alter table public.title_comments add column if not exists body text;
alter table public.title_comments add column if not exists spoiler boolean not null default false;
alter table public.title_comments add column if not exists updated_at timestamptz;
alter table public.whatsapp_consents add column if not exists owner_id uuid;
alter table public.whatsapp_consents add column if not exists other_id uuid;
alter table public.reports add column if not exists reporter_id uuid;
alter table public.reports add column if not exists reported_id uuid;
alter table public.reports add column if not exists reason text;
-- relaxa NOT NULL de colunas legadas (username, media_type,
-- tmdb_id, title, receiver_id...) que o app não preenche
do $$
declare r record;
begin
  for r in select table_name, column_name from information_schema.columns
    where table_schema='public' and is_nullable='NO'
      and column_default is null
      and table_name in ('profiles','user_titles','recommendations',
        'watch_sessions','session_members','session_messages',
        'title_comments','private_contacts','whatsapp_consents',
        'blocks','reports','follows')
      and column_name not in ('id','user_id','follower_id','following_id',
        'blocker_id','blocked_id','session_id','list_id')
  loop
    execute format('alter table public.%I alter column %I drop not null',
      r.table_name, r.column_name);
  end loop;
end $$;
create unique index if not exists user_titles_user_title_uidx
  on public.user_titles(user_id, title_id);
create unique index if not exists private_contacts_user_uidx
  on public.private_contacts(user_id);
grant select, insert, update, delete on public.profiles,
  public.user_titles, public.follows, public.recommendations,
  public.watch_sessions, public.session_members,
  public.session_messages, public.title_comments,
  public.private_contacts, public.whatsapp_consents,
  public.blocks, public.reports to authenticated;
notify pgrst, 'reload schema';
select 'v14 ok' as resultado,
  (select count(*) from public.profiles) as perfis,
  (select count(*) from public.user_titles) as titulos,
  (select count(*) from public.follows) as follows;
