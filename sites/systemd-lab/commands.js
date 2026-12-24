// "What do I type?": what you want to do, the commands for it and what they change. `risk`: "reads" changes nothing,
// "changes" changes something that is easy to undo, "careful" can stop things or throw data away.
// Every option and verb here is looked up in the manual pages of 255, 257.13 and 263 (tests/help.json).
import { unitName } from './words.js?v=e5c169374e';

export const COMMAND_GROUPS = ['look', 'logs', 'edit', 'run', 'timers', 'trouble'];
const timer = (unit) => unit.replace(/\.[a-z]+$/, '.timer');
export const COMMANDS = [
  { id: 'status', group: 'look', risk: 'reads', run: (u) => [`systemctl status ${u}`],
    en: ['See how a unit is doing', 'Shows the state, the main process, memory and the last lines of the journal. If the text says “(code=exited, status=1)”, look in the journal next.'],
    sv: ['Se hur en enhet mår', 'Visar läge, huvudprocess, minne och de sista raderna i journalen. Står det ”(code=exited, status=1)” är nästa steg att läsa journalen.'] },
  { id: 'failed', group: 'look', risk: 'reads', run: () => ['systemctl --failed'],
    en: ['Find everything that has failed', 'Lists units in the failed state. An empty list is good news.'], sv: ['Hitta allt som har misslyckats', 'Listar enheter i läget failed. En tom lista är goda nyheter.'] },
  { id: 'cat', group: 'look', risk: 'reads', run: (u) => [`systemctl cat ${u}`],
    en: ['See the unit file with all drop-ins', 'Prints every file with its path above it. You can paste the output straight into the Unit part of this page.'],
    sv: ['Se enhetsfilen med alla tilläggsfiler', 'Skriver ut varje fil med sökvägen ovanför. Du kan klistra in utskriften direkt i delen Enhet på den här sidan.'] },
  { id: 'show', group: 'look', risk: 'reads', run: (u) => [`systemctl show ${u} -p Restart,RestartUSec,User,MemoryMax`, `systemctl show ${u}`],
    en: ['See which value counts', 'Shows the values systemd really uses, defaults included. Names can differ a little from the file: RestartSec= is called RestartUSec here.'],
    sv: ['Se vilket värde som gäller', 'Visar värdena som systemd verkligen använder, även standardvärdena. Namnen kan skilja sig lite från filen: RestartSec= heter RestartUSec här.'] },
  { id: 'deps', group: 'look', risk: 'reads', run: (u) => [`systemctl list-dependencies ${u}`, `systemctl list-dependencies --reverse ${u}`],
    en: ['See what a unit needs, and who needs it', 'The second command turns the question round: what pulls this unit in?'], sv: ['Se vad en enhet behöver, och vem som behöver den', 'Det andra kommandot vänder på frågan: vad drar in den här enheten?'] },
  { id: 'security', group: 'look', risk: 'reads', run: (u) => [`systemd-analyze security ${u}`],
    en: ['See how open a service is', 'The same table as in the hardening part of this page, for the service as it is on your computer.'], sv: ['Se hur öppen en tjänst är', 'Samma tabell som i härdningsdelen på den här sidan, men för tjänsten som den ser ut på din dator.'] },

  { id: 'journal', group: 'logs', risk: 'reads', run: (u) => [`journalctl -u ${u} -b -n 100`],
    en: ['Read the latest messages of a unit', '-b is this boot only, -n 100 is the last hundred lines. Without sudo you may only see your own messages, unless you are in the group adm or systemd-journal.'],
    sv: ['Läs en enhets senaste meddelanden', '-b är bara den här uppstarten, -n 100 är de sista hundra raderna. Utan sudo kan det hända att du bara ser dina egna meddelanden, om du inte är med i gruppen adm eller systemd-journal.'] },
  { id: 'follow', group: 'logs', risk: 'reads', run: (u) => [`journalctl -u ${u} -f`],
    en: ['Follow the messages live', 'Press Ctrl+C to stop following. That does not stop the service.'], sv: ['Följ meddelandena direkt', 'Tryck Ctrl+C för att sluta följa. Det stoppar inte tjänsten.'] },
  { id: 'errors', group: 'logs', risk: 'reads', run: (u) => [`journalctl -u ${u} -p err --since "1 hour ago"`, `journalctl -u ${u} --since "2026-03-01 08:00" --until "2026-03-01 09:00"`],
    en: ['Only errors, or only a certain time', '-p err is errors and worse. Many programs do not mark their errors, so an empty answer proves nothing.'],
    sv: ['Bara fel, eller bara en viss tid', '-p err är fel och värre. Många program märker inte sina fel, så ett tomt svar bevisar ingenting.'] },
  { id: 'lastboot', group: 'logs', risk: 'reads', run: () => ['journalctl --list-boots', 'journalctl -b -1 -p warning'],
    en: ['See what happened before the last restart', '-b -1 is the boot before this one. It only works if the journal is kept on disk (the folder /var/log/journal exists).'],
    sv: ['Se vad som hände före den senaste omstarten', '-b -1 är uppstarten före den här. Det fungerar bara om journalen sparas på disk (mappen /var/log/journal finns).'] },
  { id: 'vacuum', group: 'logs', risk: 'careful', run: () => ['journalctl --disk-usage', 'sudo journalctl --vacuum-time=30d'],
    en: ['Free space taken by the journal', 'The first command only shows the size. The second deletes stored journal files older than 30 days. They cannot be brought back, so save what you need first.'],
    sv: ['Frigör plats som journalen tar', 'Det första kommandot visar bara storleken. Det andra raderar sparade journalfiler som är äldre än 30 dagar. De går inte att få tillbaka, så spara det du behöver först.'] },

  { id: 'edit', group: 'edit', risk: 'changes', run: (u) => [`systemctl cat ${u}`, `sudo systemctl edit ${u}`, `sudo systemctl restart ${u}`], undo: (u) => [`sudo systemctl edit ${u}`, `sudo systemctl restart ${u}`],
    en: ['Change a setting without touching the original', 'Opens an editor for a drop-in. systemd reads the files again when you save, so daemon-reload is not needed, but a running service keeps the old settings until it is restarted. If somebody has made a drop-in before, the editor shows it: add your lines to it. To undo, open it again and take your lines out. “sudo systemctl revert” is faster but removes every drop-in of the unit in /etc, also those of others.'],
    sv: ['Ändra en inställning utan att röra originalet', 'Öppnar en redigerare för en tilläggsfil. systemd läser om filerna när du sparar, så daemon-reload behövs inte, men en tjänst som kör behåller de gamla inställningarna tills den startas om. Har någon redan gjort en tilläggsfil visar redigeraren den: lägg till dina rader i den. Vill du ångra öppnar du den igen och tar bort dina rader. ”sudo systemctl revert” går fortare men tar bort alla enhetens tilläggsfiler i /etc, även andras.'] },
  { id: 'reload', group: 'edit', risk: 'changes', run: (u) => [`sudo systemd-analyze verify --man=no /etc/systemd/system/${u}`, 'sudo systemctl daemon-reload', `sudo systemctl restart ${u}`],
    en: ['Use a file you changed by hand', 'After changing a file with your own editor, systemd has to read it again: that is what daemon-reload does. It does not restart any service. verify first finds spelling mistakes.'],
    sv: ['Börja använda en fil du ändrat för hand', 'När du har ändrat en fil med din egen redigerare måste systemd läsa om den: det gör daemon-reload. Det startar inte om någon tjänst. verify hittar stavfel först.'] },
  { id: 'enable', group: 'edit', risk: 'changes', run: (u) => [`systemctl is-enabled ${u}`, `sudo systemctl enable --now ${u}`], undo: (u) => [`sudo systemctl disable --now ${u}`],
    en: ['Start at every boot, and right now', 'enable makes the link that [Install] describes. --now also starts the unit at once. If the first line already says enabled, it was on before you came: then do not undo it.'], sv: ['Starta vid varje uppstart, och direkt', 'enable skapar länken som [Install] beskriver. --now startar dessutom enheten direkt. Svarar den första raden redan enabled var den på innan du kom: ångra det då inte.'] },
  { id: 'mask', group: 'edit', risk: 'careful', run: (u) => [`sudo systemctl mask --now ${u}`], undo: (u) => [`sudo systemctl unmask ${u}`, `sudo systemctl start ${u}`],
    en: ['Make sure a unit can never start', 'Stops the unit and links it to /dev/null, so that nothing can start it, not even another unit that needs it. It does not work for a unit file that lies in /etc/systemd/system itself. Leave out the last line of the undo if the unit was not running before.'],
    sv: ['Se till att en enhet aldrig kan starta', 'Stoppar enheten och länkar den till /dev/null, så att inget kan starta den, inte ens en annan enhet som behöver den. Det fungerar inte för en enhetsfil som själv ligger i /etc/systemd/system. Hoppa över sista raden när du ångrar om enheten inte körde innan.'] },
  { id: 'limit', group: 'edit', risk: 'changes', run: (u) => [`systemctl show ${u} -p MemoryCurrent,MemoryMax`, `sudo systemctl set-property --runtime ${u} MemoryMax=500M`], undo: (u) => [`sudo systemctl set-property --runtime ${u} MemoryMax=infinity`],
    en: ['Set a limit on a running service', 'Works at once, without a restart. If the service already uses more than this, the kernel may kill it. --runtime means that the limit is gone after a reboot. The first line shows what it uses and the limit it has now, both in bytes. Choose a limit well above what it uses. If the limit is a number, write it instead of infinity when you undo: infinity takes every limit away.'],
    sv: ['Sätt en gräns på en tjänst som kör', 'Gäller direkt, utan omstart. Använder tjänsten redan mer än så kan kärnan döda den. --runtime betyder att gränsen är borta efter en omstart av datorn. Den första raden visar vad den använder och gränsen som gäller nu, båda i byte. Välj en gräns som ligger en bit över det den använder. Är gränsen ett tal skriver du det i stället för infinity när du ångrar: infinity tar bort alla gränser.'] },

  { id: 'restart', group: 'run', risk: 'careful', run: (u) => [`sudo systemctl restart ${u}`],
    en: ['Restart a service', 'Connections are cut. Units that require this one are restarted too.'], sv: ['Starta om en tjänst', 'Anslutningar bryts. Enheter som kräver den här startas också om.'] },
  { id: 'reloadservice', group: 'run', risk: 'changes', run: (u) => [`sudo systemctl reload-or-restart ${u}`],
    en: ['Make a service read its own settings again', 'Uses ExecReload= if there is one, otherwise a restart. This is about the settings of the program, not the unit file.'],
    sv: ['Få en tjänst att läsa om sina egna inställningar', 'Använder ExecReload= om det finns, annars en omstart. Det gäller programmets inställningar, inte enhetsfilen.'] },
  { id: 'try', group: 'run', risk: 'changes', run: () => ['sudo systemd-run --pty --wait --collect -p DynamicUser=yes -p ProtectSystem=strict /bin/sh'],
    en: ['Try a sandbox before you use it', 'Opens a shell inside a temporary service with these settings. Leave it with exit. Nothing is saved.'], sv: ['Prova en sandlåda innan du använder den', 'Öppnar ett skal i en tillfällig tjänst med de här inställningarna. Lämna den med exit. Inget sparas.'] },

  { id: 'timers', group: 'timers', risk: 'reads', run: () => ['systemctl list-timers --all'],
    en: ['See all timers and their next run', 'NEXT is the next run, LAST the previous one. --all also shows timers that are switched off.'], sv: ['Se alla timers och nästa körning', 'NEXT är nästa körning och LAST den förra. --all visar även timers som är avstängda.'] },
  { id: 'calendar', group: 'timers', risk: 'reads', run: () => ['systemd-analyze calendar --iterations=10 "Mon..Fri 08:00"'],
    en: ['Check when an OnCalendar= line runs', 'The real answer for your computer and its time zone. Compare it with the Timers part here.'], sv: ['Kontrollera när en OnCalendar=-rad körs', 'Det verkliga svaret för din dator och dess tidszon. Jämför med delen Timers här.'] },
  { id: 'runjob', group: 'timers', risk: 'changes', run: (u) => [`sudo systemctl start ${u}`, `systemctl list-timers ${timer(u)}`],
    en: ['Run the job of a timer now', 'Start the service, not the timer: starting the timer only makes it wait for the next time.'], sv: ['Kör en timers jobb nu', 'Starta tjänsten, inte timern: startar du timern börjar den bara vänta på nästa tid.'] },

  { id: 'limithit', group: 'trouble', risk: 'changes', run: (u) => [`journalctl -u ${u} -b -n 50`, `sudo systemctl reset-failed ${u}`, `sudo systemctl start ${u}`],
    en: ['Get past “Start request repeated too quickly”', 'The start limit has been reached. Find the real error in the journal first. reset-failed clears the counter, not the fault.'],
    sv: ['Komma förbi ”Start request repeated too quickly”', 'Startgränsen är nådd. Leta först upp det verkliga felet i journalen. reset-failed nollar räknaren, inte felet.'] },
  { id: 'slowboot', group: 'trouble', risk: 'reads', run: () => ['systemd-analyze critical-chain', 'systemd-analyze blame'],
    en: ['See why the boot is slow', 'critical-chain shows what the boot waited for. blame lists how long each unit took, but a slow unit does not always hold anybody up.'],
    sv: ['Se varför uppstarten är långsam', 'critical-chain visar vad uppstarten väntade på. blame listar hur lång tid varje enhet tog, men en långsam enhet håller inte alltid upp någon annan.'] },
  { id: 'usage', group: 'trouble', risk: 'reads', run: (u) => ['systemd-cgtop', `systemctl show ${u} -p MemoryCurrent,MemoryPeak,CPUUsageNSec,TasksCurrent`],
    en: ['See what uses memory and CPU', 'cgtop shows the use per service. Leave it with q.'], sv: ['Se vad som använder minne och CPU', 'cgtop visar användningen per tjänst. Lämna det med q.'] },
  { id: 'differences', group: 'trouble', risk: 'reads', run: () => ['systemd-delta --type=extended,overridden,masked'],
    en: ['See everything that has been changed on this computer', 'Lists drop-ins, replaced unit files and masked units. Good to run on a server somebody else has set up.'],
    sv: ['Se allt som har ändrats på datorn', 'Listar tilläggsfiler, ersatta enhetsfiler och maskerade enheter. Bra att köra på en server som någon annan har satt upp.'] },
];
export const COMMAND_IDS = COMMANDS.map(({ id }) => id);

