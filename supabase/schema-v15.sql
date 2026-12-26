-- Bora de Filme — schema v15 CURTO: sync 0.0.129
-- Corrige recursão infinita nas policies shared_* (500) e
-- garante notifications (GET dava 400). Aditivo/idempotente.
create table if not exists public.shared_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null default 'Lista compartilhada',
  created_at timestamptz not null default now());
create table if not exists public.shared_list_members (
  list_id uuid not null references public.shared_lists(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (list_id, user_id));
create table if not exists public.shared_list_items (
  list_id uuid not null references public.shared_lists(id) on delete cascade,
  title_id text not null,
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (list_id, title_id));
-- security definer: lê sem disparar as policies (sem recursão)
create or replace function public.bf_is_shared_member(p_list_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.shared_list_members m
  where m.list_id = p_list_id and m.user_id = auth.uid()) $$;
create or replace function public.bf_is_shared_owner(p_list_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.shared_lists l
  where l.id = p_list_id and l.owner_id = auth.uid()) $$;
revoke all on function public.bf_is_shared_member(uuid) from public, anon;
revoke all on function public.bf_is_shared_owner(uuid) from public, anon;
grant execute on function public.bf_is_shared_member(uuid) to authenticated;
grant execute on function public.bf_is_shared_owner(uuid) to authenticated;
alter table public.shared_lists enable row level security;
alter table public.shared_list_members enable row level security;
alter table public.shared_list_items enable row level security;
drop policy if exists shared_lists_select on public.shared_lists;
create policy shared_lists_select on public.shared_lists for select
  to authenticated using (owner_id = auth.uid()
    or public.bf_is_shared_member(id));
drop policy if exists shared_lists_insert on public.shared_lists;
create policy shared_lists_insert on public.shared_lists for insert
  to authenticated with check (owner_id = auth.uid());
drop policy if exists shared_lists_update on public.shared_lists;
create policy shared_lists_update on public.shared_lists for update
  to authenticated using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
drop policy if exists shared_lists_delete on public.shared_lists;
create policy shared_lists_delete on public.shared_lists for delete
  to authenticated using (owner_id = auth.uid());
drop policy if exists shared_members_select on public.shared_list_members;
create policy shared_members_select on public.shared_list_members for select
  to authenticated using (user_id = auth.uid()
    or public.bf_is_shared_owner(list_id)
    or public.bf_is_shared_member(list_id));
drop policy if exists shared_members_insert on public.shared_list_members;
create policy shared_members_insert on public.shared_list_members for insert
  to authenticated with check (public.bf_is_shared_owner(list_id));
drop policy if exists shared_members_delete on public.shared_list_members;
create policy shared_members_delete on public.shared_list_members for delete
  to authenticated using (user_id = auth.uid()
    or public.bf_is_shared_owner(list_id));
drop policy if exists shared_items_select on public.shared_list_items;
create policy shared_items_select on public.shared_list_items for select
  to authenticated using (public.bf_is_shared_member(list_id)
    or public.bf_is_shared_owner(list_id));
drop policy if exists shared_items_insert on public.shared_list_items;
create policy shared_items_insert on public.shared_list_items for insert
  to authenticated with check (added_by = auth.uid()
    and (public.bf_is_shared_member(list_id)
      or public.bf_is_shared_owner(list_id)));
drop policy if exists shared_items_delete on public.shared_list_items;
create policy shared_items_delete on public.shared_list_items for delete
  to authenticated using (public.bf_is_shared_member(list_id)
    or public.bf_is_shared_owner(list_id));
revoke all on public.shared_lists, public.shared_list_members,
  public.shared_list_items from public, anon;
grant select, insert, update, delete on public.shared_lists to authenticated;
grant select, insert, delete on public.shared_list_members,
  public.shared_list_items to authenticated;
-- notifications: tabela/colunas que faltavam no banco real
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  recipient_id uuid references public.profiles(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  type text, title text, body text, message text,
  data jsonb not null default '{}'::jsonb,
  payload jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
alter table public.notifications
  add column if not exists user_id uuid,
  add column if not exists recipient_id uuid,
  add column if not exists sender_id uuid,
  add column if not exists actor_id uuid,
  add column if not exists type text,
  add column if not exists title text,
  add column if not exists body text,
  add column if not exists message text,
  add column if not exists data jsonb not null default '{}'::jsonb,
  add column if not exists payload jsonb not null default '{}'::jsonb,
  add column if not exists is_read boolean not null default false,
  add column if not exists read_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select
  to authenticated using (user_id = auth.uid()
    or recipient_id = auth.uid());
drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications for insert
  to authenticated with check (sender_id = auth.uid()
    or actor_id = auth.uid() or user_id = auth.uid()
    or recipient_id = auth.uid());
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update
  to authenticated using (user_id = auth.uid()
    or recipient_id = auth.uid())
  with check (user_id = auth.uid() or recipient_id = auth.uid());
drop policy if exists notifications_delete on public.notifications;
create policy notifications_delete on public.notifications for delete
  to authenticated using (user_id = auth.uid()
    or recipient_id = auth.uid());
revoke all on public.notifications from public, anon;
grant select, insert, update, delete on public.notifications to authenticated;
notify pgrst, 'reload schema';
select 'v15 ok' as resultado,
  (select count(*) from public.shared_lists) as listas,
  (select count(*) from public.notifications) as notificacoes;
