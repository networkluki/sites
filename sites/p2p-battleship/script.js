/* Sänka skepp P2P: WebRTC data channel with manual signalling (link + answer code), Cloudflare STUN,
   commit–reveal (SHA-256) so nobody can move ships during the game. Also a computer opponent. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const N = 10, SHIPS = [5, 4, 3, 3, 2];
const ICE = [{ urls: "stun:stun.cloudflare.com:3478" }];

const D = {
  sv: { title: "Sänka skepp P2P", h: "Sänka skepp P2P", back: "← Alla sidor", h1: "Sänka skepp – direkt mellan två enheter",
    lead: "Ingen server förmedlar spelet: era webbläsare pratar direkt med varandra med WebRTC. För att hitta varandra byter ni en länk och en kod, till exempel via sms eller chatt.",
    host: "🔗 Spela mot en vän", solo: "🤖 Spela mot datorn", step1: "1. Skicka länken till din vän", copy: "Kopiera", copied: "Kopierat!", share: "Dela …", qrA: "QR-kod med länken",
    privacy: "Länken innehåller din publika IP-adress (så hittar din vän dig). Dela den bara med den du ska spela med.",
    step2: "2. Klistra in svarskoden du får tillbaka", answerP: "Svarskod …", connect: "Anslut", gH: "Skicka den här koden tillbaka till din vän", gNote: "När din vän klistrar in koden startar spelet automatiskt.",
    reroll: "🔀 Slumpa om mina skepp", again: "↺ Nytt parti", mine: "Mina skepp", theirs: "Motståndaren – klicka för att skjuta", meA: "Min spelplan", themA: "Motståndarens spelplan", chatP: "Skriv ett meddelande …", send: "Skicka",
    netH: "Så hittar datorerna varandra",
    net: "<p>De flesta datorer sitter bakom en router med <b>NAT</b>: hemma har de en privat adress (till exempel 192.168.x.x), och utåt delar alla en publik adress. Därför kan två datorer inte bara ringa upp varandra.</p><p><b>ICE</b> samlar ihop alla sätt att nå dig, så kallade <i>kandidater</i>: din lokala adress (<code>host</code>) och den publika adress som en <b>STUN</b>-server ser (<code>srflx</code>). Här används Cloudflares STUN-server. Kandidaterna packas i länken och koden. Sedan provar båda sidor samtidigt att skicka till varandras kandidater (<i>hole punching</i>), och routrarna släpper in svaret.</p><p>Bakom vissa strikta NAT:ar eller brandväggar går det inte. Då behövs en <b>TURN</b>-server som skickar trafiken vidare, och det har den här sidan inte.</p>",
    gathering: "Samlar ihop vägar att nå dig (ICE) …", linkReady: "Länken är klar. Vänta på svarskoden från din vän.", answerReady: "Koden är klar – skicka den till din vän.", connecting: "Ansluter …", connected: "Ansluten direkt till din vän! ({c})", failed: "Anslutningen misslyckades. Ni sitter kanske bakom strikta NAT:ar – prova ett annat nät, till exempel mobilen.", badCode: "Koden gick inte att läsa – kopiera hela koden.", closed: "Anslutningen bröts.",
    yourTurn: "Din tur – skjut!", theirTurn: "Motståndarens tur …", waitPeer: "Väntar på motståndaren …", won: "🏆 Du vann!", lost: "Du förlorade – alla dina skepp är sänkta.",
    hit: "Träff!", miss: "Bom.", sunk: "Sänkt ({n})!", score: "Dina träffar: {a}/17 · Motståndarens: {b}/17", verified: "✔ Motståndarens spelplan kontrollerad mot hashen från början – inget fusk.", cheat: "✘ Motståndarens spelplan stämmer inte med hashen från början!",
    you: "Du", them: "Vännen", bot: "Datorn", pair: { host: "samma nätverk", srflx: "via NAT (STUN)", prflx: "via NAT", relay: "via relä" } },
  en: { title: "Battleship P2P", h: "Battleship P2P", back: "← All sites", h1: "Battleship – straight between two devices",
    lead: "No server relays the game: your browsers talk directly with WebRTC. To find each other you swap a link and a code, for example by text message or chat.",
    host: "🔗 Play a friend", solo: "🤖 Play the computer", step1: "1. Send the link to your friend", copy: "Copy", copied: "Copied!", share: "Share …", qrA: "QR code with the link",
    privacy: "The link contains your public IP address (that is how your friend finds you). Only share it with the person you play with.",
    step2: "2. Paste the answer code you get back", answerP: "Answer code …", connect: "Connect", gH: "Send this code back to your friend", gNote: "When your friend pastes the code, the game starts automatically.",
    reroll: "🔀 Reshuffle my ships", again: "↺ New game", mine: "My ships", theirs: "Opponent – click to fire", meA: "My board", themA: "Opponent's board", chatP: "Write a message …", send: "Send",
    netH: "How the computers find each other",
    net: "<p>Most computers sit behind a router with <b>NAT</b>: at home they have a private address (for example 192.168.x.x) and share one public address to the outside. So two computers cannot simply call each other.</p><p><b>ICE</b> collects every way to reach you, called <i>candidates</i>: your local address (<code>host</code>) and the public address a <b>STUN</b> server sees (<code>srflx</code>). This page uses Cloudflare's STUN server. The candidates are packed into the link and the code. Then both sides try to send to each other's candidates at the same time (<i>hole punching</i>), and the routers let the replies in.</p><p>Behind some strict NATs or firewalls this does not work. Then a <b>TURN</b> server is needed to relay the traffic, and this page has none.</p>",
    gathering: "Gathering ways to reach you (ICE) …", linkReady: "The link is ready. Wait for the answer code from your friend.", answerReady: "The code is ready – send it to your friend.", connecting: "Connecting …", connected: "Connected directly to your friend! ({c})", failed: "The connection failed. You may both be behind strict NATs – try another network, such as mobile data.", badCode: "The code could not be read – copy the whole code.", closed: "The connection was closed.",
    yourTurn: "Your turn – fire!", theirTurn: "Opponent's turn …", waitPeer: "Waiting for the opponent …", won: "🏆 You won!", lost: "You lost – all your ships are sunk.",
    hit: "Hit!", miss: "Miss.", sunk: "Sunk ({n})!", score: "Your hits: {a}/17 · Opponent's: {b}/17", verified: "✔ The opponent's board was checked against the hash from the start – no cheating.", cheat: "✘ The opponent's board does not match the hash from the start!",
    you: "You", them: "Friend", bot: "Computer", pair: { host: "same network", srflx: "through NAT (STUN)", prflx: "through NAT", relay: "via relay" } }
};

/* ---------- signalling codes: SDP → deflate → base64url ---------- */
const b64u = b => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function pack(obj) { const cs = new CompressionStream("deflate-raw"), w = cs.writable.getWriter(); w.write(new TextEncoder().encode(JSON.stringify(obj))); w.close(); return b64u(new Uint8Array(await new Response(cs.readable).arrayBuffer())); }
async function unpack(code) { const ds = new DecompressionStream("deflate-raw"), w = ds.writable.getWriter(); w.write(unb64u(code.trim().replace(/^.*#join=/, ""))); w.close(); return JSON.parse(await new Response(ds.readable).text()); }

/* ---------- game state ---------- */
let pc = null, dc = null, mode = null, myTurn = false, over = false, bot = null;
let mine = null, salt = null, commitTheirs = null, shotsAt = new Set(), theirHits = 0, myHits = 0, revealed = false;
const status = (k, v) => { $("#status").textContent = k ? t(k, v) : ""; };
function placeShips() {
  const grid = Array(N * N).fill(0), ships = [];
  SHIPS.forEach((len, id) => {
    for (;;) {
      const h = Math.random() < .5, x = Math.floor(Math.random() * (h ? N - len + 1 : N)), y = Math.floor(Math.random() * (h ? N : N - len + 1));
      const cells = Array.from({ length: len }, (_, i) => h ? y * N + x + i : (y + i) * N + x);
      if (cells.every(c => !grid[c] && [-1, 0, 1].every(dy => [-1, 0, 1].every(dx => { const cx = c % N + dx, cy = Math.floor(c / N) + dy; return cx < 0 || cy < 0 || cx >= N || cy >= N || !grid[cy * N + cx]; })))) { cells.forEach(c => { grid[c] = id + 1; }); ships.push(cells); break; }
    }
  });
  return { grid, ships, hits: new Set() };
}
const hexOf = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const commitOf = async (ships, s) => hexOf(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(ships) + "|" + s)));

function drawBoards() {
  const cell = (cls, i, label) => `<button type="button" class="c ${cls}" data-i="${i}" aria-label="${label}"></button>`;
  const name = i => "ABCDEFGHIJ"[i % N] + (Math.floor(i / N) + 1);
  $("#me").innerHTML = mine.grid.map((v, i) => cell((v ? "ship" : "") + (mine.hits.has(i) ? " hit" : "") + (mine.shotAt && mine.shotAt.has(i) && !v ? " miss" : ""), i, name(i))).join("");
  $("#them").innerHTML = Array.from({ length: N * N }, (_, i) => { const s = theirView[i]; return cell(s === 1 ? "hit" : s === 2 ? "miss" : s === 3 ? "hit sunk" : "", i, name(i)); }).join("");
  $("#score").textContent = t("score", { a: myHits, b: theirHits });
  $("#turn").textContent = over ? (myHits >= 17 ? t("won") : t("lost")) : myTurn ? t("yourTurn") : t("theirTurn");
  $("#them").classList.toggle("active", myTurn && !over);
}
let theirView = Array(N * N).fill(0);
async function newGame() {
  mine = placeShips(); mine.shotAt = new Set(); salt = hexOf(crypto.getRandomValues(new Uint8Array(16)));
  theirView = Array(N * N).fill(0); shotsAt = new Set(); theirHits = 0; myHits = 0; over = false; revealed = false; commitTheirs = null;
  $("#game").hidden = false; $("#again").hidden = true; $("#reroll").hidden = false;
  if (mode === "solo") { bot = { board: placeShips(), tried: new Set(), queue: [] }; myTurn = true; }
  else { myTurn = mode === "host"; send({ t: "hello", commit: await commitOf(mine.ships, salt) }); }
  drawBoards();
}
function send(m) { if (dc && dc.readyState === "open") dc.send(JSON.stringify(m)); }
function answerShot(i) {
  const v = mine.grid[i], hit = !!v; mine.shotAt.add(i);
  let sunk = null;
  if (hit) { mine.hits.add(i); theirHits++; const ship = mine.ships[v - 1]; if (ship.every(c => mine.hits.has(c))) sunk = ship; }
  myTurn = !hit; // a miss gives me the turn; a hit lets the shooter continue
  const lost = theirHits >= 17;
  if (lost) over = true;
  return { hit, sunk, over: lost };
}
function applyResult(i, r) {
  theirView[i] = r.hit ? 1 : 2;
  if (r.hit) { myHits++; if (Array.isArray(r.sunk)) r.sunk.filter(c => Number.isInteger(c) && c >= 0 && c < N * N).forEach(c => { theirView[c] = 3; }); }
  myTurn = r.hit && !r.over; if (r.over) over = true;
  addLog(r.sunk ? t("sunk", { n: r.sunk.length }) : r.hit ? t("hit") : t("miss"), true);
}
function fire(i) {
  if (!myTurn || over || theirView[i]) return;
  myTurn = false; $("#reroll").hidden = true;
  if (mode === "solo") {
    const v = bot.board.grid[i], hit = !!v; let sunk = null;
    if (hit) { bot.board.hits.add(i); const s = bot.board.ships[v - 1]; if (s.every(c => bot.board.hits.has(c))) sunk = s; }
    const r = { hit, sunk, over: hit && bot.board.hits.size >= 17 };
    applyResult(i, r); drawBoards();
    if (!myTurn && !over) setTimeout(botTurn, 450);
    if (over) finish(true);
  } else { send({ t: "shot", i }); drawBoards(); }
}
function botTurn() {
  let i;
  while (bot.queue.length && (i = bot.queue.shift(), bot.tried.has(i))) i = undefined;
  if (i === undefined) { do { i = Math.floor(Math.random() * N * N); } while (bot.tried.has(i) || (Math.floor(i / N) + i % N) % 2 && bot.tried.size < 60); }
  bot.tried.add(i);
  const r = answerShot(i);
  if (r.hit && !r.sunk) { const x = i % N, y = Math.floor(i / N); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < N && ny < N) bot.queue.push(ny * N + nx); }); }
  if (r.sunk) bot.queue = [];
  drawBoards();
  if (r.over) return finish(false);
  if (!myTurn) setTimeout(botTurn, 450);
}
function finish(won) { over = true; $("#again").hidden = false; drawBoards(); if (mode !== "solo") send({ t: "reveal", ships: mine.ships, salt }); }
function addLog(text, me) { const li = document.createElement("li"); li.className = me ? "me" : ""; li.textContent = text; $("#chat").appendChild(li); $("#chat").hidden = false; li.scrollIntoView({ block: "nearest" }); }

