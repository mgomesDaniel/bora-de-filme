// ============================================================
// Bora de Filme — função "catalogo" (Supabase Edge Function)
// ------------------------------------------------------------
// Ponte entre o app e o TMDB (fonte de dados de filmes/séries):
// o segredo TMDB_API_KEY mora SÓ aqui (segredo da função no
// Supabase), nunca no app. Aceita os dois formatos de chave do
// TMDB: API Key v3 (vai como api_key na query) e Read Access
// Token v4 (começa com "eyJ", vai como Authorization Bearer).
//
// Endpoints (GET, via query ?tipo=...):
//   recomendados  discover filme+série nos provedores assinados
//                 (listas já vêm com plataformas/plataformasExtras
//                 do Brasil, para o cartão mostrar onde assistir)
//   busca         search/multi por termo (acha pelo nome em
//                 português e pelo nome original)
//   lancamentos   em cartaz, estreias no cinema e chegando nos
//                 streamings (datas conhecidas pela fonte)
//   detalhe       um título com duração, gêneros, sinopse,
//                 onde assistir no Brasil, trailer (YouTube) e
//                 classificação indicativa BR quando a fonte sabe
//   idade=10|12|14|16 (opcional, em recomendados/busca):
//                 filtra pela classificação indicativa BR;
//                 classificação desconhecida sai para menor
//                 (sem saber, não arrisca) e nunca é inventada
//
// Cache de 24h na tabela catalog_cache (schema-v2.sql), lida e
// escrita só por esta função (service role). Se o TMDB falhar,
// serve o cache velho quando existir. Parâmetros são validados
// por allowlist para a função não virar proxy aberto do TMDB.
//
// Publicação: Supabase > Edge Functions > nova função chamada
// "catalogo" colando este arquivo, segredo TMDB_API_KEY criado
// em Edge Functions > Secrets e "Verify JWT" DESLIGADO nesta
// função (visitante também usa o catálogo; a chave pública do
// app vai no header apikey e os dados servidos são públicos).
//
// Atribuição: este produto usa a API do TMDB, mas não é
// endossado nem certificado pelo TMDB. Dados de onde assistir
// fornecidos pelo JustWatch via TMDB.
// ============================================================

const TTL_MS = 24 * 60 * 60 * 1000;
const TMDB = "https://api.themoviedb.org/3";

// Provedores de assinatura no Brasil (ids TMDB/JustWatch).
// YouTube fica fora: aluguel/compra, não assinatura.
const PROVEDORES = {
  8: "Netflix", 119: "Prime Video", 337: "Disney+", 1899: "Max",
  307: "Globoplay", 350: "Apple TV+", 531: "Paramount+",
  283: "Crunchyroll",
};

const GENEROS = {
  28: ["Ação"], 12: ["Aventura"], 16: ["Animação"], 35: ["Comédia"],
  80: ["Crime"], 99: ["Documentário"], 18: ["Drama"], 10751: ["Família"],
  14: ["Fantasia"], 36: ["História"], 27: ["Terror"], 10402: ["Musical"],
  9648: ["Mistério"], 10749: ["Romance"], 878: ["Ficção científica"],
  10770: ["Drama"], 53: ["Suspense"], 10752: ["Guerra"], 37: ["Faroeste"],
  10759: ["Ação", "Aventura"], 10762: ["Família"],
  10763: ["Documentário"], 10764: ["Documentário"],
  10765: ["Ficção científica", "Fantasia"], 10766: ["Drama"],
  10767: ["Comédia"], 10768: ["Guerra", "Drama"],
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type",
};

function json(corpo, status, extra) {
  return new Response(JSON.stringify(corpo), {
    status: status || 200,
    headers: Object.assign(
      { "Content-Type": "application/json; charset=utf-8" }, CORS, extra || {}),
  });
}
function erroJson(mensagem, status) {
  return json({ erro: mensagem }, status || 400);
}

/* ---------- validação de parâmetros (allowlist) ---------- */
function parseIds(bruto, permitidos, teto) {
  if (!bruto) return [];
  const partes = String(bruto).split(",");
  if (partes.length > teto) return null;
  const ids = [];
  for (const parte of partes) {
    if (!/^[0-9]{1,7}$/.test(parte.trim())) return null;
    const id = Number(parte.trim());
    if (!permitidos[id]) return null;
    if (!ids.includes(id)) ids.push(id);
  }
  return ids.sort((a, b) => a - b);
}

