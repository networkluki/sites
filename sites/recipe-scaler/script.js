const $ = s => document.querySelector(s), E = KIT.esc;
const SAMPLE = { sv:[
  { id:"pank", n:"Pannkakor", s:4, cat:"Frukost", ing:"3 dl vetemjöl\n6 dl mjölk\n3 st ägg\n0,5 tsk salt\n3 msk smör", steps:"Vispa mjöl och hälften av mjölken till en slät smet.\nVispa i resten av mjölken, ägg och salt.\nSmält smöret och rör ner. Låt vila 10 min.\nStek tunna pannkakor i het panna." },
  { id:"kott", n:"Köttbullar", s:4, cat:"Middag", ing:"500 g blandfärs\n1 dl ströbröd\n1,5 dl mjölk\n1 st ägg\n1 st gul lök\n1 tsk salt\n0,5 tsk vitpeppar\n2 msk smör", steps:"Blanda ströbröd och mjölk, låt svälla 10 min.\nFinhacka och fräs löken.\nBlanda allt med färsen och kryddorna.\nRulla bullar och stek i smör." },
  { id:"kanel", n:"Kanelbullar", s:30, cat:"Bakning", ing:"50 g jäst\n5 dl mjölk\n150 g smör\n1 dl socker\n0,5 tsk salt\n2 tsk kardemumma\n13 dl vetemjöl\n100 g smör (fyllning)\n1 dl socker (fyllning)\n2 msk kanel", steps:"Smält smöret, tillsätt mjölken och värm till 37 °C.\nLös jästen i degvätskan, tillsätt socker, salt, kardemumma och mjöl.\nArbeta degen och låt jäsa 30 min.\nKavla ut, bred på fyllningen, rulla ihop och skär bullar.\nJäs 30 min och grädda i 250 °C ca 8 min." } ],
 en:[
  { id:"pank", n:"Swedish pancakes", s:4, cat:"Breakfast", ing:"300 ml flour\n600 ml milk\n3 pcs eggs\n0.5 tsp salt\n3 tbsp butter", steps:"Whisk flour and half the milk into a smooth batter.\nWhisk in the rest of the milk, eggs and salt.\nMelt the butter and stir it in. Rest 10 min.\nFry thin pancakes in a hot pan." },
  { id:"kott", n:"Swedish meatballs", s:4, cat:"Dinner", ing:"500 g minced meat\n100 ml breadcrumbs\n150 ml milk\n1 pcs egg\n1 pcs onion\n1 tsp salt\n0.5 tsp white pepper\n2 tbsp butter", steps:"Mix breadcrumbs and milk, let swell 10 min.\nFinely chop and fry the onion.\nMix everything with the meat and spices.\nRoll balls and fry in butter." },
  { id:"kanel", n:"Cinnamon buns", s:30, cat:"Baking", ing:"50 g fresh yeast\n500 ml milk\n150 g butter\n100 ml sugar\n0.5 tsp salt\n2 tsp cardamom\n1300 ml flour\n100 g butter (filling)\n100 ml sugar (filling)\n2 tbsp cinnamon", steps:"Melt the butter, add the milk and warm to 37 °C.\nDissolve the yeast, add sugar, salt, cardamom and flour.\nKnead and let rise 30 min.\nRoll out, spread the filling, roll up and cut buns.\nRise 30 min and bake at 250 °C for about 8 min." } ] };
