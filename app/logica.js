"use strict";
/* ============================================================
   Bora de Filme — lógica pura (sem tela)
   Pontuação das indicações, filtros, aprendizado com as notas
   e validações. Fica separado da interface para poder ser
   testado automaticamente em tests/test-logica.js.
   ============================================================ */
(function (global) {
  var GENEROS = ["Ação", "Animação", "Aventura", "Comédia", "Crime", "Drama",
    "Documentário", "Família", "Fantasia", "Faroeste", "Ficção científica",
    "Guerra", "História", "Mistério", "Musical", "Romance", "Suspense",
    "Terror"];
  var PLATAFORMAS = ["Netflix", "Prime Video", "Max", "Disney+", "Globoplay",
    "Apple TV+", "Paramount+", "Crunchyroll", "YouTube"];
  var HUMORES = [
    { id: "rir", rotulo: "Quero rir" },
    { id: "chorar", rotulo: "Quero chorar" },
    { id: "tensao", rotulo: "Quero tensão" },
    { id: "relaxar", rotulo: "Quero relaxar" },
    { id: "pensar", rotulo: "Quero pensar" },
    { id: "adrenalina", rotulo: "Quero adrenalina" }
  ];
  var COMPANHIAS = [
    { id: "sozinho", rotulo: "Sozinho(a)" },
    { id: "casal", rotulo: "Em casal" },
    { id: "familia", rotulo: "Em família" },
    { id: "amigos", rotulo: "Com amigos" }
  ];
  var RESTRICOES = [
    { id: "sem-terror", rotulo: "Sem terror" },
    { id: "sem-violencia", rotulo: "Sem violência pesada" },
    { id: "sem-drama-pesado", rotulo: "Sem drama muito pesado" }
  ];

  /* Companhia virou lista na 0.0.4 (dá para marcar mais de
     uma). Dado antigo era uma string só ("casal"): migra
     para lista de um item sem perder nada. Id fora da lista
     conhecida é descartado, sem duplicar. */
  function normalizarCompanhias(valor) {
    var ids = COMPANHIAS.map(function (c) { return c.id; });
    var lista = Array.isArray(valor) ? valor
      : (typeof valor === "string" && valor ? [valor] : []);
    var out = [];
    lista.forEach(function (id) {
      if (ids.indexOf(id) >= 0 && out.indexOf(id) < 0) out.push(id);
    });
    return out;
  }

  /* Onde a pessoa assistiu (0.0.5): escolha única e opcional
     no fluxo de Já assisti. As opções nascem das plataformas
     do título; Cinema/Outro/Não lembro sempre existem. O valor
     salvo é texto curto (nome da plataforma ou uma dessas
     opções), para continuar válido se o catálogo mudar. */
  var ONDE_ASSISTIU_FIXAS = ["Cinema", "Outro",
    "Não lembro / prefiro não dizer"];
  function sanearOndeAssistiu(valor) {
    if (typeof valor !== "string") return "";
    var limpo = valor.replace(/[\u0000-\u001f\u007f<>]/g, " ")
      .replace(/\s+/g, " ").trim();
    return limpo.length <= 40 ? limpo : "";
  }
  function opcoesOndeAssistiu(titulo, atual) {
    var out = [];
    function somar(valor) {
      var limpo = sanearOndeAssistiu(valor);
      if (limpo && out.indexOf(limpo) < 0) out.push(limpo);
    }
    ((titulo && titulo.plataformas) || []).forEach(somar);
    ((titulo && titulo.plataformasExtras) || []).forEach(somar);
    somar(atual);
    ONDE_ASSISTIU_FIXAS.forEach(somar);
    return out;
  }
  function fraseOndeAssistiu(valor, sujeito) {
    var onde = sanearOndeAssistiu(valor);
    if (!onde || onde === "Não lembro / prefiro não dizer") return "";
    var inicio = sujeito === "" ? "Assistiu"
      : (sujeito || "Você") + " assistiu";
    if (onde === "Cinema") return inicio + " no cinema";
    if (onde === "Outro") return inicio + " em outro lugar";
    var masculinas = ["Disney+", "Prime Video", "YouTube",
      "Google Play", "Microsoft Store", "Claro tv+"];
    var artigo = masculinas.indexOf(onde) >= 0 ? "no" : "na";
    return inicio + " " + artigo + " " + onde;
  }

  function rotuloHumor(id) {
    for (var i = 0; i < HUMORES.length; i++) {
      if (HUMORES[i].id === id) return HUMORES[i].rotulo;
    }
    return id;
  }

  /* Busca sem se importar com acento, maiúscula nem
     pontuação: "acao" acha "Ação" e "dune part" acha
     "Dune: Part Two" (nome original) e "Duna: Parte Dois". */
  function normalizar(texto) {
    return String(texto || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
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
       - sem original ou nomes iguais: o nome que houver,
         sem repetir.
     O outro nome aparece pequeno no detalhe. A mesma regra
     vive na funcao catalogo (servidor), que manda
     tituloConhecido pronto; aqui ela cobre titulo guardado
     antigo, sem o campo novo. */
  /* Excecoes consagradas: serie em ingles conhecida no Brasil
     pelo nome em portugues (auditoria 0.0.100). */
  var SERIES_CONHECIDAS_EM_PORTUGUES = {
    "wednesday": true, "everybody hates chris": true,
    "everybody still hates chris": true,
    "the fresh prince of bel air": true, "my wife and kids": true,
    "full house": true, "the simpsons": true,
    "spongebob squarepants": true, "woody woodpecker": true,
    "the new woody woodpecker show": true, "the x files": true,
    "buffy the vampire slayer": true, "the vampire diaries": true,
    "supernatural": true, "avatar the last airbender": true,
    "dune prophecy": true, "station 19": true,
    "thomas friends": true, "barney friends": true,
    "garfield and friends": true, "super friends": true,
    "marvel s avengers": true,
    "the avengers earth s mightiest heroes": true,
    "the continental from the world of john wick": true
  };
  function serieConhecidaEmPortugues(original) {
    var n = normalizar(original);
    if (SERIES_CONHECIDAS_EM_PORTUGUES[n]) return true;
    return /^(kamp koral|spongebob|woody woodpecker|the simpsons)\b/.test(n);
  }
  function tituloConhecidoDe(titulo, tituloOriginal, idiomaOriginal, tipo,
      conhecidoServidor) {
    var portugues = String(titulo || "").trim();
    var original = String(tituloOriginal || "").trim();
    if (!original) return portugues;
    if (!portugues) return original;
    if (original.toLowerCase() === portugues.toLowerCase()) {
      return portugues;
    }
    if (tipo !== "serie") return portugues;
    if (serieConhecidaEmPortugues(original)) return portugues;
    var idioma = String(idiomaOriginal || "").trim().toLowerCase();
    if (idioma === "en") return original;
    if (idioma) return portugues;
    /* Sem idioma (funcao antiga nao mandava idiomaOriginal):
       se o servidor apontou o nome em portugues, ou o original
       nao e alfabeto latino (Round 6, Pokemon, Naruto), o
       conhecido aqui e o portugues. */
    if (conhecidoServidor &&
        normalizar(conhecidoServidor) === normalizar(portugues)) {
      return portugues;
    }
    if (/[^\u0000-\u024f]/.test(original)) return portugues;
    return original;
  }

  function porId(catalogo, id) {
    for (var i = 0; i < catalogo.length; i++) {
      if (catalogo[i].id === id) return catalogo[i];
    }
    return null;
  }

  // Faixas de duração (em série vale a duração do episódio).
  function faixaDuracao(minutos) {
    if (!minutos) return ""; // duração desconhecida (catálogo real)
    if (minutos <= 100) return "rapidinho";
    if (minutos <= 140) return "normal";
    return "maratona";
  }
  function rotuloDuracao(titulo) {
    if (!titulo.minutos) {
      return titulo.detalhe || "duração a confirmar";
    }
    if (titulo.tipo === "serie") {
      return "episódios de ~" + titulo.minutos + " min" +
        (titulo.detalhe ? " · " + titulo.detalhe : "");
    }
    var h = Math.floor(titulo.minutos / 60);
    var m = titulo.minutos % 60;
    if (h === 0) return m + " min";
    return h + "h" + (m ? " " + (m < 10 ? "0" : "") + m + "min" : "");
  }

  function violaRestricao(titulo, restricoes) {
    restricoes = restricoes || [];
    if (restricoes.indexOf("sem-terror") >= 0 &&
        (titulo.generos || []).indexOf("Terror") >= 0) return "sem-terror";
    if (restricoes.indexOf("sem-violencia") >= 0 &&
        (titulo.avisos || []).indexOf("violencia") >= 0) return "sem-violencia";
    if (restricoes.indexOf("sem-drama-pesado") >= 0 &&
        (titulo.avisos || []).indexOf("pesado") >= 0) return "sem-drama-pesado";
    return null;
  }

  /* Aprendizado com as notas: cada gênero ganha ou perde pontos
     conforme as notas que a pessoa deu (5 estrelas aproxima,
     1 estrela afasta), favoritos e "quero assistir" também contam. */
  function afinidadeGeneros(catalogo, listas) {
    var afinidade = {};
    function somar(titulo, pontos) {
      if (!titulo) return;
      (titulo.generos || []).forEach(function (g) {
        afinidade[g] = (afinidade[g] || 0) + pontos;
      });
    }
    var assistidos = (listas && listas.assistidos) || {};
    Object.keys(assistidos).forEach(function (id) {
      var estrelas = assistidos[id] && assistidos[id].estrelas;
      if (!estrelas) return;
      // 5 -> +6, 4 -> +3, 3 -> 0, 2 -> -3, 1 -> -6
      somar(porId(catalogo, id), (estrelas - 3) * 3);
    });
    ((listas && listas.favoritos) || []).forEach(function (id) {
      somar(porId(catalogo, id), 4);
    });
    ((listas && listas.quero) || []).forEach(function (id) {
      somar(porId(catalogo, id), 2);
    });
    return afinidade;
  }

  /* Pontua um título para a pessoa e explica o porquê em
     linguagem simples. Restrição violada derruba a pontuação. */
  function pontuar(titulo, perfil, listas, humor, afinidade) {
    perfil = perfil || {};
    listas = listas || {};
    afinidade = afinidade || {};
    var pontos = titulo.nota || 0; // nota geral entra como base (0 a 10)
    var motivos = [];

    var generosFavoritos = perfil.generos || [];
    var generosQueCombinam = (titulo.generos || []).filter(function (g) {
      return generosFavoritos.indexOf(g) >= 0;
    });
    if (generosQueCombinam.length) {
      pontos += generosQueCombinam.length * 6;
      motivos.push("combina com seu gosto por " +
        generosQueCombinam.join(" e ").toLowerCase());
    }

    if (humor && (titulo.humores || []).indexOf(humor) >= 0) {
      pontos += 9;
      motivos.push("é do clima que você pediu agora");
    }

    var assinadas = perfil.plataformas || [];
    var ondeAssina = (titulo.plataformas || []).filter(function (p) {
      return assinadas.indexOf(p) >= 0;
    });
    if (ondeAssina.length) {
      pontos += 7;
      motivos.push("está numa plataforma que você assina (" + ondeAssina[0] + ")");
    } else if (assinadas.length) {
      pontos -= 4;
    }

    // aprendizado com notas/favoritos/quero assistir
    var aprendido = 0;
    (titulo.generos || []).forEach(function (g) { aprendido += afinidade[g] || 0; });
    if (aprendido !== 0) {
      pontos += Math.max(-12, Math.min(12, aprendido));
      if (aprendido >= 6) {
        motivos.push("parece com títulos que você avaliou bem");
      } else if (aprendido <= -6) {
        motivos.push("é de um estilo que você avaliou mal antes");
      }
    }

    /* Todas as companhias marcadas contam (0.0.4): quem vê em
       casal E em família recebe os dois empurrões quando o
       título combina com os dois jeitos. */
    var companhias = normalizarCompanhias(perfil.companhia);
    var generosTitulo = titulo.generos || [];
    if (companhias.indexOf("familia") >= 0 &&
        generosTitulo.indexOf("Família") >= 0) {
      pontos += 4;
      motivos.push("funciona bem para ver em família");
    }
    if (companhias.indexOf("casal") >= 0 &&
        generosTitulo.indexOf("Romance") >= 0) {
      pontos += 3;
      motivos.push("bom para ver em casal");
    }
    if (companhias.indexOf("amigos") >= 0 &&
        (generosTitulo.indexOf("Comédia") >= 0 ||
         generosTitulo.indexOf("Ação") >= 0)) {
      pontos += 3;
      motivos.push("combina com uma sessão com amigos");
    }
    if (companhias.indexOf("sozinho") >= 0 &&
        (generosTitulo.indexOf("Drama") >= 0 ||
         generosTitulo.indexOf("Suspense") >= 0)) {
      pontos += 2;
      motivos.push("bom para ver sozinho(a), no seu ritmo");
    }

    if ((listas.quero || []).indexOf(titulo.id) >= 0) {
      motivos.push("já está na sua lista de quero assistir");
    }

    var violacao = violaRestricao(titulo, perfil.restricoes);
    if (violacao) {
      pontos -= 60;
      motivos = ["fora das suas restrições"];
    }

    if (!motivos.length) {
      motivos.push((titulo.nota || 0) >= 8.5
        ? "é muito bem avaliado"
        : "pode ser uma boa descoberta");
    }
    return { titulo: titulo, pontos: pontos, motivos: motivos };
  }

  /* Indicações ordenadas. Quem já assistiu sai da lista (e a nota
     que deu continua ensinando). Restrições tiram o título da frente. */
  function recomendar(catalogo, perfil, listas, humor, limite,
                      catalogoAfinidade, opcoes) {
    opcoes = opcoes || {};
    listas = listas || {};
    var assistidos = listas.assistidos || {};
    /* A afinidade aprende com todos os títulos reais já
       conhecidos neste aparelho (listas e notas antigas),
       mesmo quando as indicações vêm de uma lista nova. */
    var afinidade = afinidadeGeneros(catalogoAfinidade || catalogo, listas);
    var resultado = catalogo
      .filter(function (titulo) { return !assistidos[titulo.id]; })
      .filter(function (titulo) {
        return respeitaIdade(titulo,
          opcoes.faixaEtaria !== undefined ? opcoes.faixaEtaria
            : (perfil && perfil.faixaEtaria)) &&
          cabeNoTempo(titulo, opcoes.tempo);
      })
      .map(function (titulo) {
        return pontuar(titulo, perfil, listas, humor, afinidade);
      })
      .filter(function (item) { return item.pontos > -20; })
      .sort(function (a, b) {
        if (b.pontos !== a.pontos) return b.pontos - a.pontos;
        return (b.titulo.nota || 0) - (a.titulo.nota || 0);
      });
    return limite ? resultado.slice(0, limite) : resultado;
  }

  /* Separa as indicações já ordenadas em filmes e séries
     (0.0.4), mantendo a ordem por gosto dentro de cada grupo. */
  function separarIndicacoes(itens) {
    var filmes = [], series = [];
    (itens || []).forEach(function (item) {
      if (!item || !item.titulo) return;
      if (item.titulo.tipo === "serie") series.push(item);
      else filmes.push(item);
    });
    return { filmes: filmes, series: series };
  }

  /* Filtros da aba Buscar. Campo vazio = sem filtro naquele item. */
  function filtrar(catalogo, filtros, perfil) {
    filtros = filtros || {};
    var busca = normalizar(filtros.busca);
    return catalogo.filter(function (titulo) {
      if (busca && normalizar(titulo.titulo).indexOf(busca) < 0 &&
          normalizar(titulo.tituloOriginal).indexOf(busca) < 0 &&
          normalizar(titulo.tituloConhecido).indexOf(busca) < 0) {
        return false;
      }
      if (filtros.tipo && titulo.tipo !== filtros.tipo) return false;
      if (filtros.genero && (titulo.generos || []).indexOf(filtros.genero) < 0) return false;
      if (filtros.humor && (titulo.humores || []).indexOf(filtros.humor) < 0) return false;
      if (filtros.duracao && faixaDuracao(titulo.minutos) !== filtros.duracao) return false;
      if (!cabeNoTempo(titulo, filtros.tempo)) return false;
      if (!respeitaIdade(titulo,
          filtros.faixaEtaria !== undefined ? filtros.faixaEtaria
            : (perfil && perfil.faixaEtaria))) return false;
      if (filtros.notaMinima && (!titulo.nota || titulo.nota < Number(filtros.notaMinima))) return false;
      if (filtros.ano && !titulo.ano) return false;
      if (filtros.ano === "recentes" && titulo.ano < 2020) return false;
      if (filtros.ano === "2010" && (titulo.ano < 2010 || titulo.ano > 2019)) return false;
      if (filtros.ano === "2000" && (titulo.ano < 2000 || titulo.ano > 2009)) return false;
      if (filtros.ano === "classicos" && titulo.ano >= 2000) return false;
      if (filtros.plataforma === "minhas") {
        var assinadas = (perfil && perfil.plataformas) || [];
        var tem = (titulo.plataformas || []).some(function (p) {
          return assinadas.indexOf(p) >= 0;
        });
        if (!tem) return false;
      } else if (filtros.plataforma) {
        if ((titulo.plataformas || []).indexOf(filtros.plataforma) < 0) return false;
      }
      return true;
    }).sort(function (a, b) { return (b.nota || 0) - (a.nota || 0); });
  }

  /* Validações de formulário — devolvem a mensagem de erro em
     português simples, ou "" quando está tudo certo. */
  function validarSessao(dados, hojeISO) {
    dados = dados || {};
    if (!dados.tituloId) return "Escolha o filme ou a série da sessão.";
    if (!dados.data) return "Escolha o dia da sessão.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.data)) return "O dia da sessão não parece válido.";
    if (hojeISO && dados.data < hojeISO) return "O dia da sessão já passou. Escolha um dia de hoje em diante.";
    if (!dados.hora) return "Escolha a hora da sessão.";
    if (!/^\d{2}:\d{2}$/.test(dados.hora)) return "A hora da sessão não parece válida.";
    if (!dados.amigos || !dados.amigos.length) {
      return "Convide pelo menos um amigo para a sessão.";
    }
    return "";
  }

  function validarAvaliacao(estrelas, comentario) {
    if (!estrelas || estrelas < 1 || estrelas > 5) {
      return "Toque nas estrelas para dar sua nota de 1 a 5.";
    }
    if (comentario && comentario.length > 140) {
      return "O comentário pode ter no máximo 140 letras.";
    }
    return "";
  }

  function validarIndicacao(amigoId, recado) {
    if (!amigoId) return "Escolha para qual amigo você quer indicar.";
    if (recado && recado.length > 140) {
      return "O recado pode ter no máximo 140 letras.";
    }
    return "";
  }

  function validarMensagem(texto) {
    if (!texto || !texto.trim()) return "Escreva uma mensagem antes de enviar.";
    if (texto.length > 500) return "A mensagem pode ter no máximo 500 letras.";
    return "";
  }


  /* ----- faixa etária e classificação indicativa (0.0.127) -----
     Pergunta no começo e editável no Perfil. "" = prefiro não
     dizer (sem filtro). "18" = 18+ (sem limite). Para menor,
     título com classificação conhecida acima da faixa sai das
     indicações/busca; classificação DESCONHECIDA também sai
     para menor (escolha documentada: sem saber, não arrisca
     mostrar título impróprio para criança). Nunca inventamos
     classificação: sem dado da fonte, fica "". */
  var FAIXAS_ETARIAS = [
    { id: "10", rotulo: "Até 10 anos" },
    { id: "12", rotulo: "12 anos" },
    { id: "14", rotulo: "14 anos" },
    { id: "16", rotulo: "16 anos" },
    { id: "18", rotulo: "18 anos ou mais" },
    { id: "", rotulo: "Prefiro não dizer" }
  ];
  function normalizarFaixaEtaria(valor) {
    var v = String(valor == null ? "" : valor).trim();
    return ["10", "12", "14", "16", "18"].indexOf(v) >= 0 ? v : "";
  }
  function rotuloFaixaEtaria(valor) {
    var v = normalizarFaixaEtaria(valor);
    for (var i = 0; i < FAIXAS_ETARIAS.length; i++) {
      if (FAIXAS_ETARIAS[i].id === v) return FAIXAS_ETARIAS[i].rotulo;
    }
    return "Prefiro não dizer";
  }
  /* "L" (livre) -> 0; "10".."18" -> número; resto -> null. */
  function classificacaoNumero(valor) {
    var v = String(valor == null ? "" : valor).trim().toUpperCase();
    if (v === "L" || v === "LIVRE") return 0;
    if (/^(10|12|14|16|18)$/.test(v)) return Number(v);
    return null;
  }
  function rotuloClassificacao(valor) {
    var n = classificacaoNumero(valor);
    if (n === null) return "";
    return n === 0 ? "Livre" : n + " anos";
  }
  function respeitaIdade(titulo, faixaEtaria) {
    var faixa = normalizarFaixaEtaria(faixaEtaria);
    if (!faixa || faixa === "18") return true;
    var n = classificacaoNumero(titulo && titulo.classificacao);
    if (n === null) return false; // desconhecida: fora para menor
    return n <= Number(faixa);
  }

  /* ----- tempo que tenho (0.0.127) ----- */
  var TEMPOS = [
    { id: "", rotulo: "Sem limite" },
    { id: "30", rotulo: "30 min" },
    { id: "60", rotulo: "1h" },
    { id: "90", rotulo: "1h30" },
    { id: "120", rotulo: "2h" }
  ];
  function normalizarTempo(valor) {
    var v = String(valor == null ? "" : valor).trim();
    return ["30", "60", "90", "120"].indexOf(v) >= 0 ? v : "";
  }
  /* Duração desconhecida não cabe garantida: com limite
     escolhido, título sem minutos sai (honesto). Em série,
     minutos é a duração do episódio. */
  function cabeNoTempo(titulo, tempo) {
    var limite = normalizarTempo(tempo);
    if (!limite) return true;
    var minutos = titulo && Number(titulo.minutos);
    return !!minutos && minutos <= Number(limite);
  }

  /* ----- continuar assistindo: progresso de série (0.0.127) ----- */
  function sanearProgresso(valor) {
    if (!valor || typeof valor !== "object") return null;
    var temporada = Math.round(Number(valor.temporada));
    var episodio = Math.round(Number(valor.episodio));
    if (!(temporada >= 1 && temporada <= 99)) return null;
    if (!(episodio >= 1 && episodio <= 9999)) return null;
    return { temporada: temporada, episodio: episodio,
             atualizadoEm: typeof valor.atualizadoEm === "string"
               ? valor.atualizadoEm : null };
  }
  function rotuloProgresso(progresso) {
    var p = sanearProgresso(progresso);
    if (!p) return "";
    return "Temporada " + p.temporada + ", episódio " + p.episodio;
  }

  /* ----- roleta do filme (0.0.127) -----
     Candidatos: meu "quero assistir" + o de amigos mútuos.
     Cada candidato {id, de: [nomes]} ("você" e/ou amigos).
     Sorteio puro com aleatório injetável; girar de novo evita
     repetir o mesmo quando há alternativa. */
  function candidatosRoleta(meusIds, queroAmigos) {
    var porId = {};
    function somar(id, quem) {
      if (!id || typeof id !== "string") return;
      if (!porId[id]) porId[id] = { id: id, de: [] };
      if (porId[id].de.indexOf(quem) < 0) porId[id].de.push(quem);
    }
    (meusIds || []).forEach(function (id) { somar(id, "você"); });
    (queroAmigos || []).forEach(function (amigo) {
      if (!amigo) return;
      (amigo.ids || []).forEach(function (id) {
        somar(id, amigo.nome || "amigo(a)");
      });
    });
    return Object.keys(porId).map(function (id) { return porId[id]; });
  }
  function sortearRoleta(candidatos, aleatorio, evitarId) {
    var lista = (candidatos || []).filter(Boolean);
    if (!lista.length) return null;
    var opcoes = lista.length > 1 && evitarId
      ? lista.filter(function (c) { return c.id !== evitarId; })
      : lista;
    if (!opcoes.length) opcoes = lista;
    var r = typeof aleatorio === "function" ? aleatorio() : Math.random();
    var indice = Math.min(opcoes.length - 1,
      Math.max(0, Math.floor(r * opcoes.length)));
    return opcoes[indice];
  }

  /* ----- "Saiu!" (0.0.127) -----
     Compara as plataformas de antes (foto guardada no aparelho)
     com as de agora: aviso só quando um streaming ASSINADO
     aparece que não estava na foto. Título sem foto anterior
     só ganha foto (linha de base), sem aviso falso. */
  function novidadesStreaming(ids, antes, agora, assinadas) {
    var out = [];
    (ids || []).forEach(function (id) {
      if (!antes || !Object.prototype.hasOwnProperty.call(antes, id)) return;
      var novas = ((agora && agora[id]) || []).filter(function (p) {
        return (assinadas || []).indexOf(p) >= 0 &&
          (antes[id] || []).indexOf(p) < 0;
      });
      if (novas.length) out.push({ id: id, plataformas: novas });
    });
    return out;
  }

  /* ----- estatísticas do Perfil (0.0.127) ----- */
  function estatisticas(assistidos, catalogo, agoraISO) {
    assistidos = assistidos || {};
    var ids = Object.keys(assistidos);
    var agora = agoraISO ? new Date(agoraISO) : new Date();
    var somaNotas = 0, comNota = 0, noMes = 0;
    var generos = {};
    ids.forEach(function (id) {
      var a = assistidos[id] || {};
      if (a.estrelas >= 1 && a.estrelas <= 5) {
        somaNotas += a.estrelas; comNota++;
      }
      var quando = a.atualizadoEm ? new Date(a.atualizadoEm) : null;
      if (quando && !isNaN(quando.getTime()) &&
          quando.getFullYear() === agora.getFullYear() &&
          quando.getMonth() === agora.getMonth()) noMes++;
      var titulo = porId(catalogo || [], id);
      ((titulo && titulo.generos) || []).forEach(function (g) {
        generos[g] = (generos[g] || 0) + 1;
      });
    });
    var generoFavorito = "";
    Object.keys(generos).sort().forEach(function (g) {
      if (!generoFavorito || generos[g] > generos[generoFavorito]) {
        generoFavorito = g;
      }
    });
    return {
      total: ids.length,
      noMes: noMes,
      notaMedia: comNota ? Math.round(somaNotas / comNota * 10) / 10 : 0,
      generoFavorito: generoFavorito
    };
  }


  /* ----- desafio 30 filmes em 30 dias (0.0.127) -----
     Conta filmes marcados "já assisti" a partir do início
     (atualizadoEm). Título desconhecido neste aparelho não
     conta como filme confirmado. Selos em 1/10/20/30. */
  function progressoDesafio(inicioISO, assistidos, catalogo, hojeISO) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(inicioISO || "")) {
      return { ativo: false, feitos: 0, faltam: 30, diaAtual: 0,
               selos: [], concluido: false, encerrado: false };
    }
    var inicio = new Date(inicioISO + "T12:00:00");
    var hoje = hojeISO ? new Date(hojeISO + "T12:00:00") : new Date();
    var diaAtual = Math.floor((hoje - inicio) / 86400000) + 1;
    var feitos = 0;
    Object.keys(assistidos || {}).forEach(function (id) {
      var a = assistidos[id] || {};
      var quando = a.atualizadoEm ? new Date(a.atualizadoEm) : null;
      if (!quando || isNaN(quando.getTime()) || quando < inicio) return;
      var titulo = porId(catalogo || [], id);
      if (titulo && titulo.tipo === "filme") feitos++;
    });
    var selos = [];
    if (feitos >= 1) selos.push("Primeiro filme 🎬");
    if (feitos >= 10) selos.push("10 filmes 🔥");
    if (feitos >= 20) selos.push("20 filmes 💪");
    if (feitos >= 30) selos.push("30 filmes 🏆");
    return {
      ativo: true, feitos: feitos,
      faltam: Math.max(0, 30 - feitos),
      diaAtual: Math.max(1, Math.min(30, diaAtual)),
      selos: selos, concluido: feitos >= 30,
      encerrado: diaAtual > 30 && feitos < 30
    };
  }

  /* ----- importar CSV Letterboxd/Trakt (0.0.127) -----
     Aceita CSV com cabeçalho contendo nome do título
     (Name/Title/titulo) e ano opcional (Year/Ano) e nota
     opcional (Rating/Nota, escala 0.5-5 do Letterboxd ou
     1-10 do Trakt). Parser simples com aspas. Devolve até
     100 itens {titulo, ano, estrelas}. */
  function dividirLinhaCSV(linha) {
    var campos = [], atual = "", dentroAspas = false;
    for (var i = 0; i < linha.length; i++) {
      var c = linha[i];
      if (dentroAspas) {
        if (c === '"' && linha[i + 1] === '"') { atual += '"'; i++; }
        else if (c === '"') dentroAspas = false;
        else atual += c;
      } else if (c === '"') dentroAspas = true;
      else if (c === "," || c === ";") { campos.push(atual); atual = ""; }
      else atual += c;
    }
    campos.push(atual);
    return campos.map(function (campo) { return campo.trim(); });
  }
  function parsearCSVImportacao(texto) {
    var linhas = String(texto || "").replace(/^\ufeff/, "")
      .split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (linhas.length < 2) return [];
    var cabecalho = dividirLinhaCSV(linhas[0]).map(normalizar);
    function coluna(nomes) {
      for (var i = 0; i < nomes.length; i++) {
        var idx = cabecalho.indexOf(nomes[i]);
        if (idx >= 0) return idx;
      }
      return -1;
    }
    var iTitulo = coluna(["name", "title", "titulo", "movie", "show"]);
    var iAno = coluna(["year", "ano", "release year"]);
    var iNota = coluna(["rating", "nota", "your rating", "rate"]);
    if (iTitulo < 0) return [];
    var out = [], vistos = {};
    linhas.slice(1).forEach(function (linha) {
      if (out.length >= 100) return;
      var campos = dividirLinhaCSV(linha);
      var titulo = String(campos[iTitulo] || "").trim().slice(0, 160);
      if (!titulo) return;
      var ano = iAno >= 0 ? Math.round(Number(campos[iAno])) : 0;
      if (!(ano >= 1800 && ano <= 2200)) ano = 0;
      var chave = normalizar(titulo) + "|" + ano;
      if (vistos[chave]) return;
      vistos[chave] = true;
      var estrelas = 0;
      if (iNota >= 0) {
        var nota = Number(String(campos[iNota] || "").replace(",", "."));
        if (nota > 5 && nota <= 10) nota = nota / 2;
        if (nota >= 0.5 && nota <= 5) estrelas = Math.max(1, Math.round(nota));
      }
      out.push({ titulo: titulo, ano: ano, estrelas: estrelas });
    });
    return out;
  }
  /* Casa resultado da busca com item importado: nome igual
     (sem acento) e ano igual quando os dois são conhecidos;
     senão, primeiro resultado com ano batendo; senão null. */
  function casarImportado(item, resultados) {
    var lista = resultados || [];
    var nomeItem = normalizar(item && item.titulo);
    var porNome = lista.filter(function (t) {
      return normalizar(t.titulo) === nomeItem ||
        normalizar(t.tituloOriginal) === nomeItem ||
        normalizar(t.tituloConhecido) === nomeItem;
    });
    var candidatos = porNome.length ? porNome : lista;
    if (item && item.ano) {
      var porAno = candidatos.filter(function (t) {
        return t.ano === item.ano;
      });
      if (porAno.length) return porAno[0];
      return porNome.length ? porNome[0] : null;
    }
    return candidatos[0] || null;
  }

  /* ----- modo casal/match (0.0.127) -----
     Curtir no match = entrar no meu "quero assistir"
     (sincroniza como sempre). Match = amigo mútuo também
     tem o título no "quero assistir" dele. */
  function matchesDe(meusIds, queroAmigos) {
    var meus = {};
    (meusIds || []).forEach(function (id) { meus[id] = true; });
    var out = [];
    (queroAmigos || []).forEach(function (amigo) {
      if (!amigo) return;
      (amigo.ids || []).forEach(function (id) {
        if (meus[id]) {
          out.push({ id: id, amigoId: amigo.id || "",
                     nome: amigo.nome || "amigo(a)",
                     chave: (amigo.id || "") + "|" + id });
        }
      });
    });
    return out;
  }

  var api = {
    GENEROS: GENEROS, PLATAFORMAS: PLATAFORMAS, HUMORES: HUMORES,
    COMPANHIAS: COMPANHIAS, RESTRICOES: RESTRICOES,
    rotuloHumor: rotuloHumor, normalizarCompanhias: normalizarCompanhias,
    ONDE_ASSISTIU_FIXAS: ONDE_ASSISTIU_FIXAS,
    sanearOndeAssistiu: sanearOndeAssistiu,
    opcoesOndeAssistiu: opcoesOndeAssistiu,
    fraseOndeAssistiu: fraseOndeAssistiu,
    normalizar: normalizar, tituloConhecidoDe: tituloConhecidoDe,
    serieConhecidaEmPortugues: serieConhecidaEmPortugues,
    porId: porId,
    faixaDuracao: faixaDuracao, rotuloDuracao: rotuloDuracao,
    violaRestricao: violaRestricao, afinidadeGeneros: afinidadeGeneros,
    pontuar: pontuar, recomendar: recomendar,
    separarIndicacoes: separarIndicacoes, filtrar: filtrar,
    validarSessao: validarSessao, validarAvaliacao: validarAvaliacao,
    validarIndicacao: validarIndicacao, validarMensagem: validarMensagem,
    FAIXAS_ETARIAS: FAIXAS_ETARIAS,
    normalizarFaixaEtaria: normalizarFaixaEtaria,
    rotuloFaixaEtaria: rotuloFaixaEtaria,
    classificacaoNumero: classificacaoNumero,
    rotuloClassificacao: rotuloClassificacao,
    respeitaIdade: respeitaIdade,
    TEMPOS: TEMPOS, normalizarTempo: normalizarTempo,
    cabeNoTempo: cabeNoTempo,
    sanearProgresso: sanearProgresso, rotuloProgresso: rotuloProgresso,
    candidatosRoleta: candidatosRoleta, sortearRoleta: sortearRoleta,
    novidadesStreaming: novidadesStreaming,
    estatisticas: estatisticas,
    progressoDesafio: progressoDesafio,
    parsearCSVImportacao: parsearCSVImportacao,
    casarImportado: casarImportado,
    matchesDe: matchesDe
  };
  global.BFLogica = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
