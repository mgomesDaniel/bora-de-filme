"use strict";
/* ============================================================
   Configuração do servidor do Bora de Filme (Supabase)
   ------------------------------------------------------------
   Configurado em 2026-12-25: projeto Supabase "bora-de-filme",
   login só com Google (0.03) e retorno
   boradefilme://auth-callback salvo. O catálogo real vem da
   função "catalogo" neste mesmo servidor; a chave do TMDB
   mora só lá, nunca neste arquivo.

   A chave em SUPABASE_ANON_KEY é a pública (publishable),
   pública por design — quem protege os dados são as regras
   de acesso (RLS) no servidor.
   NUNCA cole aqui a chave "service_role": ela ignora as
   regras de acesso e não pode ir para dentro do app.

   GOOGLE_ENABLED fica true porque o provedor está
   configurado e publicado no servidor.
   ============================================================ */
window.BORADEFILE_CONFIG = {
  SUPABASE_URL: "https://onrwlyfyrznbptqplwyu.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_Wfvk_BloYIf1gqI4RDFc3w_CKMm8_FR",
  GOOGLE_ENABLED: true,
  /* Push (0.0.127): placeholders claros, SEM credencial
     inventada. Quando o Firebase for configurado:
     - google-services.json vai em android/google-services.json
       (fora dos assets, lido no build do APK);
     - a conta de serviço vai SÓ como segredo
       FCM_SERVICE_ACCOUNT_JSON no Supabase;
     - aqui entram apenas os dados públicos do app web, se
       um dia houver push na versão web. */
  PUSH_FIREBASE_CONFIG: null,
  PUSH_VAPID_KEY: ""
};