async function onMessage(ev) {
  let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
  if (m.t === "hello" && typeof m.commit === "string") { commitTheirs = m.commit; }
  else if (m.t === "shot" && Number.isInteger(m.i) && m.i >= 0 && m.i < N * N) {
    const r = answerShot(m.i);
    send({ t: "res", i: m.i, hit: r.hit, sunk: r.sunk, over: r.over });
    drawBoards(); if (r.over) finish(false);
  }
  else if (m.t === "res" && Number.isInteger(m.i)) { applyResult(m.i, m); drawBoards(); if (m.over) finish(true); }
  else if (m.t === "reveal" && Array.isArray(m.ships) && !revealed) {
    revealed = true;
    const ok = commitTheirs && await commitOf(m.ships, String(m.salt)) === commitTheirs;
    const cells = new Set(m.ships.flat()), consistent = theirView.every((v, i) => !v || (v === 2) !== cells.has(i));
    addLog(ok && consistent ? t("verified") : t("cheat"), false);
    if (!over) finish(myHits >= 17);
  }
  else if (m.t === "chat" && typeof m.text === "string") addLog(`${t("them")}: ${m.text.slice(0, 200)}`, false);
  else if (m.t === "new") newGame();
}

/* ---------- WebRTC ---------- */
function newPc() {
  pc = new RTCPeerConnection({ iceServers: ICE });
  pc.addEventListener("icecandidate", e => { if (e.candidate) showCand(e.candidate); });
  pc.addEventListener("connectionstatechange", async () => {
    if (pc.connectionState === "connected") {
      let kind = "host";
      try { const st = await pc.getStats(); st.forEach(r => { if (r.type === "candidate-pair" && r.state === "succeeded" && r.nominated) { const l = st.get(r.localCandidateId); if (l) kind = l.candidateType; } }); } catch (e) {}
      status("connected", { c: t("pair")[kind] || kind });
    } else if (pc.connectionState === "failed") status("failed");
    else if (pc.connectionState === "disconnected" || pc.connectionState === "closed") status("closed");
  });
}
function showCand(c) {
  const li = document.createElement("li");
  const ip = c.address || (c.candidate.split(" ")[4] || "");
  li.innerHTML = `<code>${E(c.type || "?")}</code> ${E(c.protocol || "")} ${E(ip.endsWith(".local") ? ip.slice(0, 8) + "….local (mDNS)" : ip)}`;
  $("#cands").appendChild(li);
}
const gathered = () => new Promise(res => { if (pc.iceGatheringState === "complete") return res(); const tm = setTimeout(res, 4000); pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(tm); res(); } }); });
function wireChannel(ch) {
  dc = ch;
  dc.addEventListener("open", () => { $("#hostBox").hidden = true; $("#guestBox").hidden = true; $("#chatF").hidden = false; newGame(); });
  dc.addEventListener("message", onMessage);
  dc.addEventListener("close", () => status("closed"));
}
async function host() {
  mode = "host"; $("#cands").innerHTML = ""; newPc(); status("gathering");
  wireChannel(pc.createDataChannel("game"));
  await pc.setLocalDescription(await pc.createOffer()); await gathered();
  const link = location.href.split("#")[0] + "#join=" + await pack({ t: "o", sdp: pc.localDescription.sdp });
  $("#link").value = link; $("#hostBox").hidden = false; $("#shareLink").hidden = !navigator.share;
  drawQR(link); status("linkReady");
}
async function join(code) {
  mode = "guest"; $("#cands").innerHTML = "";
  let o; try { o = await unpack(code); } catch (e) { return status("badCode"); }
  newPc(); status("gathering");
  pc.addEventListener("datachannel", e => wireChannel(e.channel));
  await pc.setRemoteDescription({ type: "offer", sdp: o.sdp });
  await pc.setLocalDescription(await pc.createAnswer()); await gathered();
  $("#answerOut").value = await pack({ t: "a", sdp: pc.localDescription.sdp });
  $("#guestBox").hidden = false; status("answerReady");
  history.replaceState(null, "", location.pathname);
}
async function connect() {
  let a; try { a = await unpack($("#answerIn").value); } catch (e) { return status("badCode"); }
  if (a.t !== "a") return status("badCode");
  status("connecting"); await pc.setRemoteDescription({ type: "answer", sdp: a.sdp });
}
function drawQR(text) {
  const cv = $("#qr"), g = cv.getContext("2d");
  try { const q = qrcode(0, "L"); q.addData(text); q.make(); const n = q.getModuleCount(), s = Math.floor(cv.width / (n + 8)), off = Math.floor((cv.width - s * n) / 2); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = "#000"; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect(off + c * s, off + r * s, s, s); cv.hidden = false; } catch (e) { cv.hidden = true; }
}
const copy = async (sel, btn) => { try { await navigator.clipboard.writeText($(sel).value); const o = btn.textContent; btn.textContent = t("copied"); setTimeout(() => { btn.textContent = o; }, 1200); } catch (e) { $(sel).select(); } };