function validarParametros(url) {
  const tipo = url.searchParams.get("tipo") || "";
  if (!["recomendados", "busca", "lancamentos", "detalhe"].includes(tipo)) {
    return { erro: "Tipo de consulta não reconhecido." };
  }
  const provedores = parseIds(url.searchParams.get("provedores"), PROVEDORES, 8);
  if (provedores === null) return { erro: "Lista de provedores inválida." };
  const generos = parseIds(url.searchParams.get("generos"), GENEROS, 6);
  if (generos === null) return { erro: "Lista de gêneros inválida." };

  const idadeBruta = url.searchParams.get("idade") || "";
  if (idadeBruta && !["10", "12", "14", "16"].includes(idadeBruta)) {
    return { erro: "Faixa etária não reconhecida." };
  }
  const params = { tipo, provedores, generos, termo: "", midia: "", id: 0,
                   idade: idadeBruta ? Number(idadeBruta) : 0 };
  if (tipo === "busca") {
    const termo = String(url.searchParams.get("termo") || "")
      .replace(/[\u0000-\u001f\u007f]/g, " ").trim();
    if (termo.length < 2 || termo.length > 80) {
      return { erro: "Busque por um título com pelo menos 2 letras." };
    }
    params.termo = termo;
  }
  if (tipo === "detalhe") {
    const midia = url.searchParams.get("midia") || "";
    const idBruto = url.searchParams.get("id") || "";
    if (midia !== "filme" && midia !== "serie") {
      return { erro: "Informe se é filme ou série." };
    }
    if (!/^[0-9]{1,12}$/.test(idBruto) || Number(idBruto) <= 0) {
      return { erro: "Título não reconhecido." };
    }
    params.midia = midia;
    params.id = Number(idBruto);
  }
  return { params };
}

function chaveCache(params, hojeISO) {
  // Lançamentos mudam com o dia: a data entra na chave.
  const base = params.tipo === "lancamentos"
    ? Object.assign({}, params, { dia: hojeISO })
    : params;
  return "catalogo:v7:" + JSON.stringify(base);
}

/* ---------- TMDB -> modelo do app ---------- */
function humoresDe(generos) {
  const mapa = {
    "Comédia": ["rir", "relaxar"], "Drama": ["chorar", "pensar"],
    "Romance": ["chorar", "relaxar"], "Suspense": ["tensao"],
    "Terror": ["tensao"], "Crime": ["tensao"], "Mistério": ["tensao"],
    "Ação": ["adrenalina"], "Aventura": ["adrenalina"],
    "Família": ["relaxar", "rir"], "Animação": ["relaxar", "rir"],
    "Documentário": ["pensar"], "História": ["pensar"],
    "Ficção científica": ["pensar"],
  };
  const out = [];
  for (const g of generos) {
    for (const h of mapa[g] || []) if (!out.includes(h)) out.push(h);
  }
  return out;
}

function generosDe(bruto) {
  const out = [];
  const ids = Array.isArray(bruto.genre_ids)
    ? bruto.genre_ids
    : (Array.isArray(bruto.genres) ? bruto.genres.map((g) => g && g.id) : []);
  for (const id of ids) {
    for (const nome of GENEROS[id] || []) {
      if (!out.includes(nome)) out.push(nome);
    }
  }
  return out;
}

function imagem(caminho, tamanho) {
  return caminho && /^\/[A-Za-z0-9._-]+$/.test(caminho)
    ? "https://image.tmdb.org/t/p/" + tamanho + caminho
    : "";
}

/* Nome conhecido no Brasil (0.0.6, confirmado por Daniel):
   nao e simplesmente ingles nem sempre o original — e como
   o filme/serie e conhecido aqui. Regra com dados do TMDB
   (titulo pt-BR, titulo original, idioma original, tipo):
     - filme: titulo pt-BR consagrado (Divertida Mente,
       Esqueceram de Mim);
     - serie de idioma original ingles: nome original
       (The Rookie, Friends), salvo excecao consagrada em
       portugues (Wednesday -> Wandinha);
     - serie de outro idioma: titulo pt-BR (Round 6;
       La Casa de Papel quando o pt-BR vem assim);
     - sem original ou nomes iguais: o nome que houver.
   O outro nome vai em titulo/tituloOriginal e aparece
   pequeno no detalhe. Mesma regra em app/assets/logica.js. */
