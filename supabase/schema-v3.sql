-- ============================================================
-- Bora de Filme — schema v3 (0.03): comentários públicos
-- ------------------------------------------------------------
-- Como aplicar: Supabase Dashboard > SQL Editor > cole este
-- arquivo inteiro e execute (junto do schema-v2.sql, em
-- qualquer ordem depois do schema.sql original).
-- Idempotente e sem apagar dados: pode rodar de novo quantas
-- vezes precisar. Não altera nenhuma tabela anterior.
--
-- Cada título (real do TMDB ou de exemplo) tem uma área de
-- comentários de quem usa o app: amigos e também quem a
-- pessoa não conhece. Regras:
--   * Só quem está logado lê e comenta. Visitante NÃO lê:
--     mostrar nome/foto de quem comentou para visitante
--     exigiria expor dados de profiles para anon, e a gente
--     preferiu segurança — o app convida a entrar com Google.
--   * Autor com perfil invisível some dos comentários dos
--     outros (e não consegue comentar até desligar o
--     invisível, porque comentar mostra nome e foto). O
--     próprio autor sempre vê os comentários dele.
--   * Bloqueio vale aqui também: quem bloqueou não vê os
--     comentários do bloqueado, e vice-versa.
--   * Editar/apagar: só o autor. Denunciar e bloquear usam
--     as tabelas reports/blocks que já existem.
--   * Anti-spam simples: teto generoso de comentários por
--     hora por pessoa, aplicado por trigger no banco.
-- ============================================================

create table if not exists public.title_comments (
  id uuid primary key default gen_random_uuid(),
  title_id text not null
    check (char_length(title_id) between 1 and 80
           and title_id ~ '^[a-z0-9][a-z0-9-]*$'),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null
    check (char_length(body) between 1 and 500
           and char_length(trim(body)) > 0),
  spoiler boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists title_comments_title_created_idx
  on public.title_comments (title_id, created_at desc);
create index if not exists title_comments_author_created_idx
  on public.title_comments (author_id, created_at desc);

-- ---------- triggers ----------
-- updated_at automático (reaproveita a função do schema.sql;
-- recriada aqui para este arquivo rodar sozinho depois dele).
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

drop trigger if exists title_comments_set_updated_at on public.title_comments;
create trigger title_comments_set_updated_at
  before update on public.title_comments
  for each row execute function public.bf_set_updated_at();

-- Comentário editável só no texto e no spoiler: autor, título
-- e data de criação não mudam (senão daria para reescrever a
-- história e jogar o comentário para outro título/pessoa).
create or replace function public.bf_title_comment_immutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.title_id is distinct from old.title_id
     or new.author_id is distinct from old.author_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Comentário só pode mudar o texto e o spoiler.';
  end if;
  return new;
end;
$$;

drop trigger if exists title_comments_immutable on public.title_comments;
create trigger title_comments_immutable
  before update on public.title_comments
  for each row execute function public.bf_title_comment_immutable();

-- Anti-spam: no máximo 30 comentários por pessoa na última
-- hora (teto generoso para uso normal, barra robô/flood).
-- security definer para contar também comentários que o RLS
-- esconderia do próprio autor em algum estado estranho.
create or replace function public.bf_title_comment_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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

revoke execute on function public.bf_title_comment_immutable() from public, anon;
revoke execute on function public.bf_title_comment_rate_limit() from public, anon;

-- ---------- RLS ----------
alter table public.title_comments enable row level security;

-- Ler: logado lê comentários do título, exceto de autores
-- invisíveis e de quem tem bloqueio com ele (nos dois
-- sentidos). O próprio autor sempre lê os dele, mesmo
-- invisível (para poder apagar, por exemplo).
drop policy if exists title_comments_select on public.title_comments;
create policy title_comments_select on public.title_comments
  for select to authenticated using (
    author_id = auth.uid()
    or (
      exists (select 1 from public.profiles p
               where p.id = title_comments.author_id
                 and p.invisible = false)
      and not public.bf_is_blocked_pair(author_id, auth.uid())
    )
  );

-- Comentar: só logado, como si mesmo, e com perfil visível
-- (comentar mostra nome e foto; invisível não comenta).
drop policy if exists title_comments_insert on public.title_comments;
create policy title_comments_insert on public.title_comments
  for insert to authenticated with check (
    author_id = auth.uid()
    and exists (select 1 from public.profiles p
                 where p.id = auth.uid()
                   and p.invisible = false)
  );

-- Editar: só o autor, e também só com perfil visível (editar
-- é republicar o texto com nome/foto). Quem ligou o
-- invisível pode apagar os comentários antigos, mas não
-- editar até desligar.
drop policy if exists title_comments_update on public.title_comments;
create policy title_comments_update on public.title_comments
  for update to authenticated
  using (author_id = auth.uid())
  with check (
    author_id = auth.uid()
    and exists (select 1 from public.profiles p
                 where p.id = auth.uid()
                   and p.invisible = false)
  );

-- Apagar: só o autor, invisível ou não.
drop policy if exists title_comments_delete on public.title_comments;
create policy title_comments_delete on public.title_comments
  for delete to authenticated using (author_id = auth.uid());

-- ---------- grants mínimos ----------
-- Visitante (anon) não lê nem escreve nada aqui: a área de
-- comentários é de quem entrou com Google.
revoke all on table public.title_comments from public, anon;
grant select, insert, update, delete
  on public.title_comments to authenticated;

-- ---------- realtime ----------
-- Comentário novo/editado/apagado chega ao vivo para quem
-- está com o detalhe aberto. O Realtime respeita o RLS.
-- replica identity full para o filtro de RLS funcionar
-- também no DELETE, como nas outras tabelas sociais.
alter table public.title_comments replica identity full;

do $$
begin
  begin
    execute 'alter publication supabase_realtime add table public.title_comments';
  exception
    when duplicate_object then null;   -- já estava publicada
    when undefined_object then null;   -- publicação ainda não existe
  end;
end;
$$;