const D = {
  sv:{title:"Receptskalaren",h:"Receptskalaren",back:"← Alla sidor",qPh:"Sök recept …",newR:"＋ Nytt",shopH:"🛒 Inköpslista",copyShop:"📋 Kopiera",clrShop:"Töm",
    serv:"Portioner",ing:"Ingredienser",steps:"Gör så här",toShop:"➕ Lägg på inköpslistan",edit:"✏️ Redigera",del:"🗑 Ta bort",print:"🖨 Skriv ut",save:"Spara",cancel:"Avbryt",name:"Namn",cat:"Kategori",base:"Portioner i originalet",ingHelp:"En ingrediens per rad: mängd, enhet, namn (t.ex. ”3 dl mjölk”)",stepsHelp:"Ett steg per rad",
    copied:"Kopierat!",confirm:"Ta bort receptet?",empty:"Inga varor än.",newName:"Nytt recept",units:"Byt till gram där det går",metric:"Visa i gram/ml"},
  en:{title:"Recipe scaler",h:"Recipe scaler",back:"← All sites",qPh:"Search recipes …",newR:"＋ New",shopH:"🛒 Shopping list",copyShop:"📋 Copy",clrShop:"Clear",
    serv:"Servings",ing:"Ingredients",steps:"Method",toShop:"➕ Add to shopping list",edit:"✏️ Edit",del:"🗑 Delete",print:"🖨 Print",save:"Save",cancel:"Cancel",name:"Name",cat:"Category",base:"Servings in the original",ingHelp:"One ingredient per line: amount, unit, name (e.g. “300 ml milk”)",stepsHelp:"One step per line",
    copied:"Copied!",confirm:"Delete the recipe?",empty:"No items yet.",newName:"New recipe",units:"Switch to grams where possible",metric:"Show in g/ml"}
};
const t = (k, v) => KIT.t(k, v);
let R = KIT.store.get("rs-recipes", null), sel = null, serv = {}, shop = KIT.store.get("rs-shop", []), editing = false;
if (!R) R = SAMPLE[KIT.lang === "en" ? "en" : "sv"].map(x => ({ ...x }));
const save = () => { KIT.store.set("rs-recipes", R); KIT.store.set("rs-shop", shop); };
// "3 dl mjölk", "0,5 tsk salt", "1 1/2 cups flour"
function parse(line){ const m = line.trim().match(/^((?:\d+\s+)?\d+(?:[.,]\d+)?(?:\/\d+)?)\s*([^\s\d]+)?\s+(.*)$/); if (!m) return { a:null, u:"", n:line.trim() };
  let a = 0; m[1].split(/\s+/).forEach(p => { a += p.includes("/") ? +p.split("/")[0] / +p.split("/")[1] : +p.replace(",", "."); }); return { a, u:m[2] || "", n:m[3] }; }
const ML = { dl:100, cl:10, ml:1, l:1000, msk:15, tsk:5, krm:1, tbsp:15, tsp:5, cup:240, cups:240 };
function fmt(a){ if (a == null) return ""; const r = Math.round(a * 100) / 100, frac = [[.25, "¼"], [.5, "½"], [.75, "¾"], [.33, "⅓"], [.67, "⅔"]]; const w = Math.floor(r), f = r - w, hit = frac.find(([v]) => Math.abs(v - f) < .02); if (hit && w < 20) return (w || "") + hit[1]; return r.toLocaleString(KIT.lang, { maximumFractionDigits:r < 10 ? 2 : 0 }); }
function scaled(r, line, metric){ const p = parse(line), k = (serv[r.id] || r.s) / r.s; if (p.a == null) return [ "", p.n ]; let a = p.a * k, u = p.u;
  if (metric && ML[u.toLowerCase()]) { a = a * ML[u.toLowerCase()]; u = "ml"; if (a >= 1000) { a /= 1000; u = "l"; } else if (a >= 100 && KIT.lang === "sv") { a /= 100; u = "dl"; } }
  return [`${fmt(a)} ${u}`.trim(), p.n]; }
let metric = false;
function list(){ const q = $("#q").value.trim().toLowerCase(); $("#list").innerHTML = R.filter(r => !q || (r.n + " " + r.cat + " " + r.ing).toLowerCase().includes(q)).map(r => `<li data-id="${E(r.id)}" class="${sel === r.id ? "on" : ""}"><b>${E(r.n)}</b><small>${E(r.cat || "")} · ${r.s}</small></li>`).join("");
  $("#shop").innerHTML = shop.length ? shop.map((s, i) => `<li class="${s.d ? "done" : ""}"><input type="checkbox" data-i="${i}" ${s.d ? "checked" : ""}><span>${E(s.t)}</span></li>`).join("") : `<li class="muted">${E(t("empty"))}</li>`; }
