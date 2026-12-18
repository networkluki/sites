/* Shared SV/EN helper. Usage: KIT.i18n({sv:{...},en:{...}}, onChange)
   - elements with data-t get textContent, data-tp get placeholder, data-th get innerHTML (trusted strings only)
   - .k-langs buttons with data-l switch language; choice stored in localStorage "kit-lang" */
/* theme: apply before first paint as early as possible */
(function(){ let th = null; try { th = localStorage.getItem("kit-theme") || localStorage.getItem("hub:theme"); } catch (e) {} if (th === "light") document.documentElement.dataset.theme = "light"; })();
window.KIT = (function(){
  let dict = {}, lang = "sv", cbs = [];
  try { lang = localStorage.getItem("kit-lang") || "sv"; } catch (e) {}
  const t = (k, vars) => { let s = (dict[lang] && dict[lang][k]) ?? (dict.sv && dict.sv[k]) ?? k; if (vars) s = String(s).replace(/\{(\w+)\}/g, (_, x) => vars[x] ?? ""); return s; };
  function apply(){
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-t]").forEach(e => e.textContent = t(e.dataset.t));
    document.querySelectorAll("[data-tp]").forEach(e => e.placeholder = t(e.dataset.tp));
    document.querySelectorAll("[data-th]").forEach(e => e.innerHTML = t(e.dataset.th));
    document.querySelectorAll("[data-ta]").forEach(e => e.setAttribute("aria-label", t(e.dataset.ta)));
    document.querySelectorAll(".k-langs button").forEach(b => b.setAttribute("aria-pressed", b.dataset.l === lang));
    if (dict[lang] && dict[lang].title) document.title = dict[lang].title;
    cbs.forEach(f => f(lang));
  }
  function themeBtn(){
    const top = document.querySelector(".k-top"); if (!top || top.querySelector(".k-theme")) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "k-theme";
    const sync = () => { const light = document.documentElement.dataset.theme === "light"; b.textContent = light ? "🌙" : "☀️"; b.setAttribute("aria-label", lang === "en" ? (light ? "Dark mode" : "Light mode") : (light ? "Mörkt läge" : "Ljust läge")); };
    b.addEventListener("click", () => { const light = document.documentElement.dataset.theme !== "light"; if (light) document.documentElement.dataset.theme = "light"; else delete document.documentElement.dataset.theme; try { localStorage.setItem("kit-theme", light ? "light" : "dark"); } catch (e) {} sync(); dispatchEvent(new Event("kit-theme")); });
    const langs = top.querySelector(".k-langs"); langs ? top.insertBefore(b, langs) : top.appendChild(b); cbs.push(sync); sync();
  }
  function i18n(d, onChange){
    dict = d; if (onChange) cbs.push(onChange);
    document.querySelectorAll(".k-langs button").forEach(b => b.addEventListener("click", () => { lang = b.dataset.l; try { localStorage.setItem("kit-lang", lang); } catch (e) {} apply(); }));
    themeBtn(); apply();
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = { get(k, d){ try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  return { i18n, t, esc, store, get lang(){ return lang; } };
})();