const SERIES_CONHECIDAS_EM_PORTUGUES = {
  "wednesday": true, "everybody hates chris": true,
  "everybody still hates chris": true,
  "the fresh prince of bel air": true, "my wife and kids": true,
  "full house": true, "the simpsons": true,
  "spongebob squarepants": true, "woody woodpecker": true,
  "the new woody woodpecker show": true, "the x-files": true,
  "buffy the vampire slayer": true, "the vampire diaries": true,
  "supernatural": true, "avatar: the last airbender": true,
  "dune: prophecy": true, "station 19": true,
  "thomas & friends": true, "barney & friends": true,
  "garfield and friends": true, "super friends": true,
  "marvel's avengers": true,
  "the avengers: earth's mightiest heroes": true,
  "the continental: from the world of john wick": true,
};
function serieConhecidaEmPortugues(original) {
  const n = String(original || "").trim().toLowerCase();
  if (SERIES_CONHECIDAS_EM_PORTUGUES[n]) return true;
  return /^(kamp koral|spongebob|woody woodpecker|the simpsons)\b/.test(n);
}
function tituloConhecidoDe(titulo, tituloOriginal, idiomaOriginal, tipo) {
  const portugues = String(titulo || "").trim();
  const original = String(tituloOriginal || "").trim();
  if (!original) return portugues;
  if (!portugues) return original;
  if (original.toLowerCase() === portugues.toLowerCase()) return portugues;
  if (tipo !== "serie") return portugues;
  const idioma = String(idiomaOriginal || "").trim().toLowerCase();
  if (idioma === "en" && !serieConhecidaEmPortugues(original)) {
    return original;
  }
  return portugues;
}

function mapearTitulo(bruto, midiaForcada) {
  if (!bruto || typeof bruto !== "object") return null;
  const midia = midiaForcada ||
    (bruto.media_type === "tv" ? "serie"
      : bruto.media_type === "movie" ? "filme" : "");
  const tmdbId = Number(bruto.id);
  if (!midia || !Number.isInteger(tmdbId) || tmdbId <= 0) return null;
  const titulo = String(bruto.title || bruto.name || "").trim();
  if (!titulo) return null;
  // Nome original (0.0.6): original_title no filme,
  // original_name na série. Igual ao nome em português não
  // repete: vai vazio e o app mostra só um nome.
  // tituloConhecido é o nome principal (conhecido no Brasil).
  const originalBruto = String(
    bruto.original_title || bruto.original_name || "").trim().slice(0, 160);
  let tituloOriginal = originalBruto;
  if (tituloOriginal.toLowerCase() === titulo.toLowerCase()) {
    tituloOriginal = "";
  }
  const idiomaOriginal = String(bruto.original_language || "")
    .trim().toLowerCase().slice(0, 8);
  const tituloConhecido = tituloConhecidoDe(
    titulo, originalBruto, idiomaOriginal, midia);
  const data = String(bruto.release_date || bruto.first_air_date || "");
  const generos = generosDe(bruto);
  let minutos = 0;
  if (midia === "filme") minutos = Number(bruto.runtime) || 0;
  else if (Array.isArray(bruto.episode_run_time) && bruto.episode_run_time[0]) {
    minutos = Number(bruto.episode_run_time[0]) || 0;
  } else if (bruto.last_episode_to_air && bruto.last_episode_to_air.runtime) {
    minutos = Number(bruto.last_episode_to_air.runtime) || 0;
  }
  let detalhe = "";
  if (midia === "serie" && bruto.number_of_seasons) {
    detalhe = bruto.number_of_seasons +
      (bruto.number_of_seasons === 1 ? " temporada" : " temporadas") +
      (bruto.number_of_episodes
        ? " · " + bruto.number_of_episodes + " episódios" : "");
  }
  return {
    id: "tmdb-" + midia + "-" + tmdbId,
    titulo,
    tituloOriginal,
    tituloConhecido,
    idiomaOriginal,
    tipo: midia,
    ano: /^\d{4}/.test(data) ? Number(data.slice(0, 4)) : 0,
    minutos: Math.max(0, Math.min(2000, Math.round(minutos))),
    nota: Math.round((Number(bruto.vote_average) || 0) * 10) / 10,
    generos,
    humores: humoresDe(generos),
    plataformas: [],
    plataformasExtras: [],
    avisos: [], // fonte não classifica violência/drama pesado
    tom: (tmdbId * 47) % 360,
    sinopse: String(bruto.overview || "").slice(0, 1200),
    detalhe,
    capa: imagem(bruto.poster_path, "w500"),
    fundo: imagem(bruto.backdrop_path, "w780"),
    estreia: /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : "",
    disponivelEm: "",
    trailer: "",
    classificacao: "",
    fonte: "tmdb",
    _popularidade: Number(bruto.popularity) || 0,
    _tmdbId: tmdbId,
    _midia: midia,
  };
}

