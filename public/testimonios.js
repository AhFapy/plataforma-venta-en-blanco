/* Añade a la VSL y las landings los testimonios que se publican en la plataforma.
   Copia la tarjeta de Rocío, que está en todas las páginas, y le cambia los datos: así hereda el diseño de cada una.
   Si algo falla, la página se queda como estaba. */
(function () {
  if (window.__trudTestimonios) return;
  window.__trudTestimonios = 1;
  var BASE = "4dk6xIC-X3w", CARD = ".vbt-card, .tm__c, button.tv";
  var api = new URL("/api/testimonios/landings", (document.currentScript && document.currentScript.src) || "https://alumnos.trudsales.com").href;

  function bases() {
    var out = [];
    document.querySelectorAll(CARD).forEach(function (c) { if (c.outerHTML.indexOf(BASE) >= 0 && !c.hasAttribute("data-auto")) out.push(c); });
    return out;
  }
  function text(c, sel, t) { var e = c.querySelector(sel); if (e) e.textContent = t; }

  function make(base, v) {
    var c = base.cloneNode(true), name = v.name || "Alumno", title = v.title.replace(/\.$/, "");
    c.setAttribute("data-auto", v.youtube_id);
    c.removeAttribute("data-rocio");
    c.classList.add("is-visible");
    [c].concat([].slice.call(c.querySelectorAll("*"))).forEach(function (e) {
      e.getAttributeNames().forEach(function (n) {
        var a = e.getAttribute(n);
        if (a.indexOf(BASE) >= 0) a = a.split(BASE).join(v.youtube_id);
        if (n === "alt" || n === "aria-label") a = (n === "alt" ? "" : "Ver testimonio · ") + name + ": " + title;
        e.setAttribute(n, a);
      });
    });
    text(c, ".vbt-card__attr", name);
    text(c, ".vbt-card__quote", title + ".");
    text(c, ".tm__n", name);
    // Carrusel: la cifra va grande y el resto en pequeño
    var m = title.match(/^(\+?[\d.]+ ?€)\s*(.*)$/);
    text(c, ".tm__r b", m ? m[1] : title);
    text(c, ".tm__r em", m ? m[2] : "");
    var box = c.querySelector(".vbt-video");
    if (box) {
      var play = function (e) {
        if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault(); e.stopPropagation();
        if (box.querySelector("iframe")) return;
        var f = document.createElement("iframe");
        f.src = "https://www.youtube.com/embed/" + v.youtube_id + "?autoplay=1&rel=0&playsinline=1";
        f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
        f.allowFullscreen = true; f.title = name; f.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0";
        box.textContent = ""; box.appendChild(f);
      };
      box.addEventListener("click", play, true);
      box.addEventListener("keydown", play, true);
    }
    if (c.matches("button.tv")) c.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); modal(v, name); }, true);
    return c;
  }

  function modal(v, name) {
    var d = document.createElement("dialog");
    d.setAttribute("aria-label", "Testimonio de " + name);
    d.style.cssText = "border:0;padding:0;background:transparent;width:min(960px,94vw);max-width:none";
    d.innerHTML = '<form method="dialog" style="text-align:right;margin-bottom:8px"><button style="font:600 15px sans-serif;background:#f5f4ef;color:#0b1f14;border:0;border-radius:999px;padding:10px 18px;cursor:pointer">Cerrar</button></form>' +
      '<iframe style="display:block;width:100%;aspect-ratio:16/9;border:0;border-radius:16px;background:#000" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    d.querySelector("iframe").src = "https://www.youtube.com/embed/" + v.youtube_id + "?autoplay=1&rel=0&playsinline=1";
    d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    d.addEventListener("close", function () { d.remove(); });
    document.body.appendChild(d); d.showModal();
  }

  fetch(api).then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
    if (!list.length) return;
    var tries = 0;
    (function put() {
      bases().forEach(function (base) {
        list.slice().reverse().forEach(function (v) {
          if (v.youtube_id === BASE || base.parentElement.querySelector('[data-auto="' + v.youtube_id + '"]')) return;
          base.parentElement.insertBefore(make(base, v), base);
        });
      });
      // Las páginas pintan sus tarjetas un poco después de cargar
      if (++tries < 40) setTimeout(put, 250);
    })();
  }).catch(function () {});
})();
