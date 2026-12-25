-- Bora de Filme — schema v10 CURTO: colunas que faltam
alter table public.profiles add column if not exists last_seen_at timestamptz;
alter table public.user_titles add column if not exists title_id text;
alter table public.user_titles add column if not exists comment text;
alter table public.user_titles add column if not exists favorite boolean not null default false;
alter table public.user_titles add column if not exists watched_on text;
alter table public.title_comments add column if not exists title_id text;
alter table public.title_comments add column if not exists spoiler boolean not null default false;
alter table public.title_comments add column if not exists updated_at timestamptz not null default now();
alter table public.watch_sessions add column if not exists title_id text;
alter table public.watch_sessions add column if not exists starts_at timestamptz;
alter table public.watch_sessions add column if not exists updated_at timestamptz not null default now();
alter table public.watch_sessions add column if not exists note text;
alter table public.recommendations add column if not exists title_id text;
alter table public.recommendations add column if not exists read_at timestamptz;
alter table public.session_members add column if not exists created_at timestamptz not null default now();
alter table public.session_members add column if not exists updated_at timestamptz not null default now();
alter table public.session_messages add column if not exists sender_id uuid;
alter table public.whatsapp_consents add column if not exists other_id uuid;
alter table public.reports add column if not exists reported_id uuid;
notify pgrst, 'reload schema';
select table_name, column_name from information_schema.columns
where table_schema='public' and table_name in ('profiles','user_titles','title_comments','watch_sessions')
order by table_name, ordinal_position;
