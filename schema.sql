-- ============================================================
-- Bora de Filme — schema do servidor (Supabase/Postgres)
--
-- Como aplicar: Supabase Dashboard > SQL Editor > cole este
-- arquivo inteiro e execute. Pressupõe um projeto Supabase
-- novo (ou já com estas tabelas) com Auth habilitado e os
-- provedores Google e Discord configurados no painel.
--
-- Idempotente e sem apagar dados: pode rodar de novo quantas
-- vezes precisar. Tabelas são "create table if not exists",
-- policies são derrubadas e recriadas, funções/triggers são
-- substituídos. Nenhum dado é apagado por este script.
--
-- Decisões de privacidade (o porquê de cada regra está nos
-- comentários junto das policies):
--   * Perfil invisível some: quem liga "invisible" não aparece
--     para ninguém (nem na busca, nem pode ser seguido), e as
--     listas dele também somem para os outros.
--   * Listas (quero/assisti, notas, comentários) só são
--     visíveis para amigos mútuos: os dois precisam se seguir.
--     Seguir alguém sozinho não revela nada da pessoa.
--   * WhatsApp só com consentimento dos dois lados: o número
--     fica numa tabela privada separada (private_contacts) e
--     só é liberado quando os dois registraram consentimento
--     um para o outro. Revogável a qualquer momento.
--   * Bloqueio corta o vínculo: bloquear apaga follows e
--     consentimentos de WhatsApp nos dois sentidos, e o par
--     bloqueado não se enxerga nem interage mais.
--   * Visitante (sem login) não acessa nada: todas as policies
--     são só para "authenticated" e o papel "anon" não tem
--     grant nenhum nestas tabelas.
--
-- IMPORTANTE — teste ao vivo obrigatório: este arquivo foi
-- revisado à mão, sem servidor para executar. Depois de
-- aplicar, teste o RLS com DUAS contas reais antes de
-- confiar: perfil invisível, listas de quem não é amigo
-- mútuo, WhatsApp com consentimento de um lado só, bloqueio,
-- sessão combinada (convidado, confirmado, recusado) e
-- mensagens. RLS errado não dá erro — só vaza ou bloqueia
-- em silêncio.
--
-- Notas para o app:
--   * Após o primeiro login, o app cria a linha em profiles
--     (id = auth.uid()). Sem perfil, as FKs barram o resto.
--   * Ao criar uma sessão combinada, o anfitrião precisa se
--     inserir em session_members como 'confirmed': é essa
--     linha que libera o chat da sessão para ele também.
--   * title_id é o slug do título no catálogo do app
--     (ex.: 'filme-exemplo-2024'); não há FK porque o
--     catálogo vive no app, não no banco.
-- ============================================================

create extension if not exists pgcrypto;

-- ============================================================
-- Tabelas
-- ============================================================

-- ---------- perfis ----------
-- taste: preferências de gosto (gêneros etc.) em jsonb, com
-- teto de tamanho para ninguém inflar a linha. Atenção: RLS
-- protege linhas, não colunas — quem pode ver o perfil vê
-- também taste e last_seen_at. Não guarde segredo aqui;
-- dado sensível de verdade vai em tabela própria
-- (private_contacts é o exemplo).
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Cinéfilo'
    check (char_length(display_name) between 1 and 80),
  avatar_url text not null default ''
    check (char_length(avatar_url) <= 500
           and (avatar_url = '' or avatar_url like 'https://%')),
  taste jsonb not null default '{}'::jsonb
    check (pg_column_size(taste) <= 8192),
  invisible boolean not null default false,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- listas do usuário (quero / assisti / nota) ----------
-- status nulo = título só marcado (favorito/comentário) sem
-- estar em lista. Nota só faz sentido para quem assistiu.
create table if not exists public.user_titles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  title_id text not null
    check (char_length(title_id) between 1 and 80
           and title_id ~ '^[a-z0-9][a-z0-9-]*$'),
  status text check (status in ('quero', 'assisti')),
  rating int check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 140),
  favorite boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, title_id),
  check (rating is null or status = 'assisti')
);

