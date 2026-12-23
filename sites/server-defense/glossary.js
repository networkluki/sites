// The glossary. Pure data: [id, English term, English text, Swedish term, Swedish text].
const ROWS = [
  ["atomic", "atomic load", "nft -f loads a whole file in one transaction: everything or nothing. There is never a moment with half the rules.", "atomär laddning", "nft -f laddar en hel fil i en transaktion: allt eller inget. Det finns aldrig ett ögonblick med halva regler."],
  ["ban", "ban", "fail2ban puts an address in a set that a firewall rule stops, for a limited time.", "blockering (ban)", "fail2ban lägger en adress i en mängd som en brandväggsregel stoppar, under en begränsad tid."],
  ["base", "base chain", "A chain that is attached to a hook with a priority, so that the kernel sends packets through it. Other chains run only when a rule jumps to them.", "baskedja", "En kedja som sitter på en krok med en prioritet, så att kärnan skickar paket genom den. Andra kedjor körs bara när en regel hoppar till dem."],
  ["bantime", "bantime", "How long a ban lasts. Default 10m.", "bantime", "Hur länge en blockering varar. Standard 10m."],
  ["burst", "burst", "The size of the bucket in a limit: how many packets fit at once before the rate counts. Default 5 packets.", "burst", "Hinkens storlek i en gräns: hur många paket som ryms på en gång innan takten räknas. Standard 5 paket."],
  ["cdn", "CDN", "Servers in many places that answer for yours. They take the load of a flood, and your server sees only their addresses.", "CDN", "Servrar på många platser som svarar i stället för din. De tar lasten av en översvämning, och din server ser bara deras adresser."],
  ["conntrack", "connection tracking (conntrack)", "The part of the kernel that remembers connections, so that rules can ask for the state of a packet.", "anslutningsspårning (conntrack)", "Den del av kärnan som minns anslutningar, så att regler kan fråga efter ett pakets tillstånd."],
  ["ctstate", "ct state", "new: the first packet of a connection. established: both sides have sent. related: belongs to another connection, such as an ICMP error. invalid: fits nothing. untracked: not tracked, such as neighbour discovery.", "ct state", "new: anslutningens första paket. established: båda sidor har skickat. related: hör till en annan anslutning, till exempel ett ICMP-fel. invalid: passar ingenting. untracked: spåras inte, till exempel grannupptäckt."],
  ["ddos", "distributed flood (DDoS)", "So much traffic from so many addresses that no single one stands out.", "utspridd översvämning (DDoS)", "Så mycket trafik från så många adresser att ingen enskild sticker ut."],
  ["drop", "drop", "Throws the packet away without an answer. Final: no later chain gets it.", "drop", "Kastar paketet utan svar. Slutgiltigt: ingen senare kedja får det."],
  ["filter", "filter (fail2ban)", "Regular expressions that pick out failures, and the address, from log lines.", "filter (fail2ban)", "Reguljära uttryck som plockar ut misslyckanden, och adressen, ur loggrader."],
  ["findtime", "findtime", "The time within which the failures must come. Default 10m.", "findtime", "Tiden som misslyckandena måste komma inom. Standard 10m."],
  ["hook", "hook", "A place on the packet's way through the kernel where chains can be attached, such as prerouting or input.", "krok (hook)", "Ett ställe på paketets väg genom kärnan där kedjor kan fästas, till exempel prerouting eller input."],
  ["ignoreip", "ignoreip", "Addresses that fail2ban never bans.", "ignoreip", "Adresser som fail2ban aldrig blockerar."],
  ["increment", "bantime.increment", "Makes each new ban of the same address longer: 1, 2, 4, 8 … times bantime. Off by default.", "bantime.increment", "Gör varje ny blockering av samma adress längre: 1, 2, 4, 8 … gånger bantime. Avstängt som standard."],
  ["inet", "inet", "An nftables family for both IPv4 and IPv6 in the same table.", "inet", "En nftables-familj för både IPv4 och IPv6 i samma tabell."],
  ["interval", "flags interval", "Lets a set hold networks and ranges, not only single addresses.", "flags interval", "Låter en mängd innehålla nät och intervall, inte bara enstaka adresser."],
  ["jail", "jail", "A filter, a log and an action together with the limits, for example the jail sshd.", "jail", "Ett filter, en logg och en åtgärd tillsammans med gränserna, till exempel jailen sshd."],
  ["journal", "journal", "The log of systemd. Read it with journalctl, for example journalctl -u ssh.", "journal", "Loggen i systemd. Läs den med journalctl, till exempel journalctl -u ssh."],
  ["limit", "limit rate", "Fits as long as packets come no faster than the rate. With \"over\" it fits only what comes too fast.", "limit rate", "Passar så länge paketen inte kommer snabbare än takten. Med ”over” passar den bara det som kommer för snabbt."],
  ["lo", "loopback (lo)", "The network card inside the machine, for programs that talk to each other: 127.0.0.1 and ::1.", "loopback (lo)", "Nätverkskortet inne i maskinen, för program som talar med varandra: 127.0.0.1 och ::1."],
  ["maxretry", "maxretry", "The number of failures that gives a ban. Default 5.", "maxretry", "Antalet misslyckanden som ger en blockering. Standard 5."],
  ["nd", "neighbour discovery", "How IPv6 machines on the same link find each other's link addresses, over ICMPv6. IPv4 uses ARP instead.", "grannupptäckt", "Så hittar IPv6-maskiner på samma länk varandras länkadresser, över ICMPv6. IPv4 använder ARP i stället."],
  ["nftables", "nftables", "The firewall in the Linux kernel, controlled with the command nft. It replaces iptables.", "nftables", "Brandväggen i Linuxkärnan, som styrs med kommandot nft. Den ersätter iptables."],
  ["policy", "policy", "What happens to a packet that no rule in a base chain decides about: accept or drop.", "policy", "Vad som händer med ett paket som ingen regel i en baskedja avgör: accept eller drop."],
  ["priority", "priority", "The order of base chains on the same hook. The lowest number comes first: raw is −300, filter is 0.", "prioritet", "Ordningen mellan baskedjor på samma krok. Det lägsta talet kommer först: raw är −300, filter är 0."],
  ["proxy", "reverse proxy", "A server that takes requests and passes them on. The web server sees the proxy's address as the sender.", "omvänd proxy", "En server som tar emot anrop och skickar dem vidare. Webbservern ser proxyns adress som avsändare."],
  ["reject", "reject", "Stops the packet like drop, but tells the sender with an ICMP error.", "reject", "Stoppar paketet som drop men talar om det för avsändaren med ett ICMP-fel."],
  ["remoteip", "mod_remoteip", "An Apache module that takes the client's address from a header set by a proxy you trust.", "mod_remoteip", "En Apache-modul som tar klientens adress ur ett huvud som en betrodd proxy har satt."],
  ["set", "set", "A named list of addresses or ports that a rule can look in. Quick also with many thousands of elements.", "mängd (set)", "En namngiven lista med adresser eller portar som en regel kan leta i. Snabb även med många tusen element."],
  ["syn", "SYN", "The first packet of a TCP connection. The server answers with SYN+ACK.", "SYN", "Det första paketet i en TCP-anslutning. Servern svarar med SYN+ACK."],
  ["timeout", "flags timeout", "Lets the elements of a set disappear by themselves after a time.", "flags timeout", "Låter elementen i en mängd försvinna av sig själva efter en tid."],
  ["vhost", "virtual host", "One of several sites in the same Apache, chosen by the name in the request.", "virtuell värd (vhost)", "En av flera webbplatser i samma Apache, vald efter namnet i anropet."],
  ["xff", "X-Forwarded-For", "A header where a proxy writes the client's address. Anyone can write it, so trust it only from your own proxy.", "X-Forwarded-For", "Ett huvud där en proxy skriver klientens adress. Vem som helst kan skriva det, så lita bara på det från din egen proxy."],
];
export const TERMS = Object.freeze(ROWS.map(([id, en, enText, sv, svText]) => Object.freeze({ id, en: Object.freeze({ term: en, text: enText }), sv: Object.freeze({ term: sv, text: svText }) })));

/** The terms that contain the search words, in the language's own order. */
export function searchTerms(query, lang) {
  const words = String(query ?? "").toLowerCase().trim().slice(0, 60);
  return TERMS.filter((t) => !words || `${t[lang].term} ${t[lang].text}`.toLowerCase().includes(words)).sort((a, b) => a[lang].term.localeCompare(b[lang].term, lang));
}