function nomesProvedores(lista) {
  const out = [];
  for (const p of Array.isArray(lista) ? lista : []) {
    const nome = PROVEDORES[p && p.provider_id] ||
      String((p && p.provider_name) || "").trim();
    if (nome && !out.includes(nome)) out.push(nome);
  }
  return out;
}

function aplicarOndeAssistir(titulo, resposta) {
  const br = resposta && resposta.results && resposta.results.BR;
  if (!br) return titulo;
  titulo.plataformas = nomesProvedores(br.flatrate);
  titulo.plataformasExtras = nomesProvedores(
    [].concat(br.rent || [], br.buy || []))
    .filter((nome) => !titulo.plataformas.includes(nome));
  return titulo;
}

/* Classificação indicativa brasileira (0.0.127).
   Filme: release_dates do BR (certification). Série:
   content_ratings do BR (rating). Sem dado do BR -> ""
   (desconhecida, nunca inventada). Havendo mais de uma no
   BR, vale a maior, por segurança para menor. */
function classificacaoNumero(valor) {
  const v = String(valor == null ? "" : valor).trim().toUpperCase();
  if (v === "L" || v === "LIVRE") return 0;
  if (/^(10|12|14|16|18)$/.test(v)) return Number(v);
  return null;
}
function classificacaoDe(resposta, midia) {
  const resultados = Array.isArray(resposta && resposta.results)
    ? resposta.results : [];
  let maior = null;
  for (const fonte of resultados) {
    if (!fonte || fonte.iso_3166_1 !== "BR") continue;
    const valores = midia === "serie"
      ? [fonte.rating]
      : (Array.isArray(fonte.release_dates)
          ? fonte.release_dates.map((r) => r && r.certification)
          : []);
    for (const valor of valores) {
      const n = classificacaoNumero(valor);
      if (n !== null && (maior === null || n > maior)) maior = n;
    }
  }
  if (maior === null) return "";
  return maior === 0 ? "L" : String(maior);
}
/* Trailer (0.0.127): vídeos do TMDB, só YouTube. Prefere
   trailer oficial em português; depois trailer oficial;
   depois qualquer trailer; por fim teaser. Sem vídeo
   válido -> "" (o app simplesmente não mostra o botão). */
function trailerDe(videos) {
  const lista = (Array.isArray(videos && videos.results)
    ? videos.results : []).filter((v) => v && v.site === "YouTube" &&
      /^[A-Za-z0-9_-]{6,20}$/.test(String(v.key || "")));
  function pontos(v) {
    let p = 0;
    if (v.type === "Trailer") p += 40;
    else if (v.type === "Teaser") p += 10;
    else return -1;
    if (v.official) p += 20;
    if (v.iso_639_1 === "pt") p += 15;
    return p;
  }
  let melhor = null, melhorPontos = -1;
  for (const v of lista) {
    const p = pontos(v);
    if (p > melhorPontos) { melhorPontos = p; melhor = v; }
  }
  return melhor
    ? "https://www.youtube.com/watch?v=" + melhor.key : "";
}
/* Filtro de idade: conhecida acima da faixa sai;
   desconhecida sai para menor (documentado no app). */
function filtrarIdade(titulos, idade) {
  if (!idade) return titulos;
  return titulos.filter((titulo) => {
    const n = classificacaoNumero(titulo.classificacao);
    return n !== null && n <= idade;
  });
}

function limpar(titulo) {
  const copia = Object.assign({}, titulo);
  delete copia._popularidade;
  delete copia._tmdbId;
  delete copia._midia;
  return copia;
}

