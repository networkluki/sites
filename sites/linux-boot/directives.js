// The unit file reader: explains every line of a unit file. Pure; the text is read here and never sent.
// The explanations follow the systemd manual pages (see the list of sources).
const T = (en, sv) => Object.freeze({ en, sv });
export const LIMITS = Object.freeze({ chars: 6000, lines: 150 });

export const SECTIONS = Object.freeze({
  Unit: T("What the unit is and how it relates to other units.", "Vad enheten är och hur den hänger ihop med andra enheter."),
  Service: T("How the program is started, watched and confined.", "Hur programmet startas, övervakas och stängs in."),
  Install: T("Read only by systemctl enable and disable. It does nothing at boot by itself.", "Läses bara av systemctl enable och disable. Gör inget vid start av sig självt."),
  Mount: T("What is mounted, where and how.", "Vad som monteras, var och hur."),
  Timer: T("When the timer starts its service.", "När timern startar sin tjänst."),
  Socket: T("The address where systemd listens for the service.", "Adressen där systemd lyssnar åt tjänsten."),
  Path: T("The files that are watched.", "Filerna som bevakas."),
  Automount: T("The folder that is mounted when somebody uses it.", "Mappen som monteras när någon använder den."),
});
const U = ["Unit"];
const S = ["Service"];
const X = ["Service", "Socket", "Mount"]; // systemd.exec(5) and systemd.resource-control(5)
const D = (sections, en, sv) => Object.freeze({ sections, text: T(en, sv) });
export const DIRECTIVES = Object.freeze({
  Description: D(U, "The name people see in the boot messages and in systemctl status.", "Namnet som syns i startmeddelandena och i systemctl status."),
  Documentation: D(U, "Where the documentation is: manual pages or web addresses.", "Var dokumentationen finns: manualsidor eller webbadresser."),
  Wants: D(U, "Weak requirement: start these units too, but carry on if they fail. Says nothing about the order.", "Svagt krav: starta de här enheterna också, men fortsätt om de misslyckas. Säger inget om ordningen."),
  Requires: D(U, "Strong requirement: start these units too. If one fails to start and After= is also set, this unit is not started. Says nothing about the order.", "Starkt krav: starta de här enheterna också. Misslyckas någon och After= också är satt startas inte den här enheten. Säger inget om ordningen."),
  Requisite: D(U, "These units must already be running, otherwise this unit fails at once. They are not started.", "De här enheterna måste redan köra, annars misslyckas enheten direkt. De startas inte."),
  BindsTo: D(U, "Like Requires=, and this unit is also stopped if the other one stops for any reason.", "Som Requires=, och enheten stoppas dessutom om den andra stannar av vilken orsak som helst."),
  PartOf: D(U, "When the listed unit is stopped or restarted, this one is too.", "När den angivna enheten stoppas eller startas om händer samma sak med den här."),
  Conflicts: D(U, "The units cannot run at the same time: starting one stops the other.", "Enheterna kan inte köra samtidigt: startas den ena stoppas den andra."),
  After: D(U, "Order only: if both are starting, wait until these are ready. It does not start them.", "Bara ordning: om båda startar, vänta tills de här är klara. Den startar dem inte."),
  Before: D(U, "Order only: if both are starting, these wait for this unit.", "Bara ordning: om båda startar väntar de här på enheten."),
  OnFailure: D(U, "Units to start if this one ends up in the state failed.", "Enheter som startas om den här hamnar i läget failed."),
  DefaultDependencies: D(U, "With no, the automatic dependencies are left out (for services: after sysinit.target and basic.target, stop before shutdown). Only for units in early boot.", "Med no utelämnas de automatiska beroendena (för tjänster: efter sysinit.target och basic.target, stopp före avstängning). Bara för enheter tidigt i starten."),
  ConditionPathExists: D(U, "If the path does not exist, the unit is skipped without an error. An exclamation mark first reverses the test.", "Finns inte sökvägen hoppas enheten över utan fel. Ett utropstecken först vänder på villkoret."),
  AssertPathExists: D(U, "Like ConditionPathExists=, but the unit fails with an error message.", "Som ConditionPathExists=, men enheten misslyckas med ett felmeddelande."),
  RequiresMountsFor: D(U, "Adds Requires= and After= on the mounts needed to reach these paths.", "Lägger till Requires= och After= på de monteringar som behövs för att nå sökvägarna."),
  StartLimitIntervalSec: D(U, "The period in which starts are counted. Too many starts and systemd gives up.", "Tidsperioden där starter räknas. Vid för många starter ger systemd upp."),
  StartLimitBurst: D(U, "How many starts are allowed in that period.", "Hur många starter som tillåts under den perioden."),
  AllowIsolate: D(U, "Lets systemctl isolate switch to this unit and stop everything else. Meant for targets.", "Låter systemctl isolate byta till den här enheten och stoppa allt annat. Avsett för targets."),

  Type: D(["Service", "Mount"], "How systemd knows that the service has started.", "Hur systemd vet att tjänsten har startat."),
  ExecStart: D(S, "The program and its arguments. It is run directly, not by a shell, so pipes and redirections do not work.", "Programmet och dess argument. Det körs direkt och inte av ett skal, så rör och omdirigeringar fungerar inte."),
  ExecStartPre: D(S, "Runs before ExecStart=. If it fails the service does not start (unless the line begins with -).", "Körs före ExecStart=. Misslyckas det startar inte tjänsten (om inte raden börjar med -)."),
  ExecStartPost: D(S, "Runs when ExecStart= has started.", "Körs när ExecStart= har startat."),
  ExecReload: D(S, "What systemctl reload runs, to read the configuration again without a stop.", "Det som systemctl reload kör, för att läsa konfigurationen igen utan avbrott."),
  ExecStop: D(S, "How the service is stopped. Without it systemd sends SIGTERM.", "Hur tjänsten stoppas. Utan den skickar systemd SIGTERM."),
  Restart: D(S, "When systemd starts the service again by itself.", "När systemd startar om tjänsten av sig självt."),
  RestartSec: D(S, "How long to wait before the restart (default 100 ms).", "Hur länge systemd väntar före omstarten (standard 100 ms)."),
  TimeoutStartSec: D(S, "How long the start may take before it counts as failed (default 90 s, no limit for Type=oneshot).", "Hur lång tid starten får ta innan den räknas som misslyckad (standard 90 s, ingen gräns för Type=oneshot)."),
  TimeoutStopSec: D(S, "How long the stop may take before the program is killed.", "Hur lång tid stoppet får ta innan programmet dödas."),
  RemainAfterExit: D(S, "With yes, the service counts as active after its program has ended.", "Med yes räknas tjänsten som aktiv även när programmet är klart."),
  PIDFile: D(S, "File with the process number, for Type=forking.", "Fil med processnumret, för Type=forking."),
  WatchdogSec: D(S, "The program must report that it is alive at least this often, or it is killed.", "Programmet måste höra av sig minst så här ofta, annars dödas det."),
  KillMode: D(S, "Which processes are stopped with the service. The default control-group takes them all.", "Vilka processer som stoppas med tjänsten. Standardvärdet control-group tar alla."),

  User: D(X, "The user that the program runs as. Without it a system service runs as root.", "Användaren som programmet kör som. Utan den kör en systemtjänst som root."),
  Group: D(X, "The group that the program runs as.", "Gruppen som programmet kör som."),
  DynamicUser: D(X, "Makes up a user for as long as the service runs. Files must then be kept in StateDirectory= and similar folders.", "Skapar en användare så länge tjänsten kör. Filer måste då sparas i StateDirectory= och liknande mappar."),
  WorkingDirectory: D(X, "The folder the program starts in.", "Mappen som programmet startar i."),
  Environment: D(X, "Environment variables. Not for passwords: other users can read them with systemctl show.", "Miljövariabler. Inte för lösenord: andra användare kan läsa dem med systemctl show."),
  EnvironmentFile: D(X, "A file with environment variables. A minus sign first means that it may be missing.", "En fil med miljövariabler. Ett minustecken först betyder att den får saknas."),
  LoadCredential: D(X, "Gives the service a secret as a file only it can read.", "Ger tjänsten en hemlighet som en fil bara den kan läsa."),
  StandardOutput: D(X, "Where the program's output goes. The default is the journal.", "Vart programmets utskrifter går. Standard är journalen."),
  StateDirectory: D(X, "Creates a folder under /var/lib that belongs to the service and stays writable.", "Skapar en mapp under /var/lib som tillhör tjänsten och går att skriva i."),
  RuntimeDirectory: D(X, "Creates a folder under /run that is removed when the service stops.", "Skapar en mapp under /run som tas bort när tjänsten stoppas."),
  UMask: D(X, "Default permissions for new files. 0077 means that only the service itself can read them.", "Standardrättigheter för nya filer. 0077 betyder att bara tjänsten själv kan läsa dem."),
  NoNewPrivileges: D(X, "The program and its children can never gain more rights, for example through sudo or setuid files.", "Programmet och dess barn kan aldrig få fler rättigheter, till exempel via sudo eller setuid-filer."),
  CapabilityBoundingSet: D(X, "The parts of root's power that the service may ever have. Empty means none.", "De delar av roots makt som tjänsten någonsin kan ha. Tomt betyder inga."),
  AmbientCapabilities: D(X, "Capabilities the program gets although it is not root, for example CAP_NET_BIND_SERVICE for ports below 1024.", "Capabilities som programmet får trots att det inte är root, till exempel CAP_NET_BIND_SERVICE för portar under 1024."),
  ProtectSystem: D(X, "yes makes /usr and the boot folders read-only, full adds /etc, strict makes the whole file system read-only except /dev, /proc and /sys.", "yes gör /usr och startmapparna skrivskyddade, full lägger till /etc och strict gör hela filsystemet skrivskyddat utom /dev, /proc och /sys."),
  ProtectHome: D(X, "Hides /home, /root and /run/user from the service.", "Döljer /home, /root och /run/user för tjänsten."),
  ReadWritePaths: D(X, "Exceptions that stay writable when the rest is read-only.", "Undantag som går att skriva i när resten är skrivskyddat."),
  PrivateTmp: D(X, "Its own /tmp and /var/tmp that other programs do not see.", "Egna /tmp och /var/tmp som andra program inte ser."),
  PrivateDevices: D(X, "No access to physical devices such as disks, only to /dev/null and the like.", "Ingen tillgång till fysiska enheter som diskar, bara till /dev/null och liknande."),
  PrivateNetwork: D(X, "No network except its own loopback.", "Inget nätverk utom en egen loopback."),
  ProtectProc: D(X, "invisible hides other users' processes in /proc.", "invisible döljer andra användares processer i /proc."),
  ProcSubset: D(X, "pid hides everything in /proc that is not about processes.", "pid döljer allt i /proc som inte handlar om processer."),
  ProtectKernelTunables: D(X, "Kernel settings in /proc/sys and /sys are read-only.", "Kärnans inställningar i /proc/sys och /sys är skrivskyddade."),
  ProtectKernelModules: D(X, "The service cannot load or unload kernel modules.", "Tjänsten kan inte läsa in eller ta bort kärnmoduler."),
  ProtectKernelLogs: D(X, "The service cannot read the kernel's log.", "Tjänsten kan inte läsa kärnans logg."),
  ProtectControlGroups: D(X, "The control groups that systemd uses to limit services are read-only.", "Kontrollgrupperna som systemd använder för att begränsa tjänster är skrivskyddade."),
  ProtectClock: D(X, "The service cannot set the clock.", "Tjänsten kan inte ställa klockan."),
  ProtectHostname: D(X, "The service cannot change the computer's name.", "Tjänsten kan inte byta datorns namn."),
  RestrictAddressFamilies: D(X, "The kinds of sockets that are allowed. Add AF_UNIX if the program talks to local services, for example for name lookups.", "De sorters socketar som tillåts. Lägg till AF_UNIX om programmet talar med lokala tjänster, till exempel för namnuppslag."),
  RestrictNamespaces: D(X, "The program cannot create namespaces, which many attacks on the kernel begin with.", "Programmet kan inte skapa namnrymder, som många angrepp mot kärnan börjar med."),
  RestrictRealtime: D(X, "The program cannot take realtime priority and freeze the machine.", "Programmet kan inte ta realtidsprioritet och låsa datorn."),
  RestrictSUIDSGID: D(X, "The program cannot create setuid or setgid files.", "Programmet kan inte skapa setuid- eller setgid-filer."),
  LockPersonality: D(X, "The program cannot switch to an old, less tested kernel behaviour.", "Programmet kan inte byta till ett gammalt och mindre prövat beteende i kärnan."),
  MemoryDenyWriteExecute: D(X, "No memory that is both writable and executable. Breaks programs that compile while they run (Java, Node.js).", "Inget minne som är både skrivbart och körbart. Stoppar program som kompilerar medan de kör (Java, Node.js)."),
  SystemCallArchitectures: D(X, "native: only system calls of the machine's own architecture, not 32-bit ones.", "native: bara systemanrop för datorns egen arkitektur, inte 32-bitars."),
  SystemCallFilter: D(X, "The system calls that are allowed. @ is a ready-made group, ~ means all but these.", "Systemanropen som tillåts. @ är en färdig grupp, ~ betyder alla utom de här."),
  MemoryMax: D(X, "Hard limit for memory. A service that cannot stay below it is killed.", "Hård gräns för minnet. En tjänst som inte kan hålla sig under den dödas."),
  TasksMax: D(X, "The largest number of processes and threads.", "Största antalet processer och trådar."),
  CPUQuota: D(X, "The largest share of processor time; 200% is two whole cores.", "Största andelen processortid; 200% är två hela kärnor."),
  IPAddressDeny: D(X, "IP addresses the service cannot talk to; any means all of them.", "IP-adresser som tjänsten inte kan tala med; any betyder alla."),
  IPAddressAllow: D(X, "Exceptions from IPAddressDeny=.", "Undantag från IPAddressDeny=."),

  WantedBy: D(["Install"], "systemctl enable makes these units want this one: a link in their .wants folder.", "systemctl enable gör att de här enheterna vill ha den här: en länk i deras .wants-mapp."),
  RequiredBy: D(["Install"], "Like WantedBy=, but as a strong requirement.", "Som WantedBy=, men som ett starkt krav."),
  Alias: D(["Install"], "Extra names that enable creates.", "Extra namn som enable skapar."),
  Also: D(["Install"], "Units that are enabled together with this one.", "Enheter som aktiveras tillsammans med den här."),

  What: D(["Mount"], "What to mount: a device, a UUID or a network share.", "Vad som ska monteras: en enhet, ett UUID eller en nätverksdelning."),
  Where: D(["Mount", "Automount"], "The folder it is mounted on. The unit's file name must match it: /srv/data is srv-data.mount.", "Mappen där det monteras. Enhetens filnamn måste stämma med den: /srv/data är srv-data.mount."),
  Options: D(["Mount"], "Mount options, separated by commas.", "Monteringsflaggor med kommatecken emellan."),
  Unit: D(["Timer", "Path"], "The unit to start. The default is the service with the same name.", "Enheten som startas. Standard är tjänsten med samma namn."),
  OnCalendar: D(["Timer"], "Start at these times, for example daily or Mon 03:00. Try one with systemd-analyze calendar.", "Starta vid de här tiderna, till exempel daily eller Mon 03:00. Prova med systemd-analyze calendar."),
  OnBootSec: D(["Timer"], "Start this long after the machine was started.", "Starta så här långt efter att datorn startades."),
  OnUnitActiveSec: D(["Timer"], "Start again this long after the last start.", "Starta igen så här långt efter förra starten."),
  Persistent: D(["Timer"], "With yes, a run that was missed while the machine was off is made up for.", "Med yes tas en körning igen som missades medan datorn var avstängd."),
  RandomizedDelaySec: D(["Timer"], "A random delay, so that many machines do not start at the same second.", "En slumpmässig fördröjning, så att många datorer inte startar samma sekund."),
  ListenStream: D(["Socket"], "TCP port or path to a Unix socket.", "TCP-port eller sökväg till en Unix-socket."),
});
/** Extra words for values that change the meaning. */
const VALUES = Object.freeze({
  Type: {
    simple: T("simple: counts as started as soon as the program is launched, ready or not.", "simple: räknas som startad så snart programmet har satts i gång, klart eller inte."),
    exec: T("exec: like simple, but an error if the program cannot be run at all is noticed.", "exec: som simple, men det märks om programmet inte går att köra alls."),
    notify: T("notify: the program itself says when it is ready. The best choice if the program supports it.", "notify: programmet säger själv till när det är klart. Bästa valet om programmet stöder det."),
    oneshot: T("oneshot: does one job; the service counts as started when the program has ended.", "oneshot: gör ett enda arbete; tjänsten räknas som startad när programmet är klart."),
    forking: T("forking: old style, ready when the first process has ended and left a child behind.", "forking: gammal stil, klar när den första processen har avslutats och lämnat ett barn efter sig."),
    dbus: T("dbus: ready when the program has taken its name on D-Bus.", "dbus: klar när programmet har tagit sitt namn på D-Bus."),
    idle: T("idle: waits a little so that its output does not mix with the boot messages.", "idle: väntar lite så att utskrifterna inte blandas med startmeddelandena."),
  },
  Restart: {
    no: T("no: never.", "no: aldrig."),
    always: T("always: whenever it ends, also without an error.", "always: varje gång den avslutas, även utan fel."),
    "on-failure": T("on-failure: only after an error, a crash or a timeout.", "on-failure: bara efter ett fel, en krasch eller en tidsgräns."),
  },
});