/** A unit name that is safe to put in a command line: letters, digits and : - _ . @ only. */
export function safeUnit(text) {
  const name = text.trim();
  const full = /\.[a-z]+$/.test(name) && unitName(name) ? name : `${name}.service`;
  return /^[A-Za-z0-9:_.@-]+$/.test(full) && !full.startsWith('-') && unitName(full) ? full : null;
}

/**
 * One command per line. A line that fails stops the ones after it, also when all of them are pasted at once, and then the
 * state of the service is shown: it may be stopped.
 */
const chain = (lines, unit) => [`${lines.map((line) => `sudo ${line}`).join(' &&\n')} ||\nsystemctl --no-pager status ${unit}`];
/** Runs as root, writes a new file that only root can read, and refuses when the file is already there. */
const fresh = (command, file) => `sudo sh -c 'set -C; umask 077; ${command} > ${file}'`;

/** No account can get a systemd of its own by asking for it. polkit reads the file at once. Tried in tests/sandbox.json. */
export const LINGER_RULE = '/etc/polkit-1/rules.d/10-no-self-linger.rules';
export const lingerRule = () => `sudo sh -c 'set -C; umask 022; echo "polkit.addRule(function (action) { if (action.id == \\"org.freedesktop.login1.set-self-linger\\") return polkit.Result.NO; });" > ${LINGER_RULE}'`;
/** Everything a file has besides its contents: access lists, and capabilities and other attributes. */
const FULL = '--acls --xattrs --xattrs-include="*"';