/* ---------- chamadas ao TMDB ---------- */
async function tmdbGet(caminho, query, chave) {
  const url = new URL(TMDB + caminho);
  for (const [k, v] of Object.entries(query || {})) {
    if (v !== "" && v !== null && v !== undefined) {
      url.searchParams.set(k, String(v));
    }
  }
  const headers = { "Accept": "application/json" };
  if (chave.startsWith("eyJ")) headers["Authorization"] = "Bearer " + chave;
  else url.searchParams.set("api_key", chave);
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), 9000);
  try {
    const resposta = await fetch(url.toString(), {
      headers, signal: controle.signal,
    });
    if (!resposta.ok) throw new Error("tmdb_http_" + resposta.status);
    return await resposta.json();
  } finally {
    clearTimeout(timer);
  }
}

/* Preenche plataformas/plataformasExtras de cada título da
   lista (0.04: o cartão mostra "Onde assistir: Netflix ·
   Prime Video" sem abrir o detalhe). Consultas em paralelo
   com limite de simultâneas, título repetido consulta uma
   vez só e falha num título não derruba a lista: ele segue
   sem plataformas (nunca inventadas). O resultado entra no
   cache de 24h junto com a lista. buscador é injetável para
   os testes; no ar é o tmdbGet. */
const PROVEDORES_SIMULTANEOS = 8;
async function enriquecerProvedores(titulos, chave, limite, buscador) {
  const buscar = buscador || tmdbGet;
  const alvo = titulos.slice(0, limite);
  const unicos = [];
  const vistos = new Set();
  for (const titulo of alvo) {
    const chaveTitulo = titulo._midia + "-" + titulo._tmdbId;
    if (!vistos.has(chaveTitulo)) {
      vistos.add(chaveTitulo);
      unicos.push(titulo);
    }
  }
  let proximo = 0;
  async function trabalhador() {
    while (proximo < unicos.length) {
      const titulo = unicos[proximo++];
      const base = (titulo._midia === "serie" ? "/tv/" : "/movie/") +
        titulo._tmdbId;
      try {
        aplicarOndeAssistir(titulo,
          await buscar(base + "/watch/providers", {}, chave));
      } catch (_e) {
        // Sem onde assistir confirmado: fica vazio, nunca inventado.
      }
      try {
        const caminhoClass = titulo._midia === "serie"
          ? base + "/content_ratings" : base + "/release_dates";
        titulo.classificacao = classificacaoDe(
          await buscar(caminhoClass, {}, chave), titulo._midia);
      } catch (_e) {
        titulo.classificacao = ""; // desconhecida, nunca inventada
      }
    }
  }
  const trabalhadores = [];
  const quantos = Math.min(PROVEDORES_SIMULTANEOS, unicos.length);
  for (let i = 0; i < quantos; i++) trabalhadores.push(trabalhador());
  await Promise.all(trabalhadores);
  // Repetidos recebem o mesmo onde assistir do consultado.
  const porChave = {};
  for (const titulo of unicos) {
    porChave[titulo._midia + "-" + titulo._tmdbId] = titulo;
  }
  for (const titulo of alvo) {
    const fonte = porChave[titulo._midia + "-" + titulo._tmdbId];
    if (fonte && fonte !== titulo) {
      titulo.plataformas = fonte.plataformas.slice();
      titulo.plataformasExtras = fonte.plataformasExtras.slice();
      titulo.classificacao = fonte.classificacao;
    }
  }
  return titulos;
}

function listaDe(resposta, midia) {
  return (Array.isArray(resposta && resposta.results) ? resposta.results : [])
    .map((bruto) => mapearTitulo(bruto, midia))
    .filter(Boolean);
}

const GENEROS_FILME = new Set([28, 12, 16, 35, 80, 99, 18, 10751, 14, 36,
  27, 10402, 9648, 10749, 878, 10770, 53, 10752, 37]);
const GENEROS_SERIE = new Set([10759, 16, 35, 80, 99, 18, 10751, 10762,
  9648, 10763, 10764, 10765, 10766, 10767, 10768, 37]);
