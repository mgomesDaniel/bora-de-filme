"use strict";
/* Lógica pura de sincronização social do Bora de Filme.
   Converte linhas do Supabase (PostgREST/Realtime) para o
   formato que as telas já usam e vice-versa. Sem DOM —
   testável em Node (tests/test-sync.js). */
var BFSync = (function () {

  function asArray(v) {
    if (Array.isArray(v)) return v.slice();
    if (typeof v === "string") {
      try { var p = JSON.parse(v); return Array.isArray(p) ? p : []; } catch (e) { return []; }
    }
    return [];
  }
  function asObject(v) {
    if (v && typeof v === "object" && !Array.isArray(v)) return v;
    if (typeof v === "string") {
      try { var p = JSON.parse(v); return p && typeof p === "object" && !Array.isArray(p) ? p : {}; }
      catch (e) { return {}; }
    }
    return {};
  }

  /* Só aceita foto por https:// — qualquer outro esquema
     (javascript:, data:, http:) vira "" e a tela usa o avatar
     padrão. */
  function avatarSeguro(url) {
    var u = String(url || "").trim();
    return /^https:\/\/[^\s]+$/i.test(u) ? u : "";
  }

  function soStrings(v) {
    return asArray(v).filter(function (x) { return typeof x === "string" && x !== ""; });
  }
  /* Companhia (0.0.4): lista de ids conhecidos. Dado antigo
     era string única ("casal") e migra para lista de um
     item; taste no servidor continua JSON, sem migração de
     banco. Id desconhecido sai, sem duplicar. */
  var COMPANHIAS_CONHECIDAS = ["sozinho", "casal", "familia", "amigos"];
  function companhiasDe(valor) {
    var lista = Array.isArray(valor) ? valor
      : (typeof valor === "string" && valor ? [valor] : []);
    var out = [];
    lista.forEach(function (id) {
      if (COMPANHIAS_CONHECIDAS.indexOf(id) >= 0 &&
          out.indexOf(id) < 0) out.push(id);
    });
    return out;
  }
  function uniao(a, b) {
    var out = [];
    soStrings(a).concat(soStrings(b)).forEach(function (x) {
      if (out.indexOf(x) < 0) out.push(x);
    });
    return out;
  }
  function carimbo(v) {
    if (!v) return null;
    var t = new Date(v).getTime();
    return isNaN(t) ? null : t;
  }
  function notaValida(n) {
    return typeof n === "number" && isFinite(n) && n >= 1 && n <= 5;
  }
  /* Onde assistiu (0.0.5): texto curto opcional, nome da
     plataforma ou Cinema/Outro/Não lembro. Campo ausente
     (dado antigo ou servidor sem schema-v5) vira "". */
  /* Faixa etária (0.0.127): vai no taste (JSON), sem coluna
     nova. "" = prefiro não dizer. */
  function faixaEtariaSegura(valor) {
    var v = String(valor == null ? "" : valor).trim();
    return ["10", "12", "14", "16", "18"].indexOf(v) >= 0 ? v : "";
  }
  /* Progresso de série (0.0.127): temporada/episódio onde
     parou. Colunas progresso_temporada/progresso_episodio
     (schema-v11); app tolera servidor sem elas (retry sem
     os campos, ver linhasSemProgresso). */
  function progressoSeguro(temporada, episodio, atualizadoEm) {
    var t = Math.round(Number(temporada));
    var e = Math.round(Number(episodio));
    if (!(t >= 1 && t <= 99) || !(e >= 1 && e <= 9999)) return null;
    return { temporada: t, episodio: e,
             atualizadoEm: typeof atualizadoEm === "string"
               ? atualizadoEm : null };
  }
  function ondeAssistiuSeguro(valor) {
    if (typeof valor !== "string") return "";
    var limpo = valor.replace(/[\u0000-\u001f\u007f<>]/g, " ")
      .replace(/\s+/g, " ").trim();
    return limpo.length <= 40 ? limpo : "";
  }

  /* Presença a partir de last_seen_at (heartbeat ~60s). */
  function presencaTexto(row, now) {
    if (row && row.invisible) return "invisível";
    var t = row && row.last_seen_at ? new Date(row.last_seen_at).getTime() : 0;
    if (!t || isNaN(t)) return "offline";
    var diff = (typeof now === "number" ? now : Date.now()) - t;
    if (diff < 3 * 60 * 1000) return "online agora";
    if (diff < 60 * 60 * 1000)
      return "visto há " + Math.max(1, Math.round(diff / 60000)) + " min";
    if (diff < 24 * 60 * 60 * 1000)
      return "visto há " + Math.round(diff / 3600000) + " h";
    return "offline";
  }

  /* Perfil local -> linha para upsert em profiles.
     Quem está invisível não atualiza last_seen_at (o campo é
     omitido de propósito, para a presença não vazar). */
  function perfilParaLinha(id, perfil, authUser, agoraISO) {
    perfil = perfil || {};
    authUser = authUser || {};
    var invisivel = perfil.invisivel === true;
    var foto = avatarSeguro(authUser.avatar);
    var linha = {
      id: id,
      display_name: String(authUser.name || "Cinéfilo").slice(0, 80),
      // coluna é NOT NULL no banco: sem foto vai "", nunca null;
      // foto longa demais também cai para "" em vez de quebrar o sync
      avatar_url: foto.length <= 500 ? foto : "",
      taste: {
        generos: soStrings(perfil.generos),
        plataformas: soStrings(perfil.plataformas),
        companhia: companhiasDe(perfil.companhia),
        restricoes: soStrings(perfil.restricoes),
        faixaEtaria: faixaEtariaSegura(perfil.faixaEtaria),
        desafioInicio: /^\d{4}-\d{2}-\d{2}$/
          .test(perfil.desafioInicio || "") ? perfil.desafioInicio : "",
        desafioAtualizadoEm: typeof perfil.desafioAtualizadoEm === "string"
          ? perfil.desafioAtualizadoEm : "",
        matchPulados: soStrings(perfil.matchPulados).slice(0, 500),
        avisosAtivos: perfil.avisosAtivos === true
      },
      invisible: invisivel,
      is_private: invisivel,
      updated_at: agoraISO
    };
    if (!invisivel) linha.last_seen_at = agoraISO;
    return linha;
  }

  /* Linha de profiles -> perfil local saneado. */
  function linhaParaPerfil(row) {
    row = row || {};
    var taste = asObject(row.taste);
    return {
      generos: soStrings(taste.generos),
      plataformas: soStrings(taste.plataformas),
      companhia: companhiasDe(taste.companhia),
      restricoes: soStrings(taste.restricoes),
      faixaEtaria: faixaEtariaSegura(taste.faixaEtaria),
      desafioInicio: /^\d{4}-\d{2}-\d{2}$/
        .test(taste.desafioInicio || "") ? taste.desafioInicio : "",
      desafioAtualizadoEm: typeof taste.desafioAtualizadoEm === "string"
        ? taste.desafioAtualizadoEm : "",
      matchPulados: soStrings(taste.matchPulados).slice(0, 500),
      avisosAtivos: taste.avisosAtivos === true,
      invisivel: row.invisible === true || row.is_private === true
    };
  }

  /* Deduplica linhas de user_titles por (user_id,title_id)
     ANTES do upsert: o Postgres recusa o lote inteiro com
     "ON CONFLICT DO UPDATE cannot affect row a second time"
     se a mesma chave aparecer duas vezes. Na fusão, assisti
     vence quero, favorito é OU e campo preenchido não é
     apagado por duplicado vazio. */
  function deduplicarLinhasTitulos(linhas) {
    var porChave = {}, ordem = [];
    (Array.isArray(linhas) ? linhas : []).forEach(function (linha) {
      if (!linha || !linha.title_id) return;
      var chave = String(linha.user_id || "") + "\u0000" + linha.title_id;
      var atual = porChave[chave];
      if (!atual) {
        porChave[chave] = Object.assign({}, linha);
        ordem.push(chave);
        return;
      }
      var fundida = Object.assign({}, atual);
      Object.keys(linha).forEach(function (campo) {
        if (linha[campo] !== null && linha[campo] !== undefined &&
            linha[campo] !== "") fundida[campo] = linha[campo];
      });
      if (atual.status === "assisti" || linha.status === "assisti")
        fundida.status = "assisti";
      fundida.favorite = atual.favorite === true || linha.favorite === true;
      porChave[chave] = fundida;
    });
    return ordem.map(function (chave) { return porChave[chave]; });
  }

  /* Listas locais -> linhas de user_titles (uma por título na
     união de quero/favoritos/assistidos). Assistido vence
     quero; nota e comentário só existem para assistido. */
  function listasParaLinhas(userId, listas, agoraISO) {
    listas = listas || {};
    var quero = soStrings(listas.quero);
    var favoritos = soStrings(listas.favoritos);
    var assistidos = asObject(listas.assistidos);
    var progresso = asObject(listas.progresso);
    var ids = [];
    quero.concat(favoritos).concat(Object.keys(assistidos))
      .concat(Object.keys(progresso)).forEach(function (id) {
      if (id && ids.indexOf(id) < 0) ids.push(id);
    });
    return deduplicarLinhasTitulos(ids.map(function (id) {
      var assistido = Object.prototype.hasOwnProperty.call(assistidos, id);
      var dados = assistido ? asObject(assistidos[id]) : {};
      var prog = progressoSeguro(
        asObject(progresso[id]).temporada,
        asObject(progresso[id]).episodio);
      return {
        user_id: userId,
        title_id: id,
        status: assistido ? "assisti" : (quero.indexOf(id) >= 0 ? "quero" : null),
        rating: assistido && notaValida(dados.estrelas) ? Math.round(dados.estrelas) : null,
        comment: assistido && typeof dados.comentario === "string" && dados.comentario !== ""
          ? dados.comentario : null,
        watched_on: assistido && ondeAssistiuSeguro(dados.ondeAssistiu)
          ? ondeAssistiuSeguro(dados.ondeAssistiu) : null,
        favorite: favoritos.indexOf(id) >= 0,
        progresso_temporada: prog ? prog.temporada : null,
        progresso_episodio: prog ? prog.episodio : null,
        updated_at: agoraISO
      };
    }));
  }

  /* Linhas de user_titles -> listas locais.
     Linha sem title_id é ignorada. Nota fora de 1..5 vira
     estrelas 0 (sem nota) mas o título continua em assistidos
     — a interface trata 0 como "assistiu, ainda sem nota". */
  function linhasParaListas(rows) {
    var listas = { quero: [], favoritos: [], assistidos: {},
                   progresso: {} };
    (Array.isArray(rows) ? rows : []).forEach(function (row) {
      if (!row || typeof row.title_id !== "string" || row.title_id === "") return;
      var id = row.title_id;
      if (row.status === "assisti") {
        listas.assistidos[id] = {
          estrelas: notaValida(row.rating) ? Math.round(row.rating) : 0,
          comentario: typeof row.comment === "string" ? row.comment : "",
          ondeAssistiu: ondeAssistiuSeguro(row.watched_on),
          atualizadoEm: row.updated_at || null
        };
      } else if (row.status === "quero" && listas.quero.indexOf(id) < 0) {
        listas.quero.push(id);
      }
      if (row.favorite === true && listas.favoritos.indexOf(id) < 0) {
        listas.favoritos.push(id);
      }
      var prog = progressoSeguro(row.progresso_temporada,
        row.progresso_episodio, row.updated_at || null);
      if (prog) listas.progresso[id] = prog;
    });
    /* Quem já assistiu sai do "quero" mesmo se vier linha dupla. */
    listas.quero = listas.quero.filter(function (id) {
      return !Object.prototype.hasOwnProperty.call(listas.assistidos, id);
    });
    return listas;
  }

  function perfilVazio(perfil) {
    perfil = perfil || {};
    return !soStrings(perfil.generos).length &&
      !soStrings(perfil.plataformas).length &&
      !companhiasDe(perfil.companhia).length &&
      !soStrings(perfil.restricoes).length &&
      !faixaEtariaSegura(perfil.faixaEtaria) &&
      perfil.invisivel !== true;
  }

  /* Mescla o que está no aparelho com o que veio do servidor,
     SEM perder nada dos dois lados:
     - generos/plataformas/restricoes: união;
     - companhia: união das listas (string antiga migra);
     - invisivel: local OU remoto — o mais restritivo vence,
       para ninguém ficar visível sem querer por causa de
       outro aparelho;
     - quero: união, menos quem já está assistido (assistiu, saiu
       do quero); favoritos: união pura (favorito assistido continua
       favorito — tirar seria perder dado);
     - assistidos: união; no mesmo título vence o carimbo
       mais recente (local.atualizadoEm x linha.updated_at).
       Local sem carimbo e remoto com: remoto vence. Nenhum
       dos dois com carimbo: local vence.
     Não muta as entradas. */
  function mesclar(local, perfilRemoto, linhasRemotas, opcoes) {
    local = local || {};
    opcoes = opcoes || {};
    var perfilLocal = local.perfil || {};
    var listasLocais = local.listas || {};
    var remoto = perfilRemoto || {};

    /* Gosto (0.0.8): aparelho novo/vazio NUNCA sobrescreve o
       servidor, e aparelho velho não apaga o que o outro
       configurou. Com carimbo dos dois lados, o mais recente
       vence inteiro (remover plataforma também sincroniza);
       sem carimbo confiável, união sem perder nada. */
    var tLocalPerfil = carimbo(opcoes.perfilAtualizadoEm);
    var tRemotoPerfil = carimbo(opcoes.perfilRemotoAtualizadoEm);
    var perfil;
    function perfilDe(fonte) {
      return {
        generos: soStrings(fonte.generos),
        plataformas: soStrings(fonte.plataformas),
        companhia: companhiasDe(fonte.companhia),
        restricoes: soStrings(fonte.restricoes),
        faixaEtaria: faixaEtariaSegura(fonte.faixaEtaria),
        desafioInicio: fonte.desafioInicio || "",
        desafioAtualizadoEm: fonte.desafioAtualizadoEm || "",
        matchPulados: soStrings(fonte.matchPulados),
        avisosAtivos: fonte.avisosAtivos === true,
        invisivel: fonte.invisivel === true
      };
    }
    if (perfilVazio(perfilLocal) && !perfilVazio(remoto)) {
      perfil = perfilDe(remoto);
    } else if (!perfilVazio(perfilLocal) && perfilVazio(remoto)) {
      perfil = perfilDe(perfilLocal);
    } else if (tLocalPerfil !== null && tRemotoPerfil !== null &&
               tLocalPerfil !== tRemotoPerfil) {
      perfil = perfilDe(tLocalPerfil > tRemotoPerfil ? perfilLocal : remoto);
    } else {
      perfil = {
        generos: uniao(perfilLocal.generos, remoto.generos),
        plataformas: uniao(perfilLocal.plataformas, remoto.plataformas),
        companhia: companhiasDe(
          companhiasDe(perfilLocal.companhia)
            .concat(companhiasDe(remoto.companhia))),
        restricoes: uniao(perfilLocal.restricoes, remoto.restricoes),
        faixaEtaria: faixaEtariaSegura(perfilLocal.faixaEtaria) ||
          faixaEtariaSegura(remoto.faixaEtaria),
        desafioInicio: (carimbo(perfilLocal.desafioAtualizadoEm) || 0) >=
            (carimbo(remoto.desafioAtualizadoEm) || 0)
          ? (perfilLocal.desafioInicio || remoto.desafioInicio || "")
          : (remoto.desafioInicio || perfilLocal.desafioInicio || ""),
        desafioAtualizadoEm: (carimbo(perfilLocal.desafioAtualizadoEm) || 0) >=
            (carimbo(remoto.desafioAtualizadoEm) || 0)
          ? (perfilLocal.desafioAtualizadoEm || "")
          : (remoto.desafioAtualizadoEm || ""),
        matchPulados: uniao(perfilLocal.matchPulados, remoto.matchPulados),
        avisosAtivos: perfilLocal.avisosAtivos === true ||
          remoto.avisosAtivos === true,
        invisivel: perfilLocal.invisivel === true || remoto.invisivel === true
      };
    }
    var perfilAtualizadoEm = null;
    if (tLocalPerfil !== null || tRemotoPerfil !== null) {
      perfilAtualizadoEm = new Date(Math.max(tLocalPerfil || 0,
        tRemotoPerfil || 0)).toISOString();
    }

    /* Exclusões entre aparelhos (0.0.8): título que este
       aparelho já conhecia do servidor (conhecidosServidor) e
       sumiu de um lado foi apagado daquele lado — não
       ressuscita pela união. Título novo de qualquer lado
       (desconhecido) sempre entra. Nota local editada depois
       do último sync vence exclusão remota. */
    var conhecidos = {};
    soStrings(opcoes.conhecidosServidor).forEach(function (id) {
      conhecidos[id] = true;
    });
    var idsLocais = {};
    soStrings(listasLocais.quero).concat(soStrings(listasLocais.favoritos))
      .concat(Object.keys(asObject(listasLocais.assistidos)))
      .concat(Object.keys(asObject(listasLocais.progresso)))
      .forEach(function (id) { idsLocais[id] = true; });
    var linhasFiltradas = (Array.isArray(linhasRemotas) ? linhasRemotas : [])
      .filter(function (l) {
        return !(l && conhecidos[l.title_id] && !idsLocais[l.title_id]);
      });
    var idsRemotos = {};
    linhasFiltradas.forEach(function (l) {
      if (l && l.title_id) idsRemotos[l.title_id] = true;
    });
    var tUltimoSync = carimbo(opcoes.ultimoSyncEm);
    function apagadoNoServidor(id) {
      if (!conhecidos[id] || idsRemotos[id]) return false;
      var dados = asObject(asObject(listasLocais.assistidos)[id]);
      var tNota = carimbo(dados.atualizadoEm);
      return !(tNota !== null && tUltimoSync !== null && tNota > tUltimoSync);
    }
    var listasLocaisFiltradas = {
      quero: soStrings(listasLocais.quero).filter(function (id) {
        return !apagadoNoServidor(id);
      }),
      favoritos: soStrings(listasLocais.favoritos).filter(function (id) {
        return !apagadoNoServidor(id);
      }),
      assistidos: {},
      progresso: {}
    };
    Object.keys(asObject(listasLocais.assistidos)).forEach(function (id) {
      if (!apagadoNoServidor(id)) {
        listasLocaisFiltradas.assistidos[id] =
          asObject(listasLocais.assistidos)[id];
      }
    });
    Object.keys(asObject(listasLocais.progresso)).forEach(function (id) {
      if (!apagadoNoServidor(id)) {
        listasLocaisFiltradas.progresso[id] =
          asObject(listasLocais.progresso)[id];
      }
    });
    listasLocais = listasLocaisFiltradas;
    var listasRemotas = linhasParaListas(linhasFiltradas);

    var assistidos = {};
    var assistidosLocais = asObject(listasLocais.assistidos);
    Object.keys(assistidosLocais).forEach(function (id) {
      var d = asObject(assistidosLocais[id]);
      assistidos[id] = {
        estrelas: notaValida(d.estrelas) ? Math.round(d.estrelas) : 0,
        comentario: typeof d.comentario === "string" ? d.comentario : "",
        ondeAssistiu: ondeAssistiuSeguro(d.ondeAssistiu),
        atualizadoEm: d.atualizadoEm || null
      };
    });
    Object.keys(listasRemotas.assistidos).forEach(function (id) {
      var remotoDados = listasRemotas.assistidos[id];
      if (!Object.prototype.hasOwnProperty.call(assistidos, id)) {
        assistidos[id] = {
          estrelas: remotoDados.estrelas,
          comentario: remotoDados.comentario,
          ondeAssistiu: remotoDados.ondeAssistiu || "",
          atualizadoEm: remotoDados.atualizadoEm
        };
        return;
      }
      var tLocal = carimbo(assistidos[id].atualizadoEm);
      var tRemoto = carimbo(remotoDados.atualizadoEm);
      var remotoVence = (tLocal === null && tRemoto !== null) ||
        (tLocal !== null && tRemoto !== null && tRemoto > tLocal);
      if (remotoVence) {
        assistidos[id] = {
          estrelas: remotoDados.estrelas,
          comentario: remotoDados.comentario,
          ondeAssistiu: remotoDados.ondeAssistiu ||
            assistidos[id].ondeAssistiu || "",
          atualizadoEm: remotoDados.atualizadoEm
        };
      } else if (!assistidos[id].ondeAssistiu &&
                 remotoDados.ondeAssistiu) {
        assistidos[id].ondeAssistiu = remotoDados.ondeAssistiu;
      }
    });

    /* Progresso: união; no mesmo título, carimbo mais
       recente vence (local.atualizadoEm x updated_at). */
    var progresso = {};
    Object.keys(asObject(listasLocais.progresso)).forEach(function (id) {
      var d = asObject(listasLocais.progresso[id]);
      var prog = progressoSeguro(d.temporada, d.episodio, d.atualizadoEm);
      if (prog) progresso[id] = prog;
    });
    Object.keys(listasRemotas.progresso || {}).forEach(function (id) {
      var remotoProg = listasRemotas.progresso[id];
      if (!progresso[id]) { progresso[id] = remotoProg; return; }
      var tLocal = carimbo(progresso[id].atualizadoEm);
      var tRemoto = carimbo(remotoProg.atualizadoEm);
      if ((tLocal === null && tRemoto !== null) ||
          (tLocal !== null && tRemoto !== null && tRemoto > tLocal)) {
        progresso[id] = remotoProg;
      }
    });

    function semAssistidos(ids) {
      return ids.filter(function (id) {
        return !Object.prototype.hasOwnProperty.call(assistidos, id);
      });
    }
    var listas = {
      quero: semAssistidos(uniao(listasLocais.quero, listasRemotas.quero)),
      favoritos: uniao(listasLocais.favoritos, listasRemotas.favoritos),
      assistidos: assistidos,
      progresso: progresso
    };
    return { perfil: perfil, listas: listas,
             perfilAtualizadoEm: perfilAtualizadoEm };
  }

  /* Servidor ainda sem schema-v11: tira os campos de
     progresso para o resto da sincronização não quebrar.
     O progresso continua salvo neste aparelho. */
  function linhasSemProgresso(linhas) {
    return (Array.isArray(linhas) ? linhas : []).map(function (linha) {
      var copia = Object.assign({}, linha);
      delete copia.progresso_temporada;
      delete copia.progresso_episodio;
      return copia;
    });
  }

  /* Coluna que o servidor ainda não tem (banco divergente):
     extrai o nome do erro PostgREST/Postgres para o app
     reenviar sem ela e avisar parcial, em vez de travar tudo. */
  function colunaFaltante(e) {
    var texto = String((e && (e.message || e.details || e.hint)) || e || "");
    var m = texto.match(/'([a-z_][a-z0-9_]*)' column/i) ||
      texto.match(/column (?:[a-z_]+\.)?([a-z_][a-z0-9_]*) does not exist/i) ||
      texto.match(/Could not find the '([a-z_][a-z0-9_]*)'/i);
    return m ? m[1] : "";
  }
  function semColunas(linhas, colunas) {
    var fora = {};
    (colunas || []).forEach(function (c) { fora[c] = true; });
    var lista = Array.isArray(linhas) ? linhas : [linhas];
    var out = lista.map(function (linha) {
      var copia = Object.assign({}, linha);
      Object.keys(fora).forEach(function (c) { delete copia[c]; });
      return copia;
    });
    return Array.isArray(linhas) ? out : out[0];
  }

  /* Linha de profiles + linhas de user_titles da pessoa ->
     amigo no formato das telas. */
  function mapearAmigo(row, linhasTitulos, now) {
    if (!row || !row.id) return null;
    var linhas = (Array.isArray(linhasTitulos) ? linhasTitulos : [])
      .filter(function (l) { return l && typeof l.title_id === "string" && l.title_id !== ""; });
    var ultimasNotas = linhas
      .filter(function (l) { return l.status === "assisti" && notaValida(l.rating); })
      .slice()
      .sort(function (a, b) {
        return (carimbo(b.updated_at) || 0) - (carimbo(a.updated_at) || 0);
      })
      .slice(0, 3)
      .map(function (l) {
        return {
          tituloId: l.title_id,
          estrelas: Math.round(l.rating),
          comentario: typeof l.comment === "string" ? l.comment : "",
          ondeAssistiu: ondeAssistiuSeguro(l.watched_on)
        };
      });
    var quero = [], favoritos = [];
    linhas.forEach(function (l) {
      if (l.status === "quero" && quero.indexOf(l.title_id) < 0) quero.push(l.title_id);
      if (l.favorite === true && favoritos.indexOf(l.title_id) < 0) favoritos.push(l.title_id);
    });
    return {
      id: row.id,
      nome: row.display_name || "Cinéfilo",
      avatar: avatarSeguro(row.avatar_url),
      invisivel: row.invisible === true,
      presenca: presencaTexto(row, now),
      ultimasNotas: ultimasNotas,
      quero: quero,
      favoritos: favoritos
    };
  }

  function doisDigitos(n) { return ("0" + n).slice(-2); }

  /* Linha de watch_sessions + membros -> sessão no formato das
     telas. data/hora no fuso local, a partir de starts_at. */
  function mapearSessao(row, membros, meuId) {
    if (!row || !row.id) return null;
    var d = row.starts_at ? new Date(row.starts_at) : null;
    var dataValida = d && !isNaN(d.getTime());
    var listaMembros = (Array.isArray(membros) ? membros : [])
      .filter(function (m) { return m && m.user_id; })
      .map(function (m) { return { id: m.user_id, status: m.status || "" }; });
    var meu = null;
    listaMembros.forEach(function (m) { if (m.id === meuId) meu = m; });
    return {
      id: row.id,
      remota: true,
      hostId: row.host_id || "",
      tituloId: row.title_id || "",
      nota: row.note || "",
      data: dataValida
        ? d.getFullYear() + "-" + doisDigitos(d.getMonth() + 1) + "-" + doisDigitos(d.getDate())
        : "",
      hora: dataValida ? doisDigitos(d.getHours()) + ":" + doisDigitos(d.getMinutes()) : "",
      comecaEm: row.starts_at || null,
      membros: listaMembros,
      amigos: listaMembros.map(function (m) { return m.id; })
        .filter(function (id) { return id !== meuId; }),
      meuStatus: meu ? meu.status : null,
      confirmado: !!meu && meu.status === "confirmed"
    };
  }

  function mapearIndicacao(row) {
    if (!row || !row.id) return null;
    return {
      id: row.id,
      remota: true,
      deId: row.sender_id || "",
      paraId: row.recipient_id || "",
      tituloId: row.title_id || "",
      recado: row.message || "",
      lida: !!row.read_at,
      quando: row.created_at || null
    };
  }

  function mapearMensagem(row) {
    if (!row || !row.id) return null;
    return {
      id: row.id,
      de: row.sender_id || "",
      texto: row.body || "",
      quando: row.created_at || null,
      remota: true
    };
  }

  /* WhatsApp com consentimento mútuo: o número só aparece se
     os DOIS aceitarem compartilhar um com o outro. */
  function estadoWhatsApp(meuConsentimento, consentimentoDele) {
    if (meuConsentimento && consentimentoDele) return { estado: "mutual", podeVer: true };
    if (meuConsentimento) return { estado: "waiting", podeVer: false };
    if (consentimentoDele) return { estado: "requested", podeVer: false };
    return { estado: "none", podeVer: false };
  }
  function digitosWhatsApp(num) {
    var d = String(num || "").replace(/\D/g, "");
    if (d.length >= 10 && d.length <= 11) d = "55" + d;
    return d;
  }
  /* "" se o número serve; senão mensagem em português.
     Aceita com ou sem +55 (10 a 15 dígitos depois de limpar). */
  function validarTelefone(num) {
    var d = String(num || "").replace(/\D/g, "");
    if (!d) return "Digite o número de WhatsApp com DDD.";
    if (d.length < 10 || d.length > 15)
      return "Número estranho: confira o DDD e os dígitos do WhatsApp.";
    return "";
  }
  function urlWhatsApp(num) {
    if (validarTelefone(num) !== "") return "";
    return "https://wa.me/" + digitosWhatsApp(num);
  }

  /* Erro de sincronização em português honesto — nunca finge
     que deu certo. Aceita string ou objeto {message,code,status}.
     contexto opcional ("seguir") troca a explicação genérica
     de permissão por uma do fluxo: seguir alguém não exige
     mutualidade, então o erro nunca pode dizer isso. */
  function mensagemErroSync(e, contexto) {
    var texto = "";
    if (typeof e === "string") texto = e;
    else if (e && typeof e === "object") {
      texto = [e.message, e.code, e.status, e.hint, e.details]
        .filter(function (x) { return x !== undefined && x !== null; }).join(" ");
    }
    var m = texto.toLowerCase();
    /* Só erro de rede de verdade vira "sem conexão": timeout ou
       "network" vindos numa mensagem do servidor são erro do
       servidor, não falta de internet no aparelho. */
    if (/failed to fetch|networkerror|sem conex|offline|load failed/.test(m))
      return "Sem conexão com o servidor. Nada foi perdido: tente de novo quando a internet voltar.";
    if (/pgrst202|pgrst205|does not exist|schema cache|\b404\b/.test(m))
      return "O servidor ainda não está preparado para isso. Tente de novo mais tarde.";
    if (/jwt|token.*(expired|invalid)|expired.*token|\b401\b/.test(m))
      return "Sua sessão venceu. Entre de novo para continuar.";
    if (/\b403\b|row-level security|permission denied|not authorized/.test(m)) {
      if (contexto === "seguir")
        return "O servidor não deixou seguir agora. Confira se o " +
          "perfil da pessoa está visível e tente de novo em instantes.";
      return "O servidor não permitiu essa ação agora. " +
        "Tente de novo em instantes.";
    }
    if (/muitos comentários|rate limit|too many/.test(m))
      return "Muitos comentários em pouco tempo. Espere um pouco e tente de novo.";
    if (/duplicate|unique|already exists|\b23505\b/.test(m))
      return "Isso já existe no servidor. Nada foi duplicado.";
    return "Não deu para sincronizar agora. Tente de novo em instantes.";
  }

  /* Mensagens do protocolo Phoenix (Supabase Realtime). */
  function realtimeJoin(table, accessToken, ref) {
    return {
      topic: "realtime:public:" + table,
      event: "phx_join",
      payload: {
        config: {
          broadcast: { ack: false, self: false },
          presence: { key: "" },
          postgres_changes: [{ event: "*", schema: "public", table: table }]
        },
        access_token: accessToken || ""
      },
      ref: String(ref || 1)
    };
  }
  function realtimeHeartbeat(ref) {
    return { topic: "phoenix", event: "heartbeat", payload: {}, ref: String(ref || 0) };
  }
  /* Extrai a tabela de um evento postgres_changes, ou null. */
  function realtimeEventTable(msg) {
    if (!msg || msg.event !== "postgres_changes" || !msg.payload) return null;
    var data = msg.payload.data || msg.payload;
    return data.table || null;
  }

  /* ----- busca de amigos (0.0.5): nome e e-mail exato -----
     As duas buscas rodam em RPCs no servidor
     (supabase/schema-v4.sql), não nos perfis já carregados:
     o servidor devolve só id, nome e foto de perfis visíveis,
     sem e-mail nenhum na resposta. Por e-mail é só o endereço
     completo e exato — sem busca parcial nem sugestões, para
     ninguém sair pescando endereços. */
  function normalizarTermoBuscaNome(texto) {
    return String(texto == null ? "" : texto)
      .replace(/\s+/g, " ").trim().slice(0, 80);
  }
  /* null se o termo não serve; senão o pedido da RPC. */
  function pedidoBuscaNome(texto) {
    var termo = normalizarTermoBuscaNome(texto);
    if (termo.length < 2) return null;
    return { caminho: "rpc/bf_buscar_por_nome",
             corpo: { termo: termo } };
  }
  /* E-mail válido para buscar: completo, um "@", domínio com
     ponto e final de pelo menos 2 letras, sem espaços. Devolve
     o endereço normalizado (minúsculas) ou "". A validação é
     só de formato — quem existe ou não, só o servidor sabe, e
     ele responde igual para inexistente e invisível. */
  function normalizarEmailBusca(texto) {
    var email = String(texto == null ? "" : texto).trim().toLowerCase();
    if (!email || email.length > 254 || /\s/.test(email)) return "";
    var partes = email.split("@");
    if (partes.length !== 2) return "";
    var local = partes[0], dominio = partes[1];
    if (!local || local.length > 64) return "";
    if (!/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+$/.test(local)) return "";
    if (local.charAt(0) === "." || local.slice(-1) === "." ||
        local.indexOf("..") >= 0) return "";
    var rotulos = dominio.split(".");
    if (rotulos.length < 2) return "";
    for (var i = 0; i < rotulos.length; i++) {
      if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(rotulos[i])) return "";
    }
    if (!/^[a-z]{2,}$/.test(rotulos[rotulos.length - 1])) return "";
    return email;
  }
  /* { email, erro }: erro em português quando não serve. */
  function validarEmailBusca(texto) {
    var bruto = String(texto == null ? "" : texto).trim();
    if (!bruto) {
      return { email: "", erro: "Escreva o e-mail completo da pessoa " +
        "para buscar." };
    }
    var email = normalizarEmailBusca(bruto);
    if (!email) {
      return { email: "", erro: "Esse e-mail não parece completo. " +
        "Confira e tente de novo — a busca é pelo endereço inteiro, " +
        "do jeitinho que a pessoa usa para entrar no app." };
    }
    return { email: email, erro: "" };
  }
  function pedidoBuscaEmail(texto) {
    var v = validarEmailBusca(texto);
    if (v.erro) return null;
    return { caminho: "rpc/bf_buscar_por_email",
             corpo: { email: v.email } };
  }
  /* Linha da RPC -> perfil mínimo e seguro para a tela. Só
     id, nome e foto sobrevivem: se o servidor um dia mandar
     qualquer outro campo (e-mail incluso), ele é descartado
     aqui e nunca chega à tela nem ao estado do app. */
  function sanearPessoaBusca(linha) {
    if (!linha || typeof linha.id !== "string" || !linha.id) return null;
    var nome = String(linha.display_name || linha.nome || "")
      .trim().slice(0, 80);
    return {
      id: linha.id,
      display_name: nome || "Cinéfilo",
      avatar_url: avatarSeguro(linha.avatar_url || linha.avatar || ""),
      invisible: false
    };
  }
  function sanearPessoasBusca(linhas) {
    var vistos = {}, out = [];
    (Array.isArray(linhas) ? linhas : []).forEach(function (linha) {
      var pessoa = sanearPessoaBusca(linha);
      if (pessoa && !vistos[pessoa.id]) {
        vistos[pessoa.id] = true;
        out.push(pessoa);
      }
    });
    return out;
  }
  /* Relação com a pessoa encontrada, para a mensagem certa:
     nao-encontrado | voce | mutuos | ja-segue | segue-voce |
     encontrado. */
  function estadoBuscaPessoa(pessoa, meuId, follows) {
    if (!pessoa || !pessoa.id) return "nao-encontrado";
    if (pessoa.id === meuId) return "voce";
    var sigo = false, meSegue = false;
    (Array.isArray(follows) ? follows : []).forEach(function (f) {
      if (!f) return;
      if (f.follower_id === meuId && f.following_id === pessoa.id)
        sigo = true;
      if (f.follower_id === pessoa.id && f.following_id === meuId)
        meSegue = true;
    });
    if (sigo && meSegue) return "mutuos";
    if (sigo) return "ja-segue";
    if (meSegue) return "segue-voce";
    return "encontrado";
  }

  /* Amizade mútua a partir das linhas de follows. */
  function saoMutuos(follows, a, b) {
    var ab = false, ba = false;
    (Array.isArray(follows) ? follows : []).forEach(function (f) {
      if (!f) return;
      if (f.follower_id === a && f.following_id === b) ab = true;
      if (f.follower_id === b && f.following_id === a) ba = true;
    });
    return ab && ba;
  }
  /* ----- comentários públicos por título (0.03) -----
     Área pública de quem entrou com Google: comentários de
     amigos mútuos e de quem a pessoa não conhece, no mesmo
     título. Visitante não lê (o banco não expõe profiles
     para anon; segurança primeiro). */
  var COMENTARIO_MAX = 500;

  /* "" se o texto serve; senão mensagem em português. */
  function validarComentarioPublico(texto) {
    var t = String(texto == null ? "" : texto).trim();
    if (!t) return "Escreva seu comentário antes de enviar.";
    if (t.length > COMENTARIO_MAX)
      return "O comentário pode ter no máximo " + COMENTARIO_MAX + " letras.";
    return "";
  }

  /* Quem pode comentar: logado e com perfil visível
     (comentar mostra nome e foto). Devolve {pode, motivo}. */
  function podeComentar(estado) {
    estado = estado || {};
    if (!estado.online)
      return { pode: false, motivo: "visitante" };
    if (estado.invisivel)
      return { pode: false, motivo: "invisivel" };
    return { pode: true, motivo: "" };
  }

  /* Caminho PostgREST dos comentários de um título, já com
     nome/foto do autor embutidos (profiles tem RLS: autor
     invisível ou bloqueado nem vem na lista, pelo schema-v3).
     Título fora do formato aceito devolve "" = não busca. */
  function caminhoComentarios(titleId) {
    var id = String(titleId || "");
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || id.length > 80) return "";
    return "title_comments?select=id,title_id,author_id,body,spoiler," +
      "created_at,updated_at," +
      "profiles!title_comments_author_id_fkey(display_name,avatar_url,invisible)" +
      "&title_id=eq." + encodeURIComponent(id) +
      "&order=created_at.desc&limit=100";
  }

  /* Linha de title_comments -> comentário no formato da tela.
     opcoes: {meuId, amigosMutuos:[ids], notasPorAutor:{id:nota}}
     A nota só entra se quem chamou passou uma nota VISÍVEL
     pelas regras atuais (a consulta de user_titles já volta
     filtrada pelo RLS: só mútuos e o próprio) — aqui a gente
     nunca inventa nota de quem não é amigo. */
  function mapearComentario(row, opcoes) {
    if (!row || !row.id || typeof row.body !== "string") return null;
    opcoes = opcoes || {};
    var perfil = asObject(row.profiles);
    var autorId = row.author_id || "";
    var notas = asObject(opcoes.notasPorAutor);
    var nota = notaValida(notas[autorId]) ? Math.round(notas[autorId]) : 0;
    var criado = carimbo(row.created_at);
    var atualizado = carimbo(row.updated_at);
    return {
      id: row.id,
      tituloId: row.title_id || "",
      autorId: autorId,
      nome: typeof perfil.display_name === "string" && perfil.display_name
        ? perfil.display_name.slice(0, 80) : "Cinéfilo",
      avatar: avatarSeguro(perfil.avatar_url),
      texto: row.body,
      spoiler: row.spoiler === true,
      criadoEm: row.created_at || null,
      editado: !!(criado && atualizado && atualizado - criado > 1000),
      meu: !!opcoes.meuId && autorId === opcoes.meuId,
      amigo: asArray(opcoes.amigosMutuos).indexOf(autorId) >= 0,
      nota: nota
    };
  }

  /* Ordenação da lista: primeiro o(s) comentário(s) da
     própria pessoa (destacados), depois os de amigos mútuos,
     depois os das outras pessoas — cada grupo do mais
     recente para o mais antigo. Não muta a entrada. */
  function ordenarComentarios(comentarios) {
    function grupo(c) { return c.meu ? 0 : (c.amigo ? 1 : 2); }
    return asArray(comentarios).slice().sort(function (a, b) {
      if (grupo(a) !== grupo(b)) return grupo(a) - grupo(b);
      return (carimbo(b.criadoEm) || 0) - (carimbo(a.criadoEm) || 0);
    });
  }

  /* Data/hora do comentário em pt-BR simples, fuso local:
     "25/12/2026 às 14:32". Inválida devolve "". */
  function formatarQuandoComentario(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) return "";
    return doisDigitos(d.getDate()) + "/" + doisDigitos(d.getMonth() + 1) +
      "/" + d.getFullYear() + " às " +
      doisDigitos(d.getHours()) + ":" + doisDigitos(d.getMinutes());
  }

  /* Amizades do Perfil (0.0.7): separa, a partir das linhas
     de follows já filtradas pelo servidor, quem me segue, quem
     eu sigo e as solicitações (me seguem e eu ainda não sigo
     de volta). Bloqueados e perfis invisíveis conhecidos ficam
     fora de todas as listas; duplicados e eu mesmo também.
     Cada item: {id, relacao} com relacao "mutuo" |
     "voce-segue" | "segue-voce". Não muta a entrada. */
  function amizades(follows, meuId, bloqueados, invisiveis) {
    var fora = {};
    asArray(bloqueados).concat(asArray(invisiveis)).forEach(function (id) {
      if (id) fora[id] = true;
    });
    var sigo = [], meSeguem = [];
    (Array.isArray(follows) ? follows : []).forEach(function (f) {
      if (!f || !meuId) return;
      if (f.follower_id === meuId && f.following_id &&
          f.following_id !== meuId && !fora[f.following_id] &&
          sigo.indexOf(f.following_id) < 0)
        sigo.push(f.following_id);
      if (f.following_id === meuId && f.follower_id &&
          f.follower_id !== meuId && !fora[f.follower_id] &&
          meSeguem.indexOf(f.follower_id) < 0)
        meSeguem.push(f.follower_id);
    });
    function item(id) {
      var euSigo = sigo.indexOf(id) >= 0;
      var meSegue = meSeguem.indexOf(id) >= 0;
      return { id: id, relacao: euSigo && meSegue ? "mutuo"
        : euSigo ? "voce-segue" : "segue-voce" };
    }
    return {
      solicitacoes: meSeguem.filter(function (id) {
        return sigo.indexOf(id) < 0;
      }).map(item),
      seguidores: meSeguem.map(item),
      seguindo: sigo.map(item)
    };
  }

  function idsAmigosMutuos(follows, meuId) {
    var sigo = [], meSeguem = [];
    (Array.isArray(follows) ? follows : []).forEach(function (f) {
      if (!f) return;
      if (f.follower_id === meuId && f.following_id && sigo.indexOf(f.following_id) < 0)
        sigo.push(f.following_id);
      if (f.following_id === meuId && f.follower_id && meSeguem.indexOf(f.follower_id) < 0)
        meSeguem.push(f.follower_id);
    });
    return sigo.filter(function (id) { return meSeguem.indexOf(id) >= 0; });
  }

  return {
    asArray: asArray,
    companhiasDe: companhiasDe,
    asObject: asObject,
    avatarSeguro: avatarSeguro,
    presencaTexto: presencaTexto,
    perfilParaLinha: perfilParaLinha,
    linhaParaPerfil: linhaParaPerfil,
    ondeAssistiuSeguro: ondeAssistiuSeguro,
    faixaEtariaSegura: faixaEtariaSegura,
    progressoSeguro: progressoSeguro,
    linhasSemProgresso: linhasSemProgresso,
    colunaFaltante: colunaFaltante,
    semColunas: semColunas,
    listasParaLinhas: listasParaLinhas,
    deduplicarLinhasTitulos: deduplicarLinhasTitulos,
    linhasParaListas: linhasParaListas,
    mesclar: mesclar,
    perfilVazio: perfilVazio,
    mapearAmigo: mapearAmigo,
    mapearSessao: mapearSessao,
    mapearIndicacao: mapearIndicacao,
    mapearMensagem: mapearMensagem,
    estadoWhatsApp: estadoWhatsApp,
    digitosWhatsApp: digitosWhatsApp,
    validarTelefone: validarTelefone,
    urlWhatsApp: urlWhatsApp,
    mensagemErroSync: mensagemErroSync,
    realtimeJoin: realtimeJoin,
    realtimeHeartbeat: realtimeHeartbeat,
    realtimeEventTable: realtimeEventTable,
    normalizarTermoBuscaNome: normalizarTermoBuscaNome,
    pedidoBuscaNome: pedidoBuscaNome,
    normalizarEmailBusca: normalizarEmailBusca,
    validarEmailBusca: validarEmailBusca,
    pedidoBuscaEmail: pedidoBuscaEmail,
    sanearPessoaBusca: sanearPessoaBusca,
    sanearPessoasBusca: sanearPessoasBusca,
    estadoBuscaPessoa: estadoBuscaPessoa,
    COMENTARIO_MAX: COMENTARIO_MAX,
    validarComentarioPublico: validarComentarioPublico,
    podeComentar: podeComentar,
    caminhoComentarios: caminhoComentarios,
    mapearComentario: mapearComentario,
    ordenarComentarios: ordenarComentarios,
    formatarQuandoComentario: formatarQuandoComentario,
    saoMutuos: saoMutuos,
    amizades: amizades,
    idsAmigosMutuos: idsAmigosMutuos
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = BFSync;
}
