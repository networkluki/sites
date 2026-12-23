// Repair missions. In the first group the simulator starts a machine with a hidden fault, and the
// visitor finds it and chooses the first safe repair. In the second group the answer is a text that
// the page's own engine and parsers check. Pure data and functions.
import { explainCmdline } from "./cmdline.js?v=e264f95735";
import { explainFstab } from "./fstab.js?v=e264f95735";
import { DATA_UUID } from "./machine.js?v=e264f95735";
import { getPreset } from "./unit-presets.js?v=e264f95735";
import { parseUnits, planStart, runPlan } from "./units.js?v=e264f95735";

const T = (en, sv) => Object.freeze({ en, sv });
const B = (id, cfg, fault, options, name, story, fixes, answer, why) => Object.freeze({ id, kind: "boot", cfg, fault, options, name, story, fixes, answer, why });

export const MISSIONS = Object.freeze([
  B("night", { distro: "debian" }, "fstab", ["fstab", "rofs", "service", "rootuuid"],
    T("The server that never came back", "Servern som aldrig kom tillbaka"),
    T("A colleague took out an old disk yesterday. After tonight's restart the server does not answer.", "En kollega tog ut en gammal disk i går. Efter nattens omstart svarar inte servern."),
    [T("Install the system again", "Installera om systemet"), T("Log in at the console, copy /etc/fstab, and correct the line or add nofail", "Logga in vid konsolen, kopiera /etc/fstab och rätta raden eller lägg till nofail"), T("Run e2fsck on the root file system while it is mounted", "Kör e2fsck på rotfilsystemet medan det är monterat")], 1,
    T("The console waits 90 seconds for a disk and then ends in emergency mode. Only one line in one file is wrong.", "Konsolen väntar 90 sekunder på en disk och hamnar sedan i nödläget. Bara en rad i en fil är fel.")),
  B("clone", { distro: "debian", loader: "grub" }, "rootuuid", ["nodriver", "rootuuid", "lukspw", "noinit"],
    T("After the restore", "Efter återställningen"),
    T("The system was restored from backup to a newly formatted disk. blkid in the initramfs shell lists the disk, with another UUID.", "Systemet återställdes från backup till en nyformaterad disk. blkid i initramfs-skalet visar disken, med ett annat UUID."),
    [T("Correct root= in the boot menu for this start, then write the menu again", "Rätta root= i startmenyn för den här starten och skriv sedan menyn på nytt"), T("Format the disk again so that it gets the old UUID", "Formatera disken igen så att den får det gamla UUID:t"), T("Turn off Secure Boot", "Stäng av Secure Boot")], 0,
    T("Formatting gives a new UUID. The disk is visible, so the driver works and only the name is wrong.", "Formatering ger ett nytt UUID. Disken syns, så drivrutinen fungerar och bara namnet är fel.")),
  B("move", { distro: "arch", loader: "sdboot" }, "nodriver", ["rootuuid", "nodriver", "kernelgone", "panic"],
    T("From metal to virtual", "Från fysisk till virtuell"),
    T("A disk image of a physical Arch machine is started in a virtual machine. root= is right, but no line from the kernel mentions a disk.", "En avbild av en fysisk Arch-dator startas i en virtuell maskin. root= är rätt, men ingen rad från kärnan nämner en disk."),
    [T("Change the UUID in the boot entry", "Ändra UUID i startposten"), T("Delete /boot and hope that it is created again", "Ta bort /boot och hoppas att den skapas på nytt"), T("From live media: name the disk driver in mkinitcpio.conf and build the initramfs again", "Från ett live-medium: ange diskdrivrutinen i mkinitcpio.conf och bygg initramfs på nytt")], 2,
    T("The image was built with autodetect on the old machine and lacks the virtual controller's driver.", "Avbilden byggdes med autodetect på den gamla datorn och saknar det virtuella styrkortets drivrutin.")),
  B("upgrade", { distro: "debian", loader: "grub" }, "fullboot", ["sbloader", "rofs", "fullboot", "noentry"],
    T("Panic after the upgrade", "Panik efter uppgraderingen"),
    T("The upgrade printed an error that nobody read. Now the newest kernel stops with a panic.", "Uppgraderingen skrev ut ett fel som ingen läste. Nu stannar den nyaste kärnan med kärnpanik."),
    [T("Remove files in /boot by hand until there is space", "Ta bort filer i /boot för hand tills det finns plats"), T("Start the previous kernel, remove old kernels with apt and finish the installation", "Starta den förra kärnan, ta bort gamla kärnor med apt och slutför installationen"), T("Add init=/bin/sh to the command line", "Lägg till init=/bin/sh på kommandoraden")], 1,
    T("The first lines show \"No space left on device\". The kernel was installed, but its initramfs was not.", "De första raderna visar \"No space left on device\". Kärnan installerades men inte dess initramfs.")),
  B("locked", { distro: "debian" }, "service", ["service", "netwait", "sbmodule", "cycle"],
    T("Locked out", "Utelåst"),
    T("The server answers ping, but SSH says \"connection refused\" since the restart. You reach the console through the provider's web page.", "Servern svarar på ping, men SSH säger \"connection refused\" sedan omstarten. Du når konsolen via leverantörens webbsida."),
    [T("Allow root login with a password over SSH", "Tillåt root-inloggning med lösenord över SSH"), T("Run sshd -t, correct the line it names, and restart the service", "Kör sshd -t, rätta raden som den pekar ut och starta om tjänsten"), T("Restart again and wait longer", "Starta om igen och vänta längre")], 1,
    T("The boot reaches the login prompt with one [FAILED] line. The rest works.", "Starten når inloggningen med en enda [FAILED]-rad. Resten fungerar.")),
  B("driver", { distro: "debian", sb: true }, "sbmodule", ["sbloader", "service", "sbmodule", "nodriver"],
    T("The module that disappeared", "Modulen som försvann"),
    T("Secure Boot was turned on. Since then a device whose driver is built by DKMS does not work.", "Secure Boot slogs på. Sedan dess fungerar inte en enhet vars drivrutin byggs av DKMS."),
    [T("Enrol the DKMS key with mokutil and confirm it at the console", "Lägg in DKMS-nyckeln med mokutil och bekräfta vid konsolen"), T("Load the module with modprobe --force", "Läs in modulen med modprobe --force"), T("Copy the module into the initramfs", "Kopiera modulen till initramfs")], 0,
    T("\"Lockdown: … unsigned module loading is restricted\" tells it. The kernel does not trust the key.", "\"Lockdown: … unsigned module loading is restricted\" berättar det. Kärnan litar inte på nyckeln.")),
  B("mirror", { distro: "debian", storage: "raid" }, "raid", ["rofs", "raid", "nodriver", "fstab"],
    T("It started, but slowly", "Den startade, men långsamt"),
    T("The boot took longer than usual. Everything seems to work.", "Starten tog längre tid än vanligt. Allt verkar fungera."),
    [T("Nothing: it works", "Inget: det fungerar ju"), T("Copy the partition table from the new disk to the old one", "Kopiera partitionstabellen från den nya disken till den gamla"), T("Take a backup, then replace the missing half of the mirror", "Ta en backup och ersätt sedan spegelns halva som saknas")], 2,
    T("\"active with 1 out of 2 mirrors\" is easy to miss. The next disk failure would lose everything.", "\"active with 1 out of 2 mirrors\" är lätt att missa. Nästa diskfel skulle förlora allt.")),
  B("slow", { distro: "debian" }, "netwait", ["fstab", "netwait", "raid", "cycle"],
    T("Two minutes too long", "Två minuter för länge"),
    T("After a new network card was installed, one application starts two minutes late.", "Sedan ett nytt nätverkskort installerades startar en applikation två minuter för sent."),
    [T("Mark the port without a cable as RequiredForOnline=no", "Markera porten utan kabel med RequiredForOnline=no"), T("Disable systemd-networkd", "Stäng av systemd-networkd"), T("Remove After= from every unit", "Ta bort After= från alla enheter")], 0,
    T("systemd-networkd-wait-online.service waits for every port and gives up after 120 seconds.", "systemd-networkd-wait-online.service väntar på varje port och ger upp efter 120 sekunder.")),
  Object.freeze({ id: "order", kind: "units", goal: "multi-user.target", start: getPreset("noafter").units,
    name: T("Wait for the database", "Vänta på databasen"),
    story: T("The app starts before the database is ready. Change the units so that the app needs the database and waits for it.", "Appen startar innan databasen är klar. Ändra enheterna så att appen både behöver databasen och väntar på den.") }),
  Object.freeze({ id: "break", kind: "units", goal: "multi-user.target", start: getPreset("cycle").units,
    name: T("Break the cycle", "Bryt cykeln"),
    story: T("Make prepare-data.service run, and finish before local-fs.target, without any cycle.", "Få prepare-data.service att köra och bli klar före local-fs.target, utan någon cykel.") }),
  Object.freeze({ id: "survive", kind: "units", goal: "multi-user.target", start: getPreset("failure").units,
    name: T("Survive a failure", "Överlev ett fel"),
    story: T("The database still fails, but the app has a mode without it. Let the app start after the database has been tried, whatever the result. Do not repair the database.", "Databasen misslyckas fortfarande, men appen klarar sig utan den. Låt appen starta när databasen har provats, oavsett resultat. Laga inte databasen.") }),
  Object.freeze({ id: "disk", kind: "fstab", start: `UUID=${DATA_UUID} /srv/backup ext4 defaults 0 2`,
    name: T("A disk that may be missing", "En disk som får saknas"),
    story: T("Change the line so that the boot goes on without the backup disk, and systemd stops looking for it after at most 15 seconds. Keep the UUID, the folder and the check at boot.", "Ändra raden så att starten går vidare utan backupdisken, och så att systemd slutar leta efter den efter högst 15 sekunder. Behåll UUID, mapp och kontrollen vid start.") }),
  Object.freeze({ id: "rescue", kind: "cmdline", start: "root=UUID=0b5e6f10-1111-4222-8333-444455556666 ro quiet",
    name: T("Into rescue mode", "In i räddningsläget"),
    story: T("Change the command line so that the machine starts in rescue mode and shows its messages.", "Ändra kommandoraden så att datorn startar i räddningsläget och visar sina meddelanden.") }),
]);
export const MISSION_IDS = Object.freeze(MISSIONS.map((m) => m.id));
export const getMission = (id) => MISSIONS.find((m) => m.id === id) ?? null;

