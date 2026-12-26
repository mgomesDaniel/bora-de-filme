"use strict";
/* ============================================================
   Bora de Filme — catálogo real (TMDB) no app
   ------------------------------------------------------------
   Lógica pura do lado do app: mapa de provedores/gêneros,
   humor -> gêneros para pedir recomendações ao servidor e
   saneamento dos títulos que a função "catalogo" devolve.
   NENHUMA chave do TMDB mora aqui: quem fala com o TMDB é a
   função no servidor (supabase/functions/catalogo), que guarda
   o segredo e cacheia as respostas por 24h.
   ============================================================ */
(function (global) {
  /* Provedores de streaming no Brasil (ids do TMDB/JustWatch).
     YouTube fica de fora de propósito: lá é aluguel/compra,
     não assinatura (flatrate), então não entra nas indicações
     "dos streamings que você assina". */
  var PROVEDORES = {
    "Netflix": 8,
    "Prime Video": 119,
    "Disney+": 337,
    "Max": 1899,
    "Globoplay": 307,
    "Apple TV+": 350,
    "Paramount+": 531,
    "Crunchyroll": 283
  };

  /* Gêneros do TMDB (filme e série) em português, alinhados
     com os nomes que o perfil de gosto já usa. */
  var GENEROS_TMDB = {
    28: ["Ação"], 12: ["Aventura"], 16: ["Animação"], 35: ["Comédia"],
    80: ["Crime"], 99: ["Documentário"], 18: ["Drama"], 10751: ["Família"],
    14: ["Fantasia"], 36: ["História"], 27: ["Terror"], 10402: ["Musical"],
    9648: ["Mistério"], 10749: ["Romance"], 878: ["Ficção científica"],
    10770: ["Drama"], 53: ["Suspense"], 10752: ["Guerra"], 37: ["Faroeste"],
    10759: ["Ação", "Aventura"], 10762: ["Família"],
    10763: ["Documentário"], 10764: ["Documentário"],
    10765: ["Ficção científica", "Fantasia"], 10766: ["Drama"],
    10767: ["Comédia"], 10768: ["Guerra", "Drama"]
  };

  /* Humor do momento -> gêneros para pedir ao servidor. */
  var HUMOR_GENEROS = {
    rir: [35],
    chorar: [18, 10749],
    tensao: [53, 9648, 27, 80],
    relaxar: [35, 10751, 16, 10749],
    pensar: [18, 99, 36, 878],
    adrenalina: [28, 12, 53, 10759]
  };

  function idsProvedores(plataformas) {
    var ids = [];
    (plataformas || []).forEach(function (nome) {
      var id = PROVEDORES[nome];
      if (id && ids.indexOf(id) < 0) ids.push(id);
    });
    return ids.sort(function (a, b) { return a - b; });
  }

  function idsGeneros(nomes) {
    var ids = [];
    Object.keys(GENEROS_TMDB).forEach(function (id) {
      var lista = GENEROS_TMDB[id];
      var serve = lista.some(function (g) {
        return (nomes || []).indexOf(g) >= 0;
      });
      /* Só ids de filme/série "puros" (um gênero só) para o
         pedido não virar uma rede larga demais. */
      if (serve && lista.length === 1 && ids.indexOf(Number(id)) < 0) {
        ids.push(Number(id));
      }
    });
    return ids.sort(function (a, b) { return a - b; }).slice(0, 6);
  }

  function generosDoHumor(humor) {
    return (HUMOR_GENEROS[humor] || []).slice();
  }

  /* id do título real no formato que o banco aceita
     (check ^[a-z0-9][a-z0-9-]*$ em user_titles.title_id). */
  function idTitulo(midia, tmdbId) {
    return "tmdb-" + (midia === "serie" ? "serie" : "filme") + "-" + tmdbId;
  }
  function analisarId(id) {
    var m = /^tmdb-(filme|serie)-([0-9]{1,12})$/.exec(String(id || ""));
    if (!m) return null;
    return { midia: m[1], tmdbId: Number(m[2]) };
  }

  function texto(valor, teto) {
    return typeof valor === "string" ? valor.slice(0, teto || 500) : "";
  }
  function listaTextos(valor, tetoItens, tetoTexto) {
    if (!Array.isArray(valor)) return [];
    var out = [];
    valor.forEach(function (item) {
      if (typeof item === "string" && item && out.length < (tetoItens || 12)) {
        out.push(item.slice(0, tetoTexto || 60));
      }
    });
    return out;
  }
  function numero(valor, min, max) {
    var n = Number(valor);
    if (!isFinite(n) || n < min || n > max) return 0;
    return n;
  }
  /* Trailer (0.0.127): só link do YouTube no formato
     watch?v=..., vindo da função do servidor. Qualquer
     outro endereço vira "" — nada de link estranho na tela. */
  function trailerSeguro(url) {
    var m = /^https:\/\/(?:www\.)?youtube\.com\/watch\?v=([A-Za-z0-9_-]{6,20})$/
      .exec(String(url || "").trim());
    return m ? "https://www.youtube.com/watch?v=" + m[1] : "";
  }
  /* Classificação indicativa BR (0.0.127): "L", "10".."18"
     ou "" quando a fonte não conhece — nunca inventada. */
  function classificacaoSegura(valor) {
    var v = String(valor == null ? "" : valor).trim().toUpperCase();
    if (v === "L" || v === "LIVRE") return "L";
    return /^(10|12|14|16|18)$/.test(v) ? v : "";
  }
  function capaSegura(url) {
    return typeof url === "string" &&
      /^https:\/\/image\.tmdb\.org\/t\/p\/[a-z0-9]+\/[A-Za-z0-9._-]+$/.test(url)
      ? url : "";
  }

  /* Saneia um título vindo da função do servidor (ou salvo no
     aparelho) para o modelo que a tela já sabe desenhar.
     Devolve null para lixo — título quebrado nunca quebra a tela. */
  function sanearTitulo(bruto) {
    if (!bruto || typeof bruto !== "object") return null;
    var id = texto(bruto.id, 40);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) return null;
    var titulo = texto(bruto.titulo, 160).trim();
    if (!titulo) return null;
    var tituloOriginal = texto(bruto.tituloOriginal, 160).trim();
    if (tituloOriginal.toLowerCase() === titulo.toLowerCase()) {
      tituloOriginal = ""; // igual ao pt-BR: não repetir na tela
    }
    var idiomaOriginal = texto(bruto.idiomaOriginal, 8).trim().toLowerCase();
    if (!/^[a-z]{2,3}$/.test(idiomaOriginal)) idiomaOriginal = "";
    /* Nome conhecido no Brasil (0.0.100): a regra local tem
       prioridade sobre tituloConhecido do servidor — função
       antiga/cache pode mandar "Home Alone" para filme que
       aqui é "Esqueceram de Mim". Filme -> pt-BR; série em
       inglês -> original (salvo Wandinha); série de outro
       idioma -> pt-BR. */
    var tipoTitulo = bruto.tipo === "serie" ? "serie" : "filme";
    var tituloConhecido;
    if (typeof BFLogica !== "undefined" && BFLogica.tituloConhecidoDe) {
      tituloConhecido = BFLogica.tituloConhecidoDe(titulo,
        tituloOriginal, idiomaOriginal, tipoTitulo,
        texto(bruto.tituloConhecido, 160).trim());
    } else if (!tituloOriginal || tipoTitulo !== "serie") {
      tituloConhecido = titulo;
    } else if (idiomaOriginal === "en") tituloConhecido = tituloOriginal;
    else if (idiomaOriginal) tituloConhecido = titulo;
    else tituloConhecido = tituloOriginal;
    var minutos = Math.round(numero(bruto.minutos, 0, 2000));
    return {
      id: id,
      titulo: titulo,
      tituloOriginal: tituloOriginal,
      tituloConhecido: tituloConhecido,
      idiomaOriginal: idiomaOriginal,
      tipo: bruto.tipo === "serie" ? "serie" : "filme",
      ano: Math.round(numero(bruto.ano, 0, 2200)),
      minutos: minutos,
      nota: Math.round(numero(bruto.nota, 0, 10) * 10) / 10,
      generos: listaTextos(bruto.generos, 8, 40),
      humores: listaTextos(bruto.humores, 6, 20),
      plataformas: listaTextos(bruto.plataformas, 10, 40),
      plataformasExtras: listaTextos(bruto.plataformasExtras, 10, 40),
      avisos: listaTextos(bruto.avisos, 4, 20),
      tom: Math.round(numero(bruto.tom, 0, 359)),
      sinopse: texto(bruto.sinopse, 1200),
      detalhe: texto(bruto.detalhe, 120),
      capa: capaSegura(bruto.capa),
      fundo: capaSegura(bruto.fundo),
      estreia: /^\d{4}-\d{2}-\d{2}$/.test(bruto.estreia || "")
        ? bruto.estreia : "",
      disponivelEm: bruto.disponivelEm === "cinema" ? "cinema" : "",
      trailer: trailerSeguro(bruto.trailer),
      classificacao: classificacaoSegura(bruto.classificacao),
      fonte: "tmdb"
    };
  }

  function sanearLista(lista) {
    var vistos = {}, out = [];
    (Array.isArray(lista) ? lista : []).forEach(function (item) {
      var titulo = sanearTitulo(item);
      if (titulo && !vistos[titulo.id]) {
        vistos[titulo.id] = true;
        out.push(titulo);
      }
    });
    return out;
  }

  /* Data de estreia em português simples, sem depender de fuso:
     "2026-12-25" -> "25/12/2026"; hoje/amanhã viram palavra. */
  function rotuloEstreia(iso, hojeISO) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return "";
    if (hojeISO && iso === hojeISO) return "estreia hoje";
    if (hojeISO) {
      var d = new Date(hojeISO + "T12:00:00");
      d.setDate(d.getDate() + 1);
      var amanha = d.getFullYear() + "-" +
        String(d.getMonth() + 1).padStart(2, "0") + "-" +
        String(d.getDate()).padStart(2, "0");
      if (iso === amanha) return "estreia amanhã";
    }
    var p = iso.split("-");
    return "estreia em " + p[2] + "/" + p[1] + "/" + p[0];
  }

  var api = {
    PROVEDORES: PROVEDORES,
    GENEROS_TMDB: GENEROS_TMDB,
    HUMOR_GENEROS: HUMOR_GENEROS,
    idsProvedores: idsProvedores,
    idsGeneros: idsGeneros,
    generosDoHumor: generosDoHumor,
    idTitulo: idTitulo,
    analisarId: analisarId,
    trailerSeguro: trailerSeguro,
    classificacaoSegura: classificacaoSegura,
    sanearTitulo: sanearTitulo,
    sanearLista: sanearLista,
    rotuloEstreia: rotuloEstreia
  };
  global.BFTmdb = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
