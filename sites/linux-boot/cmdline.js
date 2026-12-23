// The kernel command line reader: splits a line as the kernel does and explains each word.
// A strict local parser; nothing is sent anywhere. Pure functions.
// Sources: kernel-parameters.txt, kernel-command-line(7), systemd(1), dracut.cmdline(7), initramfs-tools(7).
const T = (en, sv) => Object.freeze({ en, sv });
export const LIMITS = Object.freeze({ chars: 2048, words: 100 }); // x86 passes at most 2048 characters (COMMAND_LINE_SIZE)

// who reads it: "loader", "kernel", "initramfs", "systemd", "both" (kernel and systemd)
const P = (who, en, sv, warn = null) => Object.freeze({ who, text: T(en, sv), warn });
export const PARAMS = Object.freeze({
  "BOOT_IMAGE=": P("loader", "Added by the boot loader: the kernel file it loaded. The kernel does not use it.", "Läggs till av starthanteraren: kärnfilen som den läste in. Kärnan använder den inte."),
  "initrd=": P("kernel", "The initramfs file, when the firmware or systemd-boot loads the kernel.", "Initramfs-filen, när firmware eller systemd-boot läser in kärnan."),
  "root=": P("initramfs", "The real root file system. UUID= is safest, because it does not depend on the order of the disks.", "Det riktiga rotfilsystemet. UUID= är säkrast, eftersom det inte beror på diskarnas ordning."),
  "rootfstype=": P("initramfs", "Type of the root file system. Otherwise it is found out automatically.", "Rotfilsystemets typ. Annars tas den reda på automatiskt."),
  "rootflags=": P("initramfs", "Mount options for the root file system.", "Monteringsflaggor för rotfilsystemet."),
  "rootdelay=": P("initramfs", "Seconds to wait for the root device.", "Sekunder att vänta på rotenheten."),
  rootwait: P("kernel", "Wait as long as it takes for the root device, for example USB.", "Vänta så länge som behövs på rotenheten, till exempel USB."),
  ro: P("initramfs", "Mount the root file system read-only at first, so that it can be checked. systemd makes it writable later.", "Montera rotfilsystemet skrivskyddat först, så att det kan kontrolleras. systemd gör det skrivbart senare."),
  rw: P("initramfs", "Mount the root file system read-write from the start.", "Montera rotfilsystemet skrivbart från början."),
  quiet: P("both", "Hide most kernel messages, and let systemd show only errors. Remove it when you look for a fault.", "Dölj de flesta kärnmeddelanden och låt systemd bara visa fel. Ta bort den när du söker ett fel."),
  splash: P("systemd", "Show a picture instead of text (plymouth).", "Visa en bild i stället för text (plymouth)."),
  debug: P("both", "Much more output from the kernel and systemd.", "Mycket mer utskrifter från kärnan och systemd."),
  "loglevel=": P("kernel", "How serious a kernel message must be to reach the screen; a lower number means fewer messages.", "Hur allvarligt ett kärnmeddelande måste vara för att visas på skärmen; lägre siffra ger färre meddelanden."),
  "console=": P("kernel", "Where messages and the console go. ttyS0,115200 is the first serial port. Can be given several times; the last one becomes /dev/console.", "Vart meddelanden och konsolen går. ttyS0,115200 är första serieporten. Kan anges flera gånger; den sista blir /dev/console."),
  "init=": P("initramfs", "Start this program as process 1 instead of /sbin/init.", "Starta det här programmet som process 1 i stället för /sbin/init.", T("init=/bin/sh gives a root shell without a password. That is why the boot menu should be protected on machines others can reach.", "init=/bin/sh ger ett root-skal utan lösenord. Därför bör startmenyn skyddas på datorer som andra kommer åt.")),
  "panic=": P("kernel", "Restart this many seconds after a kernel panic. 0 waits for ever.", "Starta om så här många sekunder efter en kärnpanik. 0 väntar för alltid."),
  "oops=": P("kernel", "oops=panic turns every kernel error into a panic.", "oops=panic gör varje kärnfel till en kärnpanik."),
  nomodeset: P("kernel", "Do not load graphics drivers; keep the firmware's picture. For a black screen after a graphics change.", "Läs inte in grafikdrivrutiner; behåll bilden från firmware. Mot svart skärm efter byte av grafik."),
  "mitigations=": P("kernel", "Protection against processor flaws such as Spectre.", "Skydd mot processorbrister som Spectre.", T("mitigations=off is faster but lets programs read memory they should not.", "mitigations=off är snabbare men gör att program kan läsa minne de inte borde.")),
  nosmt: P("kernel", "One thread per processor core. Closes some leaks between threads.", "En tråd per processorkärna. Stänger vissa läckor mellan trådar."),
  "lockdown=": P("kernel", "integrity: not even root can change the running kernel. confidentiality: nor read its secrets.", "integrity: inte ens root kan ändra i kärnan som kör. confidentiality: inte heller läsa dess hemligheter."),
  "module.sig_enforce": P("kernel", "Load only modules with a valid signature.", "Läs bara in moduler med giltig signatur."),
  "apparmor=": P("kernel", "1 turns on AppArmor, 0 turns it off.", "1 slår på AppArmor, 0 stänger av."),
  "selinux=": P("kernel", "1 turns on SELinux, 0 turns it off.", "1 slår på SELinux, 0 stänger av."),
  "lsm=": P("kernel", "Which security modules are used, and in which order.", "Vilka säkerhetsmoduler som används, och i vilken ordning."),
  "init_on_alloc=": P("kernel", "1: memory is cleared before it is handed out.", "1: minnet nollställs innan det delas ut."),
  "crashkernel=": P("kernel", "Memory set aside for a second kernel that saves a dump after a crash (kdump).", "Minne som reserveras för en andra kärna som sparar en minnesdump efter en krasch (kdump)."),
  "acpi=": P("kernel", "How ACPI, the firmware's hardware description, is used.", "Hur ACPI, firmwarens beskrivning av hårdvaran, används.", T("acpi=off is only for fault-finding: power management and more stops working.", "acpi=off är bara för felsökning: energihantering med mera slutar fungera.")),
  "break=": P("initramfs", "initramfs-tools: stop in a shell at this point, for example break=mount.", "initramfs-tools: stanna i ett skal på den här platsen, till exempel break=mount.", T("The shell is root without a password.", "Skalet är root utan lösenord.")),
  "rd.break": P("initramfs", "dracut: stop in a shell before the switch to the real root.", "dracut: stanna i ett skal före bytet till den riktiga roten.", T("The shell is root, often without a password.", "Skalet är root, ofta utan lösenord.")),
  "rd.break=": P("initramfs", "dracut: stop in a shell at this point.", "dracut: stanna i ett skal på den här platsen.", T("The shell is root, often without a password.", "Skalet är root, ofta utan lösenord.")),
  "rd.shell": P("initramfs", "dracut: open a shell if the root file system cannot be mounted.", "dracut: öppna ett skal om rotfilsystemet inte går att montera."),
  "rd.luks.name=": P("initramfs", "Unlock the LUKS partition with this UUID and give it this name.", "Lås upp LUKS-partitionen med det här UUID:t och ge den det här namnet."),
  "rd.luks.uuid=": P("initramfs", "Unlock the LUKS partition with this UUID.", "Lås upp LUKS-partitionen med det här UUID:t."),
  "rd.luks.options=": P("initramfs", "Options for unlocking, for example tpm2-device=auto.", "Flaggor för upplåsningen, till exempel tpm2-device=auto."),
  "cryptdevice=": P("initramfs", "Arch's older encrypt hook: partition and name, separated by a colon.", "Arch äldre encrypt-hook: partition och namn med kolon emellan."),
  "rd.lvm.lv=": P("initramfs", "dracut: activate this logical volume.", "dracut: aktivera den här logiska volymen."),
  "rd.md.uuid=": P("initramfs", "dracut: start the RAID array with this UUID.", "dracut: starta RAID-gruppen med det här UUID:t."),
  "resume=": P("initramfs", "The device with the memory image after hibernation.", "Enheten med minnesavbilden efter viloläge."),
  "systemd.unit=": P("systemd", "Start this target instead of the default, for example rescue.target.", "Starta det här målet i stället för standardmålet, till exempel rescue.target."),
  "systemd.mask=": P("systemd", "Skip this unit during this boot. Good when one service blocks the start.", "Hoppa över enheten vid den här starten. Bra när en tjänst blockerar starten."),
  "systemd.wants=": P("systemd", "Start this unit too, during this boot.", "Starta även den här enheten vid den här starten."),
  "systemd.debug_shell": P("systemd", "Opens a root shell early on tty9 (Ctrl+Alt+F9).", "Öppnar tidigt ett root-skal på tty9 (Ctrl+Alt+F9).", T("There is no password on it. Remove it when you are done.", "Det saknar lösenord. Ta bort flaggan när du är klar.")),
  "systemd.log_level=": P("systemd", "How much systemd writes, for example debug.", "Hur mycket systemd skriver, till exempel debug."),
  "systemd.show_status=": P("systemd", "Whether systemd shows its status lines on the screen.", "Om systemd visar sina statusrader på skärmen."),
  "systemd.default_timeout_start_sec=": P("systemd", "Changes the usual 90 seconds for starting a unit.", "Ändrar de vanliga 90 sekunderna för att starta en enhet."),
  rescue: P("systemd", "Rescue mode: file systems are mounted, almost no services run, and root logs in.", "Räddningsläge: filsystemen är monterade, nästan inga tjänster kör och root loggar in."),
  single: P("systemd", "Old name for rescue mode.", "Gammalt namn på räddningsläget."),
  1: P("systemd", "Old name for rescue mode (runlevel 1).", "Gammalt namn på räddningsläget (runlevel 1)."),
  emergency: P("systemd", "Emergency mode: only a root shell, and the root file system usually read-only.", "Nödläge: bara ett root-skal, och rotfilsystemet oftast skrivskyddat."),
  "fsck.mode=": P("systemd", "force checks all file systems, skip checks none.", "force kontrollerar alla filsystem, skip inga."),
  "fsck.repair=": P("systemd", "What the check may repair: preen (safe repairs), yes or no.", "Vad kontrollen får reparera: preen (säkra reparationer), yes eller no.", T("yes answers yes to every question, also when that throws data away.", "yes svarar ja på alla frågor, även när det kastar data.")),
  "net.ifnames=": P("systemd", "0 brings back the names eth0, eth1 … for network interfaces.", "0 ger tillbaka namnen eth0, eth1 … på nätverkskorten."),
});
const FAMILIES = [
  [/^rd\./, P("initramfs", "Read by the initramfs. This reader has no words for it.", "Läses av initramfs. Läsaren saknar ord för den.")],
  [/^systemd\./, P("systemd", "Read by systemd. This reader has no words for it.", "Läses av systemd. Läsaren saknar ord för den.")],
  [/^[a-z][a-z0-9_]*\.[a-z0-9_]+/i, P("kernel", "A setting for a kernel module: module.setting=value.", "En inställning för en kärnmodul: modul.inställning=värde.")],
];
const UNKNOWN = P("kernel", "This reader does not know the word. Words that the kernel does not know either are passed on to process 1.", "Läsaren känner inte till ordet. Ord som inte heller kärnan känner till lämnas vidare till process 1.");