/**
 * The way from a drop-in to a running service, and back: [{ id, commands }]. The words are in text-en.js and text-sv.js.
 * `account`: the user that has to exist for User=.
 * `dynamic`: the name DynamicUser= uses. An account that is already there with that name would be used instead.
 * `works`: the account that does the work, when it is there all the time. Other programs act for it too. `linger`: it can get a systemd of its own.
 * `reads`: what the service reads as another account than before.
 * `rootHome`: what the service has kept in /root is out of reach afterwards.
 * `data`: StateDirectory= is on. It gives a folder that is already there a new owner and mode, and undoing the drop-in does
 * not give them back. "private": DynamicUser= moves the folder as well. "owner": it stays where it is.
 * `folder`: { owner, mode } for a folder that only ReadWritePaths= names. It has to exist and is left as it is.
 * `job`: Type=oneshot, so starting it runs the job. Undoing does not start it.
 * All of this is tried on real systemd with folders that were there before: tests/steps-corpus.py.
 */
export function dropinSteps(name, file, { account = null, dynamic = null, works = null, linger = false, reads = null, rootHome = false, data = null, folder = null, job = false } = {}) {
  const unit = `${name}.service`, place = `/var/lib/${name}`, now = data === 'private' ? `/var/lib/private/${name}` : place;
  const before = `/root/${name}-before.txt`, copy = `/root/${name}-data.tar.gz`;
  const stop = `systemctl stop ${unit}`, start = job ? [] : [`systemctl start ${unit}`], again = job ? [] : [`sudo systemctl restart ${unit}`];
  return [
    { id: 'base', commands: [`systemctl cat ${unit}`] },
    { id: 'look', commands: [fresh(data ? `{ stat -L -c "%u:%g %a %U:%G %N" ${place}; systemctl cat ${unit}; }` : `systemctl cat ${unit}`, before), `sudo cat ${before}`, `systemd-analyze security ${unit}`] },
    ...(account ? [{ id: 'account', commands: [`getent passwd ${account} || ${makeAccount(account)}`] }] : []),
    ...(dynamic ? [{ id: 'dynamic', commands: [`getent passwd ${dynamic}`, `getent group ${dynamic}`, "grep '^passwd:' /etc/nsswitch.conf"] }] : []),
    ...(works ? [{ id: 'works', commands: [`id ${works}`, `getent passwd ${works}`, `sudo -l -U ${works}`, `sudo crontab -l -u ${works}`] }] : []),
    ...(linger ? [{ id: 'linger', commands: ['ls -A /var/lib/systemd/linger', lingerRule()] }] : []),
    ...(reads ? [{ id: 'reads', commands: [`sudo find ${reads.join(' ')} ! -type l ! -perm -o=r -ls`] }] : []),
    ...(rootHome ? [{ id: 'rootHome', commands: ['sudo ls -A /root'] }] : []),
    ...(folder ? [{ id: 'folder', commands: [`ls -ld ${place} || { sudo mkdir -m ${folder.mode} ${place} && sudo chown ${folder.owner}:${folder.owner} ${place}; }`] }] : []),
    ...(data ? [{ id: data === 'private' ? 'dataMove' : 'dataOwner', commands: [
      // from inside the folder, so that a link is followed and no file is made when there is no folder
      fresh(`cd ${place} && tar ${FULL} -cz .`, copy),
      `sudo tar -C ${place} ${FULL} -dzf ${copy}`,
      `sudo tar -tvzf ${copy} | awk '{print $2}' | sort | uniq -c`,
    ] }] : []),
    { id: 'edit', commands: [`sudo systemctl edit --drop-in=${file} ${unit}`] },
    { id: 'editOld', commands: [`sudo mkdir -p /etc/systemd/system/${unit}.d`, `sudoedit /etc/systemd/system/${unit}.d/${file}`, 'sudo systemctl daemon-reload'] },
    // without --recursive-errors= the check succeeds also when a setting is misspelled
    { id: job ? 'useJob' : 'use', commands: [`sudo systemd-analyze verify --man=no --recursive-errors=no ${unit} &&\nsudo systemctl ${job ? 'start' : 'restart'} ${unit}`, `systemctl status ${unit}`, `journalctl -u ${unit} -b -n 50`, `systemd-analyze security ${unit}`] },
    { id: 'undoOne', commands: [`sudo rm /etc/systemd/system/${unit}.d/${file}`, 'sudo systemctl daemon-reload', ...again] },
    { id: 'undo', commands: [`sudo systemctl revert ${unit}`, ...again] },
    ...(data ? [
      // what comes before the stop only looks: a record without an owner (there was no folder), a folder that is not there, an
      // earlier copy that would be in the way. Then nothing has been stopped
      { id: 'undoOwner', commands: chain([
        `sh -c 'head -n 1 ${before} | grep -E "^[0-9]+:[0-9]+ [0-7]+ "'`,
        `ls -ld ${now}`,
        stop,
        `sh -c 'read -r owner mode rest < ${before} && chown -R "$owner" ${now} && chmod "$mode" ${now}'`,
        ...(data === 'private' ? [`rm ${place}`, `mv -T ${now} ${place}`] : []),
        ...start,
      ], unit) },
      { id: 'undoCopy', commands: chain([
        `tar -tzf ${copy} > /dev/null`,
        `ls -ld ${now}`,
        `test ! -e ${now}-after`,
        stop,
        `mv -T ${now} ${now}-after`,
        ...(data === 'private' ? [`rm ${place}`] : []),
        `mkdir -m 700 ${place}`,
        `tar -C ${place} ${FULL} -xpzf ${copy}`,
        ...start,
      ], unit) },
    ] : []),
  ];
}
/** What a new unit from the form would take over if it is there already: its files, the data folder and the account. */
export const freeCommands = (name, types, account) => [`systemctl cat ${types.map((type) => `${name}.${type}`).join(' ')}`, ...(account === 'root' ? [] : [`sudo ls -ld /var/lib/${name} /var/lib/private/${name}`, `getent passwd ${name}`, `getent group ${name}`])];
export const makeAccount = (name) => `sudo useradd --system --no-create-home --shell /usr/sbin/nologin ${name}`;
/** A file for EnvironmentFile= that only root can read. It is not written over when it is there already. */
export const secretFile = (name) => [`sudo sh -c 'set -C; umask 077; > /etc/${name}.env'`, `sudoedit /etc/${name}.env`];
/** Switching a new timer on, and off again. `boot`: a service that starts at boot instead. */
export const timerCommands = (name, boot = false) => ({
  free: [`systemctl cat ${boot ? '' : `${name}.timer `}${name}.service`],
  on: [`sudo systemd-analyze verify --man=no ${name}.${boot ? 'service' : 'timer'}`, 'sudo systemctl daemon-reload', boot ? `sudo systemctl enable ${name}.service` : `sudo systemctl enable --now ${name}.timer`],
  off: [boot ? `sudo systemctl disable ${name}.service` : `sudo systemctl disable --now ${name}.timer`],
});
/** Shows the limits a unit has before they are changed, and for memory what it uses. systemctl show calls CPUQuota= CPUQuotaPerSecUSec. */
export const limitLook = (unit, lines) => `systemctl show ${unit} -p ${lines.some((line) => line.startsWith('Memory')) ? 'MemoryCurrent,' : ''}${lines.map((line) => line.split('=')[0].replace(/^CPUQuota$/, 'CPUQuotaPerSecUSec')).join(',')}`;
/** A limit on a running service until the next boot, and without it again. */
export const limitCommands = (unit, line) => ({ on: `sudo systemctl set-property --runtime ${unit} ${line}`, off: `sudo systemctl set-property --runtime ${unit} ${line.split('=')[0]}=${/CPUQuota|IOWeight/.test(line) ? '' : 'infinity'}` });