// Gênero de filme nem sempre existe em série (e vice-versa):
// traduz para o equivalente da mídia antes de consultar.
function traduzirGeneros(ids, midia) {
  const validos = midia === "serie" ? GENEROS_SERIE : GENEROS_FILME;
  const out = [];
  for (const id of ids) {
    let traduzido = id;
    if (midia === "serie") {
      if (id === 28 || id === 12) traduzido = 10759;
      else if (id === 878 || id === 14) traduzido = 10765;
      else if (id === 10749) traduzido = 18;
      else if (id === 36 || id === 10402 || id === 27) traduzido = 18;
    } else {
      if (id === 10759) traduzido = 28;
      else if (id === 10765) traduzido = 878;
      else if (id === 10766) traduzido = 18;
      else if (id === 10762) traduzido = 10751;
    }
    if (validos.has(traduzido) && !out.includes(traduzido)) {
      out.push(traduzido);
    }
  }
  return out;
}

async function buscarRecomendados(params, chave) {
  const comum = {
    language: "pt-BR",
    watch_region: "BR",
    with_watch_monetization_types: "flatrate",
    sort_by: "popularity.desc",
    include_adult: "false",
    page: 1,
  };
  if (params.provedores.length) {
    comum.with_watch_providers = params.provedores.join("|");
  }
  // "|" = OU entre gêneros (qualquer um dos pedidos serve),
  // traduzidos para os ids que cada mídia entende.
  const generosFilme = traduzirGeneros(params.generos, "filme");
  const generosSerie = traduzirGeneros(params.generos, "serie");
  const [filmes, series] = await Promise.allSettled([
    tmdbGet("/discover/movie", Object.assign({}, comum,
      { "vote_count.gte": 50 },
      generosFilme.length ? { with_genres: generosFilme.join("|") } : {}),
      chave),
    tmdbGet("/discover/tv", Object.assign({}, comum,
      { "vote_count.gte": 20 },
      generosSerie.length ? { with_genres: generosSerie.join("|") } : {}),
      chave),
  ]);
  if (filmes.status === "rejected" && series.status === "rejected") {
    throw new Error("tmdb_indisponivel");
  }
  let titulos = []
    .concat(filmes.status === "fulfilled" ? listaDe(filmes.value, "filme") : [])
    .concat(series.status === "fulfilled" ? listaDe(series.value, "serie") : [])
    .sort((a, b) => b._popularidade - a._popularidade || b.nota - a.nota)
    .slice(0, 40);
  titulos = await enriquecerProvedores(titulos, chave, 40);
  titulos = filtrarIdade(titulos, params.idade);
  return { titulos: titulos.map(limpar) };
}

async function buscarTermo(params, chave) {
  const resposta = await tmdbGet("/search/multi", {
    language: "pt-BR", query: params.termo,
    include_adult: "false", page: 1,
  }, chave);
  let titulos = listaDe(resposta, "")
    .sort((a, b) => b._popularidade - a._popularidade)
    .slice(0, 40);
  titulos = await enriquecerProvedores(titulos, chave, 40);
  titulos = filtrarIdade(titulos, params.idade);
  return { titulos: titulos.map(limpar) };
}

function isoData(d) {
  return d.toISOString().slice(0, 10);
}

function dataDigitalDe(resposta, hojeISO) {
  const resultados = Array.isArray(resposta && resposta.results)
    ? resposta.results : [];
  const doBrasil = resultados.filter((r) => r && r.iso_3166_1 === "BR");
  const fontes = doBrasil.length ? doBrasil : resultados;
  let melhor = "";
  for (const fonte of fontes) {
    for (const lancamento of fonte.release_dates || []) {
      if (lancamento.type !== 4) continue;
      const data = String(lancamento.release_date || "").slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(data) && data >= hojeISO &&
          (!melhor || data < melhor)) {
        melhor = data;
      }
    }
  }
  return melhor;
}

async function enriquecerDatasDigitais(titulos, chave, hojeISO) {
  await Promise.all(titulos.map(async (titulo) => {
    try {
      const resposta = await tmdbGet(
        "/movie/" + titulo._tmdbId + "/release_dates", {}, chave);
      const data = dataDigitalDe(resposta, hojeISO);
      if (data) titulo.estreia = data;
      else titulo.estreia = "";
    } catch (_e) {
      titulo.estreia = ""; // sem data confirmada, não mostra data errada
    }
  }));
  return titulos;
}