/**
 * Explains a unit file: [{ n, text, kind, note, warn }]. kind is "section", "key", "comment",
 * "blank", "more" (continued line), "unknown" or "error"; note is { en, sv } or null.
 */
export function explainUnit(source) {
  const text = typeof source === "string" ? source.slice(0, LIMITS.chars) : "";
  let section = null;
  let more = false;
  return text.split(/\r?\n/).slice(0, LIMITS.lines).map((line, i) => {
    const s = line.trim();
    const row = (kind, note = null, warn = null) => ({ n: i + 1, text: line, kind, note, warn });
    if (more) {
      more = s.endsWith("\\");
      return row("more");
    }
    if (!s) return row("blank");
    if (/^[#;]/.test(s)) return row("comment");
    const head = /^\[([^\]]*)\]$/.exec(s);
    if (head) {
      [, section] = head;
      if (Object.hasOwn(SECTIONS, section)) return row("section", SECTIONS[section]);
      return section.startsWith("X-") ? row("section", T("Sections that begin with X- are ignored by systemd.", "Avsnitt som börjar med X- ignoreras av systemd.")) : row("unknown", T("This reader does not know the section.", "Den här läsaren känner inte till avsnittet."));
    }
    const at = s.indexOf("=");
    if (at < 1) return row("error", T("Not a section, a comment or a line of the form Name=value. systemd ignores it and logs a warning.", "Varken ett avsnitt, en kommentar eller en rad av formen Namn=värde. systemd ignorerar den och loggar en varning."));
    more = s.endsWith("\\");
    const key = s.slice(0, at).trim();
    const value = s.slice(at + 1).trim();
    if (section === null) return row("error", T("This line comes before any section, so systemd ignores it.", "Raden kommer före alla avsnitt, så systemd ignorerar den."));
    if (key.startsWith("X-")) return row("key", T("Names that begin with X- are ignored by systemd.", "Namn som börjar med X- ignoreras av systemd."));
    if (!Object.hasOwn(DIRECTIVES, key)) return row("unknown", T("This reader does not know the directive. Look it up in man systemd.directives, and check the spelling: names are case-sensitive.", "Den här läsaren känner inte till direktivet. Slå upp det i man systemd.directives och kontrollera stavningen: det är skillnad på stora och små bokstäver."));
    const d = DIRECTIVES[key];
    if (Object.hasOwn(SECTIONS, section) && !d.sections.includes(section)) return row("error", T(`${key}= belongs in [${d.sections[0]}]. Here systemd ignores it.`, `${key}= hör hemma i [${d.sections[0]}]. Här ignorerar systemd raden.`));
    if (key === "Type" && section === "Mount") return row("key", T("The file system type, for example ext4 or nfs4.", "Filsystemets typ, till exempel ext4 eller nfs4."));
    const extra = Object.hasOwn(VALUES, key) && Object.hasOwn(VALUES[key], value) ? VALUES[key][value] : null;
    const note = extra ? T(`${d.text.en} ${extra.en}`, `${d.text.sv} ${extra.sv}`) : d.text;
    return row("key", note, warning(key, value));
  });
}
function warning(key, value) {
  if (key === "After" && value.split(/\s+/).includes("network.target")) return T("network.target only means that network management has started, not that there is a connection. It is right for a server that listens.", "network.target betyder bara att nätverkshanteringen har startat, inte att det finns en anslutning. Det räcker för en server som lyssnar.");
  if (key.startsWith("ExecStart") && /(^|\s)([|><]|&&|\|\|)(\s|$)/.test(value) && !/\b(ba|da)?sh\b.*-c/.test(value)) return T("This looks like shell syntax, but no shell runs it. Use /bin/sh -c '…' or a script.", "Det här ser ut som skalsyntax, men inget skal kör raden. Använd /bin/sh -c '…' eller ett skript.");
  if (key === "User" && value === "root") return T("root can do everything. Does the service really need that?", "root får göra allt. Behöver tjänsten verkligen det?");
  if (key === "Environment" && /(passw|secret|token|key)\w*=/i.test(value)) return T("This looks like a secret. Use LoadCredential= instead.", "Det här ser ut som en hemlighet. Använd LoadCredential= i stället.");
  return null;
}

export const SAMPLES = Object.freeze({
  hardened: `[Unit]
Description=Example web application
Wants=network-online.target
After=network-online.target
StartLimitIntervalSec=5min
StartLimitBurst=5

[Service]
Type=exec
ExecStart=/usr/local/bin/example-app --port 8080
Restart=on-failure
RestartSec=5s

# Who it runs as and where it may write
DynamicUser=yes
StateDirectory=example-app
UMask=0077
NoNewPrivileges=yes
CapabilityBoundingSet=

# What it can see
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectProc=invisible
ProcSubset=pid

# What it can do to the kernel
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectKernelLogs=yes
ProtectControlGroups=yes
ProtectClock=yes
ProtectHostname=yes
RestrictAddressFamilies=AF_INET AF_INET6
RestrictNamespaces=yes
RestrictRealtime=yes
RestrictSUIDSGID=yes
LockPersonality=yes
MemoryDenyWriteExecute=yes
SystemCallArchitectures=native
SystemCallFilter=@system-service
SystemCallFilter=~@privileged @resources

# How much it can use
MemoryMax=512M
TasksMax=64

[Install]
WantedBy=multi-user.target
`,
  simple: `[Unit]
Description=Example web application
After=network.target

[Service]
ExecStart=/usr/local/bin/example-app --port 8080

[Install]
WantedBy=multi-user.target
`,
  mount: `[Unit]
Description=Data disk

[Mount]
What=/dev/disk/by-uuid/c0ffee00-2222-4333-8444-555566667777
Where=/srv/data
Type=ext4
Options=noatime,nofail

[Install]
WantedBy=local-fs.target
`,
  timer: `[Unit]
Description=Run the backup every night

[Timer]
OnCalendar=*-*-* 02:30
RandomizedDelaySec=15min
Persistent=yes

[Install]
WantedBy=timers.target
`,
});
export const SAMPLE_IDS = Object.freeze(Object.keys(SAMPLES));