function show(){
  const r = R.find(x => x.id === sel), el = $("#main"); if (!r) { el.innerHTML = ""; return; }
  if (editing) { el.innerHTML = `<form class="edit" id="ef"><label>${E(t("name"))}<input id="eN" value="${E(r.n)}" required></label><label>${E(t("cat"))}<input id="eC" value="${E(r.cat || "")}"></label><label>${E(t("base"))}<input id="eS" type="number" min="1" value="${r.s}"></label><label>${E(t("ing"))} <small>${E(t("ingHelp"))}</small><textarea id="eI" rows="9">${E(r.ing)}</textarea></label><label>${E(t("steps"))} <small>${E(t("stepsHelp"))}</small><textarea id="eT" rows="7">${E(r.steps)}</textarea></label><div class="row"><button class="primary">${E(t("save"))}</button><button type="button" id="eX">${E(t("cancel"))}</button></div></form>`;
    $("#ef").onsubmit = e => { e.preventDefault(); Object.assign(r, { n:$("#eN").value.trim().slice(0, 80), cat:$("#eC").value.trim().slice(0, 40), s:Math.max(1, +$("#eS").value || 1), ing:$("#eI").value, steps:$("#eT").value }); editing = false; save(); list(); show(); }; $("#eX").onclick = () => { editing = false; show(); }; return; }
  const n = serv[r.id] || r.s;
  el.innerHTML = `<h1>${E(r.n)}</h1><span class="tag">${E(r.cat || "")}</span><div class="serv"><span>${E(t("serv"))}</span><button type="button" id="minus" class="noprint">−</button><b>${n}</b><button type="button" id="plus" class="noprint">＋</button><label class="row small noprint"><input type="checkbox" id="metric" ${metric ? "checked" : ""}> <span>${E(t("metric"))}</span></label></div>
    <h2>${E(t("ing"))}</h2><ul class="ings">${r.ing.split("\n").filter(Boolean).map(l => { const [a, nm] = scaled(r, l, metric); return `<li><b>${E(a)}</b><span>${E(nm)}</span></li>`; }).join("")}</ul>
    <h2>${E(t("steps"))}</h2><ol class="steps">${r.steps.split("\n").filter(Boolean).map(s => `<li>${E(s)}</li>`).join("")}</ol>
    <div class="row noprint"><button type="button" class="primary" id="toShop">${E(t("toShop"))}</button><button type="button" id="ed">${E(t("edit"))}</button><button type="button" id="pr">${E(t("print"))}</button><button type="button" id="dl">${E(t("del"))}</button></div>`;
  $("#minus").onclick = () => { serv[r.id] = Math.max(1, n - 1); show(); }; $("#plus").onclick = () => { serv[r.id] = n + 1; show(); };
  $("#metric").onchange = e => { metric = e.target.checked; show(); };
  $("#toShop").onclick = () => { r.ing.split("\n").filter(Boolean).forEach(l => { const [a, nm] = scaled(r, l, metric); shop.push({ t:`${a} ${nm}`.trim(), d:false }); }); save(); list(); };
  $("#ed").onclick = () => { editing = true; show(); }; $("#pr").onclick = () => print();
  $("#dl").onclick = () => { if (confirm(t("confirm"))) { R = R.filter(x => x !== r); sel = R[0] && R[0].id; save(); list(); show(); } };
}
$("#list").addEventListener("click", e => { const li = e.target.closest("li[data-id]"); if (li) { sel = li.dataset.id; editing = false; list(); show(); } });
$("#shop").addEventListener("change", e => { const i = e.target.dataset.i; if (i != null) { shop[i].d = e.target.checked; save(); list(); } });
$("#q").addEventListener("input", list);
$("#newR").onclick = () => { const r = { id:Date.now().toString(36), n:t("newName"), s:4, cat:"", ing:"", steps:"" }; R.unshift(r); sel = r.id; editing = true; save(); list(); show(); };
$("#clrShop").onclick = () => { shop = []; save(); list(); };
$("#copyShop").onclick = async () => { try { await navigator.clipboard.writeText(shop.filter(s => !s.d).map(s => "• " + s.t).join("\n")); $("#copyShop").textContent = t("copied"); setTimeout(() => $("#copyShop").textContent = t("copyShop"), 1500); } catch (e) {} };
sel = R[0] && R[0].id;
KIT.i18n(D, () => { list(); show(); });
