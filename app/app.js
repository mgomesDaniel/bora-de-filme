"use strict";
/* ============================================================
   Bora de Filme 0.0.130 — interface
   Login só com Google (visitante continua). Catálogo real
   via função "catalogo" no servidor (TMDB, sem chave no app):
   indicações dos streamings assinados, busca real e aba
   Lançamentos. Nome principal é o conhecido no Brasil
   ("The Rookie", "Round 6", "Divertida Mente"); o outro
   nome aparece pequeno no detalhe.
   Sem nada de exemplo: sem internet ou com a função fora do
   ar, a tela mostra estado vazio/erro honesto com "Tentar de
   novo" — nunca título, amigo ou indicação inventados.
   ============================================================ */
(function () {
  var L = window.BFLogica;
  var T = window.BFTmdb;
  var CHAVE = "boradefilme_v001";

  /* ---------------- estado salvo no aparelho ---------------- */
  function dataISO(deslocamentoDias) {
    var d = new Date();
    d.setDate(d.getDate() + (deslocamentoDias || 0));
    var mes = String(d.getMonth() + 1).padStart(2, "0");
    var dia = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + mes + "-" + dia;
  }

  function estadoPadrao() {
    return {
      entrou: false,
      comecoFeito: false,
      mescladoCom: "",
      servidorTitulos: [],
      perfilAtualizadoEm: "",
      ultimoSyncEm: "",
      syncPendente: false,
      humor: "",
      tempo: "",
      perfil: {
        generos: [], plataformas: [], companhia: [],
        restricoes: [], faixaEtaria: "", invisivel: false
      },
      listas: { quero: [], favoritos: [], assistidos: {},
                progresso: {} },
      plataformasVistas: {},
      saiuPendentes: [],
      desafioInicio: "",
      matchPulados: [],
      matchesConhecidos: [],
      avisosAtivos: false,
      pushToken: "",
      titulosConhecidos: {}
    };
  }

  function carregar() {
    try {
      var bruto = localStorage.getItem(CHAVE);
      if (!bruto) return estadoPadrao();
      var salvo = JSON.parse(bruto);
      var base = estadoPadrao();
      // mistura com o padrão para versões futuras não quebrarem dados antigos
      base.entrou = !!salvo.entrou;
      base.comecoFeito = !!salvo.comecoFeito;
      base.mescladoCom = typeof salvo.mescladoCom === "string"
        ? salvo.mescladoCom : "";
      base.perfilAtualizadoEm =
        typeof salvo.perfilAtualizadoEm === "string"
          ? salvo.perfilAtualizadoEm : "";
      base.ultimoSyncEm = typeof salvo.ultimoSyncEm === "string"
        ? salvo.ultimoSyncEm : "";
      base.syncPendente = !!salvo.syncPendente;
      base.servidorTitulos = Array.isArray(salvo.servidorTitulos)
        ? salvo.servidorTitulos.filter(function (x) {
            return typeof x === "string";
          })
        : [];
      base.humor = salvo.humor || "";
      base.tempo = L.normalizarTempo(salvo.tempo);
      if (salvo.perfil) {
        base.perfil.generos = salvo.perfil.generos || [];
        base.perfil.plataformas = salvo.perfil.plataformas || [];
        base.perfil.companhia = L.normalizarCompanhias(salvo.perfil.companhia);
        base.perfil.restricoes = salvo.perfil.restricoes || [];
        base.perfil.faixaEtaria =
          L.normalizarFaixaEtaria(salvo.perfil.faixaEtaria);
        base.perfil.invisivel = !!salvo.perfil.invisivel;
      }
      if (salvo.listas) {
        var soTextos = function (lista) {
          return Array.isArray(lista)
            ? lista.filter(function (x) { return typeof x === "string"; })
            : [];
        };
        base.listas.quero = soTextos(salvo.listas.quero);
        base.listas.favoritos = soTextos(salvo.listas.favoritos);
        base.listas.assistidos = {};
        var assistidosSalvos = salvo.listas.assistidos || {};
        Object.keys(assistidosSalvos).forEach(function (id) {
          var a = assistidosSalvos[id] || {};
          var estrelas = Math.round(Number(a.estrelas));
          if (estrelas >= 1 && estrelas <= 5) {
            base.listas.assistidos[id] = {
              estrelas: estrelas,
              comentario: typeof a.comentario === "string" ? a.comentario : "",
              ondeAssistiu: L.sanearOndeAssistiu(a.ondeAssistiu),
              atualizadoEm: typeof a.atualizadoEm === "string"
                ? a.atualizadoEm : null
            };
          }
        });
      }
      base.listas.progresso = {};
      var progressoSalvo = (salvo.listas && salvo.listas.progresso) || {};
      Object.keys(progressoSalvo).forEach(function (id) {
        var prog = L.sanearProgresso(progressoSalvo[id]);
        if (prog) base.listas.progresso[id] = prog;
      });
      base.plataformasVistas = {};
      var vistasSalvas = salvo.plataformasVistas || {};
      Object.keys(vistasSalvas).slice(0, 400).forEach(function (id) {
        if (Array.isArray(vistasSalvas[id])) {
          base.plataformasVistas[id] = vistasSalvas[id]
            .filter(function (x) { return typeof x === "string"; })
            .slice(0, 10);
        }
      });
      base.saiuPendentes = Array.isArray(salvo.saiuPendentes)
        ? salvo.saiuPendentes.filter(function (item) {
            return item && typeof item.id === "string" &&
              Array.isArray(item.plataformas);
          }).slice(0, 20)
        : [];
      base.desafioInicio = /^\d{4}-\d{2}-\d{2}$/
        .test(salvo.desafioInicio || "") ? salvo.desafioInicio : "";
      base.matchPulados = Array.isArray(salvo.matchPulados)
        ? salvo.matchPulados.filter(function (x) {
            return typeof x === "string";
          }).slice(0, 500) : [];
      base.matchesConhecidos = Array.isArray(salvo.matchesConhecidos)
        ? salvo.matchesConhecidos.filter(function (x) {
            return typeof x === "string";
          }).slice(0, 500) : [];
      base.avisosAtivos = !!salvo.avisosAtivos;
      base.pushToken = typeof salvo.pushToken === "string"
        ? salvo.pushToken.slice(0, 500) : "";
      base.titulosConhecidos = {};
      var conhecidosSalvos = salvo.titulosConhecidos || {};
      Object.keys(conhecidosSalvos).slice(0, 400).forEach(function (id) {
        /* Só título real fica guardado. Título do antigo
           catálogo de exemplo sai daqui sem apagar a lista da
           pessoa: o id continua na lista e a tela mostra o
           cartão guardado, sem inventar detalhe. */
        if (!T || !T.analisarId(id)) return;
        var titulo = T.sanearTitulo(conhecidosSalvos[id]);
        if (titulo && titulo.id === id) base.titulosConhecidos[id] = titulo;
      });
      return base;
    } catch (e) {
      return estadoPadrao();
    }
  }

  var S = carregar();
  var abaAtual = "indicacoes";
  var listaPerfil = "quero";
  var amizadesPerfil = "solicitacoes"; // aba da área Amizades
  var filtros = { busca: "", tipo: "", genero: "", ano: "", duracao: "",
                  plataforma: "", notaMinima: "", humor: "", tempo: "" };
  var roletaAtual = null;         // candidato sorteado {id, de}
  var roletaGirando = false;
  var roletaTimer = null;
  var saiuVerificado = false;     // "Saiu!" confere 1x por abertura
  var rascunhoPerfil = null;      // perfil sendo editado (começo/Perfil)
  var editandoPerfil = false;
  var detalheId = null;
  var estrelasEscolhidas = 0;
  var ondeAssistiuEscolhido = "";
  var indicarTituloId = null;
  var sessaoTituloPre = "";
  var sessaoAmigosEscolhidos = [];
  var chatSessaoId = null;
  /* Comentários públicos do título aberto no detalhe. */
  var detalheAba = "sinopse";       // "sinopse" | "comentarios"
  var comentarios = { tituloId: "", estado: "inicial", lista: [],
                      erro: "", editandoId: "", revelados: {},
                      enviando: false };
  var comentariosPoll = null;
  var retornoDetalheId = null;      // voltar ao detalhe após denunciar/bloquear

  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(S)); } catch (e) { /* aparelho sem espaço: segue sem salvar */ }
  }

  /* ---------------- catálogo real (0.03) ----------------
     Títulos reais vistos ficam guardados neste aparelho
     (titulosConhecidos) para listas, amigos e sessões
     continuarem exibíveis offline e depois de sincronizar. */
  function tituloPorId(id) {
    return (S.titulosConhecidos && S.titulosConhecidos[id]) || null;
  }
  function todosTitulos() {
    return Object.keys(S.titulosConhecidos || {}).map(function (id) {
      return S.titulosConhecidos[id];
    }).filter(Boolean);
  }
  function registrarTitulos(titulos) {
    var mudou = false;
    (titulos || []).forEach(function (bruto) {
      var novo = T ? T.sanearTitulo(bruto) : null;
      if (!novo) return;
      var antigo = S.titulosConhecidos[novo.id];
      if (antigo) {
        /* Campo vazio da resposta nova não apaga o que o
           detalhe já tinha confirmado antes. */
        ["minutos", "ano", "nota"].forEach(function (campo) {
          if (!novo[campo] && antigo[campo]) novo[campo] = antigo[campo];
        });
        ["plataformas", "plataformasExtras", "generos", "humores"]
          .forEach(function (campo) {
            if (!novo[campo].length && antigo[campo].length) {
              novo[campo] = antigo[campo];
            }
          });
        ["tituloOriginal", "tituloConhecido", "idiomaOriginal",
         "sinopse", "detalhe", "capa", "fundo", "estreia",
         "trailer", "classificacao"]
          .forEach(function (campo) {
            if (!novo[campo] && antigo[campo]) novo[campo] = antigo[campo];
          });
      }
      S.titulosConhecidos[novo.id] = novo;
      mudou = true;
    });
    if (mudou) {
      var ids = Object.keys(S.titulosConhecidos);
      if (ids.length > 400) {
        var protegidos = {};
        idsUniaoListasSeguro().forEach(function (id) {
          protegidos[id] = true;
        });
        ids.forEach(function (id) {
          if (Object.keys(S.titulosConhecidos).length <= 400) return;
          if (!protegidos[id]) delete S.titulosConhecidos[id];
        });
      }
      salvar();
    }
  }
  function idsUniaoListasSeguro() {
    return (S.listas.quero || []).concat(S.listas.favoritos || [])
      .concat(Object.keys(S.listas.assistidos || {}))
      .concat(Object.keys(S.listas.progresso || {}));
  }
  function titulosParaEscolher() {
    var base = catalogoRemoto.estado === "ok" && catalogoRemoto.titulos.length
      ? catalogoRemoto.titulos.slice()
      : todosTitulos();
    var vistos = {};
    base.forEach(function (t) { vistos[t.id] = true; });
    idsUniaoListasSeguro().forEach(function (id) {
      var titulo = tituloPorId(id);
      if (titulo && !vistos[id]) { vistos[id] = true; base.push(titulo); }
    });
    return base.sort(function (a, b) {
      return a.titulo < b.titulo ? -1 : 1;
    });
  }

  var catalogoRemoto = { estado: "inicial", chave: "", titulos: [],
                         erro: "", aviso: "" };
  var buscaRemota = { estado: "inicial", termo: "", titulos: [], erro: "" };
  var lancamentosRemoto = { estado: "inicial", chave: "", dados: null,
                            erro: "" };
  var detalheBuscando = {};
  var detalheTentado = {};
  var buscaTimer = null;

  function poolIndicacoes() {
    return catalogoRemoto.estado === "ok" && catalogoRemoto.titulos.length
      ? catalogoRemoto.titulos
      : [];
  }
  function buscarCatalogo(parametros) {
    if (!servidorConfigurado() || typeof fetch !== "function") {
      return Promise.reject(new Error("sem-servidor"));
    }
    var query = Object.keys(parametros).map(function (k) {
      return encodeURIComponent(k) + "=" +
        encodeURIComponent(parametros[k]);
    }).join("&");
    var opcoes = {
      headers: {
        "apikey": cfg().SUPABASE_ANON_KEY.trim(),
        "Authorization": "Bearer " +
          ((AUTH && AUTH.access_token) || cfg().SUPABASE_ANON_KEY.trim())
      }
    };
    var controle = null;
    if (typeof AbortController !== "undefined") {
      controle = new AbortController();
      opcoes.signal = controle.signal;
      setTimeout(function () { controle.abort(); }, 15000);
    }
    return fetch(A.baseUrl(cfg()) + "/functions/v1/catalogo?" + query, opcoes)
      .then(function (r) {
        return r.json().catch(function () { return null; })
          .then(function (dados) {
            if (!r.ok || !dados || dados.erro) {
              throw new Error((dados && dados.erro) ||
                "O catálogo real não respondeu agora.");
            }
            return dados;
          });
      });
  }
  function chaveRecomendados() {
    return JSON.stringify({
      plataformas: (S.perfil.plataformas || []).slice().sort(),
      generos: (S.perfil.generos || []).slice().sort(),
      humor: S.humor || "",
      faixaEtaria: S.perfil.faixaEtaria || ""
    });
  }
  function garantirRecomendados(forcar) {
    var chave = chaveRecomendados();
    if (!forcar && catalogoRemoto.chave === chave &&
        catalogoRemoto.estado !== "inicial") return;
    catalogoRemoto = { estado: "carregando", chave: chave,
                       titulos: catalogoRemoto.titulos, erro: "", aviso: "" };
    var generos = S.humor
      ? T.generosDoHumor(S.humor)
      : T.idsGeneros(S.perfil.generos);
    var faixa = L.normalizarFaixaEtaria(S.perfil.faixaEtaria);
    buscarCatalogo({
      tipo: "recomendados",
      provedores: T.idsProvedores(S.perfil.plataformas).join(","),
      generos: generos.join(","),
      idade: faixa && faixa !== "18" ? faixa : ""
    }).then(function (dados) {
      var titulos = T.sanearLista(dados.titulos);
      if (!titulos.length) throw new Error("catálogo vazio");
      registrarTitulos(titulos);
      catalogoRemoto = { estado: "ok", chave: chave, titulos: titulos,
                         erro: "", aviso: dados.avisoCache || "" };
    }).catch(function (e) {
      catalogoRemoto = { estado: "erro", chave: chave, titulos: [],
        erro: String((e && e.message) || e), aviso: "" };
    }).then(function () {
      if (abaAtual === "indicacoes") desenhar();
      else if (abaAtual === "buscar" && !filtros.busca) {
        atualizarResultadosBusca();
      }
    });
  }
  function garantirBusca(termo) {
    termo = String(termo || "").trim();
    if (termo.length < 2) return;
    if (buscaRemota.termo === termo &&
        buscaRemota.estado !== "inicial") return;
    buscaRemota = { estado: "carregando", termo: termo, titulos: [],
                    erro: "" };
    var faixaBusca = L.normalizarFaixaEtaria(S.perfil.faixaEtaria);
    buscarCatalogo({ tipo: "busca", termo: termo,
      idade: faixaBusca && faixaBusca !== "18" ? faixaBusca : "" })
      .then(function (dados) {
        var titulos = T.sanearLista(dados.titulos);
        registrarTitulos(titulos);
        buscaRemota = { estado: "ok", termo: termo, titulos: titulos,
                        erro: "" };
      }).catch(function (e) {
        buscaRemota = { estado: "erro", termo: termo, titulos: [],
          erro: String((e && e.message) || e) };
      }).then(function () {
        if (abaAtual === "buscar" &&
            String(filtros.busca || "").trim() === termo) {
          atualizarResultadosBusca();
        }
      });
  }
  function garantirLancamentos(forcar) {
    var chave = JSON.stringify({
      plataformas: (S.perfil.plataformas || []).slice().sort(),
      dia: dataISO(0)
    });
    if (!forcar && lancamentosRemoto.chave === chave &&
        lancamentosRemoto.estado !== "inicial") return;
    lancamentosRemoto = { estado: "carregando", chave: chave,
                          dados: lancamentosRemoto.dados, erro: "" };
    buscarCatalogo({
      tipo: "lancamentos",
      provedores: T.idsProvedores(S.perfil.plataformas).join(",")
    }).then(function (dados) {
      var limpos = {
        cinemaAgora: T.sanearLista(dados.cinemaAgora),
        cinemaEstreias: T.sanearLista(dados.cinemaEstreias),
        streaming: T.sanearLista(dados.streaming),
        aviso: typeof dados.aviso === "string" ? dados.aviso : "",
        avisoCache: typeof dados.avisoCache === "string"
          ? dados.avisoCache : ""
      };
      registrarTitulos(limpos.cinemaAgora.concat(limpos.cinemaEstreias)
        .concat(limpos.streaming));
      lancamentosRemoto = { estado: "ok", chave: chave, dados: limpos,
                            erro: "" };
    }).catch(function (e) {
      lancamentosRemoto = { estado: "erro", chave: chave, dados: null,
        erro: String((e && e.message) || e) };
    }).then(function () {
      if (abaAtual === "lancamentos") desenhar();
    });
  }
  function garantirDetalhe(titulo) {
    if (!titulo || titulo.fonte !== "tmdb" || !T) return;
    var analisado = T.analisarId(titulo.id);
    if (!analisado || detalheBuscando[titulo.id] ||
        detalheTentado[titulo.id]) return;
    if (titulo.minutos && titulo.plataformas.length && titulo.sinopse &&
        titulo.trailer && titulo.classificacao) return;
    detalheBuscando[titulo.id] = true;
    detalheTentado[titulo.id] = true;
    buscarCatalogo({ tipo: "detalhe", midia: analisado.midia,
                     id: analisado.tmdbId })
      .then(function (dados) {
        var detalhado = T.sanearTitulo(dados.titulo);
        if (detalhado) registrarTitulos([detalhado]);
      }).catch(function () { /* detalhe parcial segue exibível */ })
      .then(function () {
        delete detalheBuscando[titulo.id];
        if (detalheId === titulo.id &&
            el("folha").classList.contains("aberta")) {
          abrirDetalhe(titulo.id, true);
        }
      });
  }

  /* ---------------- conta e sincronização ----------------
     Login só com Google via Supabase Auth (navegador do sistema,
     retorno por boradefilme://auth-callback) e social real via
     PostgREST/Realtime. Sem servidor configurado (config.js
     vazio) ou como visitante, tudo continua local, como na 0.01,
     e o app avisa isso sem fingir sincronização. */
  var A = window.BFAuth;
  var SY = window.BFSync;
  var AUTH_KEY = "boradefilme_auth_v1";
  var LOGIN_KEY = "boradefilme_pending_login";
  var AUTH = null;
  try {
    AUTH = JSON.parse(localStorage.getItem(AUTH_KEY)) || null;
  } catch (e) { AUTH = null; }

  function estadoRemotoPadrao() {
    return {
      loaded: false, loading: false, error: "",
      syncEstado: "", ultimaSync: "",
      profiles: {}, follows: [], titulosPorUsuario: {},
      indicacoes: [], sessoes: [], mensagensPorSessao: {},
      waConsents: [], waContacts: {}, waMine: "", blocked: [],
      listasCompartilhadas: [], membrosCompartilhados: [],
      itensCompartilhados: [], listasCompartilhadasErro: "",
      /* Busca de amigos (0.0.5): nome e e-mail exato, cada um
         com seu estado. O e-mail digitado não fica guardado:
         buscaEmailTexto só existe enquanto a busca roda e é
         limpo ao terminar; resultado nunca traz e-mail. */
      buscaNome: [], buscaNomeTexto: "", buscandoNome: false,
      buscaNomeFeita: false, buscaNomeErro: "",
      buscaEmailPessoa: null, buscaEmailTexto: "",
      buscandoEmail: false, buscaEmailFeita: false,
      buscaEmailErro: ""
    };
  }
  var REMOTE = estadoRemotoPadrao();
  var syncWs = null, syncPoll = null, syncHeartbeat = null, syncRef = 1;
  var syncRefreshTimer = null, pushTimer = null, presenceTimer = null;
  var retryTimer = null, tentativasSubida = 0;
  var syncEmAndamento = null, contaBaixadaId = "";
  var sessaoRascunho = { tituloId: "", data: "", hora: "20:00" };
  var chatRemota = false;
  var pessoaAbertaId = null;
  var buscaNomeSeq = 0, buscaEmailSeq = 0;

  function cfg() { return window.BORADEFILE_CONFIG || {}; }
  function servidorConfigurado() {
    return !!(A && A.configValid(cfg()));
  }
  function meuId() { return (AUTH && AUTH.user && AUTH.user.id) || ""; }
  function online() {
    return !!(servidorConfigurado() && AUTH && AUTH.access_token && meuId());
  }
  function salvarAuth() {
    try {
      if (AUTH) localStorage.setItem(AUTH_KEY, JSON.stringify(AUTH));
      else localStorage.removeItem(AUTH_KEY);
    } catch (e) { /* sem espaço: sessão vale só agora */ }
  }
  function abrirExterno(url, mesmaAba) {
    if (window.AndroidBridge && AndroidBridge.openBrowser) {
      AndroidBridge.openBrowser(url);
    } else if (mesmaAba && window.location) {
      /* Versão web/PWA: o login vai na mesma aba para o
         retorno cair de volta no app (no iPhone instalado,
         aba nova abriria o Safari e a sessão ficaria lá). */
      window.location.href = url;
    } else if (window.open) {
      window.open(url, "_blank");
    }
  }
  function cabecalhosAuth() {
    return {
      "apikey": cfg().SUPABASE_ANON_KEY.trim(),
      "Authorization": "Bearer " + (AUTH ? AUTH.access_token : "")
    };
  }

  function apiBruta(caminho, opts) {
    opts = opts || {};
    if (typeof fetch !== "function") {
      return Promise.reject(new Error("Failed to fetch"));
    }
    var headers = cabecalhosAuth();
    headers["Content-Type"] = "application/json";
    if (opts.prefer) headers["Prefer"] = opts.prefer;
    else if (opts.method && opts.method !== "GET") {
      headers["Prefer"] = "return=minimal";
    }
    return fetch(A.baseUrl(cfg()) + "/rest/v1/" + caminho, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (r.status === 204) return null;
      return r.text().then(function (txt) {
        var dados = null;
        try { dados = txt ? JSON.parse(txt) : null; } catch (e) { dados = null; }
        if (!r.ok) {
          var erro = new Error(
            (dados && (dados.message || dados.hint || dados.code)) ||
            ("HTTP " + r.status));
          erro.status = r.status;
          erro.code = dados && dados.code;
          throw erro;
        }
        return dados;
      });
    });
  }
  /* API com uma tentativa de renovação da sessão em caso de 401. */
  function api(caminho, opts) {
    return apiBruta(caminho, opts).catch(function (e) {
      if (e && e.status === 401 && AUTH && AUTH.refresh_token) {
        return renovarSessao().then(function (ok) {
          if (ok) return apiBruta(caminho, opts);
          throw e;
        });
      }
      throw e;
    });
  }

  function renovarSessao() {
    if (!AUTH || !AUTH.refresh_token || !servidorConfigurado() ||
        typeof fetch !== "function") {
      return Promise.resolve(false);
    }
    return fetch(A.baseUrl(cfg()) + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: {
        "apikey": cfg().SUPABASE_ANON_KEY.trim(),
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ refresh_token: AUTH.refresh_token })
    }).then(function (r) {
      if (!r.ok) throw new Error("refresh " + r.status);
      return r.json();
    }).then(function (d) {
      var nova = A.sessionFromTokenResponse(d);
      if (!nova) return false;
      var usuario = AUTH.user, provedor = AUTH.provider;
      AUTH = nova;
      delete AUTH.provider_token;
      delete AUTH.provider_refresh_token;
      AUTH.user = usuario;
      AUTH.provider = provedor;
      salvarAuth();
      return true;
    }).catch(function () { return false; });
  }

  function buscarUsuario() {
    if (!AUTH || !servidorConfigurado() || typeof fetch !== "function") {
      return Promise.resolve(false);
    }
    return fetch(A.baseUrl(cfg()) + "/auth/v1/user", {
      headers: cabecalhosAuth()
    }).then(function (r) {
      if (!r.ok) throw new Error("user " + r.status);
      return r.json();
    }).then(function (u) {
      var usuario = A.userFromSupabase(u);
      if (usuario) {
        AUTH.user = usuario;
        if (!AUTH.provider) AUTH.provider = usuario.provider;
        salvarAuth();
        return true;
      }
      return false;
    }).catch(function () {
      /* sem internet: mantém a sessão salva e tenta depois */
      return false;
    });
  }

  function folhaAvisoConta(titulo, corpoHTML) {
    abrirFolha(
      '<h2 style="font-size:23px">' + esc(titulo) + "</h2>" + corpoHTML +
      '<div class="linha-botoes"><button type="button" class="botao largo" ' +
      'data-acao="fechar-folha">Entendi</button></div>'
    );
  }

  function iniciarLogin() {
    if (!servidorConfigurado()) {
      folhaAvisoConta("Login com Google",
        '<p style="margin-top:10px">O servidor do Bora de Filme ainda ' +
        "<strong>não está conectado nesta versão</strong>, então o login " +
        "não funciona por enquanto — nada de login fingido.</p>" +
        '<p class="sub" style="margin-top:10px">Explore como visitante: ' +
        "seu gosto e suas listas ficam salvos neste aparelho e serão " +
        "mesclados com a sua conta quando o login chegar, sem perder " +
        "nada.</p>");
      return;
    }
    if (!A.providerEnabled(cfg(), "google")) {
      folhaAvisoConta("Login com Google",
        '<p style="margin-top:10px">O login com Google ainda ' +
        "<strong>não foi liberado</strong> no servidor. " +
        "Explore como visitante por enquanto.</p>");
      return;
    }
    try { localStorage.setItem(LOGIN_KEY, "google"); } catch (e) { /* segue */ }
    recado("Abrindo o login do Google…");
    abrirExterno(A.buildAuthorizeUrl(cfg(), "google"), true);
  }

  function sairDaConta() {
    function concluir() {
      pararSync();
      AUTH = null;
      salvarAuth();
      try { localStorage.removeItem(LOGIN_KEY); } catch (e) { /* segue */ }
      REMOTE = estadoRemotoPadrao();
      fecharFolha();
      desenhar();
      recado("Você saiu da conta. Suas listas continuam neste aparelho.");
    }
    if (AUTH && servidorConfigurado() && typeof fetch === "function") {
      fetch(A.baseUrl(cfg()) + "/auth/v1/logout", {
        method: "POST", headers: cabecalhosAuth()
      }).then(concluir, concluir);
    } else {
      concluir();
    }
  }

  /* Retorno do login, entregue pelo Android (deep link) ou pelo
     navegador (fragmento da URL). */
  window.onAuthCallback = function (url) {
    if (!servidorConfigurado()) {
      recado("Login recebido, mas o servidor ainda não está conectado " +
        "nesta versão. Nada foi salvo.");
      return;
    }
    var res = A.parseCallback(url);
    if (!res.ok) {
      recado("Não deu para entrar: " + res.error);
      if (!AUTH && !S.entrou) renderEntrada();
      else desenhar();
      return;
    }
    try { localStorage.removeItem(LOGIN_KEY); } catch (e) { /* segue */ }
    AUTH = res.session;
    delete AUTH.provider_token;
    delete AUTH.provider_refresh_token;
    AUTH.provider = "google";
    salvarAuth();
    recado("Login recebido! Carregando sua conta…");
    buscarUsuario().then(function () {
      S.entrou = true;
      salvar();
      el("entrada").classList.remove("aberta");
      var nome = AUTH.user && AUTH.user.name
        ? ", " + AUTH.user.name.split(" ")[0] : "";
      recado("Bem-vindo(a)" + nome + "! Bora de filme?");
      desenhar();
      /* Baixa a conta ANTES de perguntar o gosto: aparelho novo
         não começa do zero nem sobrescreve o servidor. */
      sincronizarTudo().then(function () {
        if (!S.comecoFeito && SY.perfilVazio(S.perfil)) abrirComeco(false);
        desenhar();
      });
    });
  };

  function iniciarAuth() {
    /* Retorno do login na versão web: a sessão (ou o erro)
       volta no fragmento/query da URL do site. Guarda o
       fragmento ANTES de limpar a barra de endereço — limpar
       primeiro apagava o token e o login nunca entrava. */
    var hash = window.location ? (location.hash || "") : "";
    var busca = window.location ? (location.search || "") : "";
    if (hash.indexOf("access_token=") >= 0 ||
        hash.indexOf("error=") >= 0 ||
        busca.indexOf("error=") >= 0) {
      var retorno = hash || busca;
      if (window.history && history.replaceState) {
        history.replaceState(null, "", location.pathname);
      }
      window.onAuthCallback(A.REDIRECT + retorno);
      return;
    }
    if (!AUTH || !AUTH.access_token) return;
    if (!servidorConfigurado()) return; // sessão guardada, servidor fora
    function seguir() {
      buscarUsuario().then(function () {
        if (meuId()) {
          S.entrou = true;
          salvar();
          el("entrada").classList.remove("aberta");
          desenhar();
          sincronizarTudo().then(function () {
            if (!S.comecoFeito && SY.perfilVazio(S.perfil)) {
              abrirComeco(false);
            }
            desenhar();
          });
        }
      });
    }
    if (A.sessionExpired(AUTH)) {
      renovarSessao().then(function (ok) {
        if (ok) { seguir(); return; }
        AUTH = null;
        salvarAuth();
        recado("Sua sessão venceu. Entre de novo, por favor.");
        renderEntrada();
        desenhar();
      });
    } else {
      seguir();
    }
  }

  /* ----- subir perfil e listas; baixar e mesclar ----- */
  function idsUniaoListas() {
    var vistos = {}, ids = [];
    S.listas.quero.concat(S.listas.favoritos)
      .concat(Object.keys(S.listas.assistidos))
      .concat(Object.keys(S.listas.progresso || {}))
      .forEach(function (id) {
        if (!vistos[id]) { vistos[id] = true; ids.push(id); }
      });
    return ids;
  }

  function subirPerfilETitulos() {
    if (!online()) return Promise.resolve(false);
    /* Nunca sobe antes de baixar esta conta neste aparelho:
       é isso que impedia o aparelho novo/vazio de apagar o
       gosto e as listas bons do servidor. */
    if (contaBaixadaId !== meuId()) return sincronizarTudo();
    var agora = new Date().toISOString();
    var linhaPerfil = SY.perfilParaLinha(meuId(),
      Object.assign({}, S.perfil, { desafioInicio: S.desafioInicio,
        desafioAtualizadoEm: S.desafioAtualizadoEm || "",
        matchPulados: S.matchPulados || [],
        avisosAtivos: !!S.avisosAtivos }),
      AUTH.user, agora);
    var linhas = SY.deduplicarLinhasTitulos(
      SY.listasParaLinhas(meuId(), S.listas, agora));
    var atuais = idsUniaoListas();
    var removidos = (S.servidorTitulos || []).filter(function (id) {
      return atuais.indexOf(id) < 0;
    });
    var colunasFora = [];
    function postComRetry(caminho, corpo) {
      return api(caminho, {
        method: "POST",
        prefer: "resolution=merge-duplicates,return=minimal",
        body: SY.semColunas(corpo, colunasFora)
      }).catch(function (e) {
        var coluna = SY.colunaFaltante(e);
        if (!coluna || colunasFora.indexOf(coluna) >= 0 ||
            colunasFora.length >= 8) throw e;
        colunasFora.push(coluna);
        return postComRetry(caminho, corpo);
      });
    }
    var passos = [postComRetry("profiles?on_conflict=id", linhaPerfil)];
    if (linhas.length) {
      passos.push(postComRetry(
        "user_titles?on_conflict=user_id,title_id", linhas));
    }
    if (removidos.length) {
      passos.push(api("user_titles?user_id=eq." +
        encodeURIComponent(meuId()) + "&title_id=in.(" +
        removidos.map(encodeURIComponent).join(",") + ")", {
        method: "DELETE"
      }));
    }
    return Promise.all(passos).then(function () {
      S.servidorTitulos = atuais;
      S.syncPendente = false;
      S.ultimoSyncEm = agora;
      tentativasSubida = 0;
      REMOTE.syncEstado = colunasFora.length ? "parcial" : "sincronizado";
      REMOTE.ultimaSync = agora;
      REMOTE.error = colunasFora.length
        ? "O servidor ainda não aceita alguns campos (" +
          colunasFora.join(", ") + "); o resto sincronizou e " +
          "esses campos continuam salvos neste aparelho."
        : "";
      if (colunasFora.length) S.syncPendente = true;
      salvar();
      return true;
    });
  }

  function tentarSubida() {
    if (!online()) {
      REMOTE.syncEstado = "pendente";
      return Promise.resolve(false);
    }
    REMOTE.syncEstado = "sincronizando";
    return subirPerfilETitulos().then(function (ok) {
      if (ok && (abaAtual === "perfil" || abaAtual === "sessoes")) desenhar();
      return ok;
    }).catch(function (e) {
      S.syncPendente = true;
      salvar();
      REMOTE.syncEstado = "erro";
      REMOTE.error = SY.mensagemErroSync(e);
      recado("Não deu para sincronizar agora. Suas alterações " +
        "continuam salvas neste aparelho e eu tento de novo sozinho.");
      if (abaAtual === "perfil" || abaAtual === "sessoes") desenhar();
      /* Fila com retry: 5s, 15s, 60s, 60s... até subir. */
      tentativasSubida++;
      clearTimeout(retryTimer);
      var espera = [5000, 15000, 60000][Math.min(tentativasSubida - 1, 2)];
      retryTimer = setTimeout(function () {
        if (S.syncPendente && online()) tentarSubida();
      }, espera);
      return false;
    });
  }

  function agendarSubida() {
    /* Marca pendente já (sobrevive a fechar o app) e sobe na
       hora, com um respiro curto para juntar toques seguidos. */
    S.syncPendente = true;
    salvar();
    if (!online()) { REMOTE.syncEstado = "pendente"; return; }
    REMOTE.syncEstado = "sincronizando";
    clearTimeout(pushTimer);
    pushTimer = setTimeout(tentarSubida, 700);
  }

  /* Primeira sincronização desta conta neste aparelho: baixa o que
     já existe no servidor e mescla com os dados locais (união, sem
     perder nada — ver BFSync.mesclar e o PLANO). */
  function mesclarComServidor() {
    var id = meuId();
    return Promise.all([
      api("profiles?select=*&id=eq." + encodeURIComponent(id)),
      api("user_titles?select=*&user_id=eq." + encodeURIComponent(id))
    ]).then(function (res) {
      var perfilRemoto = res[0] && res[0][0]
        ? SY.linhaParaPerfil(res[0][0]) : null;
      var linhas = res[1] || [];
      var mesclado = SY.mesclar(
        { perfil: S.perfil, listas: S.listas }, perfilRemoto, linhas, {
          perfilAtualizadoEm: S.perfilAtualizadoEm,
          perfilRemotoAtualizadoEm: res[0] && res[0][0]
            ? res[0][0].updated_at : "",
          conhecidosServidor: S.mescladoCom === id
            ? S.servidorTitulos : [],
          ultimoSyncEm: S.ultimoSyncEm
        });
      S.perfil = mesclado.perfil;
      if (mesclado.perfil.desafioInicio) {
        S.desafioInicio = mesclado.perfil.desafioInicio;
        S.desafioAtualizadoEm = mesclado.perfil.desafioAtualizadoEm || "";
      }
      if ((mesclado.perfil.matchPulados || []).length) {
        S.matchPulados = mesclado.perfil.matchPulados;
      }
      if (mesclado.perfil.avisosAtivos) S.avisosAtivos = true;
      delete S.perfil.desafioInicio;
      delete S.perfil.desafioAtualizadoEm;
      delete S.perfil.matchPulados;
      delete S.perfil.avisosAtivos;
      S.listas = mesclado.listas;
      if (mesclado.perfilAtualizadoEm) {
        S.perfilAtualizadoEm = mesclado.perfilAtualizadoEm;
      }
      /* Conta que já tinha gosto no servidor não refaz o
         começo em aparelho novo. */
      if (!SY.perfilVazio(S.perfil)) S.comecoFeito = true;
      S.servidorTitulos = linhas.map(function (l) { return l.title_id; });
      S.mescladoCom = id;
      contaBaixadaId = id;
      salvar();
      return true;
    });
  }

  function carregarRemoto() {
    if (!online()) return Promise.resolve(false);
    REMOTE.loading = true;
    var consultas = {
      profiles: api("profiles?select=*&limit=200"),
      follows: api("follows?select=*"),
      titulos: api("user_titles?select=*&limit=1000"),
      indicacoes: api("recommendations?select=*&order=created_at.desc&limit=100"),
      sessoes: api("watch_sessions?select=*&order=starts_at.asc&limit=100"),
      membros: api("session_members?select=*&limit=500"),
      mensagens: api("session_messages?select=*&order=created_at.desc&limit=500"),
      waConsents: api("whatsapp_consents?select=*"),
      waContacts: api("private_contacts?select=user_id,whatsapp"),
      blocks: api("blocks?select=*&blocker_id=eq." + encodeURIComponent(meuId())),
      /* Listas compartilhadas (0.0.127): se o servidor ainda
         não tem schema-v12, a falha fica isolada aqui e não
         derruba o resto da sincronização. */
      sharedLists: api("shared_lists?select=*&order=created_at.desc&limit=50")
        .catch(function (e) { REMOTE.listasCompartilhadasErro =
          SY.mensagemErroSync(e); return []; }),
      sharedMembers: api("shared_list_members?select=*&limit=500")
        .catch(function () { return []; }),
      sharedItems: api("shared_list_items?select=*&order=created_at.asc&limit=1000")
        .catch(function () { return []; })
    };
    var chaves = Object.keys(consultas);
    var errosParciais = [];
    chaves.forEach(function (k) {
      consultas[k] = consultas[k].catch(function (e) {
        errosParciais.push(k);
        if (!REMOTE.error) REMOTE.error = SY.mensagemErroSync(e);
        return [];
      });
    });
    return Promise.all(chaves.map(function (k) { return consultas[k]; }))
      .then(function (valores) {
        var d = {};
        chaves.forEach(function (k, i) { d[k] = valores[i] || []; });
        REMOTE.profiles = {};
        d.profiles.forEach(function (linha) {
          if (linha && linha.id) REMOTE.profiles[linha.id] = linha;
        });
        /* Quem foi achado na busca de amigos continua no mapa
           mesmo fora dos 200 perfis carregados, para o cartão
           e o "Ver perfil" não sumirem depois de seguir. */
        registrarPessoasBusca(REMOTE.buscaNome || []);
        if (REMOTE.buscaEmailPessoa) {
          registrarPessoasBusca([REMOTE.buscaEmailPessoa]);
        }
        REMOTE.follows = d.follows;
        REMOTE.titulosPorUsuario = {};
        d.titulos.forEach(function (linha) {
          if (!linha || !linha.user_id) return;
          if (!REMOTE.titulosPorUsuario[linha.user_id]) {
            REMOTE.titulosPorUsuario[linha.user_id] = [];
          }
          REMOTE.titulosPorUsuario[linha.user_id].push(linha);
        });
        REMOTE.indicacoes = d.indicacoes
          .map(SY.mapearIndicacao).filter(Boolean);
        REMOTE.sessoes = d.sessoes.map(function (linha) {
          var membros = d.membros.filter(function (m) {
            return m.session_id === linha.id;
          });
          return SY.mapearSessao(linha, membros, meuId());
        }).filter(Boolean);
        REMOTE.mensagensPorSessao = {};
        d.mensagens.slice().reverse().forEach(function (linha) {
          var msg = SY.mapearMensagem(linha);
          if (!msg || !linha.session_id) return;
          if (!REMOTE.mensagensPorSessao[linha.session_id]) {
            REMOTE.mensagensPorSessao[linha.session_id] = [];
          }
          REMOTE.mensagensPorSessao[linha.session_id].push(msg);
        });
        REMOTE.waConsents = d.waConsents;
        REMOTE.waContacts = {};
        REMOTE.waMine = "";
        d.waContacts.forEach(function (c) {
          if (c.user_id === meuId()) REMOTE.waMine = c.whatsapp || "";
          else if (c.whatsapp) REMOTE.waContacts[c.user_id] = c.whatsapp;
        });
        REMOTE.blocked = d.blocks
          .map(function (b) { return b.blocked_id; }).filter(Boolean);
        REMOTE.listasCompartilhadas = d.sharedLists || [];
        REMOTE.membrosCompartilhados = d.sharedMembers || [];
        REMOTE.itensCompartilhados = d.sharedItems || [];
        if (REMOTE.listasCompartilhadas.length) {
          REMOTE.listasCompartilhadasErro = "";
        }
        REMOTE.loaded = true;
        REMOTE.loading = false;
        if (!errosParciais.length) REMOTE.error = "";
        else if (REMOTE.syncEstado !== "parcial") {
          REMOTE.error = "Parte dos dados não carregou do servidor " +
            "(" + errosParciais.join(", ") + "); o resto está aqui. " +
            "Toque em tentar de novo no Perfil.";
        }
        return true;
      })
      .catch(function (e) {
        REMOTE.loading = false;
        REMOTE.error = SY.mensagemErroSync(e);
        return false;
      });
  }

  function atualizarTelaAposSync() {
    var ativo = document.activeElement;
    if (ativo && (ativo.id === "busca-amigo-texto" ||
                  ativo.id === "busca-amigo-email" ||
                  ativo.id === "wa-numero")) {
      return; // não apaga o que a pessoa está digitando
    }
    if (el("folha").classList.contains("aberta")) {
      if (detalheId && online() &&
          (!ativo || (ativo.id !== "comentario-publico" &&
                      ativo.id !== "comentario-edicao"))) {
        carregarComentarios(detalheId, true);
      }
      if (chatRemota && chatSessaoId) {
        var caixa = el("chat-caixa");
        var campoTexto = el("chat-texto");
        var digitado = campoTexto ? campoTexto.value : "";
        if (caixa) caixa.innerHTML = chatRemotoHTML(chatSessaoId);
        if (campoTexto && digitado) campoTexto.value = digitado;
      }
      return;
    }
    desenhar();
  }

  function sincronizarTudo() {
    if (!online()) return Promise.resolve(false);
    if (syncEmAndamento) return syncEmAndamento;
    REMOTE.loading = true;
    REMOTE.syncEstado = "sincronizando";
    /* TODA abertura/login baixa perfil e listas e mescla
       (0.0.100) — antes só a primeira vez baixava, e depois o
       aparelho velho subia por cima sem nunca receber o que
       o outro aparelho mudou. */
    syncEmAndamento = mesclarComServidor()
      .then(function () { return subirPerfilETitulos(); })
      .then(function () { return carregarRemoto(); })
      .then(function (ok) {
        syncEmAndamento = null;
        if (ok) {
          REMOTE.syncEstado = S.syncPendente ? "pendente" : "sincronizado";
          if (!REMOTE.ultimaSync) REMOTE.ultimaSync = S.ultimoSyncEm;
          iniciarRealtime(); iniciarPresenca();
          verificarSaiu();
          if (S.avisosAtivos) sincronizarTokenPush();
        } else {
          REMOTE.syncEstado = "erro";
          iniciarPolling();
        }
        atualizarTelaAposSync();
        return ok;
      })
      .catch(function (e) {
        syncEmAndamento = null;
        REMOTE.loading = false;
        REMOTE.syncEstado = "erro";
        REMOTE.error = SY.mensagemErroSync(e);
        atualizarTelaAposSync();
        iniciarPolling();
        return false;
      });
    return syncEmAndamento;
  }

  /* ----- "Saiu!" (0.0.127): aviso ao abrir, sem push -----
     Confere os títulos do "quero assistir" na fonte e compara
     com a foto de plataformas guardada neste aparelho. Aviso
     só quando um streaming assinado aparece que não estava na
     foto; primeira conferência de um título só tira a foto
     (linha de base), sem aviso falso. Falha de rede mantém a
     foto antiga e não inventa aviso. */
  function verificarSaiu() {
    if (saiuVerificado) return Promise.resolve(false);
    var assinadas = S.perfil.plataformas || [];
    var ids = (S.listas.quero || []).filter(function (id) {
      return T && T.analisarId(id);
    }).slice(0, 30);
    if (!assinadas.length || !ids.length ||
        !servidorConfigurado()) {
      return Promise.resolve(false);
    }
    saiuVerificado = true;
    var antes = JSON.parse(JSON.stringify(S.plataformasVistas || {}));
    var agora = {};
    var fila = ids.slice();
    function trabalhador() {
      var id = fila.shift();
      if (!id) return Promise.resolve();
      var analisado = T.analisarId(id);
      return buscarCatalogo({ tipo: "detalhe",
        midia: analisado.midia, id: analisado.tmdbId })
        .then(function (dados) {
          var detalhado = T.sanearTitulo(dados.titulo);
          if (detalhado) {
            agora[id] = detalhado.plataformas.slice();
            registrarTitulos([detalhado]);
          }
        }).catch(function () { /* mantém a foto antiga */ })
        .then(trabalhador);
    }
    var trabalhadores = [];
    for (var i = 0; i < Math.min(4, ids.length); i++) {
      trabalhadores.push(trabalhador());
    }
    return Promise.all(trabalhadores).then(function () {
      var novidades = L.novidadesStreaming(ids, antes, agora, assinadas);
      ids.forEach(function (id) {
        if (Object.prototype.hasOwnProperty.call(agora, id)) {
          S.plataformasVistas[id] = agora[id];
        }
      });
      if (novidades.length) {
        var jaPendentes = {};
        (S.saiuPendentes || []).forEach(function (item) {
          jaPendentes[item.id] = true;
        });
        novidades.forEach(function (item) {
          if (!jaPendentes[item.id]) S.saiuPendentes.push(item);
        });
      }
      salvar();
      if (novidades.length && abaAtual === "indicacoes") desenhar();
      return novidades.length > 0;
    });
  }

  /* ----- roleta do filme (0.0.127) -----
     Candidatos: meu "quero assistir" e o de amigos mútuos
     (quando logado). Visitante gira só com os dele. */
  function candidatosRoleta() {
    var queroAmigos = [];
    if (online()) {
      amigosMutuosIds().forEach(function (amigoId) {
        var ids = (REMOTE.titulosPorUsuario[amigoId] || [])
          .filter(function (linha) {
            return linha && linha.status === "quero" && linha.title_id;
          })
          .map(function (linha) { return linha.title_id; });
        if (ids.length) {
          queroAmigos.push({ nome: nomePessoa(amigoId), ids: ids });
        }
      });
    }
    return L.candidatosRoleta(S.listas.quero, queroAmigos)
      .filter(function (candidato) {
        var titulo = tituloPorId(candidato.id);
        return !titulo || L.respeitaIdade(titulo, S.perfil.faixaEtaria);
      });
  }
  function nomeCandidatoRoleta(candidato) {
    var titulo = candidato ? tituloPorId(candidato.id) : null;
    return titulo ? nomePrincipal(titulo) : "Título do catálogo real";
  }
  function folhaRoletaHTML(textoCentral, girando) {
    var candidatos = candidatosRoleta();
    var html = '<h2 style="font-size:24px">Roleta do filme</h2>' +
      '<p class="sub">Não conseguem decidir? A roleta sorteia entre ' +
      "o seu “quero assistir”" +
      (online() ? " e o dos seus amigos mútuos" : "") + ".</p>";
    if (!candidatos.length) {
      return html + '<div class="vazio"><strong>Nada para sortear ainda</strong>' +
        "Adicione títulos em “Quero assistir”" +
        (online() ? " (ou peça para um amigo adicionar)" : "") +
        " e volte aqui.</div>";
    }
    html += '<div class="roleta-caixa" aria-live="polite">' +
      '<p class="roleta-nome' + (girando ? " girando" : "") + '">' +
      esc(textoCentral) + "</p></div>";
    if (roletaAtual && !girando) {
      var titulo = tituloPorId(roletaAtual.id);
      if (titulo) html += capaHTML(titulo, "grande") + ondeHTML(titulo);
      html += '<p class="meta">Está no “quero assistir” de: ' +
        esc(roletaAtual.de.join(" e ")) + "</p>";
    }
    html += '<div class="linha-botoes">' +
      '<button type="button" class="botao" data-acao="roleta-girar"' +
      (girando ? " disabled" : "") + ">" +
      (girando ? "Girando…" : (roletaAtual ? "Girar de novo" : "Girar a roleta")) +
      "</button>" +
      (roletaAtual && !girando
        ? '<button type="button" class="botao secundario" ' +
          'data-acao="abrir-detalhe" data-id="' + esc(roletaAtual.id) +
          '">Ver detalhe</button>'
        : "") +
      "</div>";
    return html;
  }
  function abrirRoleta() {
    roletaAtual = null;
    abrirFolha(folhaRoletaHTML("Toque em girar e deixe a sorte decidir", false));
  }
  function girarRoleta() {
    var candidatos = candidatosRoleta();
    if (!candidatos.length || roletaGirando) return;
    roletaGirando = true;
    var sorteado = L.sortearRoleta(candidatos, null,
      roletaAtual ? roletaAtual.id : "");
    var voltas = 0;
    clearInterval(roletaTimer);
    roletaTimer = setInterval(function () {
      voltas++;
      var caixa = el("folha");
      if (!caixa || !caixa.classList.contains("aberta")) {
        clearInterval(roletaTimer);
        roletaGirando = false;
        return;
      }
      if (voltas >= 12) {
        clearInterval(roletaTimer);
        roletaGirando = false;
        roletaAtual = sorteado;
        abrirFolha(folhaRoletaHTML(nomeCandidatoRoleta(sorteado), false), true);
        recado("A roleta escolheu: " + nomeCandidatoRoleta(sorteado));
        return;
      }
      var qualquer = candidatos[Math.floor(Math.random() * candidatos.length)];
      abrirFolha(folhaRoletaHTML(nomeCandidatoRoleta(qualquer), true), true);
    }, 90);
    abrirFolha(folhaRoletaHTML("Girando…", true), true);
  }

  /* ----- tempo real (WebSocket) com polling honesto de reserva ----- */
  function agendarRecarga() {
    clearTimeout(syncRefreshTimer);
    syncRefreshTimer = setTimeout(function () {
      carregarRemoto().then(atualizarTelaAposSync);
    }, 350);
  }
  function iniciarRealtime() {
    pararRealtime();
    if (!online() || typeof WebSocket === "undefined") {
      iniciarPolling();
      return;
    }
    var wsUrl = A.baseUrl(cfg()).replace(/^https:/, "wss:") +
      "/realtime/v1/websocket?apikey=" +
      encodeURIComponent(cfg().SUPABASE_ANON_KEY.trim()) + "&vsn=1.0.0";
    try { syncWs = new WebSocket(wsUrl); } catch (e) {
      iniciarPolling();
      return;
    }
    syncWs.onopen = function () {
      ["profiles", "user_titles", "follows", "recommendations",
       "watch_sessions", "session_members", "session_messages",
       "whatsapp_consents", "title_comments"].forEach(function (tabela) {
        try {
          syncWs.send(JSON.stringify(
            SY.realtimeJoin(tabela, AUTH.access_token, syncRef++)));
        } catch (e) { /* polling cobre */ }
      });
      clearInterval(syncHeartbeat);
      syncHeartbeat = setInterval(function () {
        if (syncWs && syncWs.readyState === 1) {
          try {
            syncWs.send(JSON.stringify(SY.realtimeHeartbeat(syncRef++)));
          } catch (e) { /* segue */ }
        }
      }, 25000);
    };
    syncWs.onmessage = function (ev) {
      try {
        var msg = JSON.parse(ev.data);
        var tabelaEvento = SY.realtimeEventTable(msg);
        if (tabelaEvento === "title_comments") {
          if (detalheId && el("folha").classList.contains("aberta")) {
            carregarComentarios(detalheId, true);
          }
        } else if (tabelaEvento) agendarRecarga();
      } catch (e) { /* mensagem estranha: ignora */ }
    };
    syncWs.onerror = function () { iniciarPolling(); };
    syncWs.onclose = function () {
      syncWs = null;
      clearInterval(syncHeartbeat);
      if (online()) iniciarPolling();
    };
  }
  function pararRealtime() {
    clearInterval(syncHeartbeat);
    syncHeartbeat = null;
    if (syncWs) {
      try { syncWs.onclose = null; syncWs.close(); } catch (e) { /* segue */ }
      syncWs = null;
    }
  }
  function iniciarPolling() {
    if (syncPoll || !online()) return;
    syncPoll = setInterval(function () {
      if (syncWs && syncWs.readyState === 1) return;
      carregarRemoto().then(atualizarTelaAposSync);
    }, 15000);
  }
  function pararSync() {
    pararRealtime();
    if (syncPoll) { clearInterval(syncPoll); syncPoll = null; }
    clearTimeout(syncRefreshTimer);
    clearTimeout(pushTimer);
    clearTimeout(retryTimer);
    contaBaixadaId = "";
    pararPresenca();
  }

  /* ----- presença (last_seen), respeitando o invisível ----- */
  function batimentoPresenca() {
    if (!online() || S.perfil.invisivel) return;
    api("profiles?id=eq." + encodeURIComponent(meuId()), {
      method: "PATCH",
      body: { last_seen_at: new Date().toISOString() }
    }).catch(function () { /* presença é enfeite: falha em silêncio */ });
  }
  function iniciarPresenca() {
    pararPresenca();
    batimentoPresenca();
    presenceTimer = setInterval(batimentoPresenca, 60000);
  }
  function pararPresenca() {
    if (presenceTimer) { clearInterval(presenceTimer); presenceTimer = null; }
  }

  /* ----- banner honesto de sincronização ----- */
  function bannerSyncHTML() {
    if (!servidorConfigurado()) {
      return '<div class="aviso"><strong>Servidor ainda não conectado ' +
        "nesta versão:</strong> login e amigos aguardam a " +
        "configuração do servidor. Por enquanto você usa como " +
        "visitante, com suas listas neste aparelho.</div>";
    }
    if (!AUTH || !AUTH.access_token) {
      return '<div class="aviso"><strong>Modo visitante:</strong> ' +
        "amigos, indicações e sessões combinadas são de quem " +
        "entrou com Google. Entre na aba Perfil para adicionar " +
        "amigos de verdade.</div>";
    }
    if (!online()) {
      return '<div class="aviso"><strong>Carregando sua conta…</strong> ' +
        "Conectando ao servidor para mostrar amigos de verdade.</div>";
    }
    if (REMOTE.error) {
      return '<div class="aviso erro-banner"><strong>Não consegui ' +
        "sincronizar agora.</strong> " + esc(REMOTE.error) +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="sincronizar-agora">Tentar de novo</button></div></div>';
    }
    if (REMOTE.loading && !REMOTE.loaded) {
      return '<div class="aviso"><strong>Sincronizando…</strong> ' +
        "Buscando amigos, indicações e sessões no servidor.</div>";
    }
    return '<div class="aviso banner-sync"><strong>Amigos de verdade, ' +
      "sincronizados.</strong> O que você mudar aqui aparece para eles, " +
      "e vice-versa." +
      '<div class="linha-botoes"><button type="button" class="botao secundario" ' +
      'data-acao="sincronizar-agora">Atualizar agora</button></div></div>';
  }

  /* ----- amigos reais: nomes, avatares, relações ----- */
  function nomePessoa(id) {
    if (id === meuId()) return "Você";
    var perfil = REMOTE.profiles[id];
    return (perfil && perfil.display_name) || "Amigo";
  }
  function avatarHTML(nome, urlFoto, idCor) {
    var foto = SY.avatarSeguro(urlFoto || "");
    if (foto) {
      return '<span class="avatar" aria-hidden="true"><img src="' +
        esc(foto) + '" alt=""></span>';
    }
    return '<span class="avatar" style="background:' + corAvatar(idCor || nome) +
      '" aria-hidden="true">' + esc(String(nome || "?").charAt(0).toUpperCase()) +
      "</span>";
  }
  function sigoPessoa(id) {
    return REMOTE.follows.some(function (f) {
      return f.follower_id === meuId() && f.following_id === id;
    });
  }
  function pessoaMeSegue(id) {
    return REMOTE.follows.some(function (f) {
      return f.follower_id === id && f.following_id === meuId();
    });
  }
  function amigosMutuosIds() {
    return SY.idsAmigosMutuos(REMOTE.follows, meuId());
  }
  function amigoMapeado(id) {
    var linha = REMOTE.profiles[id];
    if (!linha) return null;
    return SY.mapearAmigo(linha, REMOTE.titulosPorUsuario[id] || []);
  }

  /* Amigos mútuos que assistiram a este título e confirmaram
     onde (0.0.5): "Amiga assistiu na Netflix · ★★★★★".
     Só mútuos, perfil visível e sem bloqueio — estranho,
     invisível e bloqueado nunca aparecem aqui (a RLS do
     servidor já filtra, e a tela confere de novo). */
  function amigosQueAssistiramHTML(tituloId) {
    if (!online()) return "";
    var linhas = [];
    amigosMutuosIds().forEach(function (amigoId) {
      var perfil = REMOTE.profiles[amigoId];
      if (!perfil || perfil.invisible) return;
      if (REMOTE.blocked.indexOf(amigoId) >= 0) return;
      (REMOTE.titulosPorUsuario[amigoId] || []).forEach(function (linha) {
        if (!linha || linha.title_id !== tituloId ||
            linha.status !== "assisti") return;
        var frase = L.fraseOndeAssistiu(linha.watched_on,
          nomePessoa(amigoId));
        if (!frase) return;
        var nota = Number(linha.rating);
        linhas.push('<p class="meta">' + esc(frase) +
          (nota >= 1 && nota <= 5
            ? ' · <span class="nota">' + "★".repeat(Math.round(nota)) +
              "</span>" : "") + "</p>");
      });
    });
    if (!linhas.length) return "";
    return '<h3 class="secao">Amigos que assistiram</h3>' + linhas.join("");
  }

  function whatsappAreaHTML(id) {
    var meu = REMOTE.waConsents.some(function (c) {
      return c.owner_id === meuId() && c.other_id === id;
    });
    var dele = REMOTE.waConsents.some(function (c) {
      return c.owner_id === id && c.other_id === meuId();
    });
    var estado = SY.estadoWhatsApp(meu, dele);
    if (estado.estado === "mutual") {
      var numero = REMOTE.waContacts[id] || "";
      if (numero && SY.urlWhatsApp(numero)) {
        return '<button type="button" class="botao" data-acao="wa-abrir" ' +
          'data-id="' + esc(id) + '">Abrir no WhatsApp</button>' +
          '<button type="button" class="botao secundario" ' +
          'data-acao="wa-revogar" data-id="' + esc(id) +
          '">Revogar compartilhamento</button>';
      }
      return '<span class="selo ativo">WhatsApp liberado dos dois lados</span>' +
        '<p class="sub">Falta a outra pessoa cadastrar o número dela.</p>' +
        '<button type="button" class="botao secundario" ' +
        'data-acao="wa-revogar" data-id="' + esc(id) +
        '">Revogar compartilhamento</button>';
    }
    if (estado.estado === "waiting") {
      return '<span class="selo">Pedido de WhatsApp enviado</span>' +
        '<p class="sub">O número só aparece se a outra pessoa aceitar também.</p>' +
        '<button type="button" class="botao secundario" ' +
        'data-acao="wa-revogar" data-id="' + esc(id) +
        '">Cancelar pedido</button>';
    }
    if (estado.estado === "requested") {
      return '<span class="selo">Quer trocar WhatsApp com você</span>' +
        '<button type="button" class="botao" data-acao="wa-consentir" ' +
        'data-id="' + esc(id) + '">Aceitar compartilhar</button>';
    }
    return '<button type="button" class="botao secundario" ' +
      'data-acao="wa-consentir" data-id="' + esc(id) +
      '">Compartilhar meu WhatsApp</button>';
  }

  function cartaoAmigoRealHTML(id) {
    var amigo = amigoMapeado(id);
    var nome = amigo ? amigo.nome : nomePessoa(id);
    var mutuo = SY.saoMutuos(REMOTE.follows, meuId(), id);
    var sigo = sigoPessoa(id);
    var meSegue = pessoaMeSegue(id);
    var html = '<article class="amigo">' +
      avatarHTML(nome, amigo ? amigo.avatar : "", id) +
      '<div class="info"><p class="nome">' + esc(nome) + "</p>" +
      '<p class="meta">' + esc(amigo ? amigo.presenca : "offline") +
      (mutuo ? " · amigos mútuos" : sigo ? " · você segue" :
        meSegue ? " · segue você" : "") + "</p>";
    if (amigo && amigo.ultimasNotas.length) {
      html += amigo.ultimasNotas.map(function (nota) {
        var titulo = tituloPorId(nota.tituloId);
        return '<p class="meta">Deu ' + nota.estrelas + "★ para " +
          esc(titulo ? nomePrincipal(titulo) : "um título") +
          (L.fraseOndeAssistiu(nota.ondeAssistiu, "")
            ? " · " + esc(L.fraseOndeAssistiu(nota.ondeAssistiu, "")
                .replace(/^Assistiu/, "assistiu")) : "") +
          (nota.comentario ? " · “" + esc(nota.comentario) + "”" : "") +
          "</p>";
      }).join("");
    }
    if (amigo && amigo.quero.length) {
      html += '<p class="meta">Quer assistir: ' + amigo.quero.slice(0, 3)
        .map(function (tituloId) {
          var t = tituloPorId(tituloId);
          return esc(t ? nomePrincipal(t) : tituloId);
        }).join(", ") + "</p>";
    }
    html += '<div class="acoes-amigo">' +
      '<button type="button" class="botao' + (sigo ? " secundario" : "") +
      '" data-acao="seguir" data-id="' + esc(id) + '">' +
      (sigo ? "Deixar de seguir" : "Seguir") + "</button>" +
      '<button type="button" class="botao secundario" data-acao="ver-pessoa" ' +
      'data-id="' + esc(id) + '">Ver perfil</button>' +
      (mutuo
        ? '<button type="button" class="botao secundario" ' +
          'data-acao="abrir-indicar-amigo" data-id="' + esc(id) +
          '">Indicar um título</button>'
        : "") +
      "</div>";
    if (mutuo) {
      html += '<div class="acoes-amigo">' + whatsappAreaHTML(id) + "</div>";
    }
    return html + "</div></article>";
  }

  function abrirPessoa(id) {
    pessoaAbertaId = id;
    var amigo = amigoMapeado(id);
    var nome = amigo ? amigo.nome : nomePessoa(id);
    var mutuo = SY.saoMutuos(REMOTE.follows, meuId(), id);
    var bloqueado = REMOTE.blocked.indexOf(id) >= 0;
    function listaTitulos(ids, vazio) {
      if (!ids || !ids.length) return '<p class="sub">' + vazio + "</p>";
      return "<p>" + ids.map(function (tituloId) {
        var t = tituloPorId(tituloId);
        return '<span class="selo">' + esc(t ? t.titulo : tituloId) + "</span>";
      }).join("") + "</p>";
    }
    var sigo = sigoPessoa(id);
    var meSegue = pessoaMeSegue(id);
    var html = '<div class="conta-topo">' +
      avatarHTML(nome, amigo ? amigo.avatar : "", id) +
      '<div><p class="nome">' + esc(nome) + "</p>" +
      '<p class="sub">' + esc(amigo ? amigo.presenca : "offline") +
      (mutuo ? " · amigos mútuos"
        : sigo ? " · você segue — viram amigos quando seguir de volta"
        : meSegue ? " · segue você — siga de volta para virarem amigos"
        : "") + "</p></div></div>";
    if (id !== meuId() && !bloqueado) {
      html += '<div class="acoes-amigo">' +
        '<button type="button" class="botao' +
        (sigo ? " secundario" : "") +
        '" data-acao="seguir" data-id="' + esc(id) + '">' +
        (sigo ? "Deixar de seguir" : "Seguir") + "</button></div>";
    }
    if (amigo) {
      html += '<h3 class="secao">Notas recentes</h3>' +
        (amigo.ultimasNotas.length
          ? amigo.ultimasNotas.map(function (nota) {
              var t = tituloPorId(nota.tituloId);
              return '<p class="meta"><span class="nota">' +
                "★".repeat(nota.estrelas) + "</span> " +
                esc(t ? nomePrincipal(t) : "Título") +
                (L.fraseOndeAssistiu(nota.ondeAssistiu, "")
                  ? " · " + esc(L.fraseOndeAssistiu(nota.ondeAssistiu, "")
                      .replace(/^Assistiu/, "assistiu")) : "") +
                (nota.comentario ? " · “" + esc(nota.comentario) + "”" : "") +
                "</p>";
            }).join("")
          : '<p class="sub">Nenhuma nota visível ainda. As listas só ' +
            "aparecem entre amigos mútuos.</p>") +
        '<h3 class="secao">Quero assistir</h3>' +
        listaTitulos(amigo.quero, "Nada por aqui.") +
        '<h3 class="secao">Favoritos</h3>' +
        listaTitulos(amigo.favoritos, "Nada por aqui.");
    } else {
      html += '<p class="sub">Perfil não visível agora (pode estar ' +
        "invisível). As listas só aparecem entre amigos mútuos.</p>";
    }
    if (mutuo) {
      html += '<h3 class="secao">WhatsApp</h3>' +
        '<p class="sub">Só aparece com consentimento dos dois lados. ' +
        "Revogar esconde o número na hora.</p>" +
        '<div class="acoes-amigo">' + whatsappAreaHTML(id) + "</div>";
    }
    html += '<h3 class="secao">Segurança</h3><div class="acoes-amigo">' +
      (bloqueado
        ? '<button type="button" class="botao secundario" ' +
          'data-acao="desbloquear" data-id="' + esc(id) +
          '">Desbloquear</button>'
        : '<button type="button" class="botao perigo" data-acao="bloquear" ' +
          'data-id="' + esc(id) + '">Bloquear</button>') +
      '<button type="button" class="botao secundario" data-acao="denunciar" ' +
      'data-id="' + esc(id) + '">Denunciar</button></div>';
    abrirFolha(html);
  }

  /* ----- ações sociais reais ----- */
  /* Pessoas achadas na busca entram no mapa de perfis só com
     id, nome e foto (o que a RPC devolve), sem apagar dados
     mais completos de quem já estava carregado. */
  function registrarPessoasBusca(pessoas) {
    pessoas.forEach(function (pessoa) {
      var atual = REMOTE.profiles[pessoa.id] || {};
      REMOTE.profiles[pessoa.id] = {
        id: pessoa.id,
        display_name: pessoa.display_name,
        avatar_url: pessoa.avatar_url,
        invisible: false,
        taste: atual.taste,
        last_seen_at: atual.last_seen_at
      };
    });
  }

  /* Busca por nome no servidor (RPC), sem depender dos
     perfis já carregados e sem expor e-mail. */
  function buscarAmigosNome() {
    var campo = el("busca-amigo-texto");
    var texto = campo ? campo.value : REMOTE.buscaNomeTexto;
    var pedido = SY.pedidoBuscaNome(texto);
    REMOTE.buscaNomeTexto = SY.normalizarTermoBuscaNome(texto);
    if (!pedido) {
      REMOTE.buscaNomeErro =
        "Escreva pelo menos 2 letras do nome para buscar.";
      REMOTE.buscaNomeFeita = false;
      desenhar();
      recado(REMOTE.buscaNomeErro);
      return;
    }
    var seq = ++buscaNomeSeq;
    REMOTE.buscandoNome = true;
    REMOTE.buscaNomeErro = "";
    desenhar();
    api(pedido.caminho, { method: "POST", body: pedido.corpo })
      .then(function (linhas) {
        if (seq !== buscaNomeSeq) return; // busca mais nova venceu
        REMOTE.buscandoNome = false;
        REMOTE.buscaNomeFeita = true;
        REMOTE.buscaNome = SY.sanearPessoasBusca(linhas).filter(
          function (pessoa) {
            return pessoa.id !== meuId() &&
              REMOTE.blocked.indexOf(pessoa.id) < 0;
          });
        registrarPessoasBusca(REMOTE.buscaNome);
        desenhar();
      }).catch(function (e) {
        if (seq !== buscaNomeSeq) return;
        REMOTE.buscandoNome = false;
        REMOTE.buscaNomeFeita = false;
        REMOTE.buscaNomeErro = SY.mensagemErroSync(e);
        desenhar();
      });
  }

  /* Busca por e-mail exato e completo (RPC). O endereço
     digitado vai só no corpo do pedido e é limpo do estado
     e do campo assim que a busca termina; a resposta traz
     só id, nome e foto. Não encontrado e perfil invisível
     respondem do mesmo jeito, de propósito. */
  function buscarAmigoEmail() {
    var campo = el("busca-amigo-email");
    var texto = campo ? campo.value : "";
    var validacao = SY.validarEmailBusca(texto);
    if (validacao.erro) {
      REMOTE.buscaEmailErro = validacao.erro;
      REMOTE.buscaEmailFeita = false;
      REMOTE.buscaEmailPessoa = null;
      desenhar();
      recado(validacao.erro);
      return;
    }
    var pedido = SY.pedidoBuscaEmail(texto);
    var seq = ++buscaEmailSeq;
    REMOTE.buscandoEmail = true;
    REMOTE.buscaEmailErro = "";
    REMOTE.buscaEmailTexto = texto.trim();
    desenhar();
    api(pedido.caminho, { method: "POST", body: pedido.corpo })
      .then(function (linhas) {
        if (seq !== buscaEmailSeq) return;
        var pessoas = SY.sanearPessoasBusca(linhas).filter(
          function (pessoa) {
            return REMOTE.blocked.indexOf(pessoa.id) < 0;
          });
        REMOTE.buscandoEmail = false;
        REMOTE.buscaEmailFeita = true;
        REMOTE.buscaEmailPessoa = pessoas.length ? pessoas[0] : null;
        REMOTE.buscaEmailTexto = "";
        if (REMOTE.buscaEmailPessoa) {
          registrarPessoasBusca([REMOTE.buscaEmailPessoa]);
        }
        desenhar();
      }).catch(function (e) {
        if (seq !== buscaEmailSeq) return;
        REMOTE.buscandoEmail = false;
        REMOTE.buscaEmailFeita = false;
        REMOTE.buscaEmailPessoa = null;
        REMOTE.buscaEmailTexto = "";
        REMOTE.buscaEmailErro = SY.mensagemErroSync(e);
        desenhar();
      });
  }

  /* Cartão de pessoa encontrada na busca: foto, nome, relação
     atual e Seguir. Sem e-mail, sem presença inventada. */
  function cartaoPessoaBuscaHTML(pessoa) {
    var estado = SY.estadoBuscaPessoa(pessoa, meuId(), REMOTE.follows);
    var relacao = {
      "voce": "Esse é você 🙂",
      "mutuos": "Vocês já são amigos mútuos",
      "ja-segue": "Você já segue essa pessoa — quando ela seguir " +
        "de volta, vocês viram amigos",
      "segue-voce": "Essa pessoa já segue você — siga de volta " +
        "para virarem amigos",
      "encontrado": "Pessoa encontrada no Bora de Filme"
    }[estado] || "Pessoa encontrada no Bora de Filme";
    var html = '<article class="amigo">' +
      avatarHTML(pessoa.display_name, pessoa.avatar_url, pessoa.id) +
      '<div class="info"><p class="nome">' +
      esc(pessoa.display_name) + "</p>" +
      '<p class="meta">' + esc(relacao) + "</p>";
    if (estado !== "voce") {
      var sigo = estado === "mutuos" || estado === "ja-segue";
      html += '<div class="acoes-amigo">' +
        '<button type="button" class="botao' +
        (sigo ? " secundario" : "") +
        '" data-acao="seguir" data-id="' + esc(pessoa.id) + '">' +
        (sigo ? "Deixar de seguir" : "Seguir") + "</button>" +
        '<button type="button" class="botao secundario" ' +
        'data-acao="ver-pessoa" data-id="' + esc(pessoa.id) +
        '">Ver perfil</button></div>';
    }
    return html + "</div></article>";
  }

  /* Seguir alguém não exige mutualidade prévia: é o primeiro
     follow que faz a amizade nascer quando a pessoa segue de
     volta. O estado local muda assim que o servidor aceita
     (o cartão vira "você segue" na hora) e a recarga confirma
     com o servidor. Erro aqui nunca é traduzido como "não são
     mútuos": a mensagem é a do fluxo de seguir. */
  function alternarSeguir(id) {
    if (!online() || !id || id === meuId()) return;
    var sigo = sigoPessoa(id);
    var pedido = sigo
      ? api("follows?follower_id=eq." + encodeURIComponent(meuId()) +
          "&following_id=eq." + encodeURIComponent(id), { method: "DELETE" })
      : api("follows", {
          method: "POST",
          body: { follower_id: meuId(), following_id: id }
        });
    pedido.then(function () {
      if (sigo) {
        REMOTE.follows = REMOTE.follows.filter(function (f) {
          return !(f.follower_id === meuId() && f.following_id === id);
        });
      } else if (!sigoPessoa(id)) {
        REMOTE.follows.push({ follower_id: meuId(), following_id: id });
      }
      recado(sigo ? "Você deixou de seguir " + nomePessoa(id) + "."
                  : pessoaMeSegue(id)
                    ? "Agora vocês são amigos mútuos: " + nomePessoa(id) +
                      " já seguia você."
                    : "Agora você segue " + nomePessoa(id) +
                      ". Viram amigos quando a pessoa seguir de volta.");
      desenhar();
      if (pessoaAbertaId === id &&
          el("folha").classList.contains("aberta")) abrirPessoa(id);
      return carregarRemoto();
    }).then(function () {
      atualizarTelaAposSync();
      if (pessoaAbertaId === id &&
          el("folha").classList.contains("aberta")) abrirPessoa(id);
    }).catch(function (e) {
      recado(SY.mensagemErroSync(e, "seguir"));
    });
  }

  function bloquearPessoa(id) {
    api("blocks", {
      method: "POST",
      body: { blocker_id: meuId(), blocked_id: id }
    }).then(function () {
      var voltarPara = retornoDetalheId;
      retornoDetalheId = null;
      fecharFolha();
      recado(nomePessoa(id) + " bloqueado(a). Vocês não se veem mais " +
        "e qualquer compartilhamento de WhatsApp foi revogado.");
      if (voltarPara) {
        detalheId = voltarPara;
        detalheAba = "comentarios";
        abrirDetalhe(voltarPara, true);
        carregarComentarios(voltarPara, true);
      }
      return carregarRemoto();
    }).then(atualizarTelaAposSync)
      .catch(function (e) { recado(SY.mensagemErroSync(e)); });
  }
  function desbloquearPessoa(id) {
    api("blocks?blocker_id=eq." + encodeURIComponent(meuId()) +
        "&blocked_id=eq." + encodeURIComponent(id), { method: "DELETE" })
      .then(function () {
        recado(nomePessoa(id) + " desbloqueado(a).");
        return carregarRemoto();
      }).then(function () {
        atualizarTelaAposSync();
        if (pessoaAbertaId === id &&
            el("folha").classList.contains("aberta")) abrirPessoa(id);
      })
      .catch(function (e) { recado(SY.mensagemErroSync(e)); });
  }
  function enviarDenuncia(id) {
    var campo = el("denuncia-motivo");
    var motivo = campo ? campo.value.trim() : "";
    if (!motivo) {
      erroNaFolha("erro-denuncia", "Conte rapidinho o que aconteceu.");
      return;
    }
    if (motivo.length > 500) {
      erroNaFolha("erro-denuncia", "O motivo pode ter no máximo 500 letras.");
      return;
    }
    api("reports", {
      method: "POST",
      body: { reporter_id: meuId(), reported_id: id, reason: motivo }
    }).then(function () {
      var voltarPara = retornoDetalheId;
      retornoDetalheId = null;
      fecharFolha();
      recado("Denúncia enviada. Obrigado por avisar.");
      if (voltarPara) {
        detalheId = voltarPara;
        detalheAba = "comentarios";
        abrirDetalhe(voltarPara, true);
      }
    }).catch(function (e) {
      erroNaFolha("erro-denuncia", SY.mensagemErroSync(e));
    });
  }

  function consentirWhatsApp(id) {
    if (!REMOTE.waMine) {
      folhaAvisoConta("Cadastre seu WhatsApp primeiro",
        '<p style="margin-top:10px">Para compartilhar, primeiro cadastre ' +
        "seu número na aba <strong>Perfil</strong>, em WhatsApp. Ele fica " +
        "guardado de forma privada e só aparece para um amigo quando " +
        "os dois aceitarem compartilhar um com o outro.</p>");
      return;
    }
    api("whatsapp_consents", {
      method: "POST",
      body: { owner_id: meuId(), other_id: id }
    }).then(function () {
      recado("Consentimento registrado. O número só aparece quando " +
        "os dois aceitarem.");
      return carregarRemoto();
    }).then(function () {
      atualizarTelaAposSync();
      if (pessoaAbertaId === id &&
          el("folha").classList.contains("aberta")) abrirPessoa(id);
    }).catch(function (e) { recado(SY.mensagemErroSync(e)); });
  }
  function revogarWhatsApp(id) {
    api("whatsapp_consents?owner_id=eq." + encodeURIComponent(meuId()) +
        "&other_id=eq." + encodeURIComponent(id), { method: "DELETE" })
      .then(function () {
        recado("Compartilhamento revogado. Seu número sumiu para " +
          nomePessoa(id) + ".");
        return carregarRemoto();
      }).then(function () {
        atualizarTelaAposSync();
        if (pessoaAbertaId === id &&
            el("folha").classList.contains("aberta")) abrirPessoa(id);
      })
      .catch(function (e) { recado(SY.mensagemErroSync(e)); });
  }
  function salvarMeuWhatsApp() {
    var campo = el("wa-numero");
    var numero = campo ? campo.value.trim() : "";
    var erro = SY.validarTelefone(numero);
    if (erro) { erroNaFolha("erro-wa", erro); recado(erro); return; }
    var digitos = SY.digitosWhatsApp(numero);
    api("private_contacts?on_conflict=user_id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: {
        user_id: meuId(), whatsapp: digitos,
        updated_at: new Date().toISOString()
      }
    }).then(function () {
      REMOTE.waMine = digitos;
      desenhar();
      recado("WhatsApp cadastrado de forma privada. Ele só aparece " +
        "para amigos com consentimento dos dois lados.");
    }).catch(function (e) { recado(SY.mensagemErroSync(e)); });
  }
  function removerMeuWhatsApp() {
    api("private_contacts?user_id=eq." + encodeURIComponent(meuId()),
      { method: "DELETE" })
      .then(function () {
        REMOTE.waMine = "";
        desenhar();
        recado("Seu WhatsApp foi removido do servidor.");
      })
      .catch(function (e) { recado(SY.mensagemErroSync(e)); });
  }

  function sessaoRemotaPorId(id) {
    for (var i = 0; i < REMOTE.sessoes.length; i++) {
      if (REMOTE.sessoes[i].id === id) return REMOTE.sessoes[i];
    }
    return null;
  }
  function chatRemotoHTML(sessaoId) {
    var mensagens = REMOTE.mensagensPorSessao[sessaoId] || [];
    if (!mensagens.length) {
      return '<div class="vazio"><strong>Chat vazio por enquanto</strong>' +
        "Mande a primeira mensagem para combinar os detalhes.</div>";
    }
    return '<div class="chat">' + mensagens.map(function (mensagem) {
      var minha = mensagem.de === meuId();
      return '<div class="balao' + (minha ? " minha" : "") + '">' +
        '<span class="quem">' + (minha ? "Você" : esc(nomePessoa(mensagem.de))) +
        "</span>" + esc(mensagem.texto) + "</div>";
    }).join("") + "</div>";
  }

  /* Entrada visível de Amigos (0.0.4): destaque no Perfil e
     no topo de Sessões, para ninguém precisar caçar onde
     adiciona amigo. A área completa (buscar, seguir, quem
     segue você, mútuos) fica em renderSocialReal. */
  function amigosEntradaHTML() {
    if (!online()) {
      return '<div class="aviso"><strong>Amigos</strong>' +
        '<p class="sub">Entre com Google para adicionar amigos de ' +
        "verdade, buscando pelo nome ou pelo e-mail: vocês viram " +
        "amigos quando um segue o outro de volta. Aí dá para ver " +
        "listas e notas, indicar títulos e combinar sessões.</p>" +
        '<div class="linha-botoes"><button type="button" class="botao largo" ' +
        'data-acao="conta-google">Entrar com Google e adicionar amigos</button>' +
        "</div></div>";
    }
    var mutuos = amigosMutuosIds().length;
    var seguindo = REMOTE.follows.filter(function (f) {
      return f.follower_id === meuId();
    }).length;
    var seguidores = REMOTE.follows.filter(function (f) {
      return f.following_id === meuId();
    }).length;
    return '<div class="aviso banner-sync"><strong>Amigos</strong>' +
      '<p class="sub">' + mutuos +
      (mutuos === 1 ? " amigo mútuo" : " amigos mútuos") + " · você segue " +
      seguindo + " · " + seguidores +
      (seguidores === 1 ? " segue você" : " seguem você") +
      ". Vocês viram amigos quando um segue o outro de volta.</p>" +
      '<div class="linha-botoes"><button type="button" class="botao largo" ' +
      'data-acao="ir-amigos">Adicionar e ver amigos</button></div></div>';
  }

  /* ----- Amizades no Perfil (0.0.7) -----
     Solicitações de amizade (me seguem e eu ainda não sigo de
     volta), quem me segue e quem eu sigo, a partir dos follows
     já sincronizados e filtrados pelo servidor. Perfil
     invisível conhecido e pessoa bloqueada nunca aparecem. */
  function dadosAmizades() {
    var invisiveis = Object.keys(REMOTE.profiles).filter(function (id) {
      var perfil = REMOTE.profiles[id];
      return perfil && perfil.invisible;
    });
    return SY.amizades(REMOTE.follows, meuId(), REMOTE.blocked,
      invisiveis);
  }
  function rotuloRelacao(relacao) {
    if (relacao === "mutuo") return "amigo mútuo";
    if (relacao === "voce-segue") return "você segue";
    return "segue você";
  }
  function cartaoAmizadeHTML(item, solicitacao) {
    var amigo = amigoMapeado(item.id);
    var nome = amigo ? amigo.nome : nomePessoa(item.id);
    var sigo = item.relacao !== "segue-voce";
    return '<article class="amigo">' +
      avatarHTML(nome, amigo ? amigo.avatar : "", item.id) +
      '<div class="info"><p class="nome">' + esc(nome) + "</p>" +
      '<p class="meta">' + esc(amigo ? amigo.presenca : "offline") +
      " · " + rotuloRelacao(item.relacao) + "</p>" +
      '<div class="acoes-amigo">' +
      '<button type="button" class="botao' + (sigo ? " secundario" : "") +
      '" data-acao="seguir" data-id="' + esc(item.id) + '">' +
      (sigo ? "Deixar de seguir"
        : solicitacao ? "Seguir de volta" : "Seguir") + "</button>" +
      '<button type="button" class="botao secundario" ' +
      'data-acao="ver-pessoa" data-id="' + esc(item.id) +
      '">Ver perfil</button></div></div></article>';
  }
  function amizadesPerfilHTML() {
    var html = '<h2 class="secao">Amizades</h2>';
    if (!online()) {
      return html +
        '<div class="aviso"><strong>Solicitações de amizade e quem ' +
        "segue você</strong>" +
        '<p class="sub">Entre com Google para ver quem segue você, ' +
        "aceitar solicitações seguindo de volta e acompanhar quem " +
        "você segue. Vocês viram amigos quando um segue o outro " +
        "de volta.</p>" +
        '<div class="linha-botoes"><button type="button" ' +
        'class="botao largo" data-acao="conta-google">' +
        "Entrar com Google e adicionar amigos</button></div></div>";
    }
    var dados = dadosAmizades();
    var abas = [
      ["solicitacoes", "Solicitações", dados.solicitacoes.length],
      ["seguidores", "Quem me segue", dados.seguidores.length],
      ["seguindo", "Quem eu sigo", dados.seguindo.length]
    ];
    html += '<p class="sub">Quem segue você aparece aqui. Seguir de ' +
      "volta faz vocês virarem amigos mútuos.</p>" +
      '<div class="chips" role="tablist" aria-label="Amizades">' +
      abas.map(function (par) {
        var badge = par[0] === "solicitacoes" && par[2]
          ? ' <span class="badge-amizades" aria-label="' + par[2] +
            (par[2] === 1 ? " solicitação nova" : " solicitações novas") +
            '">' + par[2] + "</span>"
          : "";
        return '<button type="button" class="chip' +
          (amizadesPerfil === par[0] ? " marcado" : "") +
          '" data-acao="amizades-perfil" data-valor="' + par[0] +
          '" role="tab" aria-selected="' +
          (amizadesPerfil === par[0]) + '">' + par[1] +
          (par[0] === "solicitacoes" ? badge : " (" + par[2] + ")") +
          "</button>";
      }).join("") + "</div>";
    if (REMOTE.loading && !REMOTE.loaded) {
      html += '<div class="vazio"><strong>Buscando suas amizades…</strong>' +
        "Um instante, falando com o servidor.</div>";
    } else if (REMOTE.error && !REMOTE.loaded) {
      html += '<div class="vazio"><strong>Não deu para carregar ' +
        "suas amizades</strong>" + esc(REMOTE.error) +
        '<div class="linha-botoes"><button type="button" ' +
        'class="botao secundario" data-acao="sincronizar-agora">' +
        "Tentar de novo</button></div></div>";
    } else if (amizadesPerfil === "solicitacoes") {
      html += dados.solicitacoes.length
        ? dados.solicitacoes.map(function (item) {
            return cartaoAmizadeHTML(item, true);
          }).join("")
        : '<div class="vazio"><strong>Nenhuma solicitação de ' +
          "amizade</strong>Quando alguém seguir você e você ainda " +
          "não seguir de volta, aparece aqui para você decidir.</div>";
    } else if (amizadesPerfil === "seguidores") {
      html += dados.seguidores.length
        ? dados.seguidores.map(function (item) {
            return cartaoAmizadeHTML(item, false);
          }).join("")
        : '<div class="vazio"><strong>Ninguém segue você ainda</strong>' +
          "Adicione amigos buscando pelo nome ou pelo e-mail; " +
          "quando seguirem você, aparecem aqui.</div>";
    } else {
      html += dados.seguindo.length
        ? dados.seguindo.map(function (item) {
            return cartaoAmizadeHTML(item, false);
          }).join("")
        : '<div class="vazio"><strong>Você ainda não segue ninguém</strong>' +
          "Busque uma pessoa pelo nome ou pelo e-mail e siga; " +
          "vocês viram amigos quando ela seguir de volta.</div>";
    }
    html += '<div class="linha-botoes"><button type="button" ' +
      'class="botao largo" data-acao="ir-amigos">' +
      "Adicionar e ver amigos</button></div>";
    return html;
  }

  /* ----- seções reais da aba Sessões ----- */
  function renderSocialReal() {
    if (!online()) return "";
    var mutuos = amigosMutuosIds();
    var seguindo = REMOTE.follows
      .filter(function (f) { return f.follower_id === meuId(); })
      .map(function (f) { return f.following_id; });
    var seguidores = REMOTE.follows
      .filter(function (f) { return f.following_id === meuId(); })
      .map(function (f) { return f.follower_id; });
    var html = '<h2 class="secao">Amigos</h2>' +
      '<p class="sub">Adicione amigos buscando pelo nome ou pelo ' +
      "e-mail e seguindo. Vocês viram amigos quando um segue o " +
      "outro de volta: aí dá para ver as listas e " +
      "notas um do outro, indicar títulos, combinar sessões e trocar " +
      "WhatsApp com consentimento dos dois.</p>" +
      '<h3 class="secao">Buscar pelo nome</h3>' +
      '<div class="busca-amigos">' +
      '<input type="search" id="busca-amigo-texto" ' +
      'placeholder="Buscar pessoa pelo nome" aria-label="Buscar pessoa pelo nome" ' +
      'value="' + esc(REMOTE.buscaNomeTexto) + '" autocomplete="off">' +
      '<button type="button" class="botao" data-acao="buscar-amigos">' +
      (REMOTE.buscandoNome ? "Buscando…" : "Buscar") + "</button></div>";
    if (REMOTE.buscaNomeErro) {
      html += '<div class="vazio"><strong>Não deu para buscar</strong>' +
        esc(REMOTE.buscaNomeErro) + "</div>";
    } else if (REMOTE.buscaNomeFeita && !REMOTE.buscandoNome) {
      html += REMOTE.buscaNome.length
        ? REMOTE.buscaNome.map(cartaoPessoaBuscaHTML).join("")
        : '<div class="vazio"><strong>Ninguém encontrado com esse nome</strong>' +
          "Confira a escrita, tente buscar pelo e-mail aqui embaixo " +
          "ou peça para a pessoa entrar no app e desligar o perfil " +
          "invisível.</div>";
    }
    html += '<h3 class="secao">Buscar pelo e-mail</h3>' +
      '<p class="sub">Não achou pelo nome? Escreva o e-mail completo ' +
      "que a pessoa usa para entrar no app. A busca é só pelo " +
      "endereço inteiro e o e-mail de ninguém aparece no app.</p>" +
      '<div class="busca-amigos">' +
      '<input type="email" id="busca-amigo-email" ' +
      'placeholder="E-mail completo da pessoa" ' +
      'aria-label="Buscar pessoa pelo e-mail completo" ' +
      'value="' + esc(REMOTE.buscaEmailTexto) + '" ' +
      'autocomplete="off" autocapitalize="none" spellcheck="false">' +
      '<button type="button" class="botao" ' +
      'data-acao="buscar-amigo-email">' +
      (REMOTE.buscandoEmail ? "Buscando…" : "Buscar") + "</button></div>";
    if (REMOTE.buscaEmailErro) {
      html += '<div class="vazio"><strong>Não deu para buscar</strong>' +
        esc(REMOTE.buscaEmailErro) + "</div>";
    } else if (REMOTE.buscaEmailFeita && !REMOTE.buscandoEmail) {
      html += REMOTE.buscaEmailPessoa
        ? cartaoPessoaBuscaHTML(REMOTE.buscaEmailPessoa)
        : '<div class="vazio"><strong>Ninguém encontrado com esse ' +
          "e-mail</strong>Confira se o endereço está completo e é o " +
          "mesmo que a pessoa usa para entrar no app. Se ela ainda " +
          "não entrou ou está com o perfil invisível, ela não " +
          "aparece na busca.</div>";
    }
    html += '<h3 class="secao">Seus amigos mútuos (' + mutuos.length + ")</h3>";
    html += mutuos.length
      ? mutuos.map(cartaoAmigoRealHTML).join("")
      : '<div class="vazio"><strong>Nenhum amigo mútuo ainda</strong>' +
        "Busque uma pessoa acima e siga; quando ela seguir de volta, " +
        "aparece aqui.</div>";
    var soSeguindo = seguindo.filter(function (id) {
      return mutuos.indexOf(id) < 0;
    });
    var soSeguidores = seguidores.filter(function (id) {
      return mutuos.indexOf(id) < 0;
    });
    if (soSeguindo.length) {
      html += '<h3 class="secao">Você segue (' + soSeguindo.length + ")</h3>" +
        soSeguindo.map(cartaoAmigoRealHTML).join("");
    }
    if (soSeguidores.length) {
      html += '<h3 class="secao">Seguem você (' + soSeguidores.length + ")</h3>" +
        soSeguidores.map(cartaoAmigoRealHTML).join("");
    }

    var recebidas = REMOTE.indicacoes.filter(function (i) {
      return i.paraId === meuId();
    });
    var enviadas = REMOTE.indicacoes.filter(function (i) {
      return i.deId === meuId();
    });
    var naoLidas = recebidas.filter(function (i) { return !i.lida; }).length;
    html += '<h2 class="secao">Indicações de amigos' +
      (naoLidas ? " (" + naoLidas + " nova" + (naoLidas > 1 ? "s" : "") + ")" : "") +
      "</h2>";
    if (!recebidas.length && !enviadas.length) {
      html += '<div class="vazio"><strong>Nenhuma indicação ainda</strong>' +
        "Abra um título e toque em “Indicar para um amigo”.</div>";
    }
    html += recebidas.map(function (ind) {
      var titulo = tituloPorId(ind.tituloId);
      return '<article class="amigo"><div class="info">' +
        '<p class="nome">' + esc(nomePessoa(ind.deId)) + " indicou " +
        esc(titulo ? nomePrincipal(titulo) : "um título") +
        (ind.lida ? "" : ' <span class="selo ativo">nova</span>') + "</p>" +
        (ind.recado ? '<p class="porque">“' + esc(ind.recado) + "”</p>" : "") +
        '<div class="acoes-amigo">' +
        '<button type="button" class="botao secundario" ' +
        'data-acao="abrir-detalhe" data-id="' + esc(ind.tituloId) +
        '">Ver título</button></div></div></article>';
    }).join("");
    html += enviadas.map(function (ind) {
      var titulo = tituloPorId(ind.tituloId);
      return '<article class="amigo"><div class="info">' +
        '<p class="nome">Você indicou ' +
        esc(titulo ? nomePrincipal(titulo) : "um título") + " para " +
        esc(nomePessoa(ind.paraId)) + "</p>" +
        (ind.recado ? '<p class="porque">“' + esc(ind.recado) + "”</p>" : "") +
        "</div></article>";
    }).join("");
    if (naoLidas) {
      html += '<div class="linha-botoes"><button type="button" ' +
        'class="botao secundario" data-acao="marcar-indicacoes-lidas">' +
        "Marcar indicações como lidas</button></div>";
    }

    html += '<h2 class="secao">Sessões combinadas</h2>' +
      '<p class="sub">Cada um na sua casa, todo mundo dando play na ' +
      "mesma hora. Convites, presença e chat sincronizados.</p>" +
      '<div class="linha-botoes"><button type="button" class="botao largo" ' +
      'data-acao="abrir-criar-sessao">Criar uma sessão</button></div>';
    var hoje = dataISO(0);
    var ordenadas = REMOTE.sessoes.slice().sort(function (a, b) {
      return String(a.comecaEm) < String(b.comecaEm) ? -1 : 1;
    });
    if (!ordenadas.length) {
      html += '<div class="vazio"><strong>Nenhuma sessão marcada</strong>' +
        "Crie a primeira e convide seus amigos mútuos.</div>";
    }
    html += ordenadas.map(function (sessao) {
      var titulo = tituloPorId(sessao.tituloId);
      var passou = sessao.data < hoje;
      var convidado = sessao.meuStatus === "invited";
      var nomes = sessao.membros.map(function (m) {
        return nomePessoa(m.id) +
          (m.status === "confirmed" ? " ✓" :
           m.status === "declined" ? " (não vai)" : " (convidado)");
      });
      return '<article class="sessao">' +
        '<p class="quando">' + formatarData(sessao.data) + " às " +
        esc(sessao.hora) + (passou ? " · já passou" : "") +
        (convidado ? " · você foi convidado(a)" : "") + "</p>" +
        '<p style="font-size:19px;font-weight:800;margin-top:3px">' +
        esc(titulo ? nomePrincipal(titulo) : "Título") + "</p>" +
        (sessao.nota ? '<p class="porque">“' + esc(sessao.nota) + "”</p>" : "") +
        '<p class="meta">Com ' + nomes.map(esc).join(", ") + "</p>" +
        '<p style="margin-top:8px">' +
        (sessao.confirmado
          ? '<span class="selo ativo">Presença confirmada ✓</span>'
          : '<span class="selo">Presença não confirmada</span>') + "</p>" +
        '<div class="acoes-cartao">' +
        '<button type="button" class="botao' +
        (sessao.confirmado ? " secundario" : "") +
        '" data-acao="confirmar-presenca" data-id="' + esc(sessao.id) + '">' +
        (sessao.confirmado ? "Cancelar presença" : "Confirmar presença") +
        "</button>" +
        '<button type="button" class="botao secundario" data-acao="abrir-chat" ' +
        'data-id="' + esc(sessao.id) + '">Chat da sessão</button>' +
        "</div></article>";
    }).join("");
    return html;
  }

  /* ----- conta e WhatsApp na aba Perfil ----- */
  function botoesLoginHTML() {
    var pequeno = !servidorConfigurado()
      ? "Servidor ainda não conectado nesta versão"
      : (!A.providerEnabled(cfg(), "google")
        ? "Ainda não liberado no servidor"
        : "Entrar e sincronizar suas listas");
    return '<button type="button" class="conta-botao" data-acao="conta-google">' +
      '<span class="letra" aria-hidden="true">G</span><span>Continuar com Google' +
      "<small>" + pequeno + "</small></span></button>";
  }

  function contaPerfilHTML() {
    var html = '<h2 class="secao">Sua conta</h2>' + bannerSyncHTML();
    if (AUTH && AUTH.user) {
      var usuario = AUTH.user;
      html += '<div class="conta-topo">' +
        avatarHTML(usuario.name || "Você", usuario.avatar, usuario.id) +
        '<div><p class="nome">' + esc(usuario.name || "Sua conta") + "</p>" +
        (usuario.email
          ? '<p class="sub">' + esc(usuario.email) + "</p>" : "") +
        '<p class="sub">Conta conectada' +
        (AUTH.provider === "google" || usuario.provider === "google"
          ? " com Google" : "") + "</p>" +
        "</div></div>" +
        '<div class="linha-botoes"><button type="button" ' +
        'class="botao perigo" data-acao="sair-conta">Sair da conta</button></div>';
      return html;
    }
    if (AUTH && AUTH.access_token) {
      html += '<p class="sub">Sessão salva neste aparelho, carregando ' +
        "sua conta…</p>" +
        '<div class="linha-botoes"><button type="button" ' +
        'class="botao perigo" data-acao="sair-conta">Sair da conta</button></div>';
      return html;
    }
    html += botoesLoginHTML() +
      '<p class="sub">Entre com Google para sincronizar entre telefones. ' +
      "Seu gosto e suas listas deste aparelho são mesclados com a " +
      "conta, sem perder nada. O app nunca pede sua senha: o login " +
      "acontece na página oficial do Google.</p>";
    return html;
  }

  function whatsappPerfilHTML() {
    if (!online()) {
      return '<div class="aviso"><strong>WhatsApp, do jeito certo:</strong> ' +
        "o WhatsApp só aparece entre amigos mútuos e só se os dois " +
        "aceitarem compartilhar um com o outro. Qualquer um pode " +
        "revogar quando quiser, e o número some na hora. Como " +
        "visitante, o app não pede nem guarda telefone nenhum.</div>";
    }
    return '<h3 class="secao">Meu WhatsApp (privado)</h3>' +
      '<p class="sub">Seu número fica guardado de forma privada e só ' +
      "aparece para um amigo mútuo quando os dois aceitarem " +
      "compartilhar um com o outro. Revogar esconde na hora.</p>" +
      '<label class="campo" for="wa-numero">Seu WhatsApp com DDD</label>' +
      '<input type="text" id="wa-numero" inputmode="tel" ' +
      'placeholder="DDD + número, só dígitos" value="' + esc(REMOTE.waMine) +
      '" autocomplete="off">' +
      '<div id="erro-wa"></div>' +
      '<div class="linha-botoes">' +
      '<button type="button" class="botao" data-acao="wa-salvar-numero">' +
      "Salvar meu WhatsApp</button>" +
      (REMOTE.waMine
        ? '<button type="button" class="botao perigo" ' +
          'data-acao="wa-remover-numero">Remover número</button>'
        : "") +
      "</div>";
  }


  /* ---------------- utilidades de tela ---------------- */
  function el(id) { return document.getElementById(id); }
  function esc(texto) {
    return String(texto == null ? "" : texto)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  var recadoTimer = null;
  function recado(mensagem) {
    var caixa = el("recado");
    caixa.textContent = mensagem;
    caixa.classList.add("mostra");
    clearTimeout(recadoTimer);
    recadoTimer = setTimeout(function () {
      caixa.classList.remove("mostra");
    }, 3200);
  }
  function avisarVoltar(tratado) {
    if (window.AndroidBridge && window.AndroidBridge.setBackHandled) {
      window.AndroidBridge.setBackHandled(!!tratado);
    }
  }
  function abrirFolha(html, manterRolagem) {
    var rolagem = manterRolagem ? el("folha").scrollTop : 0;
    el("folha").innerHTML =
      '<div class="pegador" aria-hidden="true"></div>' +
      '<button type="button" class="fechar" data-acao="fechar-folha" ' +
      'aria-label="Fechar">✕</button>' + html;
    el("fundo-folha").classList.add("aberto");
    el("folha").classList.add("aberta");
    el("folha").scrollTop = rolagem;
    avisarVoltar(true);
  }
  function fecharFolha() {
    el("fundo-folha").classList.remove("aberto");
    el("folha").classList.remove("aberta");
    pararPollComentarios();
    detalheId = null;
    detalheAba = "sinopse";
    comentarios.editandoId = "";
    chatSessaoId = null;
    chatRemota = false;
    pessoaAbertaId = null;
    avisarVoltar(false);
  }
  window.bfHandleBack = function () {
    if (el("folha").classList.contains("aberta")) { fecharFolha(); return; }
    if (el("comeco").classList.contains("aberta") && editandoPerfil) {
      cancelarEdicaoPerfil();
    }
  };

  function capaHTML(titulo, tamanho) {
    var fundo = "linear-gradient(160deg, hsl(" + (titulo.tom || 220) +
      ",72%,42%) 0%, hsl(" + (((titulo.tom || 220) + 45) % 360) +
      ",78%,18%) 100%)";
    var foto = tamanho === "pequena"
      ? (titulo.capa || "")
      : (titulo.fundo || titulo.capa || "");
    return '<span class="capa ' + tamanho + '" style="background:' + fundo +
      '" aria-hidden="true">' +
      (foto
        ? '<img class="foto" src="' + esc(foto) + '" alt="" loading="lazy" ' +
          'onerror="this.remove()"><span class="veu"></span>'
        : '<span class="fita esq"></span><span class="fita dir"></span>') +
      '<span class="tipo">' + (titulo.tipo === "serie" ? "Série" : "Filme") +
      (titulo.ano ? " · " + titulo.ano : "") + "</span>" +
      '<span class="nome">' + esc(nomePrincipal(titulo)) + "</span></span>";
  }

  /* Nome principal é o CONHECIDO NO BRASIL (0.0.6,
     confirmado por Daniel): "The Rookie" (não "O Novato"),
     mas "Round 6" e "Divertida Mente" continuam assim.
     A função manda tituloConhecido pronto; título guardado
     antigo, sem o campo, cai na regra de logica.js.
     Cartões, capas e listas mostram só o conhecido; o
     outro nome aparece pequeno no detalhe, abaixo dele,
     só quando é diferente. */
  function nomePrincipal(titulo) {
    if (!titulo) return "Título";
    /* 0.0.100: regra local primeiro — servidor/cache antigo
       pode mandar "Home Alone"; aqui o filme é conhecido
       como "Esqueceram de Mim". */
    if (L && L.tituloConhecidoDe && titulo.titulo) {
      var local = L.tituloConhecidoDe(titulo.titulo,
        titulo.tituloOriginal, titulo.idiomaOriginal, titulo.tipo,
        titulo.tituloConhecido);
      if (local) return local;
    }
    var conhecido = titulo.tituloConhecido
      ? String(titulo.tituloConhecido).trim() : "";
    if (conhecido) return conhecido;
    return String(titulo.titulo || titulo.tituloOriginal || "Título");
  }
  function nomeAlternativoHTML(titulo) {
    if (!titulo) return "";
    var principal = nomePrincipal(titulo).toLowerCase();
    var outro = [titulo.titulo, titulo.tituloOriginal]
      .map(function (n) { return n ? String(n).trim() : ""; })
      .filter(function (n) {
        return n && n.toLowerCase() !== principal;
      })[0] || "";
    if (!outro) return "";
    return '<p class="original">' + esc(outro) + "</p>";
  }

  function ondeHTML(titulo) {
    var plataformas = (titulo.plataformas || []).map(function (p) {
      return "<b>" + esc(p) + "</b>";
    }).join(" · ");
    if (titulo.disponivelEm === "cinema") {
      return '<p class="onde">Onde assistir: <b>no cinema</b>' +
        (plataformas ? " · também em " + plataformas : "") + "</p>";
    }
    if (plataformas) {
      return '<p class="onde">Onde assistir: ' + plataformas + "</p>";
    }
    if (titulo.plataformasExtras && titulo.plataformasExtras.length) {
      return '<p class="onde">Para alugar ou comprar: ' +
        titulo.plataformasExtras.map(function (p) {
          return "<b>" + esc(p) + "</b>";
        }).join(" · ") + "</p>";
    }
    return '<p class="onde">Onde assistir: ainda não confirmado ' +
      "no Brasil</p>";
  }
  function metaHTML(titulo) {
    var nota = titulo.nota
      ? '<span class="nota">★ ' +
        titulo.nota.toFixed(1).replace(".", ",") + "</span> no TMDB"
      : "Sem nota ainda";
    var estreia = titulo.estreia && titulo.estreia >= dataISO(0) && T
      ? T.rotuloEstreia(titulo.estreia, dataISO(0)) : "";
    var classificacao = L.rotuloClassificacao(titulo.classificacao);
    return '<p class="meta">' + nota +
      (titulo.ano ? " · " + titulo.ano : "") +
      (classificacao ? " · Classificação: " + classificacao : "") +
      " · " + esc(L.rotuloDuracao(titulo)) +
      (estreia ? "<br><strong>" + esc(estreia) + "</strong>" : "") +
      ((titulo.generos || []).length
        ? "<br>" + esc(titulo.generos.join(", ")) : "") + "</p>";
  }
  function selosHTML(titulo) {
    var selos = "";
    if (S.listas.quero.indexOf(titulo.id) >= 0) {
      selos += '<span class="selo ativo">Quero assistir</span>';
    }
    if (S.listas.favoritos.indexOf(titulo.id) >= 0) {
      selos += '<span class="selo ativo">Favorito</span>';
    }
    var progresso = (S.listas.progresso || {})[titulo.id];
    if (progresso && L.rotuloProgresso(progresso)) {
      selos += '<span class="selo ativo">Continuar: ' +
        esc(L.rotuloProgresso(progresso)) + "</span>";
    }
    var assistido = S.listas.assistidos[titulo.id];
    if (assistido) {
      selos += '<span class="selo ativo">Já assisti · ' +
        assistido.estrelas + "★</span>";
    }
    return selos ? '<p style="margin-top:7px">' + selos + "</p>" : "";
  }

  function cartaoHTML(titulo, motivos) {
    var quer = S.listas.quero.indexOf(titulo.id) >= 0;
    return '<article class="cartao">' +
      '<button type="button" class="capa-botao" data-acao="abrir-detalhe" ' +
      'data-id="' + titulo.id + '" aria-label="Ver detalhes de ' +
      esc(nomePrincipal(titulo)) + '">' + capaHTML(titulo, "pequena") + "</button>" +
      '<div class="info">' +
      '<button type="button" class="titulo-botao" data-acao="abrir-detalhe" ' +
      'data-id="' + titulo.id + '">' + esc(nomePrincipal(titulo)) + "</button>" +
      metaHTML(titulo) + ondeHTML(titulo) + selosHTML(titulo) +
      (motivos && motivos.length
        ? '<p class="porque">Por que indicamos: ' + esc(motivos.join("; ")) + ".</p>"
        : "") +
      '<div class="acoes-cartao">' +
      '<button type="button" class="botao' + (quer ? " secundario" : "") +
      '" data-acao="quero" data-id="' + titulo.id + '">' +
      (quer ? "Na minha lista ✓" : "Quero assistir") + "</button>" +
      '<button type="button" class="botao secundario" data-acao="abrir-detalhe" ' +
      'data-id="' + titulo.id + '">Detalhes</button>' +
      "</div></div></article>";
  }

  /* ---------------- entrada e começo (gosto) ---------------- */
  function renderEntrada() {
    el("entrada").innerHTML =
      '<div class="miolo">' +
      '<div class="logo"><img class="logo-icone" src="icone.png" alt="" ' +
      'width="64" height="64"><span>Bora de ' +
      '<span class="play">Filme</span></span></div>' +
      '<p class="chamada">Indicações pelo seu gosto, listas para não ' +
      "esquecer e sessão combinada com os amigos — cada um na sua casa.</p>" +
      botoesLoginHTML() +
      '<button type="button" class="botao largo" data-acao="entrar-visitante" ' +
      'style="margin-top:14px">Explorar como visitante</button>' +
      '<div class="aviso"><strong>Versão 0.0.130, honesta:</strong> login ' +
      "só com Google, ou explore como visitante. O catálogo real " +
      "(capas, notas e onde assistir no Brasil, com o nome " +
      "pelo qual cada título é conhecido aqui) " +
      "vem da fonte de dados TMDB pelo nosso servidor; sem " +
      "internet, o app avisa e não inventa título nenhum." +
      (servidorConfigurado() ? "" :
        " <strong>Nesta versão, o servidor ainda não está conectado</strong>, " +
        "então o login aguarda a configuração; nada é fingido.") +
      "</div></div>";
    el("entrada").classList.toggle("aberta", !S.entrou);
  }

  function chipsHTML(grupo, opcoes, escolhidos, unico) {
    return '<div class="chips" role="group">' + opcoes.map(function (opcao) {
      var valor = typeof opcao === "string" ? opcao : opcao.id;
      var rotulo = typeof opcao === "string" ? opcao : opcao.rotulo;
      var marcado = unico ? escolhidos === valor
        : escolhidos.indexOf(valor) >= 0;
      return '<button type="button" class="chip' + (marcado ? " marcado" : "") +
        '" data-acao="chip" data-grupo="' + grupo + '" data-valor="' +
        esc(valor) + '" aria-pressed="' + marcado + '">' + esc(rotulo) +
        "</button>";
    }).join("") + "</div>";
  }

  function renderComeco() {
    var p = rascunhoPerfil;
    el("comeco").innerHTML =
      '<div class="miolo">' +
      '<h1 style="font-size:28px;margin-top:18px">' +
      (editandoPerfil ? "Seu perfil de gosto" : "Seu gosto em um minuto") +
      "</h1>" +
      '<p class="sub">É isso que faz as indicações acertarem. ' +
      "Pode mudar quando quiser, na aba Perfil.</p>" +
      '<h2 class="secao">Gêneros favoritos</h2>' +
      chipsHTML("generos", L.GENEROS, p.generos, false) +
      '<h2 class="secao">Plataformas que você assina</h2>' +
      '<p class="sub">As indicações reais priorizam essas. YouTube ' +
      "entra como aluguel/compra, não como assinatura.</p>" +
      chipsHTML("plataformas", L.PLATAFORMAS, p.plataformas, false) +
      '<h2 class="secao">Com quem você costuma assistir?</h2>' +
      '<p class="sub">Pode marcar mais de uma opção.</p>' +
      chipsHTML("companhia", L.COMPANHIAS, p.companhia, false) +
      '<h2 class="secao">Alguma restrição?</h2>' +
      chipsHTML("restricoes", L.RESTRICOES, p.restricoes, false) +
      '<h2 class="secao">Qual é a sua idade?</h2>' +
      '<p class="sub">As indicações respeitam a classificação ' +
      "indicativa da faixa escolhida. Pode mudar depois, no Perfil.</p>" +
      chipsHTML("faixaEtaria", L.FAIXAS_ETARIAS,
        L.normalizarFaixaEtaria(p.faixaEtaria), true) +
      '<div class="linha-botoes">' +
      (editandoPerfil
        ? '<button type="button" class="botao secundario" data-acao="comeco-cancelar">Cancelar</button>'
        : '<button type="button" class="botao secundario" data-acao="comeco-pular">Pular por agora</button>') +
      '<button type="button" class="botao" data-acao="comeco-salvar">' +
      (editandoPerfil ? "Salvar meu gosto" : "Salvar e começar") +
      "</button></div></div>";
    el("comeco").classList.add("aberta");
    avisarVoltar(editandoPerfil);
  }

  function abrirComeco(editar) {
    editandoPerfil = !!editar;
    rascunhoPerfil = JSON.parse(JSON.stringify(S.perfil));
    rascunhoPerfil.companhia =
      L.normalizarCompanhias(rascunhoPerfil.companhia);
    rascunhoPerfil.faixaEtaria =
      L.normalizarFaixaEtaria(rascunhoPerfil.faixaEtaria);
    renderComeco();
    el("comeco").scrollTop = 0;
  }
  function fecharComeco() {
    el("comeco").classList.remove("aberta");
    rascunhoPerfil = null;
    editandoPerfil = false;
    avisarVoltar(false);
  }
  function cancelarEdicaoPerfil() {
    fecharComeco();
    recado("Nada foi mudado.");
  }

  /* ---------------- aba Indicações ---------------- */
  function bannerCatalogoHTML() {
    if (catalogoRemoto.estado === "ok") {
      return '<div class="aviso banner-sync"><strong>Catálogo real, ' +
        "atualizado pelo servidor.</strong> Indicações dos streamings " +
        "que você assina, com nota e onde assistir no Brasil." +
        (catalogoRemoto.aviso
          ? " " + esc(catalogoRemoto.aviso) : "") + "</div>";
    }
    if (catalogoRemoto.estado === "carregando" ||
        catalogoRemoto.estado === "inicial") {
      return '<div class="aviso"><strong>Buscando o catálogo real…</strong> ' +
        "Consultando a fonte de dados pelo servidor.</div>";
    }
    return '<div class="aviso"><strong>Catálogo fora do ar agora.</strong> ' +
      "Não consegui falar com o servidor do catálogo" +
      (catalogoRemoto.erro && catalogoRemoto.erro !== "sem-servidor"
        ? " (" + esc(catalogoRemoto.erro) + ")" : "") +
      ". Nada aqui é inventado: sem a fonte, sem indicações. " +
      "Suas listas seguem normais." +
      '<div class="linha-botoes"><button type="button" class="botao" ' +
      'data-acao="catalogo-tentar">Tentar de novo</button>' +
      "</div></div>";
  }

  function saiuHTML() {
    var pendentes = (S.saiuPendentes || []).filter(function (item) {
      return tituloPorId(item.id);
    });
    if (!pendentes.length) return "";
    return '<div class="aviso banner-sync"><strong>Saiu!</strong> ' +
      "Título(s) do seu “quero assistir” entraram nos seus streamings:" +
      pendentes.map(function (item) {
        var titulo = tituloPorId(item.id);
        return '<p style="margin-top:8px"><button type="button" ' +
          'class="titulo-botao" data-acao="abrir-detalhe" data-id="' +
          esc(item.id) + '">' + esc(nomePrincipal(titulo)) +
          "</button> — agora em <b>" +
          esc(item.plataformas.join(" · ")) + "</b></p>";
      }).join("") +
      '<div class="linha-botoes"><button type="button" ' +
      'class="botao secundario" data-acao="saiu-fechar">Entendi</button>' +
      "</div></div>";
  }
  function continuarAssistindoHTML() {
    var ids = Object.keys(S.listas.progresso || {}).filter(function (id) {
      return tituloPorId(id) &&
        L.rotuloProgresso(S.listas.progresso[id]);
    });
    if (!ids.length) return "";
    return '<h2 class="secao">Continuar assistindo</h2>' +
      ids.map(function (id) {
        var titulo = tituloPorId(id);
        return '<article class="cartao">' +
          '<button type="button" class="capa-botao" data-acao="abrir-detalhe" ' +
          'data-id="' + esc(id) + '" aria-label="Ver detalhes de ' +
          esc(nomePrincipal(titulo)) + '">' +
          capaHTML(titulo, "pequena") + "</button>" +
          '<div class="info"><button type="button" class="titulo-botao" ' +
          'data-acao="abrir-detalhe" data-id="' + esc(id) + '">' +
          esc(nomePrincipal(titulo)) + "</button>" +
          '<p class="meta">Você parou em: <b>' +
          esc(L.rotuloProgresso(S.listas.progresso[id])) + "</b></p>" +
          ondeHTML(titulo) +
          '<div class="acoes-cartao"><button type="button" class="botao" ' +
          'data-acao="progresso-proximo" data-id="' + esc(id) +
          '">Assisti o próximo episódio</button></div>' +
          "</div></article>";
      }).join("");
  }

  function renderIndicacoes() {
    garantirRecomendados(false);
    var pool = poolIndicacoes();
    var recomendados = L.recomendar(pool, S.perfil, S.listas, S.humor, 25,
      todosTitulos(), { tempo: S.tempo });
    var html = "<h1 class=\"secao\">Para você hoje</h1>" +
      saiuHTML() + novidadesHTML() + bannerCatalogoHTML() +
      continuarAssistindoHTML() +
      '<div class="aviso"><strong>Não conseguem decidir?</strong> ' +
      "A roleta sorteia entre o seu “quero assistir”" +
      (online() ? " e o dos seus amigos mútuos" : "") + "." +
      '<div class="linha-botoes"><button type="button" class="botao" ' +
      'data-acao="roleta-abrir">Roleta do filme</button>' +
      '<button type="button" class="botao secundario" ' +
      'data-acao="match-abrir">Modo casal / match</button></div></div>';
    if (!S.perfil.generos.length && !S.perfil.plataformas.length) {
      html += '<div class="aviso">Você ainda não contou seu gosto. ' +
        "Com gêneros e plataformas, as indicações ficam bem melhores." +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="editar-gosto">Contar meu gosto</button></div></div>';
    }
    html += '<h2 class="secao">Qual é o clima de hoje?</h2><div class="chips">' +
      '<button type="button" class="chip' + (!S.humor ? " marcado" : "") +
      '" data-acao="humor" data-valor="">Qualquer clima</button>' +
      L.HUMORES.map(function (h) {
        return '<button type="button" class="chip' +
          (S.humor === h.id ? " marcado" : "") + '" data-acao="humor" ' +
          'data-valor="' + h.id + '">' + esc(h.rotulo) + "</button>";
      }).join("") + "</div>" +
      '<h2 class="secao">Tempo que você tem</h2><div class="chips">' +
      L.TEMPOS.map(function (t) {
        return '<button type="button" class="chip' +
          (S.tempo === t.id ? " marcado" : "") + '" data-acao="tempo" ' +
          'data-valor="' + t.id + '">' + esc(t.rotulo) + "</button>";
      }).join("") + "</div>" +
      (S.tempo
        ? '<p class="sub">Só títulos que cabem em ' +
          esc(L.TEMPOS.filter(function (t) {
            return t.id === S.tempo;
          })[0].rotulo) +
          " (em série, vale a duração do episódio). Título sem " +
          "duração conhecida fica de fora enquanto o limite vale.</p>"
        : "");

    if (!recomendados.length) {
      if (catalogoRemoto.estado === "carregando" ||
          catalogoRemoto.estado === "inicial") {
        html += '<div class="vazio"><strong>Buscando indicações…</strong>' +
          "Um instante: o catálogo real está a caminho.</div>";
      } else if (catalogoRemoto.estado === "erro") {
        html += '<div class="vazio"><strong>Sem indicações agora</strong>' +
          "O servidor do catálogo não respondeu. Toque em " +
          "“Tentar de novo” aqui em cima quando a internet voltar.</div>";
      } else {
        html += '<div class="vazio"><strong>Nenhuma indicação por aqui</strong>' +
          "Suas restrições, sua faixa etária ou o tempo escolhido " +
          "esconderam as indicações de agora. Ajuste no Perfil ou " +
          "tire o limite de tempo aqui em cima.</div>";
      }
      return html;
    }

    var topo = recomendados[0];
    var querTopo = S.listas.quero.indexOf(topo.titulo.id) >= 0;
    html += '<div class="destaque-heroi">' +
      '<button type="button" class="capa-botao largo" data-acao="abrir-detalhe" ' +
      'data-id="' + topo.titulo.id + '" aria-label="Ver detalhes de ' +
      esc(nomePrincipal(topo.titulo)) + '">' + capaHTML(topo.titulo, "grande") +
      "</button>" +
      '<div class="corpo"><p class="etiqueta">Indicação número 1 para você</p>' +
      '<p class="titulo">' + esc(nomePrincipal(topo.titulo)) + "</p>" +
      metaHTML(topo.titulo) + ondeHTML(topo.titulo) + selosHTML(topo.titulo) +
      '<p class="porque">Por que indicamos: ' + esc(topo.motivos.join("; ")) + ".</p>" +
      '<div class="acoes-cartao">' +
      '<button type="button" class="botao' + (querTopo ? " secundario" : "") +
      '" data-acao="quero" data-id="' + topo.titulo.id + '">' +
      (querTopo ? "Na minha lista ✓" : "Quero assistir") + "</button>" +
      '<button type="button" class="botao secundario" data-acao="abrir-detalhe" ' +
      'data-id="' + topo.titulo.id + '">Detalhes</button>' +
      "</div></div></div>";

    /* Filmes e séries separados (0.0.4): o nº 1 fica no topo,
       o resto se divide nas duas seções, cada uma na ordem
       do gosto. Seção sem título avisa, sem inventar. */
    var separados = L.separarIndicacoes(recomendados.slice(1));
    function secaoIndicacoes(tituloSecao, itens, vazio) {
      var bloco = '<h2 class="secao">' + tituloSecao + "</h2>";
      if (!itens.length) {
        return bloco + '<div class="vazio"><strong>' + vazio +
          "</strong>As indicações de agora vieram do outro tipo; " +
          "mude o clima ou volte depois que a lista atualiza.</div>";
      }
      return bloco + itens.map(function (item) {
        return cartaoHTML(item.titulo, item.motivos);
      }).join("");
    }
    html += secaoIndicacoes("Filmes para você", separados.filmes,
      "Nenhum filme nas indicações de agora");
    html += secaoIndicacoes("Séries para você", separados.series,
      "Nenhuma série nas indicações de agora");
    html += '<div class="aviso">Dados de filmes e onde assistir: ' +
      "<strong>TMDB</strong> (onde assistir via JustWatch). " +
      "Disponibilidade pode mudar na plataforma.</div>";
    return html;
  }

  /* ---------------- aba Buscar ---------------- */
  function opcoesHTML(opcoes, atual, rotuloVazio) {
    var html = '<option value="">' + esc(rotuloVazio) + "</option>";
    opcoes.forEach(function (opcao) {
      var valor = typeof opcao === "string" ? opcao : opcao.id;
      var rotulo = typeof opcao === "string" ? opcao : opcao.rotulo;
      html += '<option value="' + esc(valor) + '"' +
        (atual === valor ? " selected" : "") + ">" + esc(rotulo) + "</option>";
    });
    return html;
  }

  function resultadosBuscaHTML() {
    var termo = String(filtros.busca || "").trim();
    if (termo.length >= 2) {
      if (buscaRemota.termo !== termo ||
          buscaRemota.estado === "carregando" ||
          buscaRemota.estado === "inicial") {
        return '<div class="vazio"><strong>Buscando no catálogo real…</strong>' +
          "Procurando “" + esc(termo) + "” pelo nome em português " +
          "e pelo nome original.</div>";
      }
      if (buscaRemota.estado === "erro") {
        return '<div class="aviso"><strong>Busca fora do ar agora.</strong> ' +
          "Não consegui falar com o servidor do catálogo. " +
          "Nada aqui é inventado: sem a fonte, sem resultado." +
          '<div class="linha-botoes"><button type="button" class="botao" ' +
          'data-acao="catalogo-tentar">Tentar de novo</button></div></div>';
      }
      var filtrosSemTermo = Object.assign({}, filtros, { busca: "" });
      var achadosReais = L.filtrar(buscaRemota.titulos, filtrosSemTermo,
        S.perfil);
      if (!achadosReais.length) {
        return '<div class="vazio"><strong>Nada encontrado com esses filtros</strong>' +
          (buscaRemota.titulos.length
            ? "A busca achou títulos, mas os filtros esconderam todos. " +
              "Tente tirar um filtro."
            : "Confira a escrita ou tente o nome original do filme " +
              "ou da série.") +
          '<div class="linha-botoes"><button type="button" class="botao" ' +
          'data-acao="limpar-filtros">Limpar filtros</button></div></div>';
      }
      return '<p class="sub" style="margin-top:14px">' + achadosReais.length +
        (achadosReais.length === 1 ? " título encontrado" : " títulos encontrados") +
        " no catálogo real (TMDB).</p>" +
        achadosReais.map(function (titulo) {
          return cartaoHTML(titulo, null);
        }).join("");
    }
    /* Sem termo: navega nas indicações reais já carregadas,
       com os filtros. Catálogo fora do ar = estado honesto,
       nunca título inventado. */
    if (catalogoRemoto.estado === "carregando" ||
        catalogoRemoto.estado === "inicial") {
      return '<div class="vazio"><strong>Buscando o catálogo real…</strong>' +
        "Um instante: os títulos reais estão a caminho.</div>";
    }
    if (catalogoRemoto.estado === "erro") {
      return '<div class="aviso"><strong>Catálogo fora do ar agora.</strong> ' +
        "Não consegui falar com o servidor do catálogo. " +
        "Nada aqui é inventado: sem a fonte, sem lista." +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="catalogo-tentar">Tentar de novo</button></div></div>';
    }
    var achados = L.filtrar(poolIndicacoes(), filtros, S.perfil);
    if (!achados.length) {
      return '<div class="vazio"><strong>Nada encontrado com esses filtros</strong>' +
        "Tente tirar um filtro ou buscar um título pelo nome." +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="limpar-filtros">Limpar filtros</button></div></div>';
    }
    return '<p class="sub" style="margin-top:14px">' + achados.length +
      (achados.length === 1 ? " título encontrado" : " títulos encontrados") +
      " no catálogo real (TMDB).</p>" +
      achados.map(function (titulo) { return cartaoHTML(titulo, null); }).join("");
  }

  function renderBuscar() {
    garantirRecomendados(false);
    if (String(filtros.busca || "").trim().length >= 2) {
      garantirBusca(filtros.busca);
    }
    return "<h1 class=\"secao\">Buscar</h1>" +
      '<label class="campo" for="f-busca">Título</label>' +
      '<input type="search" id="f-busca" placeholder="Nome em português ou original: Duna, Inside Out…" ' +
      'value="' + esc(filtros.busca) + '" autocomplete="off">' +
      '<div class="grade-filtros">' +
      '<div><label class="campo" for="f-tipo">Filme ou série</label>' +
      '<select id="f-tipo">' + opcoesHTML(
        [{ id: "filme", rotulo: "Só filmes" }, { id: "serie", rotulo: "Só séries" }],
        filtros.tipo, "Filmes e séries") + "</select></div>" +
      '<div><label class="campo" for="f-genero">Gênero</label>' +
      '<select id="f-genero">' + opcoesHTML(L.GENEROS, filtros.genero, "Todos") +
      "</select></div>" +
      '<div><label class="campo" for="f-ano">Ano</label>' +
      '<select id="f-ano">' + opcoesHTML([
        { id: "recentes", rotulo: "De 2020 para cá" },
        { id: "2010", rotulo: "Anos 2010" },
        { id: "2000", rotulo: "Anos 2000" },
        { id: "classicos", rotulo: "Clássicos (antes de 2000)" }
      ], filtros.ano, "Qualquer ano") + "</select></div>" +
      '<div><label class="campo" for="f-duracao">Duração</label>' +
      '<select id="f-duracao">' + opcoesHTML([
        { id: "rapidinho", rotulo: "Rapidinho (até 1h40)" },
        { id: "normal", rotulo: "Normal (1h40 a 2h20)" },
        { id: "maratona", rotulo: "Maratona (mais de 2h20)" }
      ], filtros.duracao, "Qualquer duração") + "</select></div>" +
      '<div><label class="campo" for="f-plataforma">Plataforma</label>' +
      '<select id="f-plataforma">' + opcoesHTML(
        [{ id: "minhas", rotulo: "Das que eu assino" }].concat(L.PLATAFORMAS),
        filtros.plataforma, "Todas") + "</select></div>" +
      '<div><label class="campo" for="f-nota">Nota mínima</label>' +
      '<select id="f-nota">' + opcoesHTML([
        { id: "7", rotulo: "7,0 ou mais" },
        { id: "8", rotulo: "8,0 ou mais" },
        { id: "8.5", rotulo: "8,5 ou mais" },
        { id: "9", rotulo: "9,0 ou mais" }
      ], filtros.notaMinima, "Qualquer nota") + "</select></div>" +
      '<div><label class="campo" for="f-tempo">Tempo que tenho</label>' +
      '<select id="f-tempo">' + opcoesHTML(
        L.TEMPOS.filter(function (t) { return t.id; }),
        filtros.tempo, "Sem limite") + "</select></div>" +
      '<div><label class="campo" for="f-humor">Humor do momento</label>' +
      '<select id="f-humor">' + opcoesHTML(L.HUMORES, filtros.humor, "Qualquer clima") +
      "</select></div>" +
      "</div>" +
      '<div class="linha-botoes"><button type="button" class="botao secundario" ' +
      'data-acao="limpar-filtros">Limpar filtros</button></div>' +
      '<div id="resultados-busca">' + resultadosBuscaHTML() + "</div>";
  }

  function atualizarResultadosBusca() {
    var caixa = el("resultados-busca");
    if (caixa) caixa.innerHTML = resultadosBuscaHTML();
  }

  /* ---------------- aba Lançamentos ---------------- */
  function secaoLancamentosHTML(tituloSecao, subtitulo, titulos, vazio) {
    var html = '<h2 class="secao">' + esc(tituloSecao) + "</h2>" +
      (subtitulo ? '<p class="sub">' + esc(subtitulo) + "</p>" : "");
    if (!titulos.length) {
      return html + '<div class="vazio"><strong>' + esc(vazio) +
        "</strong>Volte depois: a lista atualiza sozinha no servidor.</div>";
    }
    return html + titulos.map(function (titulo) {
      return cartaoHTML(titulo, null);
    }).join("");
  }
  function renderLancamentos() {
    garantirLancamentos(false);
    var html = "<h1 class=\"secao\">Lançamentos</h1>" +
      '<p class="sub">O que está no cinema e o que vem aí, ' +
      "com data quando a fonte conhece.</p>";
    if (lancamentosRemoto.estado === "carregando" ||
        lancamentosRemoto.estado === "inicial") {
      return html + '<div class="vazio"><strong>Buscando lançamentos…</strong>' +
        "Consultando a fonte de dados pelo servidor.</div>";
    }
    if (lancamentosRemoto.estado === "erro" || !lancamentosRemoto.dados) {
      return html + '<div class="aviso"><strong>Lançamentos fora do ar agora.</strong> ' +
        "Não consegui falar com o servidor do catálogo" +
        (lancamentosRemoto.erro &&
         lancamentosRemoto.erro !== "sem-servidor"
          ? " (" + esc(lancamentosRemoto.erro) + ")" : "") +
        ". Nada aqui é inventado: sem a fonte, sem lista." +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="catalogo-tentar">Tentar de novo</button></div></div>';
    }
    var dados = lancamentosRemoto.dados;
    if (dados.avisoCache) {
      html += '<div class="aviso">' + esc(dados.avisoCache) + "</div>";
    }
    html += secaoLancamentosHTML("Em cartaz no cinema",
      "Filmes passando agora nos cinemas do Brasil.",
      dados.cinemaAgora, "Nada em cartaz na fonte agora");
    html += secaoLancamentosHTML("Estreias no cinema",
      "Próximas estreias com data conhecida.",
      dados.cinemaEstreias, "Nenhuma estreia datada na fonte agora");
    html += secaoLancamentosHTML("Chegando nos streamings",
      (S.perfil.plataformas.length
        ? "Nos streamings que você assina, com a data conhecida pela fonte."
        : "Estreias digitais com data conhecida. Conte suas plataformas " +
          "no Perfil para filtrar pelos seus streamings."),
      dados.streaming, "Nenhuma chegada datada na fonte agora");
    html += '<div class="aviso">' +
      esc(dados.aviso || "Datas podem mudar; confira na plataforma.") +
      " Dados: <strong>TMDB</strong> (onde assistir via JustWatch).</div>";
    return html;
  }

  /* ---------------- aba Sessões ---------------- */
  function corAvatar(id) {
    var soma = 0;
    id = String(id || "");
    for (var i = 0; i < id.length; i++) soma += id.charCodeAt(i);
    return "hsl(" + (soma * 47 % 360) + ",65%,42%)";
  }
  function formatarData(iso) {
    var partes = String(iso).split("-");
    if (partes.length !== 3) return iso;
    return partes[2] + "/" + partes[1] + "/" + partes[0];
  }

  /* ----- modo casal/match (0.0.127) ----- */
  function queroAmigosMutuos() {
    if (!online()) return [];
    return amigosMutuosIds().map(function (amigoId) {
      return {
        id: amigoId, nome: nomePessoa(amigoId),
        ids: (REMOTE.titulosPorUsuario[amigoId] || [])
          .filter(function (linha) {
            return linha && linha.status === "quero" && linha.title_id;
          })
          .map(function (linha) { return linha.title_id; })
      };
    });
  }
  function matchesAtuais() {
    return L.matchesDe(S.listas.quero, queroAmigosMutuos());
  }
  var matchAtualId = "";
  function baralhoMatch() {
    var fora = {};
    S.listas.quero.concat(Object.keys(S.listas.assistidos))
      .concat(S.matchPulados || []).forEach(function (id) {
        fora[id] = true;
      });
    return poolIndicacoes().filter(function (titulo) {
      return !fora[titulo.id] &&
        L.respeitaIdade(titulo, S.perfil.faixaEtaria) &&
        L.cabeNoTempo(titulo, S.tempo);
    });
  }
  function folhaMatchHTML() {
    var matches = matchesAtuais();
    var html = '<h2 style="font-size:24px">Modo casal / match</h2>' +
      '<p class="sub">Deslize ou toque: <b>curtir</b> manda o título ' +
      "para o seu “quero assistir”. Se um amigo mútuo também curtir, " +
      "vira <b>match</b> — vocês dois querem ver o mesmo título.</p>";
    if (matches.length) {
      html += '<h3 class="secao">Seus matches (' + matches.length + ")</h3>" +
        matches.map(function (m) {
          var titulo = tituloPorId(m.id);
          return '<p style="margin-top:8px">💘 <button type="button" ' +
            'class="titulo-botao" data-acao="abrir-detalhe" data-id="' +
            esc(m.id) + '">' +
            esc(titulo ? nomePrincipal(titulo) : "Título do catálogo real") +
            "</button> — match com " + esc(m.nome) + "</p>";
        }).join("");
    }
    var baralho = baralhoMatch();
    if (!baralho.length) {
      return html + '<div class="vazio"><strong>Baralho vazio por agora</strong>' +
        (poolIndicacoes().length
          ? "Você já decidiu sobre as indicações de agora. Volte depois " +
            "que a lista atualiza."
          : "As indicações reais ainda não carregaram. Feche e tente " +
            "de novo com internet.") + "</div>";
    }
    var titulo = baralho[0];
    matchAtualId = titulo.id;
    return html + '<div class="match-cartao" id="match-cartao">' +
      capaHTML(titulo, "grande") +
      '<p class="titulo" style="margin-top:12px">' +
      esc(nomePrincipal(titulo)) + "</p>" +
      metaHTML(titulo) + ondeHTML(titulo) + "</div>" +
      '<div class="linha-botoes">' +
      '<button type="button" class="botao secundario" data-acao="match-pular" ' +
      'data-id="' + esc(titulo.id) + '">✕ Pular</button>' +
      '<button type="button" class="botao" data-acao="match-curtir" ' +
      'data-id="' + esc(titulo.id) + '">♥ Curtir</button></div>' +
      '<p class="sub" style="margin-top:8px">' + baralho.length +
      " título(s) no baralho de agora.</p>";
  }
  function abrirMatch() {
    garantirRecomendados(false);
    abrirFolha(folhaMatchHTML());
    ligarDeslizeMatch();
  }
  function ligarDeslizeMatch() {
    var cartao = el("match-cartao");
    if (!cartao || !cartao.addEventListener) return;
    var inicioX = null;
    cartao.addEventListener("touchstart", function (ev) {
      inicioX = ev.touches && ev.touches[0]
        ? ev.touches[0].clientX : null;
    });
    cartao.addEventListener("touchend", function (ev) {
      if (inicioX === null || !matchAtualId) return;
      var fimX = ev.changedTouches && ev.changedTouches[0]
        ? ev.changedTouches[0].clientX : inicioX;
      var delta = fimX - inicioX;
      inicioX = null;
      if (delta > 60) acao("match-curtir", { dataset: { id: matchAtualId } });
      else if (delta < -60) acao("match-pular", { dataset: { id: matchAtualId } });
    });
  }

  /* ----- listas compartilhadas (0.0.127) ----- */
  function membrosDaLista(listId) {
    return REMOTE.membrosCompartilhados.filter(function (m) {
      return m.list_id === listId;
    }).map(function (m) { return m.user_id; });
  }
  function itensDaLista(listId) {
    return REMOTE.itensCompartilhados.filter(function (item) {
      return item.list_id === listId;
    });
  }
  function listasCompartilhadasHTML() {
    var html = '<h2 class="secao">Listas compartilhadas</h2>';
    if (!online()) {
      return html + '<div class="vazio"><strong>Lista a dois, com login</strong>' +
        "Entre com Google, tenha um amigo mútuo e criem uma lista " +
        "juntos: os dois adicionam e removem títulos.</div>";
    }
    var mutuos = amigosMutuosIds();
    html += '<div class="aviso"><strong>Nova lista compartilhada</strong>' +
      '<label class="campo" for="lista-nome">Nome da lista</label>' +
      '<input type="text" id="lista-nome" maxlength="60" ' +
      'placeholder="Ex.: Filmes para o fim de semana">' +
      '<label class="campo" for="lista-amigo">Convidar amigo mútuo</label>' +
      '<select id="lista-amigo">' +
      (mutuos.length
        ? mutuos.map(function (id) {
            return '<option value="' + esc(id) + '">' +
              esc(nomePessoa(id)) + "</option>";
          }).join("")
        : '<option value="">Nenhum amigo mútuo ainda</option>') +
      "</select>" +
      '<div id="erro-lista-compartilhada"></div>' +
      '<div class="linha-botoes"><button type="button" class="botao" ' +
      'data-acao="lista-criar">Criar lista</button></div></div>';
    if (REMOTE.listasCompartilhadasErro &&
        !REMOTE.listasCompartilhadas.length) {
      html += '<div class="aviso">As listas compartilhadas ainda não ' +
        "carregaram: " + esc(REMOTE.listasCompartilhadasErro) + "</div>";
    }
    if (!REMOTE.listasCompartilhadas.length) {
      return html + '<div class="vazio"><strong>Nenhuma lista compartilhada ainda</strong>' +
        "Crie a primeira aqui em cima com um amigo mútuo.</div>";
    }
    return html + REMOTE.listasCompartilhadas.map(function (lista) {
      var membros = membrosDaLista(lista.id);
      var itens = itensDaLista(lista.id);
      var souDono = lista.owner_id === meuId();
      var convidaveis = mutuos.filter(function (id) {
        return membros.indexOf(id) < 0;
      });
      return '<article class="cartao"><div class="info">' +
        '<p class="titulo">' + esc(lista.name || "Lista") + "</p>" +
        '<p class="meta">Com: ' + esc(membros.map(function (id) {
          return id === meuId() ? "você" : nomePessoa(id);
        }).join(", ") || "você") + " · " + itens.length + " título(s)</p>" +
        (itens.length
          ? itens.map(function (item) {
              var titulo = tituloPorId(item.title_id);
              return '<p style="margin-top:8px"><button type="button" ' +
                'class="titulo-botao" data-acao="abrir-detalhe" data-id="' +
                esc(item.title_id) + '">' +
                esc(titulo ? nomePrincipal(titulo)
                           : "Título do catálogo real") +
                '</button> <button type="button" class="botao secundario" ' +
                'data-acao="lista-remover-item" data-id="' + esc(lista.id) +
                '" data-valor="' + esc(item.title_id) +
                '">Remover</button></p>';
            }).join("")
          : '<p class="meta">Lista vazia: adicione um título do seu ' +
            "“quero assistir” aqui embaixo.</p>") +
        '<label class="campo" for="lista-item-' + esc(lista.id) + '">' +
        "Adicionar do meu “quero assistir”</label>" +
        '<select id="lista-item-' + esc(lista.id) + '">' +
        (S.listas.quero.length
          ? S.listas.quero.map(function (id) {
              var titulo = tituloPorId(id);
              return '<option value="' + esc(id) + '">' +
                esc(titulo ? nomePrincipal(titulo) : id) + "</option>";
            }).join("")
          : '<option value="">Seu “quero assistir” está vazio</option>') +
        "</select>" +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="lista-adicionar-item" data-id="' + esc(lista.id) +
        '">Adicionar à lista</button></div>' +
        (souDono && convidaveis.length
          ? '<label class="campo" for="lista-convidar-' + esc(lista.id) +
            '">Convidar outro amigo mútuo</label>' +
            '<select id="lista-convidar-' + esc(lista.id) + '">' +
            convidaveis.map(function (id) {
              return '<option value="' + esc(id) + '">' +
                esc(nomePessoa(id)) + "</option>";
            }).join("") + "</select>" +
            '<div class="linha-botoes"><button type="button" ' +
            'class="botao secundario" data-acao="lista-convidar" data-id="' +
            esc(lista.id) + '">Convidar</button></div>'
          : "") +
        "</div></article>";
    }).join("");
  }
  function criarListaCompartilhada() {
    var nome = el("lista-nome") ? el("lista-nome").value.trim() : "";
    var amigoId = el("lista-amigo") ? el("lista-amigo").value : "";
    if (!nome) {
      erroNaFolha("erro-lista-compartilhada", "Dê um nome para a lista.");
      return;
    }
    if (!amigoId || amigosMutuosIds().indexOf(amigoId) < 0) {
      erroNaFolha("erro-lista-compartilhada",
        "Escolha um amigo mútuo para convidar.");
      return;
    }
    api("shared_lists", {
      method: "POST", prefer: "return=representation",
      body: { owner_id: meuId(), name: nome.slice(0, 60) }
    }).then(function (linhas) {
      var lista = linhas && linhas[0];
      if (!lista) throw new Error("lista_nao_criada");
      return api("shared_list_members", {
        method: "POST",
        body: [{ list_id: lista.id, user_id: meuId() },
               { list_id: lista.id, user_id: amigoId }]
      });
    }).then(function () {
      recado("Lista compartilhada criada!");
      return carregarRemoto();
    }).then(atualizarTelaAposSync)
      .catch(function (e) {
        erroNaFolha("erro-lista-compartilhada", SY.mensagemErroSync(e));
      });
  }

  /* ----- importar CSV (0.0.127) ----- */
  function importarCSVArquivo(arquivo) {
    if (!arquivo || typeof FileReader === "undefined") return;
    var leitor = new FileReader();
    leitor.onload = function () {
      var itens = L.parsearCSVImportacao(String(leitor.result || ""));
      var caixa = el("importar-resultado");
      if (!itens.length) {
        if (caixa) caixa.innerHTML = '<p class="erro" role="alert">' +
          "Não achei títulos nesse CSV. Confira se é a exportação do " +
          "Letterboxd ou do Trakt, com coluna de nome do título.</p>";
        return;
      }
      if (caixa) caixa.innerHTML = '<p class="meta">Procurando ' +
        itens.length + " título(s) no catálogo real…</p>";
      var achados = 0, naoAchados = [];
      var fila = itens.slice();
      function proximo() {
        var item = fila.shift();
        if (!item) {
          salvar(); agendarSubida(); desenhar();
          var caixaFinal = el("importar-resultado");
          if (caixaFinal) {
            caixaFinal.innerHTML = '<p class="meta"><strong>' + achados +
              " título(s) importado(s).</strong>" +
              (naoAchados.length
                ? " Não encontrados: " + esc(naoAchados.join(", ")) + "."
                : "") + "</p>";
          }
          recado(achados + " título(s) importado(s)!");
          return Promise.resolve();
        }
        var faixa = L.normalizarFaixaEtaria(S.perfil.faixaEtaria);
        return buscarCatalogo({ tipo: "busca", termo: item.titulo,
          idade: faixa && faixa !== "18" ? faixa : "" })
          .then(function (dados) {
            var resultados = T.sanearLista(dados.titulos);
            registrarTitulos(resultados);
            var casado = L.casarImportado(item, resultados);
            if (!casado) { naoAchados.push(item.titulo); return; }
            achados++;
            if (item.estrelas) {
              S.listas.assistidos[casado.id] = {
                estrelas: item.estrelas, comentario: "",
                ondeAssistiu: "",
                atualizadoEm: new Date().toISOString()
              };
              var idx = S.listas.quero.indexOf(casado.id);
              if (idx >= 0) S.listas.quero.splice(idx, 1);
            } else if (!S.listas.assistidos[casado.id] &&
                       S.listas.quero.indexOf(casado.id) < 0) {
              S.listas.quero.push(casado.id);
            }
          }).catch(function () { naoAchados.push(item.titulo); })
          .then(proximo);
      }
      proximo();
    };
    leitor.readAsText(arquivo);
  }

  function renderSessoes() {
    var html = "<h1 class=\"secao\">Sessões com amigos</h1>" +
      amigosEntradaHTML() + bannerSyncHTML() +
      listasCompartilhadasHTML() + renderSocialReal();
    if (!online()) {
      html += '<div class="vazio"><strong>Nenhuma sessão por aqui ainda</strong>' +
        "Entre com Google, adicione amigos e combine a primeira " +
        "sessão: cada um na sua casa, todo mundo dando play na " +
        "mesma hora, com chat da sessão.</div>";
    }
    return html;
  }

  /* ---------------- aba Perfil ---------------- */
  function listaPerfilHTML() {
    var ids, vazioTitulo, vazioTexto;
    if (listaPerfil === "quero") {
      ids = S.listas.quero;
      vazioTitulo = "Sua lista está vazia";
      vazioTexto = "Toque em “Quero assistir” num título e ele aparece aqui.";
    } else if (listaPerfil === "favoritos") {
      ids = S.listas.favoritos;
      vazioTitulo = "Nenhum favorito ainda";
      vazioTexto = "Abra um título e toque em “Favoritar” para guardar aqui.";
    } else {
      ids = Object.keys(S.listas.assistidos);
      vazioTitulo = "Você ainda não avaliou nada";
      vazioTexto = "Marque um título como “Já assisti”, dê estrelas e as " +
        "indicações aprendem com o seu gosto.";
    }
    if (!ids.length) {
      return '<div class="vazio"><strong>' + vazioTitulo + "</strong>" +
        vazioTexto + "</div>";
    }
    return ids.map(function (id) {
      var titulo = tituloPorId(id);
      if (!titulo) {
        return '<article class="cartao"><div class="info">' +
          '<p class="titulo">Título guardado na sua lista</p>' +
          '<p class="meta">Os detalhes dele não estão neste aparelho ' +
          "agora (catálogo real fora do ar). Ele continua na lista e " +
          "sincronizado.</p>" +
          '<div class="acoes-cartao"><button type="button" class="botao" ' +
          'data-acao="abrir-detalhe" data-id="' + esc(id) +
          '">Buscar detalhes</button></div></div></article>';
      }
      var extra = "";
      if (listaPerfil === "assistidos") {
        var a = S.listas.assistidos[id];
        extra = '<p class="meta">Sua nota: <span class="nota">' +
          "★".repeat(a.estrelas) + "</span>" +
          (L.fraseOndeAssistiu(a.ondeAssistiu)
            ? "<br>" + esc(L.fraseOndeAssistiu(a.ondeAssistiu)) : "") +
          (a.comentario ? " · “" + esc(a.comentario) + "”" : "") + "</p>";
      }
      var removerAcao = listaPerfil === "quero" ? "remover-quero"
        : listaPerfil === "favoritos" ? "remover-favorito"
        : "remover-assistido";
      return '<article class="cartao">' +
        '<button type="button" class="capa-botao" data-acao="abrir-detalhe" ' +
        'data-id="' + titulo.id + '" aria-label="Ver detalhes de ' +
        esc(nomePrincipal(titulo)) + '">' + capaHTML(titulo, "pequena") + "</button>" +
        '<div class="info">' +
        '<button type="button" class="titulo-botao" data-acao="abrir-detalhe" ' +
        'data-id="' + titulo.id + '">' + esc(nomePrincipal(titulo)) + "</button>" +
        metaHTML(titulo) + extra +
        '<div class="acoes-cartao">' +
        (listaPerfil === "assistidos"
          ? '<button type="button" class="botao secundario" data-acao="abrir-detalhe" ' +
            'data-id="' + titulo.id + '">Mudar nota</button>'
          : "") +
        '<button type="button" class="botao secundario" data-acao="' +
        removerAcao + '" data-id="' + titulo.id + '">Remover</button>' +
        "</div></div></article>";
    }).join("");
  }

  function syncPerfilHTML() {
    if (!online()) {
      return '<div class="aviso"><strong>Sincronização:</strong> ' +
        "visitante neste aparelho — entre com Google para seu gosto " +
        "e suas listas aparecerem em outro telefone.</div>";
    }
    if (REMOTE.syncEstado === "sincronizando") {
      return '<div class="aviso"><strong>Sincronização:</strong> ' +
        "sincronizando com o servidor…</div>";
    }
    if (REMOTE.syncEstado === "parcial") {
      return '<p class="sub"><strong>Sincronização parcial:</strong> ' +
        esc(REMOTE.error || "") + "</p>" +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="sincronizar-agora">Tentar de novo</button></div>';
    }
    if (REMOTE.syncEstado === "erro") {
      return '<div class="aviso erro-banner"><strong>Sincronização:</strong> ' +
        "não deu agora. " + esc(REMOTE.error || "") +
        " Suas alterações estão salvas neste aparelho." +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="sincronizar-agora">Tentar de novo</button></div></div>';
    }
    if (REMOTE.syncEstado === "pendente" || S.syncPendente) {
      return '<div class="aviso"><strong>Sincronização:</strong> ' +
        "alterações aguardando para subir — tento de novo sozinho " +
        "quando a conexão voltar." +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="sincronizar-agora">Sincronizar agora</button></div></div>';
    }
    var quando = REMOTE.ultimaSync || S.ultimoSyncEm;
    var hora = "";
    if (quando) {
      var d = new Date(quando);
      if (!isNaN(d.getTime())) {
        hora = " às " + String(d.getHours()).padStart(2, "0") + ":" +
          String(d.getMinutes()).padStart(2, "0");
      }
    }
    return '<div class="aviso banner-sync"><strong>Sincronização:</strong> ' +
      "tudo sincronizado" + hora +
      " — gosto, listas e notas na sua conta." +
      '<div class="linha-botoes"><button type="button" class="botao secundario" ' +
      'data-acao="sincronizar-agora">Atualizar agora</button></div></div>';
  }

  function estatisticasHTML() {
    var stats = L.estatisticas(S.listas.assistidos, todosTitulos());
    var html = '<h2 class="secao">Suas estatísticas</h2>' +
      '<div class="aviso">' +
      "<strong>" + stats.total + "</strong> título(s) assistido(s) no total · " +
      "<strong>" + stats.noMes + "</strong> neste mês" +
      (stats.notaMedia
        ? " · nota média <strong>" +
          String(stats.notaMedia).replace(".", ",") + "★</strong>"
        : "") +
      (stats.generoFavorito
        ? "<br>Gênero que você mais assiste: <strong>" +
          esc(stats.generoFavorito) + "</strong>"
        : "") +
      "</div>";
    return html + desafioHTML() + importarHTML();
  }
  function desafioHTML() {
    var d = L.progressoDesafio(S.desafioInicio, S.listas.assistidos,
      todosTitulos(), dataISO(0));
    if (!d.ativo) {
      return '<h2 class="secao">Desafio 30 filmes em 30 dias</h2>' +
        '<div class="aviso">Um filme por dia durante um mês. ' +
        "O progresso conta os filmes que você marcar como “Já assisti” " +
        "a partir do início." +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="desafio-comecar">Começar o desafio</button></div></div>';
    }
    return '<h2 class="secao">Desafio 30 filmes em 30 dias</h2>' +
      '<div class="aviso"><strong>' + d.feitos + " de 30 filmes</strong> · " +
      "dia " + d.diaAtual + " de 30" +
      (d.concluido ? " · <strong>Desafio concluído! 🎉</strong>"
        : d.encerrado ? " · prazo encerrado — pode recomeçar quando quiser"
        : " · faltam " + d.faltam + " filme(s)") +
      '<div class="barra-desafio" role="progressbar" aria-valuenow="' +
      d.feitos + '" aria-valuemin="0" aria-valuemax="30">' +
      '<span style="width:' + Math.min(100, d.feitos / 30 * 100) +
      '%"></span></div>' +
      (d.selos.length
        ? '<p style="margin-top:8px">' + d.selos.map(function (selo) {
            return '<span class="selo ativo">' + esc(selo) + "</span>";
          }).join("") + "</p>"
        : '<p class="sub">Primeiro selo aos 1 filme; depois 10, 20 e 30.</p>') +
      '<div class="linha-botoes"><button type="button" ' +
      'class="botao secundario" data-acao="desafio-comecar">' +
      "Recomeçar do zero</button></div></div>";
  }
  function importarHTML() {
    return '<h2 class="secao">Importar listas</h2>' +
      '<div class="aviso">Traga sua lista do <strong>Letterboxd</strong> ' +
      "ou do <strong>Trakt</strong> em CSV. O app procura cada título " +
      "pelo nome e ano no catálogo real e adiciona em “Quero assistir” " +
      "(com nota no CSV, entra em “Já assisti”). Título não encontrado " +
      "é avisado, nunca inventado." +
      '<label class="campo" for="importar-csv">Arquivo CSV</label>' +
      '<input type="file" id="importar-csv" accept=".csv,text/csv">' +
      '<div id="importar-resultado"></div></div>';
  }
  function novidadesHTML() {
    var itens = [];
    var matches = matchesAtuais();
    var novos = matches.filter(function (m) {
      return (S.matchesConhecidos || []).indexOf(m.chave) < 0;
    });
    if (novos.length) {
      itens.push("<strong>" + novos.length + " match(es) novo(s)!</strong> " +
        "Você e um amigo querem assistir ao mesmo título.");
    }
    if (online()) {
      var dados = dadosAmizades();
      if (dados.solicitacoes.length) {
        itens.push("<strong>" + dados.solicitacoes.length +
          " solicitação(ões) de amizade</strong> esperando no Perfil.");
      }
      var naoLidas = REMOTE.indicacoes.filter(function (i) {
        return i.paraId === meuId() && !i.lida;
      }).length;
      if (naoLidas) {
        itens.push("<strong>" + naoLidas +
          " indicação(ões) nova(s)</strong> de amigos, na aba Sessões.");
      }
    }
    if (!itens.length) return "";
    return '<div class="aviso banner-sync"><strong>Novidades para você</strong>' +
      itens.map(function (item) {
        return '<p style="margin-top:6px">' + item + "</p>";
      }).join("") +
      '<p class="sub" style="margin-top:8px">Avisos aparecem ao abrir o ' +
      "app. Notificação com o app fechado (push) ainda não existe nesta " +
      "versão — nada é fingido.</p>" +
      '<div class="linha-botoes">' +
      (novos.length
        ? '<button type="button" class="botao" data-acao="match-abrir">' +
          "Ver matches</button>"
        : "") +
      '<button type="button" class="botao secundario" ' +
      'data-acao="novidades-fechar">Entendi</button></div></div>';
  }

  /* ----- avisos push (0.0.127) -----
     Permissão Android 13+ pela ponte nativa; token FCM vem
     do serviço de push quando o Firebase estiver configurado
     (android/firebase/). Sem token, o estado é honesto:
     "aguardando configuração", nunca fingindo push. Token
     sincroniza em push_tokens (schema-v13) só com login. */
  function tokenPushAparelho() {
    try {
      if (window.AndroidBridge && window.AndroidBridge.getPushToken) {
        return String(window.AndroidBridge.getPushToken() || "")
          .slice(0, 500);
      }
    } catch (e) { /* ponte ausente na versão web */ }
    return S.pushToken || "";
  }
  function sincronizarTokenPush() {
    var token = tokenPushAparelho();
    if (token) { S.pushToken = token; salvar(); }
    if (!online() || !token) return Promise.resolve(false);
    return api("push_tokens?on_conflict=user_id,token", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: { user_id: meuId(), token: token, platform: "android",
              enabled: !!S.avisosAtivos,
              updated_at: new Date().toISOString() }
    }).then(function () { REMOTE.pushErro = ""; return true; })
      .catch(function (e) {
        REMOTE.pushErro = SY.mensagemErroSync(e);
        return false;
      });
  }
  window.bfPushPermission = function (concedida) {
    if (concedida) {
      S.avisosAtivos = true;
      salvar();
      sincronizarTokenPush();
      recado(tokenPushAparelho()
        ? "Avisos ativados neste aparelho!"
        : "Permissão concedida. O push fica pronto assim que o " +
          "Firebase for configurado; por enquanto, avisos ao abrir.");
    } else {
      S.avisosAtivos = false;
      salvar();
      recado("Sem permissão de notificação. Os avisos continuam " +
        "aparecendo ao abrir o app.");
    }
    if (abaAtual === "perfil") desenhar();
  };
  function avisosHTML() {
    var token = tokenPushAparelho();
    var permitido = true;
    try {
      if (window.AndroidBridge &&
          window.AndroidBridge.notificationsAllowed) {
        permitido = !!window.AndroidBridge.notificationsAllowed();
      }
    } catch (e) { permitido = true; }
    var estado = !S.avisosAtivos
      ? "Desligados. Você continua vendo as novidades ao abrir o app."
      : token
        ? "Ligados neste aparelho" +
          (online() ? " e sincronizados com a sua conta." :
            ". Entre com Google para sincronizar o aparelho.")
        : "Permissão " + (permitido ? "concedida" : "pendente") +
          ", aguardando a configuração do Firebase para o push " +
          "chegar com o app fechado. Nada é fingido: por enquanto, " +
          "avisos ao abrir.";
    return '<h2 class="secao">Avisos e notificações</h2>' +
      '<div class="interruptor"><div><strong>Notificações push</strong>' +
      '<p class="sub">' + esc(estado) + "</p></div>" +
      '<button type="button" class="' + (S.avisosAtivos ? "ligado" : "") +
      '" data-acao="alternar-avisos" role="switch" aria-checked="' +
      S.avisosAtivos + '" aria-label="Notificações push"></button></div>';
  }

  function renderPerfil() {
    var p = S.perfil;
    function selosDe(valores, rotulos) {
      if (!valores.length) return '<span class="selo">não informado</span>';
      return valores.map(function (v) {
        var rotulo = v;
        (rotulos || []).forEach(function (r) {
          if (typeof r !== "string" && r.id === v) rotulo = r.rotulo;
        });
        return '<span class="selo">' + esc(rotulo) + "</span>";
      }).join("");
    }

    var html = "<h1 class=\"secao\">Seu perfil</h1>" +
      '<p class="sub">' + (online()
        ? "Conta sincronizada · versão 0.0.130 · gosto e listas no servidor e neste aparelho."
        : "Visitante neste aparelho · versão 0.0.130 · tudo salvo só aqui.") +
      "</p>" +
      syncPerfilHTML() +
      amizadesPerfilHTML() +
      '<h2 class="secao">Seu gosto</h2>' +
      '<p class="meta">Gêneros favoritos</p><p>' + selosDe(p.generos) + "</p>" +
      '<p class="meta" style="margin-top:9px">Plataformas que assina</p><p>' +
      selosDe(p.plataformas) + "</p>" +
      '<p class="meta" style="margin-top:9px">Costuma assistir</p><p>' +
      selosDe(L.normalizarCompanhias(p.companhia), L.COMPANHIAS) + "</p>" +
      '<p class="meta" style="margin-top:9px">Restrições</p><p>' +
      selosDe(p.restricoes, L.RESTRICOES) + "</p>" +
      '<p class="meta" style="margin-top:9px">Sua idade (classificação indicativa)</p><p>' +
      '<span class="selo">' + esc(L.rotuloFaixaEtaria(p.faixaEtaria)) +
      "</span></p>" +
      '<div class="linha-botoes"><button type="button" class="botao" ' +
      'data-acao="editar-gosto">Editar meu gosto</button></div>';

    html += estatisticasHTML() + continuarAssistindoHTML();
    var contagens = {
      quero: S.listas.quero.length,
      assistidos: Object.keys(S.listas.assistidos).length,
      favoritos: S.listas.favoritos.length
    };
    html += '<h2 class="secao">Minhas listas</h2><div class="chips">' +
      [["quero", "Quero assistir"], ["assistidos", "Já assisti"],
       ["favoritos", "Favoritos"]].map(function (par) {
        return '<button type="button" class="chip' +
          (listaPerfil === par[0] ? " marcado" : "") +
          '" data-acao="lista-perfil" data-valor="' + par[0] + '">' +
          par[1] + " (" + contagens[par[0]] + ")</button>";
      }).join("") + "</div>" + listaPerfilHTML();

    html += avisosHTML();
    html += '<h2 class="secao">Privacidade</h2>' +
      '<div class="interruptor"><div><strong>Perfil invisível</strong>' +
      '<p class="sub">Ligado, seu perfil some das buscas e ninguém vê ' +
      "suas listas nem suas notas, nem amigos mútuos.</p></div>" +
      '<button type="button" class="' + (p.invisivel ? "ligado" : "") +
      '" data-acao="alternar-invisivel" role="switch" aria-checked="' +
      p.invisivel + '" aria-label="Perfil invisível"></button></div>' +
      whatsappPerfilHTML();

    if (online() && REMOTE.blocked.length) {
      html += '<h3 class="secao">Pessoas bloqueadas</h3>' +
        REMOTE.blocked.map(function (id) {
          return '<div class="linha-conta"><span>' + esc(nomePessoa(id)) +
            '</span><button type="button" class="botao secundario" ' +
            'data-acao="desbloquear" data-id="' + esc(id) +
            '">Desbloquear</button></div>';
        }).join("");
    }

    html += contaPerfilHTML();

    html += '<h2 class="secao">Seus dados neste aparelho</h2>' +
      '<div class="linha-botoes"><button type="button" class="botao perigo" ' +
      'data-acao="apagar-dados">Apagar meus dados locais</button></div>' +
      '<h2 class="secao">Sobre os dados de filmes</h2>' +
      '<p class="sub">Capas, notas, sinopses e lançamentos vêm do ' +
      "<strong>TMDB</strong>, pelo nosso servidor, com atualização " +
      "automática. Onde assistir no Brasil: dados do " +
      "<strong>JustWatch</strong> via TMDB. Este produto usa a API " +
      "do TMDB, mas não é endossado nem certificado pelo TMDB. " +
      "Os nomes aparecem no original, como o filme ou a série é " +
      "conhecido; o nome em português fica no detalhe. " +
      "Sem internet, o app avisa e não inventa título nenhum.</p>" +
      '<p class="sub sobre-versao"><img class="logo-icone pequeno" ' +
      'src="icone.png" alt="" width="28" height="28">' +
      "<span>Bora de Filme 0.0.130 · " +
      "login só com Google · sem nada de exemplo.</p>";
    return html;
  }

  /* ---------------- comentários públicos do título ----------------
     Área de quem entrou com Google: comentários de amigos
     mútuos e de quem a pessoa não conhece, no mesmo título.
     Visitante não lê (o banco não expõe nome/foto para anon);
     o app convida a entrar. Ordenação: o seu comentário
     destacado no topo, depois amigos, depois outras pessoas,
     cada grupo do mais recente para o mais antigo. */
  function pararPollComentarios() {
    if (comentariosPoll) { clearInterval(comentariosPoll); comentariosPoll = null; }
  }
  function iniciarPollComentarios() {
    pararPollComentarios();
    comentariosPoll = setInterval(function () {
      if (!detalheId || !el("folha").classList.contains("aberta")) {
        pararPollComentarios();
        return;
      }
      /* Realtime cobre o ao vivo; o polling é a reserva honesta
         quando o WebSocket não está aberto. */
      if (syncWs && syncWs.readyState === 1) return;
      carregarComentarios(detalheId, true);
    }, 20000);
  }

  function carregarComentarios(tituloId, silencioso) {
    if (!online() || !SY.caminhoComentarios(tituloId)) {
      return Promise.resolve(false);
    }
    if (!silencioso || comentarios.tituloId !== tituloId) {
      comentarios = { tituloId: tituloId, estado: "carregando",
                      lista: comentarios.tituloId === tituloId
                        ? comentarios.lista : [],
                      erro: "", editandoId: "",
                      revelados: comentarios.tituloId === tituloId
                        ? comentarios.revelados : {},
                      enviando: false };
      atualizarSecaoComentarios();
      atualizarAbaComentarios();
    }
    var caminho = SY.caminhoComentarios(tituloId);
    return Promise.all([
      api(caminho),
      /* Notas visíveis pelas regras atuais: o RLS de
         user_titles só devolve as de amigos mútuos e a sua —
         nota de quem não é amigo nunca chega aqui. */
      api("user_titles?select=user_id,rating&title_id=eq." +
          encodeURIComponent(tituloId) + "&status=eq.assisti&limit=200")
        .catch(function () { return []; })
    ]).then(function (res) {
      if (comentarios.tituloId !== tituloId) return false;
      var notasPorAutor = {};
      (res[1] || []).forEach(function (linha) {
        if (linha && linha.user_id && linha.rating) {
          notasPorAutor[linha.user_id] = linha.rating;
        }
      });
      var opcoes = { meuId: meuId(), amigosMutuos: amigosMutuosIds(),
                     notasPorAutor: notasPorAutor };
      comentarios.lista = SY.ordenarComentarios(
        (res[0] || []).map(function (linha) {
          return SY.mapearComentario(linha, opcoes);
        }).filter(Boolean));
      comentarios.estado = "ok";
      comentarios.erro = "";
      atualizarSecaoComentarios();
      atualizarAbaComentarios();
      return true;
    }).catch(function (e) {
      if (comentarios.tituloId !== tituloId) return false;
      comentarios.estado = "erro";
      comentarios.erro = SY.mensagemErroSync(e);
      atualizarSecaoComentarios();
      atualizarAbaComentarios();
      return false;
    });
  }

  /* Rascunho do campo de comentar, para redesenhar a seção
     (realtime/polling/favoritar) sem apagar o que foi digitado. */
  function rascunhoComentario() {
    var campo = el("comentario-publico");
    var caixaSpoiler = el("comentario-spoiler");
    return {
      texto: campo ? campo.value : "",
      spoiler: !!(caixaSpoiler && caixaSpoiler.checked)
    };
  }

  function atualizarSecaoComentarios() {
    var caixa = el("comentarios-caixa");
    if (!caixa || detalheId !== comentarios.tituloId) return;
    var rascunho = rascunhoComentario();
    var campoEdicao = el("comentario-edicao");
    var textoEdicao = campoEdicao ? campoEdicao.value : null;
    var spoilerEdicao = el("comentario-edicao-spoiler")
      ? el("comentario-edicao-spoiler").checked : null;
    caixa.innerHTML = comentariosHTML(comentarios.tituloId, rascunho);
    if (textoEdicao !== null && el("comentario-edicao")) {
      el("comentario-edicao").value = textoEdicao;
    }
    if (spoilerEdicao !== null && el("comentario-edicao-spoiler")) {
      el("comentario-edicao-spoiler").checked = spoilerEdicao;
    }
  }

  /* Contagem na aba Comentários, sem redesenhar o detalhe. */
  function atualizarAbaComentarios() {
    var botao = el("aba-comentarios");
    if (!botao) return;
    var rotulo = "Comentários";
    if (comentarios.estado === "ok" &&
        comentarios.tituloId === detalheId) {
      rotulo += " (" + (comentarios.lista.length >= 100
        ? "100+" : comentarios.lista.length) + ")";
    }
    botao.textContent = rotulo;
  }

  function cartaoComentarioHTML(c) {
    var nome = c.meu ? "Você" : c.nome;
    var html = '<article class="comentario' + (c.meu ? " meu" : "") + '">' +
      avatarHTML(nome, c.avatar, c.autorId) +
      '<div class="info"><p class="nome">' + esc(nome) +
      (c.meu ? ' <span class="selo ativo">você</span>' : "") +
      (c.amigo && !c.meu ? ' <span class="selo ativo">amigo</span>' : "") +
      (c.nota ? ' <span class="nota">' + "★".repeat(c.nota) + "</span>" : "") +
      "</p>" +
      '<p class="meta">' + esc(SY.formatarQuandoComentario(c.criadoEm)) +
      (c.editado ? " · editado" : "") +
      (c.meu && S.perfil.invisivel
        ? " · só você vê enquanto seu perfil está invisível" : "") +
      "</p>";
    if (comentarios.editandoId === c.id && c.meu) {
      html += '<label class="campo" for="comentario-edicao">Editar comentário</label>' +
        '<textarea id="comentario-edicao" maxlength="' + SY.COMENTARIO_MAX +
        '">' + esc(c.texto) + "</textarea>" +
        '<label class="opcao-spoiler"><input type="checkbox" ' +
        'id="comentario-edicao-spoiler"' + (c.spoiler ? " checked" : "") +
        "> Contém spoiler</label>" +
        '<p class="meta"><span id="contador-edicao">' + c.texto.length +
        "</span>/" + SY.COMENTARIO_MAX + " letras</p>" +
        '<div id="erro-comentario-edicao"></div>' +
        '<div class="acoes-amigo">' +
        '<button type="button" class="botao" data-acao="salvar-edicao-comentario" ' +
        'data-id="' + esc(c.id) + '">Salvar</button>' +
        '<button type="button" class="botao secundario" ' +
        'data-acao="cancelar-edicao-comentario">Cancelar</button></div>';
    } else if (c.spoiler && !comentarios.revelados[c.id]) {
      html += '<button type="button" class="spoiler-oculto" ' +
        'data-acao="revelar-spoiler" data-id="' + esc(c.id) + '">' +
        '<span class="spoiler-texto" aria-hidden="true">' + esc(c.texto) +
        '</span><span class="spoiler-aviso">Contém spoiler — ' +
        "toque para revelar</span></button>";
    } else {
      html += '<p class="texto-comentario">' + esc(c.texto) + "</p>" +
        (c.spoiler ? '<p class="meta">Contém spoiler</p>' : "");
    }
    if (comentarios.editandoId !== c.id) {
      html += '<div class="acoes-amigo">';
      if (c.meu) {
        if (!S.perfil.invisivel) {
          html += '<button type="button" class="botao secundario" ' +
            'data-acao="editar-comentario" data-id="' + esc(c.id) +
            '">Editar</button>';
        }
        html += '<button type="button" class="botao perigo" ' +
          'data-acao="apagar-comentario" data-id="' + esc(c.id) +
          '">Apagar</button>';
      } else {
        html += '<button type="button" class="botao secundario" ' +
          'data-acao="denunciar-comentario" data-id="' + esc(c.autorId) +
          '">Denunciar</button>' +
          '<button type="button" class="botao secundario" ' +
          'data-acao="bloquear-comentario" data-id="' + esc(c.autorId) +
          '">Bloquear</button>';
      }
      html += "</div>";
    }
    return html + "</div></article>";
  }

  function comentariosHTML(tituloId, rascunho) {
    rascunho = rascunho || { texto: "", spoiler: false };
    var html = '<p class="sub">O que quem usa o app achou — amigos e ' +
      "também quem você não conhece. Comentário mostra nome e foto; " +
      "seja gentil e marque spoiler quando entregar o final.</p>";
    if (!servidorConfigurado()) {
      return html + '<div class="aviso"><strong>Servidor ainda não ' +
        "conectado nesta versão:</strong> os comentários públicos " +
        "aparecem quando o servidor estiver ligado. Nada de " +
        "comentário fingido por aqui.</div>";
    }
    if (!online()) {
      return html + '<div class="aviso"><strong>Comentários são de ' +
        "quem entrou com Google.</strong> Como visitante você não lê " +
        "nem comenta — é para não expor nome e foto de ninguém para " +
        "quem está de fora. Entre na aba Perfil para ler e comentar.</div>" +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="comentarios-entrar">Entrar com Google</button></div>';
    }
    var permissao = SY.podeComentar(
      { online: true, invisivel: S.perfil.invisivel });
    if (permissao.pode) {
      html += '<label class="campo" for="comentario-publico">Seu comentário</label>' +
        '<textarea id="comentario-publico" maxlength="' + SY.COMENTARIO_MAX +
        '" placeholder="O que você achou? Sem entregar o final, ou marque spoiler">' +
        esc(rascunho.texto) + "</textarea>" +
        '<label class="opcao-spoiler"><input type="checkbox" ' +
        'id="comentario-spoiler"' + (rascunho.spoiler ? " checked" : "") +
        "> Contém spoiler</label>" +
        '<p class="meta"><span id="contador-comentario">' +
        rascunho.texto.length + "</span>/" + SY.COMENTARIO_MAX + " letras</p>" +
        '<div id="erro-comentario"></div>' +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="enviar-comentario" data-id="' + esc(tituloId) + '"' +
        (comentarios.enviando ? " disabled" : "") + ">" +
        (comentarios.enviando ? "Enviando…" : "Comentar") + "</button></div>";
    } else {
      html += '<div class="aviso"><strong>Seu perfil está invisível, ' +
        "então você não comenta por enquanto</strong> — comentar mostra " +
        "seu nome e sua foto para todo mundo. Seus comentários antigos " +
        "também ficam escondidos dos outros enquanto o invisível " +
        "estiver ligado (você continua vendo e podendo apagar).</div>" +
        '<div class="linha-botoes"><button type="button" ' +
        'class="botao secundario" data-acao="comentarios-ir-perfil">' +
        "Desligar no Perfil</button></div>";
    }
    if (comentarios.tituloId !== tituloId ||
        comentarios.estado === "carregando" ||
        comentarios.estado === "inicial") {
      return html + '<div class="vazio"><strong>Carregando ' +
        "comentários…</strong>Buscando o que o pessoal achou.</div>";
    }
    if (comentarios.estado === "erro") {
      return html + '<div class="aviso"><strong>Não consegui carregar ' +
        "os comentários agora.</strong> " + esc(comentarios.erro) +
        '<div class="linha-botoes"><button type="button" class="botao" ' +
        'data-acao="tentar-comentarios">Tentar de novo</button></div></div>';
    }
    if (!comentarios.lista.length) {
      return html + '<div class="vazio"><strong>Ninguém comentou ' +
        "ainda. Seja o primeiro!</strong>Conte o que achou — sem " +
        "spoiler, ou marcando spoiler.</div>";
    }
    var temAmigos = comentarios.lista.some(function (c) {
      return c.amigo && !c.meu;
    });
    var temOutros = comentarios.lista.some(function (c) {
      return !c.amigo && !c.meu;
    });
    var separadores = temAmigos && temOutros;
    var grupoAtual = "";
    comentarios.lista.forEach(function (c) {
      var grupo = c.meu ? "meu" : (c.amigo ? "amigos" : "outros");
      if (separadores && grupo !== grupoAtual && grupo !== "meu") {
        html += '<h4 class="separador-comentarios">' +
          (grupo === "amigos" ? "Amigos" : "Outras pessoas") + "</h4>";
      }
      grupoAtual = grupo;
      html += cartaoComentarioHTML(c);
    });
    return html;
  }

  function enviarComentario(tituloId) {
    var campo = el("comentario-publico");
    var texto = campo ? campo.value.trim() : "";
    var erro = SY.validarComentarioPublico(texto);
    if (erro) { erroNaFolha("erro-comentario", erro); return; }
    if (!SY.podeComentar({ online: online(),
                           invisivel: S.perfil.invisivel }).pode) {
      erroNaFolha("erro-comentario",
        "Você não pode comentar agora: entre com Google e desligue o perfil invisível.");
      return;
    }
    comentarios.enviando = true;
    atualizarSecaoComentarios();
    api("title_comments", {
      method: "POST",
      prefer: "return=representation",
      body: {
        title_id: tituloId, author_id: meuId(), body: texto,
        spoiler: !!(el("comentario-spoiler") &&
                    el("comentario-spoiler").checked)
      }
    }).then(function () {
      comentarios.enviando = false;
      if (el("comentario-publico")) el("comentario-publico").value = "";
      recado("Comentário publicado!");
      return carregarComentarios(tituloId, true);
    }).then(function () {
      atualizarSecaoComentarios();
    }).catch(function (e) {
      comentarios.enviando = false;
      atualizarSecaoComentarios();
      erroNaFolha("erro-comentario", SY.mensagemErroSync(e));
    });
  }

  function salvarEdicaoComentario(comentarioId) {
    var campo = el("comentario-edicao");
    var texto = campo ? campo.value.trim() : "";
    var erro = SY.validarComentarioPublico(texto);
    if (erro) { erroNaFolha("erro-comentario-edicao", erro); return; }
    api("title_comments?id=eq." + encodeURIComponent(comentarioId) +
        "&author_id=eq." + encodeURIComponent(meuId()), {
      method: "PATCH",
      body: {
        body: texto,
        spoiler: !!(el("comentario-edicao-spoiler") &&
                    el("comentario-edicao-spoiler").checked)
      }
    }).then(function () {
      comentarios.editandoId = "";
      recado("Comentário atualizado.");
      return carregarComentarios(comentarios.tituloId, true);
    }).then(atualizarSecaoComentarios)
      .catch(function (e) {
        erroNaFolha("erro-comentario-edicao", SY.mensagemErroSync(e));
      });
  }

  function apagarComentario(comentarioId) {
    api("title_comments?id=eq." + encodeURIComponent(comentarioId) +
        "&author_id=eq." + encodeURIComponent(meuId()), {
      method: "DELETE"
    }).then(function () {
      comentarios.editandoId = "";
      comentarios.lista = comentarios.lista.filter(function (c) {
        return c.id !== comentarioId;
      });
      recado("Comentário apagado.");
      if (detalheId) abrirDetalhe(detalheId, true);
      return carregarComentarios(comentarios.tituloId, true);
    }).catch(function (e) { recado(SY.mensagemErroSync(e)); });
  }

  /* ---------------- detalhe do título ---------------- */
  function estrelasHTML() {
    var html = '<div class="estrelas" role="group" aria-label="Sua nota de 1 a 5 estrelas">';
    for (var i = 1; i <= 5; i++) {
      html += '<button type="button" class="' +
        (i <= estrelasEscolhidas ? "cheia" : "") +
        '" data-acao="estrela" data-valor="' + i + '" aria-label="' + i +
        (i === 1 ? " estrela" : " estrelas") + '" aria-pressed="' +
        (i === estrelasEscolhidas) + '">★</button>';
    }
    return html + "</div>";
  }

  function ondeAssistiuHTML(titulo) {
    return '<div class="chips" role="group" ' +
      'aria-label="Onde você assistiu?">' +
      L.opcoesOndeAssistiu(titulo, ondeAssistiuEscolhido)
        .map(function (opcao) {
          var marcado = ondeAssistiuEscolhido === opcao;
          return '<button type="button" class="chip' +
            (marcado ? " marcado" : "") +
            '" data-acao="onde-assistiu" data-valor="' + esc(opcao) +
            '" aria-pressed="' + marcado + '">' + esc(opcao) +
            "</button>";
        }).join("") + "</div>";
  }

  function progressoDetalheHTML(titulo) {
    if (!titulo || titulo.tipo !== "serie") return "";
    var prog = (S.listas.progresso || {})[titulo.id];
    return '<h3 class="secao">Continuar assistindo</h3>' +
      '<p class="sub">' + (prog
        ? "Você parou em: <b>" + esc(L.rotuloProgresso(prog)) + "</b>."
        : "Marque onde você parou nesta série.") + "</p>" +
      '<div class="grade-filtros">' +
      '<div><label class="campo" for="prog-temporada">Temporada</label>' +
      '<input type="number" id="prog-temporada" min="1" max="99" ' +
      'inputmode="numeric" value="' + (prog ? prog.temporada : 1) + '"></div>' +
      '<div><label class="campo" for="prog-episodio">Episódio</label>' +
      '<input type="number" id="prog-episodio" min="1" max="9999" ' +
      'inputmode="numeric" value="' + (prog ? prog.episodio : 1) + '"></div>' +
      "</div>" +
      '<div id="erro-progresso"></div>' +
      '<div class="linha-botoes">' +
      '<button type="button" class="botao" data-acao="progresso-salvar" ' +
      'data-id="' + esc(titulo.id) + '">Salvar onde parei</button>' +
      (prog
        ? '<button type="button" class="botao secundario" ' +
          'data-acao="progresso-proximo" data-id="' + esc(titulo.id) +
          '">Assisti o próximo</button>' +
          '<button type="button" class="botao secundario" ' +
          'data-acao="progresso-remover" data-id="' + esc(titulo.id) +
          '">Remover</button>'
        : "") +
      "</div>";
  }

  function abrirDetalhe(id, preservar) {
    var titulo = tituloPorId(id);
    if (!titulo && T && T.analisarId(id)) {
      /* Título real indicado por um amigo, ainda desconhecido
         neste aparelho: cria o esqueleto e busca o detalhe. */
      titulo = {
        id: id, titulo: "Título do catálogo real", tituloOriginal: "",
        tipo: T.analisarId(id).midia, ano: 0, minutos: 0, nota: 0,
        generos: [], humores: [], plataformas: [], plataformasExtras: [],
        avisos: [], tom: 220, sinopse: "", detalhe: "", capa: "",
        fundo: "", estreia: "", disponivelEm: "", fonte: "tmdb"
      };
      registrarTitulos([titulo]);
    }
    if (!titulo) {
      recado("Título não encontrado. Ele pode ter saído do catálogo.");
      return;
    }
    garantirDetalhe(titulo);
    /* Ao favoritar/marcar quero com o detalhe aberto, não perde
       o comentário da nota, o rascunho do comentário público,
       as estrelas, a aba escolhida nem a rolagem. */
    var mesmoTitulo = detalheId === id;
    if (!preservar || !mesmoTitulo) {
      detalheAba = "sinopse";
      comentarios.editandoId = "";
    }
    var comentarioDigitado = preservar && mesmoTitulo && el("comentario")
      ? el("comentario").value : null;
    var rascunhoPublico = preservar && mesmoTitulo
      ? rascunhoComentario() : { texto: "", spoiler: false };
    var estrelasDigitadas = preservar && mesmoTitulo
      ? estrelasEscolhidas : null;
    detalheId = id;
    var assistido = S.listas.assistidos[id];
    estrelasEscolhidas = estrelasDigitadas !== null
      ? estrelasDigitadas
      : (assistido ? assistido.estrelas : 0);
    if (!(preservar && mesmoTitulo)) {
      ondeAssistiuEscolhido = assistido
        ? L.sanearOndeAssistiu(assistido.ondeAssistiu) : "";
    }
    var quer = S.listas.quero.indexOf(id) >= 0;
    var favorito = S.listas.favoritos.indexOf(id) >= 0;
    var contagem = comentarios.estado === "ok" &&
        comentarios.tituloId === id
      ? " (" + (comentarios.lista.length >= 100
          ? "100+" : comentarios.lista.length) + ")" : "";
    var painelSinopse =
      (titulo.trailer
        ? '<div class="linha-botoes"><button type="button" class="botao" ' +
          'data-acao="trailer-abrir" data-id="' + esc(titulo.trailer) +
          '">▶ Assistir ao trailer</button></div>'
        : "") +
      '<p style="margin-top:12px">' +
      esc(titulo.sinopse || "Sinopse ainda não disponível na fonte.") +
      "</p>" +
      (titulo.fonte === "tmdb"
        ? '<p class="sub" style="margin-top:8px">Dados do TMDB; ' +
          "onde assistir via JustWatch. Confira na plataforma.</p>"
        : "") +
      (titulo.plataformasExtras && titulo.plataformasExtras.length
        ? '<p class="onde">Para alugar ou comprar: ' +
          titulo.plataformasExtras.map(function (plat) {
            return "<b>" + esc(plat) + "</b>";
          }).join(" · ") +
          " — o preço é conferido na plataforma; a fonte de dados " +
          "não informa preço, então não mostramos valor inventado.</p>"
        : "") +
      progressoDetalheHTML(titulo) +
      '<div class="linha-botoes">' +
      '<button type="button" class="botao' + (quer ? " secundario" : "") +
      '" data-acao="quero" data-id="' + id + '">' +
      (quer ? "Na minha lista ✓" : "Quero assistir") + "</button>" +
      '<button type="button" class="botao secundario" data-acao="favorito" ' +
      'data-id="' + id + '">' + (favorito ? "Favorito ♥" : "Favoritar") +
      "</button></div>" +
      '<h3 class="secao">Já assisti</h3>' +
      '<p class="sub">Sua nota ensina as indicações: nota alta aproxima ' +
      "títulos parecidos, nota baixa afasta.</p>" +
      '<div id="estrelas-caixa">' + estrelasHTML() + "</div>" +
      (assistido && L.fraseOndeAssistiu(assistido.ondeAssistiu)
        ? '<p class="meta">' +
          esc(L.fraseOndeAssistiu(assistido.ondeAssistiu)) + ".</p>" : "") +
      '<p class="campo">Onde você assistiu? (opcional)</p>' +
      '<div id="onde-assistiu-caixa">' + ondeAssistiuHTML(titulo) +
      "</div>" +
      '<label class="campo" for="comentario">Comentário curto da sua nota (opcional)</label>' +
      '<textarea id="comentario" maxlength="140" placeholder="Ex.: chorei no final">' +
      esc(comentarioDigitado !== null
        ? comentarioDigitado
        : (assistido ? assistido.comentario : "")) + "</textarea>" +
      '<div id="erro-detalhe"></div>' +
      '<div class="linha-botoes">' +
      '<button type="button" class="botao" data-acao="salvar-assistido" ' +
      'data-id="' + id + '">Salvar minha nota</button>' +
      (assistido
        ? '<button type="button" class="botao secundario" ' +
          'data-acao="remover-assistido" data-id="' + id +
          '">Tirar de Já assisti</button>'
        : "") +
      "</div>" +
      amigosQueAssistiramHTML(id) +
      '<h3 class="secao">Com os amigos</h3>' +
      '<div class="linha-botoes">' +
      '<button type="button" class="botao secundario" data-acao="abrir-indicar" ' +
      'data-id="' + id + '">Indicar para um amigo</button>' +
      '<button type="button" class="botao secundario" ' +
      'data-acao="abrir-criar-sessao" data-id="' + id +
      '">Criar sessão com este título</button></div>';
    abrirFolha(
      capaHTML(titulo, "detalhe") +
      '<h2 style="font-size:26px;margin-top:16px">' +
      esc(nomePrincipal(titulo)) + "</h2>" +
      nomeAlternativoHTML(titulo) +
      metaHTML(titulo) + ondeHTML(titulo) + selosHTML(titulo) +
      '<div class="segmentado" role="tablist" aria-label="Sinopse ou comentários">' +
      '<button type="button" role="tab" data-acao="detalhe-aba" ' +
      'data-valor="sinopse" aria-selected="' +
      (detalheAba === "sinopse") + '"' +
      (detalheAba === "sinopse" ? ' class="ativa"' : "") +
      ">Sinopse</button>" +
      '<button type="button" role="tab" id="aba-comentarios" ' +
      'data-acao="detalhe-aba" data-valor="comentarios" aria-selected="' +
      (detalheAba === "comentarios") + '"' +
      (detalheAba === "comentarios" ? ' class="ativa"' : "") +
      ">Comentários" + contagem + "</button></div>" +
      (detalheAba === "comentarios"
        ? '<div id="comentarios-caixa">' +
          comentariosHTML(id, rascunhoPublico) + "</div>"
        : painelSinopse),
      preservar
    );
    /* Carrega os comentários já na abertura (para a contagem
       da aba) e mantém a seção viva enquanto o detalhe está
       aberto: realtime quando o WebSocket está de pé, polling
       de reserva quando não está. */
    if (online()) {
      if (comentarios.tituloId !== id || comentarios.estado === "inicial" ||
          comentarios.estado === "erro") {
        carregarComentarios(id);
      }
      iniciarPollComentarios();
    }
  }

  function erroNaFolha(idCaixa, mensagem) {
    var caixa = el(idCaixa);
    if (caixa) {
      caixa.innerHTML = mensagem
        ? '<p class="erro" role="alert">' + esc(mensagem) + "</p>" : "";
    }
  }

  /* ---------------- indicar para amigo ---------------- */
  function abrirIndicar(tituloId, amigoRealPre) {
    var titulo = tituloPorId(tituloId);
    if (!titulo) return;
    indicarTituloId = tituloId;
    var mutuos = online() ? amigosMutuosIds() : [];
    if (!mutuos.length) {
      abrirFolha(
        '<h2 style="font-size:23px">Indicar “' +
        esc(nomePrincipal(titulo)) + "”</h2>" +
        '<div class="vazio"><strong>' +
        (online() ? "Você ainda não tem amigos mútuos"
                  : "Entre com Google para indicar") +
        "</strong>" +
        (online()
          ? "Indicação é só entre amigos mútuos: siga a pessoa " +
            "na aba Sessões e, quando ela seguir de volta, vocês " +
            "viram amigos e a indicação chega no telefone dela."
          : "Como visitante você explora o catálogo real e monta " +
            "suas listas. Indicar para um amigo pede conta e " +
            "amizade mútua.") +
        '</div><div class="linha-botoes">' +
        '<button type="button" class="botao secundario" ' +
        'data-acao="fechar-folha">Fechar</button>' +
        (online()
          ? '<button type="button" class="botao" data-acao="ir-amigos">' +
            "Adicionar amigos</button>"
          : "") +
        "</div>"
      );
      return;
    }
    abrirFolha(
      '<h2 style="font-size:23px">Indicar “' +
      esc(nomePrincipal(titulo)) + "”</h2>" +
      '<p class="sub">A indicação chega no telefone do amigo.</p>' +
      '<label class="campo" for="indicar-amigo">Para qual amigo?</label>' +
      '<select id="indicar-amigo">' + mutuos.map(function (id) {
        return '<option value="real:' + esc(id) + '"' +
          (amigoRealPre === id ? " selected" : "") + ">" +
          esc(nomePessoa(id)) + "</option>";
      }).join("") + "</select>" +
      '<label class="campo" for="indicar-recado">Recado (opcional)</label>' +
      '<textarea id="indicar-recado" maxlength="140" ' +
      'placeholder="Ex.: esse é a sua cara, confia"></textarea>' +
      '<div id="erro-indicar"></div>' +
      '<div class="linha-botoes">' +
      '<button type="button" class="botao secundario" data-acao="fechar-folha">Cancelar</button>' +
      '<button type="button" class="botao" data-acao="enviar-indicacao">Enviar indicação</button>' +
      "</div>"
    );
  }

  /* Indicar a partir do cartão do amigo: escolhe o título primeiro. */
  function abrirIndicarParaAmigo(amigoId) {
    var titulos = titulosParaEscolher();
    abrirFolha(
      '<h2 style="font-size:23px">Indicar para ' + esc(nomePessoa(amigoId)) + "</h2>" +
      '<label class="campo" for="indicar-titulo">Filme ou série</label>' +
      '<select id="indicar-titulo">' + titulos.map(function (titulo) {
        return '<option value="' + titulo.id + '">' +
          esc(nomePrincipal(titulo)) +
          (titulo.ano ? " (" + titulo.ano + ")" : "") + "</option>";
      }).join("") + "</select>" +
      '<label class="campo" for="indicar-recado">Recado (opcional)</label>' +
      '<textarea id="indicar-recado" maxlength="140" ' +
      'placeholder="Ex.: esse é a sua cara, confia"></textarea>' +
      '<div id="erro-indicar"></div>' +
      '<div class="linha-botoes">' +
      '<button type="button" class="botao secundario" data-acao="fechar-folha">Cancelar</button>' +
      '<button type="button" class="botao" data-acao="enviar-indicacao-amigo" ' +
      'data-id="' + esc(amigoId) + '">Enviar indicação</button>' +
      "</div>"
    );
  }

  function enviarIndicacaoReal(amigoId, tituloId, recadoTexto) {
    return api("recommendations", {
      method: "POST",
      body: {
        sender_id: meuId(), recipient_id: amigoId,
        title_id: tituloId, message: recadoTexto
      }
    }).then(function () {
      fecharFolha();
      recado("Indicação enviada para " + nomePessoa(amigoId) + "!");
      return carregarRemoto();
    }).then(atualizarTelaAposSync)
      .catch(function (e) {
        erroNaFolha("erro-indicar", SY.mensagemErroSync(e));
      });
  }

  /* ---------------- criar sessão e chat ---------------- */
  function abrirCriarSessao(tituloPre) {
    if (tituloPre) sessaoRascunho.tituloId = tituloPre;
    if (!sessaoRascunho.data) sessaoRascunho.data = dataISO(1);
    var mutuos = online() ? amigosMutuosIds() : [];
    if (!online() || !mutuos.length) {
      abrirFolha(
        '<h2 style="font-size:23px">Criar sessão combinada</h2>' +
        '<div class="vazio"><strong>' +
        (online() ? "Você ainda não tem amigos mútuos"
                  : "Entre com Google para criar sessão") +
        "</strong>" +
        (online()
          ? "Sessão combinada é com amigos mútuos: siga a pessoa " +
            "na aba Sessões e, quando ela seguir de volta, vocês " +
            "viram amigos e dá para convidar."
          : "Como visitante você explora o catálogo real e monta " +
            "suas listas. Sessão combinada e chat pedem conta e " +
            "amigos mútuos.") +
        '</div><div class="linha-botoes">' +
        '<button type="button" class="botao secundario" ' +
        'data-acao="fechar-folha">Fechar</button>' +
        (online()
          ? '<button type="button" class="botao" data-acao="ir-amigos">' +
            "Adicionar amigos</button>"
          : "") +
        "</div>"
      );
      return;
    }
    var titulos = titulosParaEscolher();
    abrirFolha(
      '<h2 style="font-size:23px">Criar sessão combinada</h2>' +
      '<p class="sub">Escolha o título, o dia e a hora. Cada um assiste ' +
      "na sua casa, dando play junto.</p>" +
      '<label class="campo" for="sessao-titulo">Filme ou série</label>' +
      '<select id="sessao-titulo"><option value="">Escolha um título</option>' +
      titulos.map(function (titulo) {
        return '<option value="' + titulo.id + '"' +
          (sessaoRascunho.tituloId === titulo.id ? " selected" : "") + ">" +
          esc(nomePrincipal(titulo)) +
          (titulo.ano ? " (" + titulo.ano + ")" : "") + "</option>";
      }).join("") + "</select>" +
      '<div class="grade-filtros">' +
      '<div><label class="campo" for="sessao-data">Dia</label>' +
      '<input type="date" id="sessao-data" min="' + dataISO(0) +
      '" value="' + esc(sessaoRascunho.data) + '"></div>' +
      '<div><label class="campo" for="sessao-hora">Hora</label>' +
      '<input type="time" id="sessao-hora" value="' +
      esc(sessaoRascunho.hora || "20:00") + '"></div></div>' +
      '<h3 class="secao">Convidar amigos mútuos</h3>' +
      '<div class="chips">' + mutuos.map(function (id) {
        var marcado = sessaoAmigosEscolhidos.indexOf(id) >= 0;
        return '<button type="button" class="chip' +
          (marcado ? " marcado" : "") +
          '" data-acao="chip-amigo-sessao" data-valor="' + esc(id) +
          '" aria-pressed="' + marcado + '">' + esc(nomePessoa(id)) +
          "</button>";
      }).join("") + "</div>" +
      '<div id="erro-sessao"></div>' +
      '<div class="linha-botoes">' +
      '<button type="button" class="botao secundario" data-acao="fechar-folha">Cancelar</button>' +
      '<button type="button" class="botao" data-acao="criar-sessao">Criar sessão</button>' +
      "</div>"
    );
  }

  function criarSessaoReal(dados) {
    var comecaEm = new Date(dados.data + "T" + dados.hora + ":00");
    if (isNaN(comecaEm.getTime())) {
      erroNaFolha("erro-sessao", "O dia e a hora não parecem válidos.");
      return;
    }
    api("watch_sessions", {
      method: "POST",
      prefer: "return=representation",
      body: {
        host_id: meuId(), title_id: dados.tituloId,
        starts_at: comecaEm.toISOString()
      }
    }).then(function (linhas) {
      var sessao = linhas && linhas[0];
      if (!sessao || !sessao.id) throw new Error("sessão sem id");
      var membros = [{ session_id: sessao.id, user_id: meuId(), status: "confirmed" }]
        .concat(dados.amigos.map(function (id) {
          return { session_id: sessao.id, user_id: id, status: "invited" };
        }));
      return api("session_members", { method: "POST", body: membros })
        .catch(function (e) {
          // não deixa sessão órfã sem convidados no servidor
          return api("watch_sessions?id=eq." + encodeURIComponent(sessao.id),
            { method: "DELETE" }).then(function () { throw e; },
            function () { throw e; });
        });
    }).then(function () {
      sessaoAmigosEscolhidos = [];
      fecharFolha();
      recado("Sessão criada! Convites enviados aos amigos.");
      return carregarRemoto();
    }).then(function () {
      irParaAba("sessoes");
    }).catch(function (e) {
      erroNaFolha("erro-sessao", SY.mensagemErroSync(e));
    });
  }

  function abrirChat(sessaoId) {
    var remota = online() ? sessaoRemotaPorId(sessaoId) : null;
    if (!remota) { recado("Sessão não encontrada."); return; }
    chatSessaoId = sessaoId;
    chatRemota = true;
    var tituloR = tituloPorId(remota.tituloId);
    var nomes = remota.membros.map(function (m) {
      return nomePessoa(m.id);
    });
    abrirFolha(
      '<h2 style="font-size:23px">Chat da sessão</h2>' +
      '<p class="sub">' + esc(tituloR ? nomePrincipal(tituloR) : "Título") +
      " · " + formatarData(remota.data) + " às " + esc(remota.hora) +
      " · com " + nomes.map(esc).join(", ") + "</p>" +
      '<div id="chat-caixa">' + chatRemotoHTML(sessaoId) + "</div>" +
      '<div id="erro-chat"></div>' +
      '<div class="enviar-chat">' +
      '<input type="text" id="chat-texto" maxlength="500" ' +
      'placeholder="Escreva para a sessão" aria-label="Mensagem para a sessão">' +
      '<button type="button" class="botao" data-acao="enviar-chat">Enviar</button>' +
      "</div>"
    );
  }

  /* ---------------- navegação e desenho geral ---------------- */
  function desenhar() {
    var conteudo = el("conteudo");
    if (abaAtual === "indicacoes") conteudo.innerHTML = renderIndicacoes();
    else if (abaAtual === "buscar") conteudo.innerHTML = renderBuscar();
    else if (abaAtual === "lancamentos") {
      conteudo.innerHTML = renderLancamentos();
    }
    else if (abaAtual === "sessoes") conteudo.innerHTML = renderSessoes();
    else conteudo.innerHTML = renderPerfil();
    var botoes = document.querySelectorAll("#navegacao button");
    botoes.forEach(function (botao) {
      botao.classList.toggle("ativa", botao.dataset.aba === abaAtual);
    });
  }
  function irParaAba(aba) {
    abaAtual = aba;
    desenhar();
    window.scrollTo(0, 0);
  }

  /* ---------------- ações ---------------- */
  function alternarNaLista(lista, id) {
    var indice = lista.indexOf(id);
    if (indice >= 0) { lista.splice(indice, 1); return false; }
    lista.push(id);
    return true;
  }

  function acao(nome, alvo) {
    var id = alvo && alvo.dataset ? alvo.dataset.id : "";
    var valor = alvo && alvo.dataset ? alvo.dataset.valor : "";

    if (nome === "entrar-visitante") {
      S.entrou = true;
      salvar();
      el("entrada").classList.remove("aberta");
      if (!S.comecoFeito) abrirComeco(false);
      desenhar();
      recado("Bem-vindo(a) ao Bora de Filme!");
    }
    else if (nome === "conta-google") iniciarLogin();
    else if (nome === "fechar-folha") {
      if (retornoDetalheId) {
        var voltarPara = retornoDetalheId;
        retornoDetalheId = null;
        detalheId = voltarPara;
        detalheAba = "comentarios";
        abrirDetalhe(voltarPara, true);
      } else fecharFolha();
    }
    else if (nome === "chip") {
      var grupo = alvo.dataset.grupo;
      if (!rascunhoPerfil) return;
      if (["generos", "plataformas", "companhia", "restricoes",
           "faixaEtaria"].indexOf(grupo) < 0) return;
      if (grupo === "faixaEtaria") {
        rascunhoPerfil.faixaEtaria = L.normalizarFaixaEtaria(valor);
      } else if (grupo === "companhia") {
        rascunhoPerfil.companhia =
          L.normalizarCompanhias(rascunhoPerfil.companhia);
        alternarNaLista(rascunhoPerfil.companhia, valor);
      } else {
        alternarNaLista(rascunhoPerfil[grupo], valor);
      }
      renderComeco();
    }
    else if (nome === "comeco-pular") {
      S.comecoFeito = true;
      salvar();
      /* Pular NÃO sobe nada: subir o perfil vazio daqui era o
         que apagava o gosto salvo no servidor. */
      fecharComeco();
      desenhar();
      recado("Sem problema: dá para contar seu gosto depois, no Perfil.");
    }
    else if (nome === "comeco-cancelar") cancelarEdicaoPerfil();
    else if (nome === "comeco-salvar") {
      S.perfil.generos = rascunhoPerfil.generos.slice();
      S.perfil.plataformas = rascunhoPerfil.plataformas.slice();
      S.perfil.companhia = rascunhoPerfil.companhia.slice();
      S.perfil.restricoes = rascunhoPerfil.restricoes.slice();
      S.perfil.faixaEtaria =
        L.normalizarFaixaEtaria(rascunhoPerfil.faixaEtaria);
      S.comecoFeito = true;
      S.perfilAtualizadoEm = new Date().toISOString();
      salvar();
      agendarSubida();
      fecharComeco();
      desenhar();
      recado("Gosto salvo! As indicações já se ajustaram.");
    }
    else if (nome === "editar-gosto") abrirComeco(true);
    else if (nome === "ir-amigos") {
      irParaAba("sessoes");
      var campoAmigo = el("busca-amigo-texto");
      if (campoAmigo) {
        if (campoAmigo.scrollIntoView) {
          campoAmigo.scrollIntoView({ block: "center" });
        }
        if (campoAmigo.focus) campoAmigo.focus();
      }
    }
    else if (nome === "humor") {
      S.humor = valor;
      salvar();
      desenhar();
    }
    else if (nome === "abrir-detalhe") abrirDetalhe(id);
    else if (nome === "quero") {
      var entrou = alternarNaLista(S.listas.quero, id);
      salvar();
      agendarSubida();
      desenhar();
      if (detalheId === id) abrirDetalhe(id, true);
      recado(entrou ? "Adicionado a Quero assistir."
                    : "Tirado de Quero assistir.");
    }
    else if (nome === "favorito") {
      var fav = alternarNaLista(S.listas.favoritos, id);
      salvar();
      agendarSubida();
      desenhar();
      if (detalheId === id) abrirDetalhe(id, true);
      recado(fav ? "Favoritado ♥" : "Tirado dos Favoritos.");
    }
    else if (nome === "estrela") {
      estrelasEscolhidas = Number(valor);
      var caixa = el("estrelas-caixa");
      if (caixa) caixa.innerHTML = estrelasHTML();
      erroNaFolha("erro-detalhe", "");
    }
    else if (nome === "onde-assistiu") {
      ondeAssistiuEscolhido = ondeAssistiuEscolhido === valor
        ? "" : L.sanearOndeAssistiu(valor);
      var caixaOnde = el("onde-assistiu-caixa");
      var tituloOnde = detalheId ? tituloPorId(detalheId) : null;
      if (caixaOnde && tituloOnde) {
        caixaOnde.innerHTML = ondeAssistiuHTML(tituloOnde);
      }
    }
    else if (nome === "salvar-assistido") {
      var comentario = (el("comentario") ? el("comentario").value : "").trim();
      var erro = L.validarAvaliacao(estrelasEscolhidas, comentario);
      if (erro) { erroNaFolha("erro-detalhe", erro); return; }
      S.listas.assistidos[id] = {
        estrelas: estrelasEscolhidas, comentario: comentario,
        ondeAssistiu: L.sanearOndeAssistiu(ondeAssistiuEscolhido),
        atualizadoEm: new Date().toISOString()
      };
      var indiceQuero = S.listas.quero.indexOf(id);
      if (indiceQuero >= 0) S.listas.quero.splice(indiceQuero, 1);
      if (S.listas.progresso) delete S.listas.progresso[id];
      salvar();
      agendarSubida();
      fecharFolha();
      desenhar();
      recado("Nota salva! As indicações aprenderam com ela.");
    }
    else if (nome === "remover-assistido") {
      delete S.listas.assistidos[id];
      salvar();
      agendarSubida();
      fecharFolha();
      desenhar();
      recado("Tirado de Já assisti.");
    }
    else if (nome === "remover-quero") {
      alternarNaLista(S.listas.quero, id);
      salvar(); agendarSubida(); desenhar();
      recado("Tirado de Quero assistir.");
    }
    else if (nome === "remover-favorito") {
      alternarNaLista(S.listas.favoritos, id);
      salvar(); agendarSubida(); desenhar();
      recado("Tirado dos Favoritos.");
    }
    else if (nome === "abrir-indicar") abrirIndicar(id);
    else if (nome === "enviar-indicacao") {
      var escolha = el("indicar-amigo") ? el("indicar-amigo").value : "";
      var recadoTexto = (el("indicar-recado") ? el("indicar-recado").value : "").trim();
      var erroInd = L.validarIndicacao(escolha, recadoTexto);
      if (erroInd) { erroNaFolha("erro-indicar", erroInd); return; }
      if (escolha.indexOf("real:") !== 0) {
        erroNaFolha("erro-indicar",
          "Escolha um amigo mútuo para receber a indicação.");
        return;
      }
      enviarIndicacaoReal(escolha.slice(5), indicarTituloId, recadoTexto);
    }
    else if (nome === "abrir-indicar-amigo") {
      abrirIndicarParaAmigo(id);
    }
    else if (nome === "enviar-indicacao-amigo") {
      var tituloEscolhido = el("indicar-titulo")
        ? el("indicar-titulo").value : "";
      var recadoAmigo = (el("indicar-recado")
        ? el("indicar-recado").value : "").trim();
      var erroAmigo = L.validarIndicacao(id, recadoAmigo);
      if (!tituloEscolhido) {
        erroNaFolha("erro-indicar", "Escolha o filme ou a série.");
        return;
      }
      if (erroAmigo) { erroNaFolha("erro-indicar", erroAmigo); return; }
      enviarIndicacaoReal(id, tituloEscolhido, recadoAmigo);
    }
    else if (nome === "abrir-criar-sessao") {
      sessaoAmigosEscolhidos = [];
      abrirCriarSessao(id || "");
    }
    else if (nome === "chip-amigo-sessao") {
      var marcado = alternarNaLista(sessaoAmigosEscolhidos, valor);
      alvo.classList.toggle("marcado", marcado);
      alvo.setAttribute("aria-pressed", String(marcado));
    }
    else if (nome === "criar-sessao") {
      var dados = {
        tituloId: el("sessao-titulo") ? el("sessao-titulo").value : "",
        data: el("sessao-data") ? el("sessao-data").value : "",
        hora: el("sessao-hora") ? el("sessao-hora").value : "",
        amigos: sessaoAmigosEscolhidos.slice()
      };
      var erroSessao = L.validarSessao(dados, dataISO(0));
      if (erroSessao) { erroNaFolha("erro-sessao", erroSessao); return; }
      if (!online()) {
        erroNaFolha("erro-sessao",
          "Entre com Google para criar uma sessão com amigos.");
        return;
      }
      sessaoRascunho = { tituloId: "", data: "", hora: "20:00" };
      criarSessaoReal(dados);
    }
    else if (nome === "confirmar-presenca") {
      var remota = online() ? sessaoRemotaPorId(id) : null;
      if (remota) {
        var novoStatus = remota.confirmado ? "declined" : "confirmed";
        api("session_members?session_id=eq." + encodeURIComponent(id) +
            "&user_id=eq." + encodeURIComponent(meuId()), {
          method: "PATCH", body: { status: novoStatus }
        }).then(function () {
          recado(novoStatus === "confirmed"
            ? "Presença confirmada. Bora de filme!"
            : "Presença cancelada.");
          return carregarRemoto();
        }).then(atualizarTelaAposSync)
          .catch(function (e) { recado(SY.mensagemErroSync(e)); });
        return;
      }
      recado("Sessão não encontrada.");
    }
    else if (nome === "abrir-chat") abrirChat(id);
    else if (nome === "enviar-chat") {
      var texto = (el("chat-texto") ? el("chat-texto").value : "").trim();
      var erroChat = L.validarMensagem(texto);
      if (erroChat) { erroNaFolha("erro-chat", erroChat); return; }
      if (chatRemota && online()) {
        var sessaoAlvo = chatSessaoId;
        api("session_messages", {
          method: "POST",
          body: { session_id: sessaoAlvo, sender_id: meuId(), body: texto }
        }).then(function () {
          if (el("chat-texto")) el("chat-texto").value = "";
          erroNaFolha("erro-chat", "");
          return carregarRemoto();
        }).then(atualizarTelaAposSync)
          .catch(function (e) {
            erroNaFolha("erro-chat", SY.mensagemErroSync(e));
          });
        return;
      }
      erroNaFolha("erro-chat",
        "Entre com Google para conversar no chat da sessão.");
    }
    else if (nome === "detalhe-aba") {
      detalheAba = valor === "comentarios" ? "comentarios" : "sinopse";
      if (detalheId) abrirDetalhe(detalheId, true);
    }
    else if (nome === "enviar-comentario") enviarComentario(id);
    else if (nome === "tentar-comentarios") {
      if (detalheId) carregarComentarios(detalheId);
    }
    else if (nome === "revelar-spoiler") {
      comentarios.revelados[id] = true;
      atualizarSecaoComentarios();
    }
    else if (nome === "editar-comentario") {
      comentarios.editandoId = id;
      atualizarSecaoComentarios();
      var campoEdicao = el("comentario-edicao");
      if (campoEdicao && campoEdicao.focus) campoEdicao.focus();
    }
    else if (nome === "cancelar-edicao-comentario") {
      comentarios.editandoId = "";
      atualizarSecaoComentarios();
    }
    else if (nome === "salvar-edicao-comentario") {
      salvarEdicaoComentario(id);
    }
    else if (nome === "apagar-comentario") {
      abrirFolha(
        '<h2 style="font-size:23px">Apagar seu comentário?</h2>' +
        '<p style="margin-top:10px">Ele some para todo mundo e não ' +
        "tem como desfazer.</p>" +
        '<div class="linha-botoes">' +
        '<button type="button" class="botao secundario" ' +
        'data-acao="voltar-detalhe">Cancelar</button>' +
        '<button type="button" class="botao perigo" ' +
        'data-acao="confirmar-apagar-comentario" data-id="' + esc(id) +
        '">Apagar comentário</button></div>'
      );
    }
    else if (nome === "confirmar-apagar-comentario") {
      detalheAba = "comentarios";
      apagarComentario(id);
    }
    else if (nome === "voltar-detalhe") {
      if (detalheId) abrirDetalhe(detalheId, true);
      else fecharFolha();
    }
    else if (nome === "denunciar-comentario") {
      retornoDetalheId = detalheId;
      acao("denunciar", alvo);
    }
    else if (nome === "bloquear-comentario") {
      retornoDetalheId = detalheId;
      acao("bloquear", alvo);
    }
    else if (nome === "comentarios-entrar") {
      fecharFolha();
      iniciarLogin();
    }
    else if (nome === "comentarios-ir-perfil") {
      fecharFolha();
      irParaAba("perfil");
    }
    else if (nome === "limpar-filtros") {
      filtros = { busca: "", tipo: "", genero: "", ano: "", duracao: "",
                  plataforma: "", notaMinima: "", humor: "", tempo: "" };
      desenhar();
    }
    else if (nome === "catalogo-tentar") {
      if (abaAtual === "lancamentos") {
        lancamentosRemoto.estado = "inicial";
        garantirLancamentos(true);
      } else if (abaAtual === "buscar" &&
                 String(filtros.busca || "").trim().length >= 2) {
        buscaRemota.estado = "inicial";
        garantirBusca(filtros.busca);
      } else {
        catalogoRemoto.estado = "inicial";
        garantirRecomendados(true);
      }
      desenhar();
      recado("Tentando o catálogo real de novo…");
    }
    else if (nome === "amizades-perfil") {
      if (["solicitacoes", "seguidores", "seguindo"].indexOf(valor) >= 0) {
        amizadesPerfil = valor;
        desenhar();
      }
    }
    else if (nome === "lista-perfil") {
      listaPerfil = valor;
      desenhar();
    }
    else if (nome === "alternar-invisivel") {
      S.perfil.invisivel = !S.perfil.invisivel;
      S.perfilAtualizadoEm = new Date().toISOString();
      salvar();
      agendarSubida();
      desenhar();
      recado(S.perfil.invisivel
        ? "Perfil invisível ligado: ninguém vê o que você assiste."
        : "Perfil invisível desligado.");
    }
    else if (nome === "apagar-dados") {
      abrirFolha(
        '<h2 style="font-size:23px">Apagar meus dados locais?</h2>' +
        '<p style="margin-top:10px">Isso apaga seu gosto, suas listas, ' +
        "notas, indicações e sessões salvos <strong>neste aparelho</strong>" +
        (AUTH ? " e sai da sua conta aqui. O que já sincronizou continua " +
          "guardado na sua conta no servidor" : "") +
        ". Não tem como desfazer.</p>" +
        '<div class="linha-botoes">' +
        '<button type="button" class="botao secundario" data-acao="fechar-folha">Cancelar</button>' +
        '<button type="button" class="botao perigo" data-acao="confirmar-apagar">Apagar tudo</button>' +
        "</div>"
      );
    }
    else if (nome === "confirmar-apagar") {
      pararSync();
      AUTH = null;
      salvarAuth();
      REMOTE = estadoRemotoPadrao();
      try {
        localStorage.removeItem(CHAVE);
        localStorage.removeItem(LOGIN_KEY);
      } catch (e) { /* segue */ }
      S = estadoPadrao();
      catalogoRemoto = { estado: "inicial", chave: "", titulos: [],
                         erro: "", aviso: "" };
      buscaRemota = { estado: "inicial", termo: "", titulos: [], erro: "" };
      lancamentosRemoto = { estado: "inicial", chave: "", dados: null,
                            erro: "" };
      abaAtual = "indicacoes";
      listaPerfil = "quero";
      amizadesPerfil = "solicitacoes";
      fecharFolha();
      renderEntrada();
      desenhar();
      recado("Dados locais apagados.");
    }
    else if (nome === "sincronizar-agora") {
      recado("Sincronizando…");
      sincronizarTudo().then(function (ok) {
        if (ok) recado("Tudo sincronizado!");
      });
    }
    else if (nome === "sair-conta") {
      abrirFolha(
        '<h2 style="font-size:23px">Sair da conta?</h2>' +
        '<p style="margin-top:10px">Suas listas continuam neste aparelho ' +
        "e na sua conta. Você volta a usar como visitante e pode entrar " +
        "de novo quando quiser.</p>" +
        '<div class="linha-botoes">' +
        '<button type="button" class="botao secundario" data-acao="fechar-folha">Cancelar</button>' +
        '<button type="button" class="botao perigo" data-acao="confirmar-sair">Sair da conta</button>' +
        "</div>"
      );
    }
    else if (nome === "confirmar-sair") sairDaConta();
    else if (nome === "buscar-amigos") buscarAmigosNome();
    else if (nome === "buscar-amigo-email") buscarAmigoEmail();
    else if (nome === "seguir") alternarSeguir(id);
    else if (nome === "ver-pessoa") abrirPessoa(id);
    else if (nome === "bloquear") {
      abrirFolha(
        '<h2 style="font-size:23px">Bloquear ' + esc(nomePessoa(id)) + "?</h2>" +
        '<p style="margin-top:10px">Vocês deixam de se ver no app, ' +
        "param de se seguir e qualquer compartilhamento de WhatsApp " +
        "entre vocês é revogado na hora.</p>" +
        '<div class="linha-botoes">' +
        '<button type="button" class="botao secundario" data-acao="fechar-folha">Cancelar</button>' +
        '<button type="button" class="botao perigo" data-acao="confirmar-bloquear" ' +
        'data-id="' + esc(id) + '">Bloquear</button></div>'
      );
    }
    else if (nome === "confirmar-bloquear") bloquearPessoa(id);
    else if (nome === "desbloquear") desbloquearPessoa(id);
    else if (nome === "denunciar") {
      abrirFolha(
        '<h2 style="font-size:23px">Denunciar ' + esc(nomePessoa(id)) + "</h2>" +
        '<p class="sub">Conte o que aconteceu. A denúncia é sigilosa: ' +
        "a pessoa não fica sabendo quem denunciou.</p>" +
        '<label class="campo" for="denuncia-motivo">Motivo</label>' +
        '<textarea id="denuncia-motivo" maxlength="500" ' +
        'placeholder="Ex.: mandou recado ofensivo na indicação"></textarea>' +
        '<div id="erro-denuncia"></div>' +
        '<div class="linha-botoes">' +
        '<button type="button" class="botao secundario" data-acao="fechar-folha">Cancelar</button>' +
        '<button type="button" class="botao" data-acao="enviar-denuncia" ' +
        'data-id="' + esc(id) + '">Enviar denúncia</button></div>'
      );
    }
    else if (nome === "enviar-denuncia") enviarDenuncia(id);
    else if (nome === "wa-consentir") consentirWhatsApp(id);
    else if (nome === "wa-revogar") revogarWhatsApp(id);
    else if (nome === "wa-abrir") {
      var urlWa = SY.urlWhatsApp(REMOTE.waContacts[id] || "");
      if (urlWa) abrirExterno(urlWa);
      else recado("O número dessa pessoa não está disponível agora.");
    }
    else if (nome === "wa-salvar-numero") salvarMeuWhatsApp();
    else if (nome === "wa-remover-numero") removerMeuWhatsApp();
    else if (nome === "tempo") {
      S.tempo = L.normalizarTempo(valor);
      salvar();
      desenhar();
    }
    else if (nome === "saiu-fechar") {
      S.saiuPendentes = [];
      salvar();
      desenhar();
    }
    else if (nome === "novidades-fechar") {
      S.matchesConhecidos = matchesAtuais().map(function (m) {
        return m.chave;
      });
      salvar();
      desenhar();
    }
    else if (nome === "roleta-abrir") abrirRoleta();
    else if (nome === "roleta-girar") girarRoleta();
    else if (nome === "match-abrir") {
      S.matchesConhecidos = matchesAtuais().map(function (m) {
        return m.chave;
      });
      salvar();
      abrirMatch();
    }
    else if (nome === "match-curtir") {
      if (S.listas.quero.indexOf(id) < 0) S.listas.quero.push(id);
      salvar();
      agendarSubida();
      var novosMatches = matchesAtuais().filter(function (m) {
        return m.id === id;
      });
      if (novosMatches.length) {
        S.matchesConhecidos = matchesAtuais().map(function (m) {
          return m.chave;
        });
        salvar();
        recado("💘 Match com " + novosMatches[0].nome +
          "! Vocês querem ver o mesmo título.");
      } else {
        recado("Curtido! Entrou no seu “quero assistir”.");
      }
      abrirFolha(folhaMatchHTML(), true);
      ligarDeslizeMatch();
      desenhar();
    }
    else if (nome === "match-pular") {
      if ((S.matchPulados || []).indexOf(id) < 0) {
        S.matchPulados.push(id);
      }
      salvar();
      agendarSubida();
      abrirFolha(folhaMatchHTML(), true);
      ligarDeslizeMatch();
    }
    else if (nome === "trailer-abrir") {
      var trailer = T ? T.trailerSeguro(id) : "";
      if (trailer) abrirExterno(trailer);
      else recado("Trailer não disponível para este título.");
    }
    else if (nome === "progresso-salvar") {
      var prog = L.sanearProgresso({
        temporada: el("prog-temporada") ? el("prog-temporada").value : "",
        episodio: el("prog-episodio") ? el("prog-episodio").value : "",
        atualizadoEm: new Date().toISOString()
      });
      if (!prog) {
        erroNaFolha("erro-progresso",
          "Confira a temporada e o episódio (números a partir de 1).");
        return;
      }
      if (!S.listas.progresso) S.listas.progresso = {};
      S.listas.progresso[id] = prog;
      salvar();
      agendarSubida();
      desenhar();
      if (detalheId === id) abrirDetalhe(id, true);
      recado("Guardado: " + L.rotuloProgresso(prog) + ".");
    }
    else if (nome === "progresso-proximo") {
      var atual = (S.listas.progresso || {})[id];
      if (!atual) return;
      S.listas.progresso[id] = {
        temporada: atual.temporada,
        episodio: atual.episodio + 1,
        atualizadoEm: new Date().toISOString()
      };
      salvar();
      agendarSubida();
      desenhar();
      if (detalheId === id) abrirDetalhe(id, true);
      recado("Agora você está em: " +
        L.rotuloProgresso(S.listas.progresso[id]) + ".");
    }
    else if (nome === "progresso-remover") {
      if (S.listas.progresso) delete S.listas.progresso[id];
      salvar();
      agendarSubida();
      desenhar();
      if (detalheId === id) abrirDetalhe(id, true);
      recado("Progresso removido.");
    }
    else if (nome === "alternar-avisos") {
      if (S.avisosAtivos) {
        S.avisosAtivos = false;
        salvar();
        sincronizarTokenPush();
        desenhar();
        recado("Avisos push desligados neste aparelho.");
      } else if (window.AndroidBridge &&
                 window.AndroidBridge.requestNotificationPermission) {
        window.AndroidBridge.requestNotificationPermission();
      } else {
        /* Versão web sem ponte nativa: registra a escolha e
           avisa a limitação, sem fingir push. */
        S.avisosAtivos = true;
        salvar();
        sincronizarTokenPush();
        desenhar();
        recado("Avisos ligados aqui. Push com o app fechado " +
          "depende da configuração do Firebase.");
      }
    }
    else if (nome === "desafio-comecar") {
      S.desafioInicio = dataISO(0);
      S.desafioAtualizadoEm = new Date().toISOString();
      salvar();
      agendarSubida();
      desenhar();
      recado("Desafio começado! 30 filmes em 30 dias. 🎬");
    }
    else if (nome === "lista-criar") criarListaCompartilhada();
    else if (nome === "lista-adicionar-item") {
      var campoItem = el("lista-item-" + id);
      var tituloItem = campoItem ? campoItem.value : "";
      if (!tituloItem) {
        recado("Adicione um título ao seu “quero assistir” primeiro.");
        return;
      }
      api("shared_list_items", {
        method: "POST",
        body: { list_id: id, title_id: tituloItem, added_by: meuId() }
      }).then(function () {
        recado("Título adicionado à lista compartilhada!");
        return carregarRemoto();
      }).then(atualizarTelaAposSync)
        .catch(function (e) { recado(SY.mensagemErroSync(e)); });
    }
    else if (nome === "lista-remover-item") {
      api("shared_list_items?list_id=eq." + encodeURIComponent(id) +
          "&title_id=eq." + encodeURIComponent(valor), {
        method: "DELETE"
      }).then(function () {
        recado("Título removido da lista.");
        return carregarRemoto();
      }).then(atualizarTelaAposSync)
        .catch(function (e) { recado(SY.mensagemErroSync(e)); });
    }
    else if (nome === "lista-convidar") {
      var campoConvite = el("lista-convidar-" + id);
      var convidado = campoConvite ? campoConvite.value : "";
      if (!convidado) return;
      api("shared_list_members", {
        method: "POST",
        body: { list_id: id, user_id: convidado }
      }).then(function () {
        recado("Amigo convidado para a lista!");
        return carregarRemoto();
      }).then(atualizarTelaAposSync)
        .catch(function (e) { recado(SY.mensagemErroSync(e)); });
    }
    else if (nome === "marcar-indicacoes-lidas") {
      api("recommendations?recipient_id=eq." + encodeURIComponent(meuId()) +
          "&read_at=is.null", {
        method: "PATCH",
        body: { read_at: new Date().toISOString() }
      }).then(function () {
        return carregarRemoto();
      }).then(atualizarTelaAposSync)
        .catch(function (e) { recado(SY.mensagemErroSync(e)); });
    }
  }

  /* ---------------- eventos ---------------- */
  document.addEventListener("click", function (evento) {
    var alvoAba = evento.target.closest
      ? evento.target.closest("#navegacao button[data-aba]") : null;
    if (alvoAba) { irParaAba(alvoAba.dataset.aba); return; }
    if (evento.target === el("fundo-folha")) { fecharFolha(); return; }
    var alvo = evento.target.closest
      ? evento.target.closest("[data-acao]") : null;
    if (alvo) acao(alvo.dataset.acao, alvo);
  });

  document.addEventListener("input", function (evento) {
    if (evento.target.id === "comentario-publico") {
      var contador = el("contador-comentario");
      if (contador) contador.textContent = evento.target.value.length;
    }
    if (evento.target.id === "comentario-edicao") {
      var contadorEdicao = el("contador-edicao");
      if (contadorEdicao) contadorEdicao.textContent = evento.target.value.length;
    }
    if (evento.target.id === "f-busca") {
      filtros.busca = evento.target.value;
      atualizarResultadosBusca();
      if (buscaTimer) clearTimeout(buscaTimer);
      var termoDigitado = filtros.busca;
      buscaTimer = setTimeout(function () {
        garantirBusca(termoDigitado);
        atualizarResultadosBusca();
      }, 450);
    }
  });
  document.addEventListener("change", function (evento) {
    var mapa = {
      "f-tipo": "tipo", "f-genero": "genero", "f-ano": "ano",
      "f-duracao": "duracao", "f-plataforma": "plataforma",
      "f-nota": "notaMinima", "f-humor": "humor", "f-tempo": "tempo"
    };
    if (evento.target.id === "importar-csv") {
      var arquivo = evento.target.files && evento.target.files[0];
      if (arquivo) importarCSVArquivo(arquivo);
      return;
    }
    var campo = mapa[evento.target.id];
    if (campo) {
      filtros[campo] = evento.target.value;
      atualizarResultadosBusca();
    }
  });
  document.addEventListener("keydown", function (evento) {
    if (evento.key === "Enter" && evento.target.id === "chat-texto") {
      acao("enviar-chat", null);
    }
    if (evento.key === "Enter" && evento.target.id === "busca-amigo-texto") {
      acao("buscar-amigos", null);
    }
    if (evento.key === "Enter" &&
        evento.target.id === "busca-amigo-email") {
      acao("buscar-amigo-email", null);
    }
    if (evento.key === "Escape") fecharFolha();
  });

  /* ---------------- início ---------------- */
  renderEntrada();
  desenhar();
  if (S.entrou && !S.comecoFeito && !AUTH) abrirComeco(false);
  if (window.addEventListener) {
    window.addEventListener("online", function () {
      if (online()) sincronizarTudo();
    });
  }
  iniciarAuth();
  verificarSaiu();

  // Superfície para os testes automatizados (não muda nada para quem usa).
  window.BFApp = {
    estado: function () { return S; },
    acao: acao,
    irParaAba: irParaAba,
    abrirDetalhe: abrirDetalhe,
    abrirChat: abrirChat,
    abrirCriarSessao: abrirCriarSessao,
    desenhar: desenhar,
    definirFiltros: function (novos) {
      Object.keys(novos).forEach(function (k) { filtros[k] = novos[k]; });
      atualizarResultadosBusca();
    },
    filtros: function () { return filtros; },
    auth: function () { return AUTH; },
    remoto: function () { return REMOTE; },
    online: online,
    sincronizarTudo: sincronizarTudo,
    iniciarLogin: iniciarLogin,
    catalogo: function () {
      return { recomendados: catalogoRemoto, busca: buscaRemota,
               lancamentos: lancamentosRemoto };
    },
    garantirRecomendados: garantirRecomendados,
    garantirBusca: garantirBusca,
    garantirLancamentos: garantirLancamentos,
    tituloPorId: tituloPorId,
    nomePrincipal: nomePrincipal,
    comentarios: function () { return comentarios; },
    carregarComentarios: carregarComentarios,
    verificarSaiu: verificarSaiu,
    candidatosRoleta: candidatosRoleta,
    matchesAtuais: matchesAtuais,
    importarCSVArquivo: importarCSVArquivo
  };
})();
