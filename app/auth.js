"use strict";
/* Lógica de autenticação do Bora de Filme (Supabase Auth).
   Funções puras, sem DOM — testáveis em Node (tests/test-auth.js).
   Login só com Google (decisão de Daniel na 0.03: outro
   provedor não fazia sentido para o público do app de filmes).
   Quem já tinha sessão continua logado normalmente. */
var BFAuth = (function () {
  var REDIRECT = "boradefilme://auth-callback";

  /* Configuração utilizável: URL https://*.supabase.co e chave
     pública com pelo menos 20 caracteres. Config vazia (app
     ainda sem servidor) é inválida de propósito. */
  function configValid(cfg) {
    return !!(cfg && typeof cfg.SUPABASE_URL === "string" &&
      /^https:\/\/[^\s]+\.supabase\.co\/?$/.test(cfg.SUPABASE_URL.trim()) &&
      typeof cfg.SUPABASE_ANON_KEY === "string" &&
      cfg.SUPABASE_ANON_KEY.trim().length >= 20);
  }

  /* O botão do Google só aparece quando a flag está ligada
     (provedor configurado no servidor). */
  function providerEnabled(cfg, provider) {
    if (!cfg || provider !== "google") return false;
    return cfg.GOOGLE_ENABLED === true;
  }

  function baseUrl(cfg) {
    return String((cfg && cfg.SUPABASE_URL) || "").trim().replace(/\/+$/, "");
  }

  function providerLabel(p) {
    return p === "google" ? "Google" : "Conta";
  }

  /* Para onde o servidor devolve a pessoa depois do login.
     No Android é o esquema do app; na versão web/PWA, o
     config gerado define AUTH_REDIRECT com a URL https do
     site. Qualquer outro formato é recusado e volta ao
     padrão do app. */
  function redirectUrl(cfg) {
    var r = cfg && typeof cfg.AUTH_REDIRECT === "string"
      ? cfg.AUTH_REDIRECT.trim() : "";
    if (/^https:\/\/[^\s]+$/.test(r)) return r;
    return REDIRECT;
  }

  /* URL que abre no navegador do sistema para o login com
     Google. Qualquer outro provedor é recusado: o app só
     entra com Google. */
  function buildAuthorizeUrl(cfg, provider) {
    if (provider !== "google") return "";
    return baseUrl(cfg) + "/auth/v1/authorize?provider=google" +
      "&redirect_to=" + encodeURIComponent(redirectUrl(cfg));
  }

  /* Interpreta o retorno boradefilme://auth-callback#access_token=...
     Só aceita o prefixo exato do REDIRECT (seguido de # ou ?):
     qualquer outra URL é recusada, para nenhum outro app/link
     injetar uma sessão falsa. Retorna {ok:true, session:{...}}
     ou {ok:false, error:"..."} com erro em português claro. */
  function parseCallback(url) {
    if (!url || typeof url !== "string") {
      return { ok: false, error: "Retorno vazio do login. Tente entrar de novo." };
    }
    if (url !== REDIRECT &&
        url.indexOf(REDIRECT + "#") !== 0 &&
        url.indexOf(REDIRECT + "?") !== 0) {
      return { ok: false, error: "Retorno de login não reconhecido. Tente entrar de novo." };
    }
    var resto = url.slice(REDIRECT.length);
    var hash = "";
    var query = "";
    var iHash = resto.indexOf("#");
    if (iHash >= 0) hash = resto.slice(iHash + 1);
    var antesDoHash = iHash >= 0 ? resto.slice(0, iHash) : resto;
    if (antesDoHash.charAt(0) === "?") query = antesDoHash.slice(1);
    var params = {};
    [query, hash].forEach(function (part) {
      part.split("&").forEach(function (kv) {
        if (!kv) return;
        var i = kv.indexOf("=");
        var k = i >= 0 ? kv.slice(0, i) : kv;
        var v = i >= 0 ? kv.slice(i + 1) : "";
        try { params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, " ")); }
        catch (e) { params[k] = v; }
      });
    });
    if (params.error || params.error_description) {
      return { ok: false, error: friendlyAuthError(params.error_description || params.error) };
    }
    if (!params.access_token) {
      return { ok: false, error: "O retorno do login veio sem a chave de acesso. Tente entrar de novo." };
    }
    var expiresIn = parseInt(params.expires_in, 10);
    return {
      ok: true,
      session: {
        access_token: params.access_token,
        refresh_token: params.refresh_token || "",
        provider_token: params.provider_token || "",
        token_type: params.token_type || "bearer",
        expires_at: Date.now() + (isNaN(expiresIn) ? 3600 : expiresIn) * 1000
      }
    };
  }

  /* Sessão a partir da resposta de renovação (refresh token).
     Sem access_token não há sessão: devolve null. */
  function sessionFromTokenResponse(d, now) {
    if (!d || typeof d !== "object" || !d.access_token) return null;
    var base = typeof now === "number" ? now : Date.now();
    var expiresAt;
    if (typeof d.expires_at === "number" && d.expires_at > 0) {
      /* O servidor manda expires_at em segundos (unix). */
      expiresAt = d.expires_at < 100000000000 ? d.expires_at * 1000 : d.expires_at;
    } else {
      var expiresIn = parseInt(d.expires_in, 10);
      expiresAt = base + (isNaN(expiresIn) ? 3600 : expiresIn) * 1000;
    }
    return {
      access_token: d.access_token,
      refresh_token: d.refresh_token || "",
      provider_token: d.provider_token || "",
      token_type: d.token_type || "bearer",
      expires_at: expiresAt
    };
  }

  /* Vencida (ou a menos de 60s de vencer): hora de renovar. */
  function sessionExpired(session, now) {
    if (!session || !session.access_token) return true;
    return (typeof now === "number" ? now : Date.now()) >= (session.expires_at || 0) - 60000;
  }

  /* Extrai nome/foto/e-mail da resposta de GET /auth/v1/user. */
  function userFromSupabase(u) {
    if (!u || typeof u !== "object") return null;
    var meta = u.user_metadata || {};
    var app = u.app_metadata || {};
    return {
      id: u.id || "",
      email: u.email || meta.email || "",
      name: meta.full_name || meta.name || meta.user_name || meta.preferred_username || "",
      avatar: meta.avatar_url || meta.picture || "",
      provider: app.provider || (app.providers && app.providers[0]) || ""
    };
  }

  /* Erros do login em português claro. Erro desconhecido vira
     mensagem genérica: texto técnico cru em inglês não vaza
     para a tela. */
  function friendlyAuthError(msg) {
    var m = String(msg || "");
    if (/already.*(exists|registered)|user_already_exists/i.test(m))
      return "Essa conta do Google já tem cadastro. Entre com ela direto.";
    if (/access_denied|user denied|cancel/i.test(m))
      return "Você cancelou a autorização. Nada foi alterado.";
    if (/jwt|(expired|invalid).*token|token.*(expired|invalid)|session.*expired|invalid.*session|unauthorized/i.test(m))
      return "Sua sessão venceu. Entre de novo para continuar.";
    /* Só erro de rede de verdade (fetch que nem completou) vira
       "sem conexão" — palavra solta como "network"/"timeout"
       numa mensagem do servidor não é falta de internet. */
    if (/failed to fetch|networkerror|load failed|sem conex|offline/i.test(m))
      return "Sem conexão com o servidor. Confira a internet e tente de novo.";
    return "Não deu para concluir o login. Tente de novo.";
  }

  return {
    REDIRECT: REDIRECT,
    redirectUrl: redirectUrl,
    configValid: configValid,
    providerEnabled: providerEnabled,
    baseUrl: baseUrl,
    buildAuthorizeUrl: buildAuthorizeUrl,
    parseCallback: parseCallback,
    sessionFromTokenResponse: sessionFromTokenResponse,
    sessionExpired: sessionExpired,
    userFromSupabase: userFromSupabase,
    providerLabel: providerLabel,
    friendlyAuthError: friendlyAuthError
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = BFAuth;
}
