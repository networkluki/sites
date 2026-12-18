/* Smaklig: a deliberately vulnerable recipe app for the XSS lab. Runs only inside a sandboxed frame
   (sandbox="allow-scripts allow-forms", no same-origin), so injected code cannot reach the site, its storage or cookies.
   lab-safe.html loads the same file with data-safe: then every flow is written safely and a CSP blocks inline scripts. */
(function () {
  "use strict";
  var SAFE = document.documentElement.hasAttribute("data-safe");
  var m = /^#(\d)(?:-(sv|en))?/.exec(location.hash) || [];
  var LEVEL = +(m[1] || 1), LANG = m[2] || "sv";
  document.documentElement.lang = LANG;
  // proof of execution: win() and the classic alert() both report to the lab page
  window.win = function () { parent.postMessage({ xssLab: "win", level: LEVEL, safe: SAFE }, "*"); };
  window.alert = window.confirm = window.prompt = function () { window.win(); };
  var T = {
    sv: { tagV: "Övningsapp med avsiktliga säkerhetshål", tagS: "Säker version", search: "Sök recept", go: "Sök", none: "Inga recept hittades för ", gb: "Gästbok", name: "Namn", comment: "Kommentar", post: "Skriv i gästboken",
      seed: [["Ada", "Bästa kanelbullarna jag bakat!"], ["Kim", "Tips: lite kardemumma i degen också."]], profile: "Din profil", save: "Spara", yourName: "Namn", site: "Din hemsida", link: "Min hemsida", saved: "Sparat.", welcome: "Välkommen, ", addr: "Adress", goAddr: "Gå", hint6: "Ändra texten efter ? och tryck Gå." },
    en: { tagV: "Practice app with deliberate security holes", tagS: "Safe version", search: "Search recipes", go: "Search", none: "No recipes found for ", gb: "Guestbook", name: "Name", comment: "Comment", post: "Sign the guestbook",
      seed: [["Ada", "Best cinnamon buns I have ever baked!"], ["Kim", "Tip: a little cardamom in the dough too."]], profile: "Your profile", save: "Save", yourName: "Name", site: "Your website", link: "My website", saved: "Saved.", welcome: "Welcome, ", addr: "Address", goAddr: "Go", hint6: "Change the text after ? and press Go." }
  }[LANG];
  document.getElementById("tag").textContent = SAFE ? T.tagS : T.tagV;
  var app = document.getElementById("app");
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function el(tag, attrs, text) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }
  function form(fields, button, onSubmit) {
    var f = el("form"); fields.forEach(function (x) { f.appendChild(x); }); f.appendChild(el("button", { type: "submit" }, button));
    f.addEventListener("submit", function (e) { e.preventDefault(); onSubmit(); }); return f;
  }
  var levels = {
    1: function () { // reflected: search term into innerHTML
      app.appendChild(el("h1", null, T.search));
      var q = el("input", { "aria-label": T.search, autocomplete: "off" }), out = el("div", { class: "out", "aria-live": "polite" });
      app.appendChild(form([q], T.go, function () {
        if (SAFE) { out.textContent = T.none; out.appendChild(el("b", null, q.value)); }
        else out.innerHTML = T.none + "<b>" + q.value + "</b>";
      })); app.appendChild(out);
    },
    2: function () { // stored: guestbook entries into innerHTML
      app.appendChild(el("h1", null, T.gb));
      var n = el("input", { "aria-label": T.name, placeholder: T.name }), c = el("textarea", { "aria-label": T.comment, placeholder: T.comment }), list = el("ul", { class: "gb" }), store = T.seed.slice();
      function render() {
        list.textContent = "";
        store.forEach(function (x) {
          if (SAFE) { var li = el("li"); li.appendChild(el("b", null, x[0])); li.appendChild(document.createTextNode(": " + x[1])); list.appendChild(li); }
          else list.innerHTML += "<li><b>" + x[0] + "</b>: " + x[1] + "</li>";
        });
      }
      app.appendChild(form([n, c], T.post, function () { store.push([n.value || "?", c.value]); c.value = ""; render(); }));
      app.appendChild(list); render();
    },
    3: function () { // naive blocklist filter
      app.appendChild(el("h1", null, T.gb + " 2.0"));
      var c = el("textarea", { "aria-label": T.comment, placeholder: T.comment }), out = el("div", { class: "out", "aria-live": "polite" });
      app.appendChild(form([c], T.post, function () {
        var text = c.value.replace(/<script>/g, "").replace(/onerror/g, "");
        if (SAFE) out.textContent = c.value; else out.innerHTML = text;
      })); app.appendChild(out);
    },
    4: function () { // attribute context: only < and > removed
      app.appendChild(el("h1", null, T.profile));
      var n = el("input", { "aria-label": T.yourName, placeholder: T.yourName }), out = el("div", { class: "out" });
      app.appendChild(form([n], T.save, function () {
        if (SAFE) { out.textContent = ""; var lab = el("label", null, T.yourName + " "), inp = el("input"); inp.value = n.value; lab.appendChild(inp); out.appendChild(lab); }
        else { var safeish = n.value.replace(/[<>]/g, ""); out.innerHTML = '<label>' + T.yourName + ' <input value="' + safeish + '"></label>'; }
      })); app.appendChild(out);
    },
    5: function () { // URL context: HTML-escaped but any scheme allowed
      app.appendChild(el("h1", null, T.profile));
      var u = el("input", { "aria-label": T.site, placeholder: "https://…" }), out = el("div", { class: "out" });
      app.appendChild(form([u], T.save, function () {
        if (SAFE) {
          out.textContent = ""; var ok = null; try { var x = new URL(u.value); if (x.protocol === "https:" || x.protocol === "http:") ok = x.href; } catch (e) {}
          var a = el("a", null, T.link); if (ok) { a.href = ok; a.rel = "noopener"; a.target = "_blank"; } out.appendChild(a); out.appendChild(document.createTextNode(ok ? "" : " (" + u.value + ")"));
        } else out.innerHTML = T.saved + ' <a href="' + esc(u.value) + '">' + T.link + "</a>";
      })); app.appendChild(out);
      // Browsers do not run javascript: links inside a sandbox without its own origin, and giving the lab an origin would
      // let it escape the sandbox. So the vulnerable app imitates what a normal page does when such a link is clicked.
      if (!SAFE) out.addEventListener("click", function (e) {
        var a = e.target.closest("a"), h = a && a.getAttribute("href");
        if (h && /^\s*javascript:/i.test(h)) { e.preventDefault(); try { Function(decodeURIComponent(h.replace(/^\s*javascript:/i, "")))(); } catch (err) {} }
      });
    },
    6: function () { // DOM-based: query string into innerHTML
      var params = new URLSearchParams(location.search), name = params.get("namn") || params.get("name") || "Kim";
      var bar = el("form", { class: "addr" }), q = el("input", { "aria-label": T.addr, value: location.search.slice(1) || (LANG === "en" ? "name=Kim" : "namn=Kim") });
      bar.appendChild(el("span", null, "https://smaklig.example/?")); bar.appendChild(q); bar.appendChild(el("button", { type: "submit" }, T.goAddr));
      bar.addEventListener("submit", function (e) { e.preventDefault(); location.href = location.pathname + "?" + q.value + location.hash; });
      app.appendChild(bar); app.appendChild(el("p", { class: "muted" }, T.hint6));
      var h = el("h1"); app.appendChild(h);
      if (SAFE) h.textContent = T.welcome + name + "!"; else h.innerHTML = T.welcome + name + "!";
    }
  };
  (levels[LEVEL] || levels[1])();
})();
