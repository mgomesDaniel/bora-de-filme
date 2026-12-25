-- ============================================================
-- Bora de Filme — schema v6: seguir sem exigir mutualidade
-- (versão 0.0.6)
--
-- Como aplicar: Supabase Dashboard > SQL Editor > cole este
-- arquivo inteiro e execute. Pressupõe schema.sql já aplicado
-- (profiles, follows, blocks existem).
--
-- Por que existe: em 2026-12-25, buscar a pessoa pelo e-mail
-- funcionava, mas tocar em "Seguir" era recusado com erro de
-- permissão. Seguir alguém NÃO pode exigir que os dois já se
-- sigam — é o primeiro follow que faz a mutualidade nascer
-- quando a outra pessoa segue de volta. Este arquivo reafirma
-- as policies e grants de follows exatamente como o desenho
-- original (schema.sql), corrigindo qualquer divergência da
-- implantação manual no painel.
--
-- Idempotente e sem apagar dados: só substitui policies,
-- reafirma grants e a função auxiliar de bloqueio. Pode rodar
-- de novo quantas vezes precisar. Não altera schema.sql nem
-- schema-v2/v3/v4/v5.sql.
--
-- Regras que ficam valendo:
--   * Seguir: só em nome próprio (follower_id = auth.uid()),
--     alvo com perfil visível, sem bloqueio em nenhum
--     sentido e sem ser a si mesmo. NENHUMA exigência de
--     follow recíproco.
--   * Deixar de seguir: só o próprio follow.
--   * Ler follows: só os que a pessoa participa (quem ela
--     segue e quem segue ela); a rede dos outros não é
--     pública.
--   * Visitante (anon) não lê nem escreve nada aqui.
-- ============================================================

-- Função auxiliar de bloqueio, reafirmada (security definer,
-- fora do RLS, para a policy não cair em recursão). Só devolve
-- um booleano sobre o par perguntado; não vaza linhas.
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
revoke execute on function public.bf_is_blocked_pair(uuid, uuid)
  from public, anon;
grant execute on function public.bf_is_blocked_pair(uuid, uuid)
  to authenticated;

-- RLS ligado e grants mínimos: quem entrou com Google lê,
-- insere e apaga follows; sem update (follow existe ou não
-- existe); nada para anon/public.
alter table public.follows enable row level security;
revoke all on table public.follows from public, anon;
grant select, insert, delete on public.follows to authenticated;

-- Ler: só follows em que a pessoa participa.
drop policy if exists follows_select on public.follows;
create policy follows_select on public.follows
  for select to authenticated using (
    follower_id = auth.uid() or following_id = auth.uid()
  );

-- Seguir: em nome próprio, alvo visível, sem bloqueio e sem
-- seguir a si mesmo. Sem exigir mutualidade: o primeiro
-- follow é livre; "amigo" é quando o outro segue de volta.
drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows
  for insert to authenticated with check (
    follower_id = auth.uid()
    and following_id <> auth.uid()
    and exists (select 1 from public.profiles p
                 where p.id = follows.following_id
                   and p.is_private = false)
    and not public.bf_is_blocked_pair(follower_id, following_id)
  );

-- Deixar de seguir: só o próprio follow.
drop policy if exists follows_delete on public.follows;
create policy follows_delete on public.follows
  for delete to authenticated using (follower_id = auth.uid());
