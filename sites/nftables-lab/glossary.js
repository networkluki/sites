// The glossary. Pure data: [id, English term, English text, Swedish term, Swedish text].
const ROWS = [
  ["accept", "accept", "Ends the current base chain and lets the packet go on to the next one. Not final.", "accept", "Avslutar den aktuella baskedjan och låter paketet gå vidare till nästa. Inte slutgiltigt."],
  ["atomic", "atomic load", "nft -f loads a whole file or nothing. There is never a moment with half the rules.", "atomär laddning", "nft -f laddar en hel fil eller inget. Det finns aldrig ett ögonblick med halva regler."],
  ["base", "base chain", "A chain with a type, a hook and a priority. The kernel sends packets through it; all other chains run only when a rule jumps to them.", "baskedja", "En kedja med typ, krok och prioritet. Kärnan skickar paket genom den; alla andra kedjor körs bara när en regel hoppar till dem."],
  ["burst", "burst", "How many packets fit in a limit at once before the rate counts. 5 packets if nothing is said.", "burst", "Hur många paket som ryms i en gräns på en gång innan takten räknas. 5 paket om inget sägs."],
  ["chain", "chain", "A list of rules that are tried from the top.", "kedja", "En lista med regler som prövas uppifrån."],
  ["concat", "concatenation", "Several fields joined with dots and looked up together: ip saddr . tcp dport @allowed.", "sammanfogning", "Flera fält som sätts ihop med punkter och slås upp tillsammans: ip saddr . tcp dport @allowed."],
  ["conntrack", "connection tracking (conntrack)", "The part of the kernel that remembers connections, so that rules can ask for the state of a packet.", "anslutningsspårning (conntrack)", "Den del av kärnan som minns anslutningar, så att regler kan fråga efter ett pakets tillstånd."],
  ["counter", "counter", "Counts the packets and bytes that reach it. Changes no verdict.", "räknare (counter)", "Räknar paket och byte som når den. Ändrar inget beslut."],
  ["ctstate", "ct state", "new: the first packet of a connection. established: the other side has answered. related: belongs to another connection, such as an ICMP error. invalid: fits nothing known. untracked: not tracked, such as neighbour discovery.", "ct state", "new: anslutningens första paket. established: andra sidan har svarat. related: hör till en annan anslutning, till exempel ett ICMP-fel. invalid: passar inget känt. untracked: spåras inte, till exempel grannupptäckt."],
  ["define", "define", "Gives a value a name in the file, used as $NAME. Only nft sees it; the kernel gets the value.", "define", "Ger ett värde ett namn i filen, använt som $NAMN. Bara nft ser det; kärnan får värdet."],
  ["dnat", "dnat", "Changes the destination of a connection, for example to a machine behind a router.", "dnat", "Ändrar en anslutnings mål, till exempel till en maskin bakom en router."],
  ["drop", "drop", "Throws the packet away without an answer. Final at once, in every chain.", "drop", "Kastar paketet utan svar. Slutgiltigt direkt, i varje kedja."],
  ["family", "family", "Which packets a table sees: ip (IPv4), ip6 (IPv6), inet (both), and arp, bridge and netdev, which this page does not follow.", "familj", "Vilka paket en tabell ser: ip (IPv4), ip6 (IPv6), inet (båda) samt arp, bridge och netdev, som sidan inte följer."],
  ["flush", "flush ruleset", "Removes every table on the server, whoever made it. With a family after it, as in flush ruleset inet, only the tables of that family.", "flush ruleset", "Tar bort varje tabell på servern, vem som än har gjort den. Med en familj efter, som i flush ruleset inet, bara tabellerna i den familjen."],
  ["forward", "forward", "The hook for packets that pass through the machine on their way to another one: routers, containers, virtual machines.", "forward", "Kroken för paket som passerar maskinen på väg till en annan: routrar, behållare, virtuella maskiner."],
  ["goto", "goto", "Goes on in another chain and does not come back to the rule after it.", "goto", "Fortsätter i en annan kedja och kommer inte tillbaka till regeln efter."],
  ["hook", "hook", "A place in the packet's way through the kernel: prerouting, input, forward, output or postrouting.", "krok (hook)", "En plats på paketets väg genom kärnan: prerouting, input, forward, output eller postrouting."],
  ["iifname", "iifname, oifname", "The name of the interface the packet comes in or goes out through. A star at the end stands for anything: \"docker*\".", "iifname, oifname", "Namnet på gränssnittet som paketet kommer in eller går ut genom. En stjärna sist står för vad som helst: \"docker*\"."],
  ["interval", "interval", "The flag that lets a set hold ranges and prefixes.", "interval", "Flaggan som låter en mängd innehålla intervall och prefix."],
  ["jump", "jump", "Runs another chain and comes back to the next rule if that chain reached no verdict.", "jump", "Kör en annan kedja och kommer tillbaka till nästa regel om den kedjan inte nådde något beslut."],
  ["limit", "limit", "Matches only as long as packets come no faster than a rate. With “over” it is the other way round.", "gräns (limit)", "Träffar bara så länge paketen inte kommer fortare än en viss takt. Med ”over” är det tvärtom."],
  ["loopback", "loopback (lo)", "The interface through which programs on the same machine talk to each other.", "loopback (lo)", "Gränssnittet som program på samma maskin pratar med varandra genom."],
  ["map", "map", "A set where every key leads to a value, for example an address or a verdict.", "avbildning (map)", "En mängd där varje nyckel leder till ett värde, till exempel en adress eller ett beslut."],
  ["mark", "mark", "A number the kernel keeps with a packet, so that one rule can leave a note for another.", "märke (mark)", "Ett tal som kärnan sparar med ett paket, så att en regel kan lämna en notis till en annan."],
  ["masquerade", "masquerade", "Replaces the sender's address with that of the interface the packet leaves through.", "masquerade", "Byter avsändarens adress mot adressen på gränssnittet som paketet lämnar genom."],
  ["nd", "neighbour discovery", "How IPv6 finds the machines on the same network, with ICMPv6 messages.", "grannupptäckt", "Så hittar IPv6 maskinerna på samma nät, med ICMPv6-meddelanden."],
  ["policy", "policy", "What a base chain does with a packet that no rule decided about: accept (if nothing is said) or drop.", "policy", "Vad en baskedja gör med ett paket som ingen regel avgjort: accept (om inget sägs) eller drop."],
  ["prefix", "prefix", "The first part of an address, shared by a whole network: 192.0.2.0/24 covers 256 addresses.", "prefix", "Den första delen av en adress, gemensam för ett helt nät: 192.0.2.0/24 täcker 256 adresser."],
  ["priority", "priority", "The order of base chains on the same hook. The lowest number goes first.", "prioritet", "Ordningen mellan baskedjor på samma krok. Lägst tal går först."],
  ["reject", "reject", "Stops the packet and tells the sender so.", "reject", "Stoppar paketet och talar om det för avsändaren."],
  ["return", "return", "Goes back to the rule after the jump. In a base chain it means: use the policy.", "return", "Går tillbaka till regeln efter hoppet. I en baskedja betyder det: använd policyn."],
  ["rollback", "rollback", "Putting the old rules back, here by a timer that runs unless you stop it.", "återställning", "Att lägga tillbaka de gamla reglerna, här med en timer som körs om du inte stoppar den."],
  ["set", "set", "A named or unnamed list of addresses, ports or the like that a rule can look things up in.", "mängd (set)", "En lista, med eller utan namn, över adresser, portar eller liknande som en regel kan slå upp i."],
  ["shadowed", "shadowed rule", "A rule that never gets a packet, because rules above it have decided about all it could match.", "skymd regel", "En regel som aldrig får något paket, eftersom regler ovanför har avgjort allt den skulle kunna träffa."],
  ["table", "table", "Holds chains and sets, and belongs to a family. The name has no meaning for the kernel.", "tabell", "Rymmer kedjor och mängder och hör till en familj. Namnet betyder inget för kärnan."],
  ["vmap", "verdict map (vmap)", "Looks a value up and gets a verdict back: ct state vmap { established : accept, invalid : drop }.", "beslutsavbildning (vmap)", "Slår upp ett värde och får ett beslut tillbaka: ct state vmap { established : accept, invalid : drop }."],
];
export const TERMS = Object.freeze(ROWS.map(([id, enTerm, enText, svTerm, svText]) => Object.freeze({ id, en: Object.freeze({ term: enTerm, text: enText }), sv: Object.freeze({ term: svTerm, text: svText }) })));

/** The terms that contain the text, in alphabetical order. */
export function searchTerms(query, lang) {
  const needle = String(query ?? "").trim().toLowerCase().slice(0, 60);
  return TERMS.filter((t) => !needle || `${t[lang].term} ${t[lang].text}`.toLowerCase().includes(needle)).sort((a, b) => a[lang].term.localeCompare(b[lang].term, lang));
}
