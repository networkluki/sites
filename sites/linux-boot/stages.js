// What happens in each stage of the boot on a given machine: what runs, where it lies on the disk,
// what it is allowed to do and how to look at it on a running system.
import { STAGES } from "./boot.js?v=e264f95735";
import { facts } from "./machine.js?v=e264f95735";

const T = (en, sv) => Object.freeze({ en, sv });
export const STAGE_NAMES = Object.freeze({
  firmware: T("Firmware", "Firmware"),
  loader: T("Boot loader", "Starthanterare"),
  kernel: T("Kernel", "Kärna"),
  initramfs: T("Initramfs", "Initramfs"),
  root: T("Real root", "Riktig rot"),
  pid1: T("PID 1", "PID 1"),
  targets: T("Targets", "Targets"),
  login: T("Login", "Inloggning"),
});
const look = (cmd, en, sv) => Object.freeze({ cmd, text: T(en, sv) });

const BUILD = {
  firmware: (cfg, f) => ({
    runs: f.uefi
      ? T(`The UEFI firmware on the motherboard tests and starts the hardware, reads its list of boot entries (BootOrder in NVRAM) and starts a program from the EFI system partition${cfg.sb ? ", after checking its signature" : ""}.`, `UEFI-firmware på moderkortet testar och startar hårdvaran, läser sin lista över startposter (BootOrder i NVRAM) och startar ett program från EFI-systempartitionen${cfg.sb ? ", efter att ha kontrollerat signaturen" : ""}.`)
      : T("The BIOS tests the hardware, reads the first sector (512 bytes) of the first disk in its boot order and runs the code there. It knows nothing about files or signatures.", "BIOS testar hårdvaran, läser den första sektorn (512 byte) på den första disken i startordningen och kör koden där. Det känner inte till filer eller signaturer."),
    disk: f.uefi
      ? T(`On a chip on the motherboard, not on the disk. It can read the EFI system partition (FAT), which Linux mounts at ${f.espMount}.`, `På ett chip på moderkortet, inte på disken. Den kan läsa EFI-systempartitionen (FAT), som Linux monterar på ${f.espMount}.`)
      : T("On a chip on the motherboard. The boot code is in the disk's first sector and, on a GPT disk, in a small BIOS boot partition.", "På ett chip på moderkortet. Startkoden ligger i diskens första sektor och, på en GPT-disk, i en liten BIOS boot-partition."),
    rights: T("Everything. No operating system is running yet, and parts of the firmware stay active below the kernel afterwards.", "Allt. Inget operativsystem kör ännu, och delar av firmware är kvar under kärnan även efteråt."),
    look: f.uefi
      ? [look("efibootmgr -v", "the boot entries and their order", "startposterna och deras ordning"), look("mokutil --sb-state", "is Secure Boot on?", "är Secure Boot på?"), look("systemd-analyze", "time spent in the firmware, if the loader reports it (systemd-boot does)", "tid som gick åt i firmware, om starthanteraren rapporterar den (systemd-boot gör det)")]
      : [look("ls /sys/firmware/efi", "missing folder: the system was started by a BIOS", "saknas mappen startades systemet av ett BIOS"), look("lsblk -o NAME,PTTYPE,PARTTYPENAME", "partition table type and partition types", "typ av partitionstabell och partitionstyper")],
    src: f.uefi ? ["uefi", "bootup", "efibootmgr"] : ["bootup", "grub-install"],
  }),
  loader: (cfg, f) => ({
    runs: cfg.loader === "grub"
      ? T(`GRUB shows a menu, loads the kernel and the initramfs into memory and hands over the kernel command line. It has its own drivers for file systems.${cfg.sb && f.debian ? " With Secure Boot, the small program shim runs first and checks GRUB." : ""}`, `GRUB visar en meny, läser in kärnan och initramfs i minnet och lämnar över kärnans kommandorad. Den har egna drivrutiner för filsystem.${cfg.sb && f.debian ? " Med Secure Boot körs det lilla programmet shim först och kontrollerar GRUB." : ""}`)
      : cfg.loader === "sdboot"
        ? T("systemd-boot shows a menu of small text files and lets the firmware load the chosen kernel. It reads only partitions that the firmware can read (FAT), so the kernels must lie there.", "systemd-boot visar en meny av små textfiler och låter firmware läsa in den valda kärnan. Den läser bara partitioner som firmware kan läsa (FAT), så kärnorna måste ligga där.")
        : T("There is no separate loader. A unified kernel image (UKI) is one EFI program with a small stub, the kernel, the initramfs and the command line. The firmware starts it directly.", "Det finns ingen separat starthanterare. En unified kernel image (UKI) är ett enda EFI-program med en liten startdel, kärnan, initramfs och kommandoraden. Firmware startar den direkt."),
    disk: cfg.loader === "grub"
      ? T(`Program: ${f.loaderFile}. Menu: ${f.grubCfg}, written from /etc/default/grub and /etc/grub.d.`, `Program: ${f.loaderFile}. Meny: ${f.grubCfg}, som skrivs utifrån /etc/default/grub och /etc/grub.d.`)
      : cfg.loader === "sdboot"
        ? T(`Program: ${f.loaderFile}. Menu entry: ${f.entry}.`, `Program: ${f.loaderFile}. Menypost: ${f.entry}.`)
        : T(`Everything in one file: ${f.uki}.`, `Allt i en fil: ${f.uki}.`),
    rights: T("Everything: it runs before the kernel. Whoever can change the command line here can also become root, for example with init=/bin/sh.", "Allt: den kör före kärnan. Den som kan ändra kommandoraden här kan också bli root, till exempel med init=/bin/sh."),
    look: cfg.loader === "grub"
      ? [look("cat /proc/cmdline", "the command line that was used", "kommandoraden som användes"), look(`grep menuentry ${f.grubCfg}`, "the entries in the menu", "posterna i menyn")]
      : [look("bootctl status", "loader, Secure Boot and the current entry", "starthanterare, Secure Boot och aktuell post"), look("bootctl list", "all entries it finds", "alla poster den hittar"), look("cat /proc/cmdline", "the command line that was used", "kommandoraden som användes")],
    src: cfg.loader === "grub" ? ["grub-mkconfig", "grub-install", "debian-sb"] : cfg.loader === "sdboot" ? ["sdboot", "bls"] : ["uki", "stub"],
  }),
  kernel: (_cfg, f) => ({
    runs: T("The kernel unpacks itself, takes over memory, processors and interrupts, and starts its built-in drivers. Then it unpacks the initramfs into a small file system in memory and starts /init there as process 1.", "Kärnan packar upp sig själv, tar över minne, processorer och avbrott och startar sina inbyggda drivrutiner. Sedan packar den upp initramfs i ett litet filsystem i minnet och startar /init där som process 1."),
    disk: T(`${f.kernel}. Its modules are in /lib/modules/${f.kver}.`, `${f.kernel}. Modulerna ligger i /lib/modules/${f.kver}.`),
    rights: T("Kernel mode: full access to memory and hardware. Everything that starts later runs with the rights the kernel gives it.", "Kärnläge: full tillgång till minne och hårdvara. Allt som startar senare kör med de rättigheter som kärnan ger."),
    look: [look("journalctl -k -b", "the kernel's messages from this boot", "kärnans meddelanden från den här starten"), look("uname -r", "the version that is running", "versionen som kör"), look("cat /proc/cmdline", "the options it was started with", "flaggorna den startades med")],
    src: ["ramfs", "kparams", "bootup"],
  }),
  initramfs: (cfg, f) => ({
    runs: T(`A tiny system in memory has one job: find and mount the real root file system. It loads storage drivers${cfg.storage === "raid" ? ", starts the RAID array" : ""}${cfg.luks ? ", asks for the disk passphrase" : ""}${cfg.storage === "lvm" ? ", activates LVM" : ""} and checks the file system. ${f.systemdInitrd ? "Here systemd itself runs inside it." : "Here it is a set of shell scripts with busybox."}`, `Ett mycket litet system i minnet har en enda uppgift: att hitta och montera det riktiga rotfilsystemet. Det läser in diskdrivrutiner${cfg.storage === "raid" ? ", startar RAID-spegeln" : ""}${cfg.luks ? ", frågar efter diskens lösenfras" : ""}${cfg.storage === "lvm" ? ", aktiverar LVM" : ""} och kontrollerar filsystemet. ${f.systemdInitrd ? "Här kör systemd självt inuti det." : "Här är det en samling skalskript med busybox."}`),
    disk: cfg.loader === "uki"
      ? T("Inside the UKI. After the start it lives in memory only.", "Inuti UKI-filen. Efter starten finns det bara i minnet.")
      : T(`${f.initrd}, built by ${{ itools: "initramfs-tools from /etc/initramfs-tools", dracut: "dracut from /etc/dracut.conf.d", mkinitcpio: "mkinitcpio from /etc/mkinitcpio.conf" }[cfg.initrd]}. After the start it lives in memory only.`, `${f.initrd}, byggd av ${{ itools: "initramfs-tools utifrån /etc/initramfs-tools", dracut: "dracut utifrån /etc/dracut.conf.d", mkinitcpio: "mkinitcpio utifrån /etc/mkinitcpio.conf" }[cfg.initrd]}. Efter starten finns det bara i minnet.`),
    rights: T("Root. A shell here can read and change every disk that is unlocked. That is why an open initramfs shell on a machine others can reach is a risk.", "Root. Ett skal här kan läsa och ändra varje disk som är upplåst. Därför är ett öppet initramfs-skal en risk på en dator som andra kommer åt."),
    look: [look(cfg.distro === "arch" ? `lsinitcpio ${cfg.loader === "uki" ? f.uki : f.initrd}` : cfg.initrd === "dracut" ? `lsinitrd ${f.initrd}` : `lsinitramfs ${f.initrd}`, "what is in the image", "vad som finns i avbilden"),
      f.systemdInitrd ? look("systemd-analyze", "how long the initramfs took", "hur lång tid initramfs tog") : look("cat /etc/initramfs-tools/initramfs.conf", "which drivers are included (MODULES=)", "vilka drivrutiner som tas med (MODULES=)")],
    src: ["ramfs", { itools: "initramfs-tools", dracut: "dracut", mkinitcpio: "mkinitcpio" }[cfg.initrd], "bootup"],
  }),
  root: (_cfg, f) => ({
    runs: T(`The real root file system is mounted ${f.debian ? "read-only" : "read-write"} on a temporary folder. The initramfs then makes that folder the new /, deletes itself from memory and starts /sbin/init from the disk. The process number is still 1.`, `Det riktiga rotfilsystemet monteras ${f.debian ? "skrivskyddat" : "skrivbart"} på en tillfällig mapp. Initramfs gör sedan den mappen till nya /, tar bort sig självt ur minnet och startar /sbin/init från disken. Processnumret är fortfarande 1.`),
    disk: T(`${f.rootDev}, chosen by root=${f.rootSpec} on the kernel command line. /sbin/init is a link to systemd.`, `${f.rootDev}, som valdes med root=${f.rootSpec} på kärnans kommandorad. /sbin/init är en länk till systemd.`),
    rights: T("Root, with the whole disk in reach.", "Root, med hela disken inom räckhåll."),
    look: [look("findmnt /", "device, type and options of the root file system", "rotfilsystemets enhet, typ och flaggor"), look("ls -l /sbin/init", "where the link points", "vart länken pekar"), look("lsblk -f", "disks, file systems and UUIDs", "diskar, filsystem och UUID")],
    src: ["ramfs", "switch-root", "fstab-gen"],
  }),
  pid1: () => ({
    runs: T("systemd is process 1. It runs small generators that translate /etc/fstab and the kernel command line into units, reads all unit files, works out which ones the default target needs, sorts them and starts them in parallel.", "systemd är process 1. Det kör små generatorer som översätter /etc/fstab och kärnans kommandorad till enheter, läser alla enhetsfiler, räknar ut vilka som standardmålet behöver, sorterar dem och startar dem parallellt."),
    disk: T("/usr/lib/systemd/systemd. Units from packages: /usr/lib/systemd/system. Your own: /etc/systemd/system (they win). Generated at each boot: /run/systemd/generator.", "/usr/lib/systemd/systemd. Paketens enheter: /usr/lib/systemd/system. Dina egna: /etc/systemd/system (de vinner). Skapade vid varje start: /run/systemd/generator."),
    rights: T("Root with all capabilities. It lowers the rights of each service when it starts it (User=, NoNewPrivileges= …). If process 1 ends, the kernel panics.", "Root med alla capabilities. Det sänker rättigheterna för varje tjänst när den startas (User=, NoNewPrivileges= …). Om process 1 avslutas får kärnan panik."),
    look: [look("journalctl -b", "everything logged since the start", "allt som har loggats sedan starten"), look("systemctl list-dependencies", "what the default target pulls in", "vad standardmålet drar in"), look("systemctl cat ssh.service", "a unit file with its drop-ins", "en enhetsfil med sina drop-in-filer")],
    src: ["bootup", "unit5", "transaction-c"],
  }),
  targets: (_cfg, f) => ({
    runs: T(`A target is a named milestone that groups other units. The order is roughly local-fs.target, sysinit.target, basic.target and then ${f.defaultTarget}. Everything without an ordering between them starts at the same time.`, `Ett target är en namngiven milstolpe som samlar andra enheter. Ordningen är ungefär local-fs.target, sysinit.target, basic.target och sedan ${f.defaultTarget}. Allt som saknar inbördes ordning startar samtidigt.`),
    disk: T("The default is the link default.target. Enabled units are links in folders such as /etc/systemd/system/multi-user.target.wants.", "Standardmålet är länken default.target. Aktiverade enheter är länkar i mappar som /etc/systemd/system/multi-user.target.wants."),
    rights: T("Each service runs with its own user and limits. Many still run as root: systemd-analyze security shows how well each one is confined.", "Varje tjänst kör med egen användare och egna begränsningar. Många kör ändå som root: systemd-analyze security visar hur väl var och en är instängd."),
    look: [look("systemctl --failed", "units that failed", "enheter som misslyckades"), look("systemd-analyze blame", "how long each unit took to start", "hur lång tid varje enhet tog på sig"), look("systemd-analyze critical-chain", "the chain that decided the total time", "kedjan som avgjorde den totala tiden"), look("systemctl get-default", "the default target", "standardmålet")],
    src: ["bootup", "special", "analyze"],
  }),
  login: (cfg, f) => ({
    runs: cfg.goal === "desktop"
      ? T("The display manager shows a graphical login. After login a session of its own starts for the user, with another systemd that handles the user's services.", "Displayhanteraren visar en grafisk inloggning. Efter inloggningen startar en egen session för användaren, med ett eget systemd som sköter användarens tjänster.")
      : T(`agetty shows the login prompt on tty1, and ${f.ssh} waits for connections from the network. After login, PAM opens a session and your shell starts.`, `agetty visar inloggningen på tty1, och ${f.ssh} väntar på anslutningar från nätet. Efter inloggningen öppnar PAM en session och ditt skal startar.`),
    disk: T(`/usr/lib/systemd/system/getty@.service, and users in /etc/passwd and /etc/shadow.${cfg.goal === "desktop" ? ` The display manager here is ${f.display}.` : ""}`, `/usr/lib/systemd/system/getty@.service, och användare i /etc/passwd och /etc/shadow.${cfg.goal === "desktop" ? ` Displayhanteraren här är ${f.display}.` : ""}`),
    rights: T("The login programs run as root. After login your shell has only your own rights.", "Inloggningsprogrammen kör som root. Efter inloggningen har ditt skal bara dina egna rättigheter."),
    look: [look("loginctl", "sessions that are open", "sessioner som är öppna"), look("systemd-analyze", "total boot time", "total starttid"), look("systemctl is-system-running", "running, or degraded if something failed", "running, eller degraded om något misslyckades")],
    src: ["bootup", "getty", "systemctl"],
  }),
};
export function stageInfo(id, cfg) {
  if (!STAGES.includes(id)) throw new RangeError("unknown stage");
  return { name: STAGE_NAMES[id], ...BUILD[id](cfg, facts(cfg)) };
}
