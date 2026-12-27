"use strict";
/* Gerado por build-web.sh — não edite à mão.
   Casca do app em cache (abre rápido e offline); qualquer
   chamada ao servidor (login, listas, catálogo, capas) vai
   sempre para a rede, sem guardar dado de ninguém aqui. */
var CACHE = "bora-de-filme-web-f9ec45830570";
var CASCA = ["./", "index.html", "manifest.webmanifest", "config.js", "logica.js", "tmdb.js", "auth.js", "sync.js", "app.js", "config-web.js", "icone.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(CASCA);
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (nomes) {
    return Promise.all(nomes.map(function (nome) {
      return nome === CACHE ? null : caches.delete(nome);
    }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate") {
    /* Página: rede primeiro (atualização chega na hora),
       cache só como reserva sem internet. */
    e.respondWith(fetch(e.request).then(function (res) {
      var copia = res.clone();
      caches.open(CACHE).then(function (c) { c.put("index.html", copia); });
      return res;
    }).catch(function () { return caches.match("index.html"); }));
    return;
  }
  e.respondWith(caches.match(e.request).then(function (guardado) {
    var rede = fetch(e.request).then(function (res) {
      if (res && res.ok) {
        var copia = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copia); });
      }
      return res;
    }).catch(function () { return guardado; });
    return guardado || rede;
  }));
});