/** Splits as the kernel does: spaces separate words, except inside double quotes. */
export function splitCmdline(text) {
  const words = [];
  let word = "";
  let quoted = false;
  for (const c of text) {
    if (c === "\"") quoted = !quoted;
    if (/\s/.test(c) && !quoted) {
      if (word) words.push(word);
      word = "";
    } else word += c;
  }
  if (word) words.push(word);
  return { words, open: quoted };
}
/** Returns { ok, error?, words: [{ raw, name, value, who, text, warn, known }], notes: [{en, sv}] }. */
export function explainCmdline(input) {
  const text = typeof input === "string" ? input.trim() : "";
  if (!text) return { ok: true, words: [], notes: [] };
  if (text.length > LIMITS.chars) return { ok: false, error: T(`Longer than ${LIMITS.chars} characters.`, `Längre än ${LIMITS.chars} tecken.`), words: [], notes: [] };
  if (/[\r\n]/.test(text)) return { ok: false, error: T("Paste it as one line.", "Klistra in den som en rad."), words: [], notes: [] };
  const { words: raws, open } = splitCmdline(text);
  if (open) return { ok: false, error: T("A quotation mark is not closed.", "Ett citattecken är inte avslutat."), words: [], notes: [] };
  if (raws.length > LIMITS.words) return { ok: false, error: T(`More than ${LIMITS.words} words.`, `Fler än ${LIMITS.words} ord.`), words: [], notes: [] };
  const words = [];
  let toInit = false;
  for (const raw of raws) {
    if (toInit || raw === "--") {
      words.push({ raw, name: raw, value: null, who: "systemd", known: true, warn: null, text: raw === "--" && !toInit ? T("Everything after this is passed to process 1.", "Allt efter det här lämnas till process 1.") : T("Passed to process 1.", "Lämnas till process 1.") });
      toInit = true;
      continue;
    }
    const at = raw.indexOf("=");
    const name = (at < 0 ? raw : raw.slice(0, at)).replaceAll("\"", "");
    const value = at < 0 ? null : raw.slice(at + 1).replaceAll("\"", "");
    // The kernel and systemd treat - and _ in names as the same.
    const plain = name.replaceAll("-", "_");
    const key = [`${plain}${value === null ? "" : "="}`, plain, `${plain}=`].find((k) => Object.hasOwn(PARAMS, k));
    const p = key ? PARAMS[key] : (FAMILIES.find(([re]) => re.test(name))?.[1] ?? UNKNOWN);
    const quiet = (plain === "mitigations" && !/off/.test(value ?? "")) || (plain === "acpi" && value !== "off") || (plain === "init" && /systemd|\/sbin\/init$/.test(value ?? "")) || (plain === "fsck.repair" && value !== "yes") || (plain === "systemd.debug_shell" && /^(0|no|off|false)$/.test(value ?? ""));
    words.push({ raw, name, value, who: p.who, text: p.text, warn: quiet ? null : p.warn, known: Boolean(key) });
  }
  const notes = [];
  const roots = words.filter((w) => w.name === "root");
  if (!roots.length) notes.push(T("There is no root=. Most systems then stop in the initramfs, unless the disk follows the Discoverable Partitions Specification.", "root= saknas. De flesta system stannar då i initramfs, om inte disken följer Discoverable Partitions Specification."));
  if (roots.length > 1) notes.push(T("root= is there more than once. The last one counts.", "root= finns med mer än en gång. Den sista gäller."));
  if (roots.some((w) => /^\/dev\/(sd|vd|hd|nvme)/.test(w.value ?? ""))) notes.push(T("root= uses a device name that can change. UUID= is safer.", "root= använder ett enhetsnamn som kan ändras. UUID= är säkrare."));
  if (words.some((w) => w.name === "ro") && words.some((w) => w.name === "rw")) notes.push(T("Both ro and rw are there. The last one counts.", "Både ro och rw finns med. Den sista gäller."));
  notes.push(T("Every user can read the command line in /proc/cmdline. Never put a password there.", "Alla användare kan läsa kommandoraden i /proc/cmdline. Lägg aldrig ett lösenord där."));
  return { ok: true, words, notes };
}
export const CMDLINE_SAMPLES = Object.freeze({
  usual: "BOOT_IMAGE=/vmlinuz-6.12.57+deb13-amd64 root=UUID=0b5e6f10-1111-4222-8333-444455556666 ro quiet",
  luks: "rd.luks.name=7c1d2e30-aaaa-4bbb-8ccc-ddddeeee0001=cryptroot root=/dev/mapper/cryptroot rw",
  rescue: "root=UUID=0b5e6f10-1111-4222-8333-444455556666 ro systemd.unit=rescue.target systemd.mask=example-app.service",
  serial: "root=/dev/vda1 ro console=tty0 console=ttyS0,115200 panic=30 mitigations=off",
});