$("#host").addEventListener("click", host);
$("#solo").addEventListener("click", () => { mode = "solo"; $("#hostBox").hidden = true; $("#guestBox").hidden = true; $("#chatF").hidden = true; status(""); newGame(); $("#game").scrollIntoView({ behavior: "smooth" }); });
$("#connect").addEventListener("click", connect);
$("#copyLink").addEventListener("click", e => copy("#link", e.target));
$("#copyAnswer").addEventListener("click", e => copy("#answerOut", e.target));
$("#shareLink").addEventListener("click", () => navigator.share({ title: t("title"), url: $("#link").value }).catch(() => {}));
$("#them").addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (b) fire(+b.dataset.i); });
$("#reroll").addEventListener("click", async () => { if (mine.shotAt.size || theirView.some(Boolean)) return; mine = placeShips(); mine.shotAt = new Set(); if (mode !== "solo") { salt = hexOf(crypto.getRandomValues(new Uint8Array(16))); send({ t: "hello", commit: await commitOf(mine.ships, salt) }); } drawBoards(); });
$("#again").addEventListener("click", () => { if (mode !== "solo") send({ t: "new" }); newGame(); });
$("#chatF").addEventListener("submit", e => { e.preventDefault(); const v = $("#chatIn").value.trim(); if (!v) return; send({ t: "chat", text: v }); addLog(`${t("you")}: ${v}`, true); $("#chatIn").value = ""; });
KIT.i18n(D, () => { $("#net").innerHTML = t("net"); if (mine) drawBoards(); });
const j = location.hash.match(/#join=(.+)$/);
if (j) join(j[1]);