const no = (en, sv) => ({ ok: false, text: T(en, sv) });
const yes = (en, sv) => ({ ok: true, text: T(en, sv) });

function checkUnits(id, text, goal) {
  const { units, errors } = parseUnits(text);
  if (errors.length) return no("There is an error in the text; see the list under the editor.", "Det finns ett fel i texten, se listan under rutan.");
  const plan = planStart(units, goal);
  if (!plan.ok) return no("The start cannot be carried out as it is written.", "Starten går inte att genomföra som den är skriven.");
  const runs = runPlan(units, plan);
  const run = (name) => runs.get(name) ?? null;
  const app = run("app.service");
  const db = run("db.service");
  if (id === "order") {
    if (!app || !db) return no("Both units must be started.", "Båda enheterna måste startas.");
    if (!plan.graph.requires.get("app.service")?.has("db.service")) return no("The app no longer requires the database.", "Appen kräver inte längre databasen.");
    if (units.get("db.service").ms < 2000) return no("The database is still slow. Let it take its two seconds.", "Databasen är fortfarande långsam. Låt den ta sina två sekunder.");
    return app.start >= db.ready ? yes("Right. Requires= says that it is needed, After= that it must be ready first. Both are necessary.", "Rätt. Requires= säger att den behövs, After= att den ska vara klar först. Båda behövs.") : no("The app still starts before the database is ready. What decides the order?", "Appen startar fortfarande innan databasen är klar. Vad bestämmer ordningen?");
  }
  if (id === "break") {
    const prepare = run("prepare-data.service");
    const target = run("local-fs.target");
    if (plan.cycles.length) return no("There is still a cycle. Which dependencies did the service get automatically?", "Det finns fortfarande en cykel. Vilka beroenden fick tjänsten automatiskt?");
    if (!prepare || !target) return no("Both prepare-data.service and local-fs.target must be part of the start.", "Både prepare-data.service och local-fs.target måste ingå i starten.");
    return target.start >= prepare.end && plan.graph.after.get("local-fs.target")?.has("prepare-data.service") ? yes("Right. DefaultDependencies=no takes away the automatic After=basic.target, and nothing goes round any more.", "Rätt. DefaultDependencies=no tar bort det automatiska After=basic.target, och inget går längre runt.") : no("The cycle is gone, but the service no longer finishes before local-fs.target.", "Cykeln är borta, men tjänsten blir inte längre klar före local-fs.target.");
  }
  if (!db || db.result !== "failed") return no("The database must still be tried, and fail.", "Databasen måste fortfarande provas, och misslyckas.");
  if (!app || app.result !== "done") return no("The app is still stopped by the failure. Which kind of requirement is too strong?", "Appen stoppas fortfarande av felet. Vilken sorts krav är för starkt?");
  return app.start >= db.end ? yes("Right. Wants= starts the database too, but its failure does not stop the app.", "Rätt. Wants= startar också databasen, men dess fel stoppar inte appen.") : no("The app starts, but before the database has been tried.", "Appen startar, men innan databasen har provats.");
}
const seconds = (value) => {
  const m = /^(\d+(?:\.\d+)?)\s*(ms|s|sec|min|m)?$/.exec(value ?? "");
  return m ? Number(m[1]) * { ms: 0.001, s: 1, sec: 1, min: 60, m: 60 }[m[2] ?? "s"] : null;
};
/** Checks an answer: for boot missions { diagnosis, repair }, for the others the text. Returns { ok, text }. */
export function checkMission(id, answer) {
  const m = getMission(id);
  if (!m) throw new RangeError("unknown mission");
  if (m.kind === "boot") {
    if (answer?.diagnosis !== m.fault) return no("That is not what the messages say. Look at the last lines, and at the stage where it stops.", "Det är inte vad meddelandena säger. Titta på de sista raderna och på steget där det stannar.");
    if (answer.repair !== m.answer) return no("The fault is right, but that repair does not help, or does harm.", "Felet är rätt, men den åtgärden hjälper inte eller gör skada.");
    return yes(`Right. ${m.why.en}`, `Rätt. ${m.why.sv}`);
  }
  if (m.kind === "units") return checkUnits(id, answer, m.goal);
  if (m.kind === "fstab") {
    const r = explainFstab(answer);
    if (r.kind === "error") return { ok: false, text: r.error };
    if (r.kind !== "entry" || r.fields.spec.raw !== `UUID=${DATA_UUID}` || r.fields.dir.raw !== "/srv/backup" || r.fields.type.raw !== "ext4") return no("Keep the UUID, the folder /srv/backup and ext4.", "Behåll UUID:t, mappen /srv/backup och ext4.");
    if (!(Number(r.fields.pass.raw) > 0)) return no("The last field turns the check at boot on and off. Keep it on.", "Sista fältet slår på och av kontrollen vid start. Behåll den på.");
    if (r.effect === "manual") return no("Now it is not mounted at boot at all.", "Nu monteras den inte alls vid start.");
    if (r.effect !== "wanted" && r.effect !== "automount") return no("The disk is still required, so the boot stops without it.", "Disken krävs fortfarande, så starten stannar utan den.");
    const limit = seconds(r.options.findLast((o) => o.name === "x-systemd.device-timeout")?.value);
    if (limit === null || limit <= 0 || limit > 15) return no("systemd still looks for the disk longer than 15 seconds.", "systemd letar fortfarande efter disken i mer än 15 sekunder.");
    return yes("Right. Check with findmnt --verify and mount -a before the restart.", "Rätt. Kontrollera med findmnt --verify och mount -a före omstarten.");
  }
  const r = explainCmdline(answer);
  if (!r.ok) return { ok: false, text: r.error };
  const has = (name, value) => r.words.some((w) => w.name === name && (value === undefined || w.value === value));
  if (!r.words.some((w) => w.name === "root" && w.value === "UUID=0b5e6f10-1111-4222-8333-444455556666")) return no("Keep root=, or the disk is not found.", "Behåll root=, annars hittas inte disken.");
  if (has("quiet")) return no("quiet still hides the messages.", "quiet döljer fortfarande meddelandena.");
  const unit = r.words.findLast((w) => w.name === "systemd.unit" || ["rescue", "single", "s", "S", "1"].includes(w.raw));
  if (!unit || (unit.name === "systemd.unit" && unit.value !== "rescue.target")) return no("The machine does not start in rescue mode yet.", "Datorn startar inte i räddningsläget ännu.");
  return yes("Right. In GRUB you press e, change the line and press Ctrl+X; it applies to one start only.", "Rätt. I GRUB trycker du e, ändrar raden och trycker Ctrl+X. Det gäller bara en start.");
}
