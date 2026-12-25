-- ============================================================
-- Bora de Filme — schema v4: busca de amigos por nome e
-- por e-mail exato (versão 0.0.5)
--
-- Como aplicar: Supabase Dashboard > SQL Editor > cole este
-- arquivo inteiro e execute. Pressupõe schema.sql já aplicado
-- (profiles, blocks e bf_is_blocked_pair existem).
--
-- Idempotente e sem apagar dados: só cria/substitui funções.
-- Pode rodar de novo quantas vezes precisar. Não altera
-- schema.sql, schema-v2.sql nem schema-v3.sql.
--
-- Privacidade (o ponto central deste arquivo):
--   * E-mail NUNCA sai daqui: as duas funções devolvem só
--     id, display_name e avatar_url. auth.users é consultada
--     por dentro (security definer) e nenhum e-mail entra na
--     resposta — nem o da pessoa encontrada, nem lista alguma.
--   * Por e-mail é só o endereço completo e exato: sem busca
--     parcial, sem sugestão, sem "começa com". Quem não sabe
--     o endereço inteiro não descobre nada.
--   * Perfil invisível não é encontrado: nem por nome, nem
--     por e-mail. Inexistente e invisível respondem igual
--     (nenhuma linha), para a busca não virar oráculo.
--     Única exceção: buscar o próprio e-mail devolve o
--     próprio perfil, para o app dizer "esse é você".
--   * Par bloqueado não se encontra, em nenhum sentido.
--   * Visitante (anon) não executa nada: EXECUTE só para
--     authenticated, como no resto do social.
-- ============================================================

-- Normaliza texto para a busca por nome: minúsculas e sem
-- acento, para "eduarda", "Eduarda" e "Éduarda" acharem o
-- mesmo perfil. Uso interno das RPCs abaixo; ninguém chama
-- direto pela API (EXECUTE revogado no fim do arquivo).
create or replace function public.bf_normalizar_busca(p_texto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select translate(
    lower(coalesce(p_texto, '')),
    'áàâãäéèêëíìîïóòôõöúùûüçñýÿ',
    'aaaaaeeeeiiiiooooouuuucnyy'
  );
$$;

-- ---------- busca por nome ----------
-- Parcial e sem acento, só perfis visíveis, sem o próprio
-- perfil e sem par bloqueado. Limite de 20 resultados.
-- Termo com menos de 2 letras não busca nada.
create or replace function public.bf_buscar_por_nome(p_termo text)
returns table (id uuid, display_name text, avatar_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.display_name, p.avatar_url
    from public.profiles p
   where auth.uid() is not null
     and char_length(btrim(coalesce(p_termo, ''))) between 2 and 80
     and p.id <> auth.uid()
     and p.invisible = false
     and not public.bf_is_blocked_pair(p.id, auth.uid())
     and position(
           public.bf_normalizar_busca(btrim(p_termo))
           in public.bf_normalizar_busca(p.display_name)
         ) > 0
   order by
     case
       when public.bf_normalizar_busca(p.display_name)
            = public.bf_normalizar_busca(btrim(p_termo)) then 0
       when position(
              public.bf_normalizar_busca(btrim(p_termo))
              in public.bf_normalizar_busca(p.display_name)
            ) = 1 then 1
       else 2
     end,
     p.display_name asc
   limit 20;
$$;

-- ---------- busca por e-mail exato ----------
-- Só o endereço completo, comparado sem diferenciar
-- maiúsculas. Devolve no máximo uma pessoa e nenhum e-mail.
-- Invisível (que não seja o próprio) e inexistente devolvem
-- zero linhas, do mesmo jeito.
create or replace function public.bf_buscar_por_email(p_email text)
returns table (id uuid, display_name text, avatar_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.display_name, p.avatar_url
    from public.profiles p
    join auth.users u on u.id = p.id
   where auth.uid() is not null
     and char_length(btrim(coalesce(p_email, ''))) between 3 and 254
     and lower(u.email) = lower(btrim(p_email))
     and (p.invisible = false or p.id = auth.uid())
     and (p.id = auth.uid()
          or not public.bf_is_blocked_pair(p.id, auth.uid()))
   limit 1;
$$;

-- ---------- grants mínimos ----------
-- Visitante não busca ninguém; quem entrou com Google, sim.
-- A função auxiliar de normalização não é chamável pela API.
revoke all on function public.bf_normalizar_busca(text)
  from public, anon, authenticated;
revoke all on function public.bf_buscar_por_nome(text)
  from public, anon;
revoke all on function public.bf_buscar_por_email(text)
  from public, anon;
grant execute on function public.bf_buscar_por_nome(text)
  to authenticated;
grant execute on function public.bf_buscar_por_email(text)
  to authenticated;