async function buscarLancamentos(params, chave, hoje) {
  const em90 = new Date(hoje.getTime() + 90 * 86400000);
  const digital = {
    language: "pt-BR",
    watch_region: "BR",
    with_watch_monetization_types: "flatrate",
    with_release_type: 4, // estreia digital (streaming)
    // release_date (não primary_) respeita o tipo de estreia:
    // é a data digital, não a do cinema.
    "release_date.gte": isoData(hoje),
    "release_date.lte": isoData(em90),
    sort_by: "popularity.desc",
    include_adult: "false",
    page: 1,
  };
  if (params.provedores.length) {
    digital.with_watch_providers = params.provedores.join("|");
  }
  const [cartaz, estreias, streaming] = await Promise.allSettled([
    tmdbGet("/movie/now_playing",
      { language: "pt-BR", region: "BR", page: 1 }, chave),
    tmdbGet("/movie/upcoming",
      { language: "pt-BR", region: "BR", page: 1 }, chave),
    tmdbGet("/discover/movie", digital, chave),
  ]);
  if ([cartaz, estreias, streaming].every((r) => r.status === "rejected")) {
    throw new Error("tmdb_indisponivel");
  }
  const hojeISO = isoData(hoje);
  const cinemaAgora = (cartaz.status === "fulfilled"
    ? listaDe(cartaz.value, "filme") : [])
    .map((t) => Object.assign(t, { disponivelEm: "cinema" }))
    .sort((a, b) => b._popularidade - a._popularidade).slice(0, 20);
  const cinemaEstreias = (estreias.status === "fulfilled"
    ? listaDe(estreias.value, "filme") : [])
    .filter((t) => t.estreia && t.estreia >= hojeISO)
    .map((t) => Object.assign(t, { disponivelEm: "cinema" }))
    .sort((a, b) => a.estreia < b.estreia ? -1 : 1).slice(0, 20);
  let chegando = (streaming.status === "fulfilled"
    ? listaDe(streaming.value, "filme") : []).slice(0, 20);
  // A data que vem na lista é a do cinema; a estreia digital
  // de verdade sai de /release_dates (tipo 4, Brasil).
  chegando = await enriquecerDatasDigitais(chegando, chave, hojeISO);
  chegando = chegando
    .filter((t) => t.estreia && t.estreia >= hojeISO)
    .sort((a, b) => a.estreia < b.estreia ? -1 : 1);
  chegando = await enriquecerProvedores(chegando, chave, 20);
  await enriquecerProvedores(cinemaAgora, chave, 20);
  await enriquecerProvedores(cinemaEstreias, chave, 20);
  return {
    cinemaAgora: cinemaAgora.map(limpar),
    cinemaEstreias: cinemaEstreias.map(limpar),
    streaming: chegando.map(limpar),
    aviso: "Datas de streaming são as conhecidas pela fonte (TMDB/JustWatch) " +
      "e podem mudar; confira na plataforma.",
  };
}

async function buscarDetalhe(params, chave) {
  const caminho = (params.midia === "serie" ? "/tv/" : "/movie/") + params.id;
  const bruto = await tmdbGet(caminho, {
    language: "pt-BR",
    append_to_response: params.midia === "serie"
      ? "watch/providers,videos,content_ratings"
      : "watch/providers,videos,release_dates",
  }, chave);
  const titulo = mapearTitulo(bruto, params.midia);
  if (!titulo) throw new Error("titulo_nao_encontrado");
  aplicarOndeAssistir(titulo, bruto["watch/providers"]);
  titulo.trailer = trailerDe(bruto.videos);
  titulo.classificacao = classificacaoDe(
    params.midia === "serie" ? bruto.content_ratings
      : bruto.release_dates, params.midia);
  return { titulo: limpar(titulo) };
}

/* ---------- cache no servidor (catalog_cache) ---------- */
function ambiente(nome) {
  try {
    return (typeof Deno !== "undefined" && Deno.env.get(nome)) || "";
  } catch (_e) {
    return "";
  }
}

