-- ============================================================
-- Bora de Filme — schema v2 (0.03): cache do catálogo real
-- ------------------------------------------------------------
-- Como aplicar: Supabase Dashboard > SQL Editor > cole este
-- arquivo inteiro e execute. Idempotente e sem apagar dados:
-- pode rodar de novo quantas vezes precisar. Não altera
-- nenhuma tabela da 0.02 (schema.sql continua valendo).
--
-- A tabela catalog_cache guarda, por 24h, as respostas da
-- função "catalogo" (Edge Function) que consulta o TMDB.
-- Quem lê e escreve é SÓ a função, com a chave service role:
-- anon e authenticated não têm grant nenhum e a RLS fica
-- ligada sem policy pública — ou seja, ninguém de fora lê
-- nem escreve o cache direto pela API.
-- ============================================================

create table if not exists public.catalog_cache (
  chave text primary key
    check (char_length(chave) between 1 and 500),
  payload jsonb not null
    check (pg_column_size(payload) <= 1048576),
  atualizado_em timestamptz not null default now()
);

create index if not exists catalog_cache_atualizado_idx
  on public.catalog_cache (atualizado_em);

alter table public.catalog_cache enable row level security;

-- Sem acesso público: revoga de anon/authenticated/public e
-- deixa só o service role (usado pela função no servidor).
revoke all on public.catalog_cache from public, anon, authenticated;
grant select, insert, update, delete
  on public.catalog_cache to service_role;

-- Nenhuma policy é criada de propósito: com RLS ligada e sem
-- policy, anon/authenticated não enxergam linha nenhuma mesmo
-- se um grant escapar no futuro. O service role ignora RLS.