-- ---------- seguir / amigos ----------
-- "Amigo" no app = follow mútuo (os dois se seguem). É esse
-- vínculo que libera listas, indicações e WhatsApp.
create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

-- ---------- indicações entre amigos ----------
create table if not exists public.recommendations (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  title_id text not null
    check (char_length(title_id) between 1 and 80
           and title_id ~ '^[a-z0-9][a-z0-9-]*$'),
  message text not null default '' check (char_length(message) <= 140),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

-- ---------- sessões combinadas (assistir junto) ----------
create table if not exists public.watch_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  title_id text not null
    check (char_length(title_id) between 1 and 80
           and title_id ~ '^[a-z0-9][a-z0-9-]*$'),
  note text not null default '' check (char_length(note) <= 140),
  starts_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- invited = convidado, confirmed = confirmou, declined = recusou.
-- O anfitrião também tem linha aqui (confirmed), criada pelo app.
create table if not exists public.session_members (
  session_id uuid not null references public.watch_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'invited'
    check (status in ('invited', 'confirmed', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

-- ---------- chat da sessão combinada ----------
create table if not exists public.session_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.watch_sessions (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null
    check (char_length(body) between 1 and 500
           and char_length(trim(body)) > 0),
  created_at timestamptz not null default now()
);

-- ---------- WhatsApp (tabela privada + consentimento) ----------
-- O número NUNCA fica em profiles: fica aqui, e a policy de
-- leitura exige consentimento registrado dos dois lados.
create table if not exists public.private_contacts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  whatsapp text not null default ''
    check (whatsapp = '' or whatsapp ~ '^[0-9]{10,15}$'),
  updated_at timestamptz not null default now()
);

-- Uma linha = "owner aceita mostrar o WhatsApp para other".
-- Só com as duas linhas (ida e volta) o número aparece.
create table if not exists public.whatsapp_consents (
  owner_id uuid not null references public.profiles (id) on delete cascade,
  other_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, other_id),
  check (owner_id <> other_id)
);

-- ---------- bloqueios e denúncias ----------
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  check (reporter_id <> reported_id)
);

-- ---------- índices ----------
create index if not exists profiles_display_name_lower_idx
  on public.profiles (lower(display_name));
create index if not exists user_titles_user_status_idx
  on public.user_titles (user_id, status);
create index if not exists follows_following_idx
  on public.follows (following_id);
create index if not exists recommendations_recipient_idx
  on public.recommendations (recipient_id, created_at desc);
create index if not exists watch_sessions_host_idx
  on public.watch_sessions (host_id);
create index if not exists watch_sessions_starts_at_idx
  on public.watch_sessions (starts_at);
create index if not exists session_members_user_idx
  on public.session_members (user_id);
create index if not exists session_messages_session_idx
  on public.session_messages (session_id, created_at);
create index if not exists whatsapp_consents_other_idx
  on public.whatsapp_consents (other_id);
create index if not exists blocks_blocked_idx
  on public.blocks (blocked_id);
create index if not exists reports_reported_idx
  on public.reports (reported_id);

-- ============================================================
-- Funções auxiliares (security definer)
-- Rodam como dono das tabelas, fora do RLS: é o que evita
-- recursão infinita de policy (policy de uma tabela
-- consultando outra tabela cuja policy consulta a primeira).
-- Só devolvem booleanos sobre o par perguntado; não vazam
-- linhas. EXECUTE só para authenticated.
-- ============================================================

-- Os dois se seguem? (vínculo de amizade do app)
create or replace function public.bf_are_mutual_follows(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.follows
                  where follower_id = a and following_id = b)
     and exists (select 1 from public.follows
                  where follower_id = b and following_id = a);
$$;

-- Existe bloqueio em qualquer sentido entre os dois?
create or replace function public.bf_is_blocked_pair(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.blocks
                  where (blocker_id = a and blocked_id = b)
                     or (blocker_id = b and blocked_id = a));
$$;

-- É membro ativo da sessão (convidado ou confirmado)?
-- Quem recusou (declined) não lê nem escreve no chat.
-- O anfitrião conta sempre, mesmo se cancelar a própria
-- presença: a sessão é dele e o chat continua acessível.
create or replace function public.bf_is_session_member(p_session uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.session_members
                  where session_id = p_session
                    and user_id = p_user
                    and status in ('invited', 'confirmed'))
      or exists (select 1 from public.watch_sessions
                  where id = p_session and host_id = p_user);
$$;

-- É o anfitrião da sessão?
create or replace function public.bf_is_session_host(p_session uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.watch_sessions
                  where id = p_session and host_id = p_user);
$$;

revoke execute on function public.bf_are_mutual_follows(uuid, uuid) from public, anon;
revoke execute on function public.bf_is_blocked_pair(uuid, uuid) from public, anon;
revoke execute on function public.bf_is_session_member(uuid, uuid) from public, anon;
revoke execute on function public.bf_is_session_host(uuid, uuid) from public, anon;
grant execute on function public.bf_are_mutual_follows(uuid, uuid) to authenticated;
grant execute on function public.bf_is_blocked_pair(uuid, uuid) to authenticated;
grant execute on function public.bf_is_session_member(uuid, uuid) to authenticated;
grant execute on function public.bf_is_session_host(uuid, uuid) to authenticated;

-- ============================================================
-- Triggers
-- ============================================================

-- updated_at automático em qualquer UPDATE.
create or replace function public.bf_set_updated_at()
returns trigger
language plpgsql
set search_path = public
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

-- Indicação é imutável: depois de enviada, só read_at pode
-- mudar (marcar como lida). Sem isso, quem recebe poderia
-- reescrever a mensagem/título que o outro mandou.
create or replace function public.bf_recommendation_immutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.sender_id is distinct from old.sender_id
     or new.recipient_id is distinct from old.recipient_id
     or new.title_id is distinct from old.title_id
     or new.message is distinct from old.message
     or new.created_at is distinct from old.created_at then
    raise exception 'Indicação não pode ser alterada; só read_at pode mudar.';
  end if;
  return new;
end;
$$;

drop trigger if exists recommendations_immutable on public.recommendations;
create trigger recommendations_immutable
  before update on public.recommendations
  for each row execute function public.bf_recommendation_immutable();

-- Bloquear corta o vínculo na hora: apaga follows e
-- consentimentos de WhatsApp nos dois sentidos entre o par.
-- (Indicações e sessões antigas ficam no histórico, mas as
-- policies impedem qualquer interação nova do par.)
-- security definer porque apaga linhas que são do outro lado
-- também, coisa que o RLS do bloqueador não permitiria.
create or replace function public.bf_on_block()
returns trigger
language plpgsql
security definer
set search_path = public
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

-- Funções de trigger não são chamáveis direto pela API
-- (retorno trigger), mas tiramos o EXECUTE público mesmo assim.
revoke execute on function public.bf_set_updated_at() from public, anon;
revoke execute on function public.bf_recommendation_immutable() from public, anon;
revoke execute on function public.bf_on_block() from public, anon;

-- ============================================================
-- RLS — ligado em TODAS as tabelas, policies só para
-- "authenticated". Sem policy para uma operação = operação
-- proibida (é assim que "sem delete" é garantido abaixo,
-- reforçado pela falta do grant correspondente).
-- ============================================================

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

-- ---------- profiles ----------
-- Leitura: o próprio sempre; os outros só se o perfil não
-- estiver invisível e não houver bloqueio em nenhum sentido
-- (quem bloqueou não vê o bloqueado e vice-versa — assim o
-- bloqueio também esconde quem bloqueou).
-- Escrita: só o dono, e só a própria linha.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated using (
    id = auth.uid()
    or (invisible = false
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

-- ---------- user_titles ----------
-- Listas são o coração social do app, mas só para amigos
-- mútuos: o dono lê sempre; outra pessoa só lê se o dono
-- não estiver invisível, os dois se seguirem e não houver
-- bloqueio. Seguir sozinho (sem ser seguido de volta) não
-- revela lista de ninguém.
-- Escrita: só o dono das listas.
drop policy if exists user_titles_select on public.user_titles;
create policy user_titles_select on public.user_titles
  for select to authenticated using (
    user_id = auth.uid()
    or (
      exists (select 1 from public.profiles p
               where p.id = user_titles.user_id
                 and p.invisible = false)
      and public.bf_are_mutual_follows(user_id, auth.uid())
      and not public.bf_is_blocked_pair(user_id, auth.uid())
    )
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

-- ---------- follows ----------
-- Cada um só enxerga follows em que participa (quem eu sigo
-- e quem me segue); a rede dos outros não é pública.
-- Seguir exige alvo visível (perfil invisível não pode ser
-- seguido — nem aparece para ser encontrado) e sem bloqueio.
-- Deixar de seguir: só o próprio follow. Sem update: follow
-- ou existe ou não existe.
drop policy if exists follows_select on public.follows;
create policy follows_select on public.follows
  for select to authenticated using (
    follower_id = auth.uid() or following_id = auth.uid()
  );
drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows
  for insert to authenticated with check (
    follower_id = auth.uid()
    and exists (select 1 from public.profiles p
                 where p.id = follows.following_id
                   and p.invisible = false)
    and not public.bf_is_blocked_pair(follower_id, following_id)
  );
drop policy if exists follows_delete on public.follows;
create policy follows_delete on public.follows
  for delete to authenticated using (follower_id = auth.uid());

-- ---------- recommendations ----------
-- Indicação só entre amigos mútuos (sem spam para estranho)
-- e sem bloqueio. Leem remetente e destinatário. Update só
-- do destinatário e, pelo trigger de imutabilidade, só o
-- read_at muda. SEM delete, de propósito: indicação enviada
-- vira histórico dos dois; ninguém apaga a prova do que
-- mandou/recebeu (some só se a conta de um dos dois for
-- excluída, pelo cascade).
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

-- ---------- watch_sessions ----------
-- Sessão combinada é privada do grupo: lê o anfitrião e quem
-- tem linha de membro (qualquer status — quem recusou ainda
-- vê a sessão para poder mudar de ideia e confirmar).
-- Criar/editar/apagar: só o anfitrião.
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

-- ---------- session_members ----------
-- Leitura: anfitrião e membros ativos (convidado/confirmado)
-- veem a lista de membros; quem recusou vê só a própria
-- linha (não acompanha mais o grupo). A leitura usa as
-- funções auxiliares em vez de subconsulta na própria
-- tabela, que causaria recursão infinita de policy.
-- Convite: só o anfitrião insere membros — inclusive a si
-- mesmo como 'confirmed' ao criar a sessão — e só convida
-- amigo mútuo (sessão não vira canal de spam para estranho).
-- Também não dá para convidar quem tem bloqueio com o
-- anfitrião em qualquer sentido.
-- Status: cada um muda só o próprio (confirmar/recusar).
-- Sair/remover: a pessoa sai sozinha; o anfitrião remove os
-- outros, mas não deleta a si mesmo (para encerrar, apaga a
-- sessão inteira).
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

-- ---------- session_messages ----------
-- Chat só para membro ativo (convidado ou confirmado; quem
-- recusou sai do chat) e para o anfitrião, sempre. Apagar: só quem
-- mandou a mensagem. Sem update: mensagem enviada não se
-- edita.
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

-- ---------- whatsapp_consents ----------
-- Consentimento só entre amigos mútuos e sem bloqueio —
-- pedir WhatsApp de estranho nem registra. Cada um vê os
-- consentimentos em que participa e pode revogar o próprio
-- a qualquer momento (apagar a linha esconde o número na
-- hora, porque a leitura exige os dois lados).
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

-- ---------- private_contacts ----------
-- O número só aparece para o dono e para quem tiver
-- consentimento DOS DOIS lados: o dono aceitou mostrar para
-- a pessoa E a pessoa aceitou mostrar para o dono. Um lado
-- só não libera nada. Escrita: só o dono do número.
drop policy if exists private_contacts_select on public.private_contacts;
create policy private_contacts_select on public.private_contacts
  for select to authenticated using (
    user_id = auth.uid()
    or (
      exists (select 1 from public.whatsapp_consents c
               where c.owner_id = private_contacts.user_id
                 and c.other_id = auth.uid())
      and exists (select 1 from public.whatsapp_consents c2
                   where c2.owner_id = auth.uid()
                     and c2.other_id = private_contacts.user_id)
    )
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

-- ---------- blocks ----------
-- Bloqueio é assunto só de quem bloqueou: o bloqueado não
-- lê a lista nem descobre o bloqueio pela API (só percebe
-- que o perfil sumiu). Sem update.
drop policy if exists blocks_select on public.blocks;
create policy blocks_select on public.blocks
  for select to authenticated using (blocker_id = auth.uid());
drop policy if exists blocks_insert on public.blocks;
create policy blocks_insert on public.blocks
  for insert to authenticated with check (blocker_id = auth.uid());
drop policy if exists blocks_delete on public.blocks;
create policy blocks_delete on public.blocks
  for delete to authenticated using (blocker_id = auth.uid());

-- ---------- reports ----------
-- Denúncia: quem denunciou pode rever as próprias; ninguém
-- lê denúncia dos outros (nem o denunciado). Sem
-- update/delete: denúncia registrada não se edita nem some
-- pela API — moderação lê pelo painel/service_role.
drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports
  for select to authenticated using (reporter_id = auth.uid());
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports
  for insert to authenticated with check (reporter_id = auth.uid());

-- ============================================================
-- Grants mínimos
-- O Supabase concede grants amplos por padrão em tabelas
-- novas do schema public; aqui a gente fecha: anon e public
-- sem nada, authenticated só com as operações que têm
-- policy (operação sem grant nem chega no RLS).
-- ============================================================

revoke all on table
  public.profiles, public.user_titles, public.follows,
  public.recommendations, public.watch_sessions,
  public.session_members, public.session_messages,
  public.private_contacts, public.whatsapp_consents,
  public.blocks, public.reports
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

-- ============================================================
-- Realtime
-- Tabelas sociais entram na publicação supabase_realtime
-- para o app receber mudanças ao vivo (nova indicação,
-- convite, mensagem, follow...). O Realtime respeita o RLS:
-- cada cliente só recebe eventos das linhas que as policies
-- deixam ele ler.
--
-- Fora de propósito: private_contacts (número de WhatsApp
-- não trafega em evento; o app busca quando precisar),
-- blocks e reports (assunto privado, sem evento para
-- ninguém).
--
-- replica identity full: sem isso, evento de DELETE só traz
-- a chave primária e o Realtime não consegue aplicar o RLS
-- sobre a linha apagada — com full, a linha antiga vai
-- inteira no WAL e o filtro de RLS funciona também no
-- delete (ex.: deixar de seguir, sair da sessão).
-- ============================================================

alter table public.profiles replica identity full;
alter table public.user_titles replica identity full;
alter table public.follows replica identity full;
alter table public.recommendations replica identity full;
alter table public.watch_sessions replica identity full;
alter table public.session_members replica identity full;
alter table public.session_messages replica identity full;
alter table public.whatsapp_consents replica identity full;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'user_titles', 'follows', 'recommendations',
    'watch_sessions', 'session_members', 'session_messages',
    'whatsapp_consents'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;   -- já estava publicada
      when undefined_object then null;   -- publicação ainda não existe
    end;
  end loop;
end;
$$;
