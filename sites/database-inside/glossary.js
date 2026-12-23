// The glossary, in both languages: [id, English, meaning, Swedish, meaning].
const ROWS = [
  ["aborted", "Abort", "To undo everything a transaction has done.", "Avbryta", "Att göra ogjort allt som en transaktion har gjort."],
  ["backup", "Backup", "A copy kept elsewhere that can be restored. Not proven until it has been.", "Säkerhetskopia", "En kopia på annan plats som går att återställa. Inte bevisad förrän det har gjorts."],
  ["bitmap", "Bitmap scan", "The index gives a list of rows; their pages are then read in order, each once.", "Bitmapläsning", "Indexet ger en lista med rader. Deras sidor läses sedan i ordning, var och en en gång."],
  ["bloom", "Bloom filter", "A small set of bits that answers “certainly not here” or “perhaps here”.", "Bloomfilter", "En liten samling bitar som svarar ”säkert inte här” eller ”kanske här”."],
  ["bplus", "B+tree", "A tree of pages in which all keys lie in the leaves, all at the same depth and linked in order.", "B+-träd", "Ett träd av sidor där alla nycklar ligger i löven, på samma djup och länkade i ordning."],
  ["buffer", "Buffer pool", "The pages that the database keeps in memory.", "Buffertpool", "Sidorna som databasen har i minnet."],
  ["checkpoint", "Checkpoint", "A point at which all changed pages have been written, so that older log is no longer needed.", "Kontrollpunkt", "En punkt då alla ändrade sidor är skrivna, så att äldre logg inte behövs längre."],
  ["checksum", "Checksum", "A number computed from a page that shows whether it has been damaged. It repairs nothing.", "Kontrollsumma", "Ett tal som räknas ut från en sida och visar om den har skadats. Den lagar inget."],
  ["clock", "Clock sweep", "A cheap relative of LRU: a hand goes round and lowers a counter on every page.", "Klockalgoritm", "En billig släkting till LRU: en visare går runt och sänker en räknare på varje sida."],
  ["clustered", "Clustered index", "An index whose leaves hold the whole rows. InnoDB's tables are built like that.", "Klustrat index", "Ett index med hela raderna i löven. Så är tabellerna i InnoDB byggda."],
  ["commit", "Commit", "To confirm a transaction. After the answer its changes must survive a crash.", "Bekräfta (commit)", "Att bekräfta en transaktion. Efter svaret måste ändringarna överleva en krasch."],
  ["compaction", "Compaction", "The merging of sorted tables in an LSM tree.", "Sammanslagning (compaction)", "När sorterade tabeller i ett LSM-träd slås ihop."],
  ["composite", "Composite index", "An index on several columns, ordered by the first, then the second and so on.", "Sammansatt index", "Ett index på flera kolumner, ordnat efter den första, sedan den andra och så vidare."],
  ["covering", "Covering index", "An index that holds everything a question asks for, so that the table is not needed.", "Täckande index", "Ett index som innehåller allt en fråga ber om, så att tabellen inte behövs."],
  ["deadlock", "Deadlock", "Two or more transactions wait for each other, and none can go on.", "Baklås (deadlock)", "Två eller fler transaktioner väntar på varandra, och ingen kommer vidare."],
  ["dirty", "Dirty read", "To read what another transaction has not yet committed.", "Smutsig läsning", "Att läsa det som en annan transaktion ännu inte har bekräftat."],
  ["dirtypage", "Dirty page", "A page that has been changed in memory but not yet written to the disk.", "Ändrad sida (dirty page)", "En sida som är ändrad i minnet men ännu inte skriven till disken."],
  ["fanout", "Fan-out", "How many pages a page in the tree points to.", "Förgrening (fan-out)", "Hur många sidor en sida i trädet pekar på."],
  ["fillfactor", "Fill factor", "How full a page is made at first, to leave room for changes.", "Fyllnadsgrad", "Hur full en sida görs från början, för att lämna plats för ändringar."],
  ["fsync", "fsync", "The request to the operating system to really put a file on the disk before it answers.", "fsync", "Uppmaningen till operativsystemet att verkligen lägga en fil på disken innan det svarar."],
  ["gap", "Gap lock", "A lock on the space between two rows, so that nobody puts a new one there.", "Mellanrumslås (gap lock)", "Ett lås på utrymmet mellan två rader, så att ingen lägger en ny där."],
  ["hash", "Hash index", "An index that computes the place from the key. Only for “equal to”.", "Hashindex", "Ett index som räknar ut platsen från nyckeln. Bara för ”lika med”."],
  ["heap", "Heap", "The pages of a table in which rows lie in no particular order.", "Hög (heap)", "En tabells sidor, där raderna ligger utan särskild ordning."],
  ["index", "Index", "A sorted extra copy of some columns that leads to the rows.", "Index", "En sorterad extra kopia av några kolumner som leder till raderna."],
  ["injection", "SQL injection", "When a visitor's text becomes part of the command.", "SQL-injektion", "När en besökares text blir en del av kommandot."],
  ["isolation", "Isolation level", "How much transactions may notice of each other.", "Isoleringsnivå", "Hur mycket transaktioner får märka av varandra."],
  ["leaf", "Leaf page", "A page at the bottom of the tree, where the keys are.", "Lövsida", "En sida längst ner i trädet, där nycklarna finns."],
  ["pointer", "Line pointer", "Four bytes at the beginning of a page that say where a row starts and how long it is.", "Radpekare", "Fyra byte i början av en sida som säger var en rad börjar och hur lång den är."],
  ["lost", "Lost update", "Two read the same value, both write, and the first change disappears.", "Förlorad uppdatering", "Två läser samma värde, båda skriver, och den första ändringen försvinner."],
  ["lru", "LRU", "Least recently used: throw out what has been unused longest.", "LRU", "Least recently used: kasta ut det som har varit oanvänt längst."],
  ["lsm", "LSM tree", "Log-structured merge tree: collect in memory, write sorted tables, merge them later.", "LSM-träd", "Log-structured merge tree: samla i minnet, skriv sorterade tabeller, slå ihop dem senare."],
  ["mvcc", "MVCC", "Several versions of a row at once, so that readers and writers need not wait for each other.", "MVCC", "Flera versioner av en rad samtidigt, så att läsare och skrivare slipper vänta på varandra."],
  ["nonrepeatable", "Non-repeatable read", "The same row gives two different answers within a transaction.", "Läsning som inte går att upprepa", "Samma rad ger två olika svar i en och samma transaktion."],
  ["page", "Page", "The smallest portion a database reads and writes: often 4, 8 or 16 KiB.", "Sida", "Den minsta portion som en databas läser och skriver: ofta 4, 8 eller 16 KiB."],
  ["parameter", "Parameter", "A value that is sent beside the SQL text and never becomes part of it.", "Parameter", "Ett värde som skickas bredvid SQL-texten och aldrig blir en del av den."],
  ["partial", "Partial index", "An index with only the rows that meet a condition.", "Partiellt index", "Ett index med bara de rader som uppfyller ett villkor."],
  ["phantom", "Phantom", "A row that appears when the same question is asked again.", "Fantomrad", "En rad som dyker upp när samma fråga ställs igen."],
  ["planner", "Planner", "The part of the database that chooses the way to an answer (also: optimiser).", "Planerare", "Den del av databasen som väljer vägen till svaret (även: optimerare)."],
  ["privilege", "Least privilege", "Nobody has more rights than the work requires.", "Minsta möjliga rättighet", "Ingen har större rättigheter än arbetet kräver."],
  ["replica", "Replica", "A second server that follows the first. It follows the mistakes too.", "Replika", "En andra server som följer den första. Den följer också misstagen."],
  ["selectivity", "Selectivity", "The share of the rows that meet a condition. The smaller, the more use is an index.", "Selektivitet", "Den andel av raderna som uppfyller ett villkor. Ju mindre, desto mer nytta gör ett index."],
  ["seqscan", "Sequential scan", "To read the whole table from beginning to end.", "Sekventiell läsning", "Att läsa hela tabellen från början till slut."],
  ["snapshot", "Snapshot", "What was committed at a certain moment. The basis for what a statement or transaction sees.", "Ögonblicksbild (snapshot)", "Det som var bekräftat vid ett visst ögonblick. Avgör vad en sats eller transaktion ser."],
  ["split", "Page split", "A full page becomes two.", "Siddelning", "En full sida blir två."],
  ["toast", "TOAST", "PostgreSQL's place beside the table for values that are too big for a page.", "TOAST", "PostgreSQL:s plats bredvid tabellen för värden som är för stora för en sida."],
  ["tombstone", "Tombstone", "A note in an LSM tree that a key has been deleted.", "Gravsten (tombstone)", "En notering i ett LSM-träd om att en nyckel är borttagen."],
  ["torn", "Torn page", "A page of which only a part was written before the power went.", "Trasig sida (torn page)", "En sida där bara en del hann skrivas innan strömmen gick."],
  ["transaction", "Transaction", "A group of changes that happen all together or not at all.", "Transaktion", "En grupp ändringar som sker allihop eller inte alls."],
  ["undo", "Undo log", "Notes of how to get back to older versions. Used by InnoDB.", "Ångerlogg (undo log)", "Anteckningar om hur man kommer tillbaka till äldre versioner. Används av InnoDB."],
  ["vacuum", "VACUUM", "Clears away row versions that nobody can see any more (PostgreSQL).", "VACUUM", "Städar bort radversioner som ingen längre kan se (PostgreSQL)."],
  ["wal", "Write-ahead log (WAL)", "The log that is written before the pages, and from which everything can be done again.", "Transaktionslogg (WAL)", "Loggen som skrivs före sidorna, och som allt kan göras om från."],
  ["skew", "Write skew", "Two read the same thing, change different rows, and together break a rule.", "Skev skrivning (write skew)", "Två läser samma sak, ändrar olika rader och bryter tillsammans mot en regel."],
];
const collators = { en: new Intl.Collator("en"), sv: new Intl.Collator("sv") };
export const TERMS = Object.freeze(ROWS.map(([id, en, enText, sv, svText]) => Object.freeze({ id, en: { term: en, text: enText }, sv: { term: sv, text: svText } })));

const plain = (text) => text.toLowerCase().normalize("NFC").trim();
/** The terms whose name (in either language) or meaning holds the text, in alphabetical order. */
export function searchTerms(query, lang) {
  const wanted = plain(String(query ?? "")).slice(0, 60);
  const fits = (term) => [term.en.term, term.sv.term, term[lang].text].some((text) => plain(text).includes(wanted));
  return TERMS.filter((term) => !wanted || fits(term)).sort((a, b) => collators[lang].compare(a[lang].term, b[lang].term));
}