async function cacheLer(chaveCacheValor) {
  const url = ambiente("SUPABASE_URL");
  const service = ambiente("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return null;
  try {
    const resposta = await fetch(
      url + "/rest/v1/catalog_cache?select=payload,atualizado_em&chave=eq." +
        encodeURIComponent(chaveCacheValor),
      { headers: { apikey: service, Authorization: "Bearer " + service } });
    if (!resposta.ok) return null;
    const linhas = await resposta.json();
    return Array.isArray(linhas) && linhas[0] ? linhas[0] : null;
  } catch (_e) {
    return null;
  }
}

async function cacheGravar(chaveCacheValor, payload) {
  const url = ambiente("SUPABASE_URL");
  const service = ambiente("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return;
  try {
    await fetch(url + "/rest/v1/catalog_cache", {
      method: "POST",
      headers: {
        apikey: service,
        Authorization: "Bearer " + service,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates",
      },
      body: JSON.stringify({
        chave: chaveCacheValor,
        payload,
        atualizado_em: new Date().toISOString(),
      }),
    });
  } catch (_e) {
    // Cache é otimização: falhar ao gravar não quebra a resposta.
  }
}

function cacheFresco(linha, agora) {
  if (!linha || !linha.atualizado_em) return false;
  const quando = Date.parse(linha.atualizado_em);
  return isFinite(quando) && agora - quando < TTL_MS;
}

/* ---------- entrada ---------- */
async function atender(req) {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "GET") {
    return erroJson("Só aceito consultas de leitura (GET).", 405);
  }
  // Visitante usa o catálogo com a chave pública do app. A
  // proteção real é a allowlist de parâmetros + cache: ninguém
  // consegue usar isto como proxy aberto do TMDB.
  const apikey = req.headers.get("apikey") || "";
  const anon = ambiente("SUPABASE_ANON_KEY");
  const autorizado = apikey.length >= 20 &&
    (apikey === anon || apikey.startsWith("sb_publishable_") ||
      (req.headers.get("authorization") || "").startsWith("Bearer "));
  if (!autorizado) return erroJson("Chave do app não reconhecida.", 401);

  const url = new URL(req.url);
  const validacao = validarParametros(url);
  if (validacao.erro) return erroJson(validacao.erro, 400);
  const params = validacao.params;

  const chaveTmdb = ambiente("TMDB_API_KEY");
  if (!chaveTmdb) {
    return erroJson(
      "O catálogo real ainda não foi ligado no servidor. " +
      "Tente de novo em instantes.", 503);
  }

  const hoje = new Date();
  const chave = chaveCache(params, isoData(hoje));
  const guardado = await cacheLer(chave);
  if (cacheFresco(guardado, Date.now())) {
    return json(guardado.payload, 200, { "X-Cache": "fresco" });
  }

  try {
    let payload;
    if (params.tipo === "recomendados") {
      payload = await buscarRecomendados(params, chaveTmdb);
    } else if (params.tipo === "busca") {
      payload = await buscarTermo(params, chaveTmdb);
    } else if (params.tipo === "lancamentos") {
      payload = await buscarLancamentos(params, chaveTmdb, hoje);
    } else {
      payload = await buscarDetalhe(params, chaveTmdb);
    }
    payload.fonte = "tmdb";
    payload.atualizadoEm = new Date().toISOString();
    await cacheGravar(chave, payload);
    return json(payload, 200, { "X-Cache": "novo" });
  } catch (e) {
    if (guardado && guardado.payload) {
      // TMDB fora do ar: cache velho é melhor que tela vazia.
      return json(Object.assign({}, guardado.payload, {
        avisoCache: "A fonte de dados não respondeu agora; " +
          "mostrando a última cópia guardada.",
      }), 200, { "X-Cache": "velho" });
    }
    if (String(e && e.message).includes("titulo_nao_encontrado")) {
      return erroJson("Título não encontrado na fonte de dados.", 404);
    }
    return erroJson(
      "A fonte de dados de filmes não respondeu agora. " +
      "Tente de novo em instantes.", 502);
  }
}

if (typeof Deno !== "undefined" && Deno.serve) {
  Deno.serve(atender);
}

// Exportado para os testes automatizados (Node lê este arquivo
// sem Deno e exercita a lógica pura: validação e mapeamento).
export {
  validarParametros, chaveCache, mapearTitulo, aplicarOndeAssistir,
  enriquecerProvedores, PROVEDORES_SIMULTANEOS,
  humoresDe, cacheFresco, traduzirGeneros, dataDigitalDe,
  classificacaoDe, classificacaoNumero, trailerDe, filtrarIdade,
  PROVEDORES, GENEROS,
};
