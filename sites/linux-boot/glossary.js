// The glossary. Pure data: [id, English term, English text, Swedish term, Swedish text].
const ROWS = [
  ["bios", "BIOS", "Older firmware that runs the code in the disk's first sector.", "BIOS", "Äldre firmware som kör koden i diskens första sektor."],
  ["uefi", "UEFI", "Newer firmware that can read a FAT partition and start programs from it.", "UEFI", "Nyare firmware som kan läsa en FAT-partition och starta program därifrån."],
  ["firmware", "firmware", "The program on the motherboard that runs first.", "firmware", "Programmet på moderkortet som kör först."],
  ["esp", "EFI system partition (ESP)", "A FAT partition with boot loaders and sometimes kernels.", "EFI-systempartition (ESP)", "En FAT-partition med starthanterare och ibland kärnor."],
  ["nvram", "NVRAM", "Memory on the motherboard that keeps the UEFI boot entries when the power is off.", "NVRAM", "Minne på moderkortet som behåller UEFI:s startposter när strömmen är av."],
  ["mbr", "MBR", "The disk's first sector: boot code and, on older disks, the partition table.", "MBR", "Diskens första sektor: startkod och, på äldre diskar, partitionstabellen."],
  ["gpt", "GPT", "The modern partition table, with a name and an identifier for each partition.", "GPT", "Den moderna partitionstabellen, med namn och identitet för varje partition."],
  ["loader", "boot loader", "The program that loads the kernel and the initramfs and starts the kernel.", "starthanterare", "Programmet som läser in kärnan och initramfs och startar kärnan."],
  ["grub", "GRUB", "The most common boot loader. It has its own file system drivers and menu.", "GRUB", "Den vanligaste starthanteraren. Den har egna drivrutiner för filsystem och en egen meny."],
  ["sdboot", "systemd-boot", "A small UEFI boot manager whose menu entries are text files.", "systemd-boot", "En liten starthanterare för UEFI där menyposterna är textfiler."],
  ["uki", "UKI (unified kernel image)", "Kernel, initramfs and command line in a single EFI program that can be signed as one.", "UKI (unified kernel image)", "Kärna, initramfs och kommandorad i ett enda EFI-program som kan signeras som en helhet."],
  ["shim", "shim", "A small program signed by Microsoft that checks GRUB with the distribution's key.", "shim", "Ett litet program signerat av Microsoft som kontrollerar GRUB med distributionens nyckel."],
  ["mok", "MOK (machine owner key)", "A key that the owner has approved in shim, for example for modules built on the machine.", "MOK (machine owner key)", "En nyckel som ägaren har godkänt i shim, till exempel för moduler som byggs på datorn."],
  ["secureboot", "Secure Boot", "UEFI starts only programs with a trusted signature.", "Secure Boot", "UEFI startar bara program med en betrodd signatur."],
  ["tpm", "TPM", "A chip that records measurements of the boot and can keep keys until the measurements are right.", "TPM", "En krets som sparar mätningar av starten och kan hålla på nycklar tills mätningarna stämmer."],
  ["pcr", "PCR", "A register in the TPM. It can only be extended with new measurements, not set.", "PCR", "Ett register i TPM. Det kan bara byggas på med nya mätningar, inte sättas."],
  ["measured", "measured boot", "Each part of the boot writes a hash of the next into the TPM. Nothing is stopped, but it can be checked.", "uppmätt start (measured boot)", "Varje del av starten skriver en hash av nästa till TPM. Inget stoppas, men det går att kontrollera."],
  ["kernel", "kernel", "The core of the operating system: memory, processes, drivers and file systems.", "kärna", "Operativsystemets innersta del: minne, processer, drivrutiner och filsystem."],
  ["cmdline", "kernel command line", "Text with options that the boot loader hands to the kernel. Shown in /proc/cmdline.", "kärnans kommandorad", "Text med flaggor som starthanteraren lämnar till kärnan. Syns i /proc/cmdline."],
  ["module", "kernel module", "A driver or other part that is loaded into the kernel when it is needed.", "kärnmodul", "En drivrutin eller annan del som läses in i kärnan när den behövs."],
  ["initramfs", "initramfs", "A small file system in memory with what is needed to reach the real root. Often called initrd.", "initramfs", "Ett litet filsystem i minnet med det som behövs för att nå den riktiga roten. Kallas ofta initrd."],
  ["busybox", "busybox", "One small program that contains simple versions of many commands. Used in rescue shells.", "busybox", "Ett litet program som innehåller enkla versioner av många kommandon. Används i räddningsskal."],
  ["root", "root file system", "The file system mounted at /.", "rotfilsystem", "Filsystemet som är monterat på /."],
  ["uuid", "UUID", "A long identifier, here of a file system. Shown by blkid.", "UUID", "En lång identitet, här för ett filsystem. Visas av blkid."],
  ["luks", "LUKS", "The usual format for encrypted disks in Linux. The header holds the key slots.", "LUKS", "Det vanliga formatet för krypterade diskar i Linux. Huvudet innehåller nyckelfacken."],
  ["lvm", "LVM", "Divides disks into logical volumes that can be moved and resized.", "LVM", "Delar in diskar i logiska volymer som kan flyttas och ändra storlek."],
  ["raid", "RAID 1", "Two disks with the same contents. Protects against one disk failure, not against mistakes.", "RAID 1", "Två diskar med samma innehåll. Skyddar mot ett diskfel, inte mot misstag."],
  ["pid1", "PID 1", "The first process. All others descend from it, and the kernel panics if it ends.", "PID 1", "Den första processen. Alla andra härstammar från den, och kärnan får panik om den avslutas."],
  ["systemd", "systemd", "PID 1 in Debian, Arch and most other distributions. Starts and watches services.", "systemd", "PID 1 i Debian, Arch och de flesta andra distributioner. Startar och övervakar tjänster."],
  ["unit", "unit", "Something systemd manages: a service, mount, target, timer and so on.", "enhet (unit)", "Något som systemd hanterar: en tjänst, montering, target, timer och så vidare."],
  ["target", "target", "A unit that groups others and serves as a milestone in the boot.", "target (mål)", "En enhet som samlar andra och fungerar som en milstolpe i starten."],
  ["dropin", "drop-in", "A small file that changes part of a unit without touching the original. Made with systemctl edit.", "drop-in", "En liten fil som ändrar en del av en enhet utan att röra originalet. Skapas med systemctl edit."],
  ["generator", "generator", "A small program that creates units early in each boot, for example from /etc/fstab.", "generator", "Ett litet program som skapar enheter tidigt i varje start, till exempel utifrån /etc/fstab."],
  ["job", "job", "A task for systemd: start or stop this unit. Jobs wait for each other according to After= and Before=.", "jobb", "En uppgift för systemd: starta eller stoppa en enhet. Jobb väntar på varandra enligt After= och Before=."],
  ["journal", "journal", "systemd's log, read with journalctl. Includes the kernel's messages.", "journal", "systemds logg, som läses med journalctl. Innehåller även kärnans meddelanden."],
  ["fstab", "/etc/fstab", "The list of file systems to mount at boot.", "/etc/fstab", "Listan över filsystem som ska monteras vid start."],
  ["emergency", "emergency mode", "Only a root shell. systemd goes there when a required file system cannot be mounted.", "nödläge (emergency)", "Bara ett root-skal. systemd hamnar där när ett filsystem som krävs inte går att montera."],
  ["rescue", "rescue mode", "File systems are mounted but almost no services run.", "räddningsläge (rescue)", "Filsystemen är monterade men nästan inga tjänster kör."],
  ["chroot", "chroot", "Run commands as if another folder were /. Used from live media to repair an installed system.", "chroot", "Kör kommandon som om en annan mapp vore /. Används från ett live-medium för att reparera ett installerat system."],
  ["live", "live media", "A complete system on a USB stick that runs without being installed.", "live-medium", "Ett komplett system på en USB-sticka som kör utan att installeras."],
  ["panic", "kernel panic", "The kernel stops because it cannot go on safely.", "kärnpanik", "Kärnan stannar eftersom den inte kan fortsätta säkert."],
  ["lockdown", "lockdown", "A kernel mode in which not even root can change the running kernel.", "lockdown", "Ett läge där inte ens root kan ändra i kärnan som kör."],
  ["dkms", "DKMS", "Builds extra kernel modules again for each new kernel.", "DKMS", "Bygger extra kärnmoduler på nytt för varje ny kärna."],
];
export const TERMS = Object.freeze(ROWS.map(([id, en, enText, sv, svText]) => Object.freeze({ id, en: Object.freeze({ term: en, text: enText }), sv: Object.freeze({ term: sv, text: svText }) })));

/** The terms that contain the search words, in the language's own order. */
export function searchTerms(query, lang) {
  const words = String(query ?? "").toLowerCase().trim().slice(0, 60);
  return TERMS.filter((t) => !words || `${t[lang].term} ${t[lang].text}`.toLowerCase().includes(words)).sort((a, b) => a[lang].term.localeCompare(b[lang].term, lang));
}
