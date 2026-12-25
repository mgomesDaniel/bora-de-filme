-- ============================================================
-- Bora de Filme — schema v5: onde a pessoa assistiu
-- (versão 0.0.5)
--
-- Como aplicar: Supabase Dashboard > SQL Editor > cole este
-- arquivo inteiro e execute. Pressupõe schema.sql já aplicado
-- (public.user_titles existe, com RLS e grants).
--
-- Idempotente e sem apagar dados: só adiciona a coluna
-- watched_on em public.user_titles, se ainda não existir, e
-- garante as travas dela. Pode rodar de novo quantas vezes
-- precisar. Não altera schema.sql nem schema-v2/v3/v4.sql.
--
-- O que guarda: texto curto e opcional com o nome da
-- plataforma onde a pessoa assistiu (ex.: 'Netflix',
-- 'Disney+') ou 'Cinema', 'Outro' e
-- 'Não lembro / prefiro não dizer'. Nulo = não informado
-- (dado antigo continua válido, sem migração).
--
-- Segurança: a RLS existente de user_titles já cobre a
-- coluna nova — o dono lê/escreve; outra pessoa só lê se
-- for amigo mútuo, o dono não estiver invisível e não
-- houver bloqueio. Visitante (anon) continua sem acesso.
-- ============================================================

-- Coluna nova, opcional: linhas antigas ficam com NULL.
alter table public.user_titles
  add column if not exists watched_on text;

-- Travas do valor: curto, sem caracteres de controle nem
-- sinais de marcação, e só faz sentido para quem assistiu
-- (igual à nota: rating também exige status = 'assisti').
-- O bloco só cria cada trava se ela ainda não existir,
-- para o arquivo poder rodar de novo sem erro.
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'user_titles_watched_on_tamanho'
       and conrelid = 'public.user_titles'::regclass
  ) then
    alter table public.user_titles
      add constraint user_titles_watched_on_tamanho
      check (
        watched_on is null
        or (
          char_length(btrim(watched_on)) between 1 and 40
          and watched_on !~ '[[:cntrl:]<>]'
        )
      );
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'user_titles_watched_on_assisti'
       and conrelid = 'public.user_titles'::regclass
  ) then
    alter table public.user_titles
      add constraint user_titles_watched_on_assisti
      check (watched_on is null or status = 'assisti');
  end if;
end;
$$;

-- Grants e RLS não mudam: a coluna nova herda as policies
-- user_titles_select/insert/update/delete e os grants de
-- authenticated já criados em schema.sql. Nada para anon.
