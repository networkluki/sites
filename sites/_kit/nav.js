/* Shared for older sites: small "back to hub" pill (only if the page has no hub link) + offline support. */
(function(){
  var hub = /\/sites\/[^/]+\//.test(location.pathname) ? location.pathname.replace(/sites\/[^/]+\/.*$/, "") : "../../";
  var has = [].some.call(document.querySelectorAll("a[href]"), function(a){ try { var u = new URL(a.href, location.href); return u.origin === location.origin && u.pathname === hub; } catch (e) { return false; } });
  if (!has && !document.getElementById("k-hub")) {
    var a = document.createElement("a"); a.id = "k-hub"; a.href = hub; a.textContent = "🕸️"; a.title = a.ariaLabel = (document.documentElement.lang || "").indexOf("sv") === 0 ? "Alla sidor" : "All sites";
    a.style.cssText = "position:fixed;left:10px;bottom:10px;z-index:2147483000;width:38px;height:38px;display:grid;place-items:center;border-radius:50%;background:#070b14;color:#e8edf7;border:1px solid #2a3a58;text-decoration:none;font-size:18px;box-shadow:0 4px 14px #0006;opacity:.75;transition:opacity .2s";
    a.onmouseenter = function(){ a.style.opacity = 1; }; a.onmouseleave = function(){ a.style.opacity = .75; };
    document.body.appendChild(a);
  }
})();
