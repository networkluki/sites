// What to do about each fault: why it happens, how to see that it is this fault, how to repair it
// and how to keep it from coming back. Every command follows from the machine (machine.js).
// A step is { cmds, text: { en, sv }, warn?: { en, sv }, live?: true }; live steps need the installed
// system opened from live media first (chrootSteps in machine.js).
import { DATA_UUID, LUKS_UUID, OLD_KVER, ROOT_UUID, cmdlineFile, facts, rebuildInitrd, rebuildMenu, reinstallLoader } from "./machine.js?v=e264f95735";

const T = (en, sv) => Object.freeze({ en, sv });
const step = (cmds, en, sv, more = {}) => Object.freeze({ cmds: Object.freeze([].concat(cmds ?? [])), text: T(en, sv), ...more });
const live = { live: true };

const editAtMenu = (cfg) => {
  if (cfg.loader === "grub") return step([], "For one boot only: press e in the GRUB menu, correct the line that starts with linux, then press Ctrl+X. Nothing is saved.", "Bara för en start: tryck e i GRUB-menyn, rätta raden som börjar med linux och tryck Ctrl+X. Inget sparas.");
  if (cfg.loader === "sdboot") return step([], "For one boot only: press e in the systemd-boot menu, correct the line and press Enter. Nothing is saved.", "Bara för en start: tryck e i systemd-boots meny, rätta raden och tryck Enter. Inget sparas.");
  return step([], "The command line is inside the UKI. With Secure Boot on it cannot be changed at the menu, so use another UKI or live media.", "Kommandoraden ligger inuti UKI-filen. Med Secure Boot på går den inte att ändra i menyn, så använd en annan UKI eller ett live-medium.");
};
const listInitrd = (cfg, f) => (cfg.distro === "arch" ? `lsinitcpio ${f.initrd}` : cfg.initrd === "dracut" ? `lsinitrd ${f.initrd}` : `lsinitramfs ${f.initrd}`);
const reinstallKernel = (f) => (f.debian ? `apt install --reinstall linux-image-${f.kver}` : "pacman -S linux");
const olderKernel = (f) => (f.debian
  ? T("Choose an older kernel in the menu (Advanced options in GRUB). Debian keeps the previous one for this.", "Välj en äldre kärna i menyn (Advanced options i GRUB). Debian behåller den förra just för det här.")
  : T("Start another kernel if one is installed, for example linux-lts. Arch replaces the kernel in place, so without a second kernel you need live media.", "Starta en annan kärna om det finns någon, till exempel linux-lts. Arch ersätter kärnan på plats, så utan en andra kärna behövs ett live-medium."));
const rebuildAll = (cfg) => [...new Set([...rebuildInitrd(cfg), ...rebuildMenu(cfg)])];
const wide = (list) => list.filter(Boolean);

const BUILD = {
  noentry: (cfg, f) => ({
    why: f.uefi
      ? T("UEFI firmware keeps a list of boot entries in its own memory (NVRAM). The entry for this system is gone, for example after a firmware update, a moved disk or another system's installer.", "UEFI-firmware har en lista över startposter i sitt eget minne (NVRAM). Posten för det här systemet är borta, till exempel efter en firmwareuppdatering, en flyttad disk eller ett annat systems installationsprogram.")
      : T("A BIOS runs the code in the first sector of the first disk in its boot order. That code is missing, or another disk is first.", "Ett BIOS kör koden i första sektorn på den första disken i startordningen. Koden saknas, eller så ligger en annan disk först."),
    diagnose: f.uefi
      ? [step([], "Open the firmware's boot menu. If the disk is listed, choose \"boot from file\" and pick the loader on the EFI system partition.", "Öppna firmwarens startmeny. Om disken syns: välj att starta från fil och peka ut laddaren på EFI-systempartitionen."),
        step("ls /sys/firmware/efi", "From live media: this folder exists only if the live system itself was started in UEFI mode. It must be, or the entry cannot be written.", "Från live-mediet: mappen finns bara om live-systemet självt startades i UEFI-läge. Det måste det vara, annars går posten inte att skriva."),
        step("efibootmgr -v", "Lists the entries, their files and BootOrder.", "Visar posterna, deras filer och BootOrder.")]
      : [step([], "Check the boot order in the BIOS setup: is the right disk first?", "Kontrollera startordningen i BIOS: ligger rätt disk först?"),
        step("lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS", "From live media: find the system's disk.", "Från live-mediet: hitta systemets disk.")],
    repair: [step(reinstallLoader(cfg), cfg.loader === "uki" ? "Creates a new boot entry for the UKI." : "Installs the boot loader again from inside the installed system.", cfg.loader === "uki" ? "Skapar en ny startpost för UKI-filen." : "Installerar starthanteraren på nytt inifrån det installerade systemet.", {
      ...live,
      warn: cfg.loader === "uki" ? T("--disk and --part must point to the EFI system partition. Check with lsblk first.", "--disk och --part måste peka ut EFI-systempartitionen. Kontrollera med lsblk först.")
        : T("Writes to the disk's boot area. Check the device names with lsblk first: a wrong disk can make another system unbootable.", "Skriver i diskens startområde. Kontrollera enhetsnamnen med lsblk först: fel disk kan göra ett annat system ostartbart."),
    })],
    prevent: f.uefi
      ? T("Keep a loader on the fallback path \\EFI\\BOOT\\BOOTX64.EFI, which firmware tries when it has no entry (bootctl install puts one there, grub-install --removable does too). Save the output of efibootmgr -v.", "Ha en laddare på reservsökvägen \\EFI\\BOOT\\BOOTX64.EFI, som firmware provar när den saknar post (bootctl install lägger en där, grub-install --removable också). Spara utskriften från efibootmgr -v.")
      : T("Install the boot code on every disk the machine may start from, and keep live media at hand.", "Installera startkoden på varje disk som datorn kan starta från, och ha ett live-medium till hands."),
    src: ["efibootmgr", "grub-install", "bootctl", "uefi"],
  }),
  kernelgone: (cfg, f) => ({
    why: cfg.loader === "grub"
      ? T("The menu points to a kernel file that is no longer there, for example after a kernel was removed by hand or /boot was not mounted during an upgrade.", "Menyn pekar på en kärnfil som inte finns kvar, till exempel för att en kärna togs bort för hand eller för att /boot inte var monterad under en uppgradering.")
      : T("systemd-boot leaves out an entry whose kernel file does not exist. Here it was the only one, so the menu is empty.", "systemd-boot hoppar över en post vars kärnfil inte finns. Här var det den enda, så menyn är tom."),
    diagnose: cfg.loader === "grub"
      ? [step(["ls", "ls (hd0,gpt2)/"], "Press c in the menu for GRUB's own command line and list partitions and files. The numbers depend on the disk.", "Tryck c i menyn för GRUB:s egen kommandorad och lista partitioner och filer. Siffrorna beror på disken."),
        step("ls -l /boot", "From inside the installed system: which kernels are really there? Is the /boot partition mounted?", "Inifrån det installerade systemet: vilka kärnor finns på riktigt? Är /boot-partitionen monterad?", live)]
      : [step("bootctl list", "From inside the installed system: lists the entries and complains about files that are missing.", "Inifrån det installerade systemet: visar posterna och klagar på filer som saknas.", live)],
    repair: wide([step([], olderKernel(f).en, olderKernel(f).sv),
      step(f.bootPart ? "findmnt /boot" : `findmnt ${f.espMount}`, "Make sure the partition with the kernels is mounted before anything is installed on it.", "Se till att partitionen med kärnorna är monterad innan något installeras på den.", live),
      step([reinstallKernel(f), ...rebuildAll(cfg)], "Installs the kernel again, then writes the initramfs and the menu.", "Installerar kärnan igen och skriver sedan initramfs och menyn.", live),
      !f.debian && cfg.loader === "sdboot" ? step(`cat ${f.entry}`, "Check that the linux and initrd lines name files that exist.", "Kontrollera att raderna linux och initrd pekar på filer som finns.", live) : null]),
    prevent: T("Remove kernels with the package manager, never with rm, and keep at least two installed.", "Ta bort kärnor med pakethanteraren, aldrig med rm, och ha minst två installerade."),
    src: ["grub-src", "sdboot", "kernel-install"],
  }),
  sbloader: (cfg, f) => ({
    why: f.debian && cfg.loader === "grub"
      ? T("With Secure Boot the firmware starts shim, shim starts GRUB, and each checks the signature of the next. This kernel is not signed with a key that shim trusts, for example because it was built at home.", "Med Secure Boot startar firmware shim, shim startar GRUB, och var och en kontrollerar nästas signatur. Den här kärnan är inte signerad med en nyckel som shim litar på, till exempel för att den är hemmabyggd.")
      : T("With Secure Boot every program in the chain must be signed with a trusted key. A file was updated but not signed again.", "Med Secure Boot måste varje program i kedjan vara signerat med en betrodd nyckel. En fil har uppdaterats men inte signerats på nytt."),
    diagnose: f.debian
      ? [step("mokutil --sb-state", "Shows whether Secure Boot is on.", "Visar om Secure Boot är på."),
        step(`sbverify --list ${f.kernel}`, "Shows the signatures in the file (package sbsigntool). None means unsigned.", "Visar signaturerna i filen (paketet sbsigntool). Inga betyder osignerad.", live)]
      : [step(["sbctl status", "sbctl verify"], "Shows the Secure Boot state and which files on the ESP lack a signature.", "Visar Secure Boot-läget och vilka filer på ESP som saknar signatur.", live)],
    repair: f.debian
      ? wide([cfg.loader === "grub" ? step([], olderKernel(f).en, olderKernel(f).sv) : null,
        step(["apt install --reinstall shim-signed grub-efi-amd64-signed linux-image-amd64"], "If you do not need your own kernel: Debian's packages are signed and start with Secure Boot (GRUB route).", "Om du inte behöver en egen kärna: Debians paket är signerade och startar med Secure Boot (via GRUB).", live),
        step([`sbsign --key MOK.key --cert MOK.pem --output ${f.kernel}.signed ${f.kernel}`, `sbverify --cert MOK.pem ${f.kernel}.signed`, `mv ${f.kernel}.signed ${f.kernel}`, "mokutil --import MOK.der"], "Your own kernel: sign it with your own key, check the result, and ask shim to enrol the key. Confirm in MokManager at the next boot.", "Egen kärna: signera den med din egen nyckel, kontrollera resultatet och be shim att lägga in nyckeln. Bekräfta i MokManager vid nästa start.", { ...live, warn: T("Anyone who has the private key can sign software that this machine will start. Keep it readable by root only, or off the machine.", "Den som har den privata nyckeln kan signera program som datorn startar. Låt bara root läsa den, eller förvara den utanför datorn.") })])
      : [step(`sbctl sign -s ${cfg.loader === "uki" ? f.uki : f.kernel}`, "Signs the file and remembers it, so that later updates are signed too.", "Signerar filen och minns den, så att senare uppdateringar också signeras.", live),
        step([], "To get in meanwhile: turn Secure Boot off in the firmware setup, repair, and turn it on again.", "För att komma in under tiden: stäng av Secure Boot i firmware, reparera och slå på det igen.", { warn: T("A disk that is unlocked by the TPM usually asks for the recovery key when Secure Boot changes. Have the key at hand.", "En disk som låses upp av TPM frågar oftast efter återställningsnyckeln när Secure Boot ändras. Ha nyckeln till hands.") })],
    prevent: T("Let the package manager's hooks do the signing, and check with sbverify or sbctl verify before you restart.", "Låt pakethanterarens krokar sköta signeringen, och kontrollera med sbverify eller sbctl verify innan du startar om."),
    src: ["debian-sb", "sbsign", "mokutil", "sbctl"],
  }),
  panic: (cfg, f) => ({
    why: T("unknown-block(0,0) means that the kernel found no disk at all. The drivers are modules in the initramfs, and the boot loader did not hand over any initramfs.", "unknown-block(0,0) betyder att kärnan inte hittade någon disk alls. Drivrutinerna är moduler i initramfs, och starthanteraren lämnade inte över någon initramfs."),
    diagnose: wide([step([], cfg.loader === "grub" ? "Press e in the GRUB menu: is there an initrd line, and does it name the right version?" : `Read the entry (${f.entry}): is there an initrd line, and does the file exist?`, cfg.loader === "grub" ? "Tryck e i GRUB-menyn: finns det en rad med initrd, och pekar den på rätt version?" : `Läs posten (${f.entry}): finns det en rad med initrd, och finns filen?`),
      step("ls -lh /boot", "Each kernel needs its own initramfs of a reasonable size.", "Varje kärna behöver en egen initramfs av rimlig storlek.", live)]),
    repair: [step([], olderKernel(f).en, olderKernel(f).sv),
      step(cfg.distro === "arch" ? ["mkinitcpio -P", ...rebuildMenu(cfg)] : [cfg.initrd === "itools" ? `update-initramfs -c -k ${f.kver}` : `dracut --force ${f.initrd} ${f.kver}`, ...rebuildMenu(cfg)], "Creates the missing initramfs and writes the menu again.", "Skapar den initramfs som saknas och skriver menyn på nytt.", live)],
    prevent: T("Read the output of kernel upgrades, and restart while you can still reach the console. The parameter panic=30 makes a panicked server restart after 30 seconds instead of standing still.", "Läs utskriften vid kärnuppgraderingar och starta om medan du kommer åt konsolen. Parametern panic=30 får en server med kärnpanik att starta om efter 30 sekunder i stället för att stå still."),
    src: ["do-mounts", "initramfs-tools", "mkinitcpio", "kparams"],
  }),
  fullboot: (cfg, f) => ({
    why: f.debian
      ? T(`${f.kernelMount} was full when the new kernel was installed. The kernel file fitted but its initramfs did not, so the new kernel starts without one and finds no disk.`, `${f.kernelMount} var full när den nya kärnan installerades. Kärnfilen fick plats men inte dess initramfs, så den nya kärnan startar utan och hittar ingen disk.`)
      : T("The partition with the kernels was full when the initramfs was written, so the file was cut off. The kernel cannot unpack it and finds no disk.", "Partitionen med kärnorna var full när initramfs skrevs, så filen blev avhuggen. Kärnan kan inte packa upp den och hittar ingen disk."),
    diagnose: [step([`df -h ${f.kernelMount}`, `du -h ${f.kernelMount}/* | sort -h | tail`], "From an older kernel or from inside the installed system: how full is it, and what takes the space?", "Från en äldre kärna eller inifrån det installerade systemet: hur fullt är det, och vad tar plats?", live),
      ...(f.debian ? [step(["uname -r", "dpkg --list 'linux-image-*'"], "Which kernel is running, and which are installed?", "Vilken kärna kör, och vilka är installerade?")] : [])],
    repair: f.debian
      ? [step([], olderKernel(f).en, olderKernel(f).sv),
        step("apt autoremove --purge", "Removes kernels that are no longer needed. Read the list before you answer yes.", "Tar bort kärnor som inte längre behövs. Läs listan innan du svarar ja.", { warn: T("Never remove the kernel that is running (uname -r), and do not delete files in /boot by hand.", "Ta aldrig bort kärnan som kör (uname -r), och radera inte filer i /boot för hand.") }),
        step(["uname -r", `apt purge linux-image-${OLD_KVER}`], "If that is not enough: remove one old version by name (this one is an example).", "Om det inte räcker: ta bort en gammal version med namn (den här är ett exempel).", { warn: T("Choose a version other than the one uname -r shows. You may have started with the old one just now, and it is the one that works.", "Välj en annan version än den som uname -r visar. Du kan ha startat med den gamla nyss, och det är den som fungerar.") }),
        step(["dpkg --configure -a", ...rebuildAll(cfg)], "Finishes the interrupted installation and writes the initramfs and the menu.", "Slutför den avbrutna installationen och skriver initramfs och menyn.")]
      : [step("ls -lhS /boot", "Look for images that are no longer used, such as initramfs-linux-fallback.img.", "Leta efter avbilder som inte längre används, till exempel initramfs-linux-fallback.img.", live),
        step(["cp /etc/mkinitcpio.d/linux.preset /root/linux.preset.bak", "nano /etc/mkinitcpio.d/linux.preset"], "Set PRESETS=('default') so that the large fallback image is not built, then remove the old file.", "Sätt PRESETS=('default') så att den stora fallback-avbilden inte byggs, och ta sedan bort den gamla filen.", live),
        step(["pacman -S linux", ...rebuildMenu(cfg)], "Installs the kernel again; the initramfs is built by its hook.", "Installerar kärnan igen; initramfs byggs av paketets krok.", live)],
    prevent: T("Give /boot at least 1 GB, watch its use, and read the last lines of every upgrade before you restart.", "Ge /boot minst 1 GB, övervaka hur full den är och läs sista raderna i varje uppgradering innan du startar om."),
    src: ["initramfs-tools", "mkinitcpio", "initramfs-c"],
  }),
  rootuuid: (cfg, f) => ({
    why: T("The kernel command line names a root file system that does not exist: a typing error, or a UUID from before the disk was formatted, cloned or restored.", "Kärnans kommandorad pekar på ett rotfilsystem som inte finns: ett skrivfel, eller ett UUID från innan disken formaterades, klonades eller återställdes."),
    diagnose: [cfg.distro === "arch"
      ? step(["blkid"], "There is no shell to use here: root is locked inside the mkinitcpio image. Note the root= in the console, start live media, and compare it with what is really on the disks. If the disk is listed, only the name is wrong.", "Här finns inget skal att använda: root är låst inuti avbilden från mkinitcpio. Notera root= i konsolen, starta ett live-medium och jämför med det som faktiskt finns på diskarna. Syns disken är bara namnet fel.")
      : step(["cat /proc/cmdline", "blkid"], "In the initramfs shell: compare root= with what is really on the disks. If the disk is listed, the driver is fine and only the name is wrong.", "I initramfs-skalet: jämför root= med det som faktiskt finns på diskarna. Syns disken är drivrutinen i ordning och bara namnet fel.")],
    repair: wide([editAtMenu(cfg),
      step(cfg.loader === "grub" ? ["cp /etc/default/grub /etc/default/grub.bak", "grep GRUB_CMDLINE_LINUX /etc/default/grub", ...rebuildMenu(cfg)] : [`cp ${cmdlineFile(cfg)} /root/cmdline.bak`, `nano ${cmdlineFile(cfg)}`, ...rebuildMenu(cfg)],
        cfg.loader === "grub" ? "For good: remove any root= written by hand in /etc/default/grub. GRUB finds the right one itself when the menu is written again." : `For good: set root=${f.rootSpec} in ${cmdlineFile(cfg)}.`,
        cfg.loader === "grub" ? "Permanent: ta bort ett eventuellt handskrivet root= i /etc/default/grub. GRUB hittar rätt själv när menyn skrivs på nytt." : `Permanent: sätt root=${f.rootSpec} i ${cmdlineFile(cfg)}.`, live)]),
    prevent: T("After formatting, cloning or restoring a disk: compare blkid with the command line and /etc/fstab before you restart. Two disks with the same UUID (a clone still plugged in) also cause trouble.", "Efter att en disk har formaterats, klonats eller återställts: jämför blkid med kommandoraden och /etc/fstab innan du startar om. Två diskar med samma UUID (en klon som sitter kvar) ställer också till det."),
    src: ["initramfs-tools", "fstab-gen", "grub-mkconfig"],
  }),
  nodriver: (cfg, f) => ({
    why: T("The initramfs lacks the driver for the disk controller, so no disk appears. Typical after a move to other hardware or from a physical to a virtual machine, when the image was built with only the old machine's drivers.", "Initramfs saknar drivrutinen för diskstyrkortet, så ingen disk dyker upp. Typiskt efter flytt till annan hårdvara eller från fysisk till virtuell maskin, när avbilden byggdes med bara den gamla datorns drivrutiner."),
    diagnose: [cfg.distro === "arch"
      ? step([], "There is no shell to use here: root is locked inside the mkinitcpio image. But the console tells enough: root= is right, and no line from the kernel mentions a disk.", "Här finns inget skal att använda: root är låst inuti avbilden från mkinitcpio. Men konsolen säger tillräckligt: root= är rätt, och ingen rad från kärnan nämner en disk.")
      : step(["cat /proc/cmdline", "blkid", "cat /proc/modules"], "In the initramfs shell: root= is right but blkid shows no disks, and no storage driver is loaded.", "I initramfs-skalet: root= är rätt men blkid visar inga diskar, och ingen diskdrivrutin är inläst."),
      step([`${listInitrd(cfg, f)} | grep -E 'nvme|ahci|virtio|scsi'`], "From live media: which storage drivers are in the image?", "Från live-mediet: vilka diskdrivrutiner finns i avbilden?", live),
      step("lspci -k", "From live media: which driver does the controller use?", "Från live-mediet: vilken drivrutin använder styrkortet?")],
    repair: [cfg.distro === "arch"
      ? step(["cp /etc/mkinitcpio.conf /etc/mkinitcpio.conf.bak", "nano /etc/mkinitcpio.conf", "mkinitcpio -P"], "Name the driver, for example MODULES=(virtio_scsi). In a chroot the autodetect hook looks at the machine you are on now.", "Ange drivrutinen, till exempel MODULES=(virtio_scsi). I en chroot tittar autodetect på datorn du sitter vid nu.", live)
      : cfg.initrd === "itools"
        ? step(["grep MODULES /etc/initramfs-tools/initramfs.conf", "echo virtio_scsi >> /etc/initramfs-tools/modules", ...rebuildInitrd(cfg)], "MODULES=most (the default) includes most storage drivers; MODULES=dep only this machine's. Add the missing one by name (virtio_scsi is an example).", "MODULES=most (standard) tar med de flesta diskdrivrutiner, MODULES=dep bara den här datorns. Lägg till den som saknas med namn (virtio_scsi är ett exempel).", live)
        : step(["echo 'add_drivers+=\" virtio_scsi \"' > /etc/dracut.conf.d/storage.conf", ...rebuildInitrd(cfg)], "Add the missing driver by name (virtio_scsi is an example). The spaces inside the quotes are needed.", "Lägg till drivrutinen som saknas med namn (virtio_scsi är ett exempel). Mellanslagen innanför citattecknen behövs.", live)],
    prevent: T("Before you move a disk to another machine: build an image with all drivers and test that it starts.", "Innan du flyttar en disk till en annan dator: bygg en avbild med alla drivrutiner och prova att den startar."),
    src: ["initramfs-conf", "mkinitcpio", "dracut", "initramfs-tools"],
  }),
  lukspw: (cfg, f) => ({
    why: T("None of the key slots of the encrypted disk opened with what was typed. The most common causes are Caps Lock and a different keyboard layout in the initramfs.", "Inget av den krypterade diskens nyckelfack öppnades med det som skrevs in. Vanligast är Caps Lock och en annan tangentbordslayout i initramfs."),
    diagnose: [step([], "Type the passphrase where it can be seen, if there is such a place, and look for swapped keys: on a US layout the Swedish å, ä, ö and many symbols are elsewhere.", "Skriv lösenfrasen där den syns, om det finns ett sådant ställe, och leta efter förväxlade tangenter: med amerikansk layout ligger å, ä, ö och många tecken på andra platser."),
      step([`cryptsetup luksDump ${f.luksDev}`, `cryptsetup open --test-passphrase ${f.luksDev}`], "From live media: is the header intact, which slots are in use, and does the passphrase work with a known layout?", "Från live-mediet: är huvudet helt, vilka fack används, och fungerar lösenfrasen med en känd layout?")],
    repair: wide([step([`cryptsetup luksHeaderBackup ${f.luksDev} --header-backup-file luks-header.img`], "Before anything else: save the header, on another disk.", "Före allt annat: spara huvudet, på en annan disk.", { warn: T("The copy together with an old passphrase opens the disk, even after the passphrase is changed. Store it as carefully as a key.", "Kopian tillsammans med en gammal lösenfras öppnar disken, även efter att lösenfrasen har bytts. Förvara den lika noga som en nyckel.") }),
      step(f.debian ? ["dpkg-reconfigure keyboard-configuration", ...rebuildInitrd(cfg)] : ["cat /etc/vconsole.conf", "mkinitcpio -P"], f.debian ? "If the layout was wrong: set it and write the initramfs again." : "If the layout was wrong: set KEYMAP= in /etc/vconsole.conf and write the initramfs again.", f.debian ? "Om layouten var fel: ställ in den och skriv initramfs på nytt." : "Om layouten var fel: sätt KEYMAP= i /etc/vconsole.conf och skriv initramfs på nytt.", live),
      step(`cryptsetup luksAddKey ${f.luksDev}`, "If any slot still opens: add a new passphrase before you remove the old one.", "Om något fack fortfarande går att öppna: lägg till en ny lösenfras innan du tar bort den gamla."),
      step([], "If no passphrase, key file or recovery key works, the data cannot be read. That is what the encryption is for. Restore from backup.", "Om ingen lösenfras, nyckelfil eller återställningsnyckel fungerar går data inte att läsa. Det är det krypteringen är till för. Återställ från backup.")]),
    prevent: T(`Add a recovery key (systemd-cryptenroll --recovery-key ${f.luksDev}, LUKS2 only) and keep it, and a header backup, somewhere else.`, `Lägg till en återställningsnyckel (systemd-cryptenroll --recovery-key ${f.luksDev}, bara LUKS2) och förvara den, och en kopia av huvudet, på ett annat ställe.`),
    src: ["cryptsetup", "cryptenroll", "crypttab"],
  }),
  raid: (cfg, f) => ({
    why: T("One of the two disks in the mirror is missing. The array waits for it for a while and then starts on one disk. Everything works, but nothing protects against the next disk failure.", "En av de två diskarna i spegeln saknas. Spegeln väntar på den en stund och startar sedan med en disk. Allt fungerar, men inget skyddar mot nästa diskfel."),
    diagnose: [step(["cat /proc/mdstat", "mdadm --detail /dev/md0"], "[U_] instead of [UU] means that one half is missing.", "[U_] i stället för [UU] betyder att ena halvan saknas."),
      step(["journalctl -k -g 'sdb|md0'", "smartctl -a /dev/sdb"], "Is it the disk, the cable or the port? (smartctl is in smartmontools.)", "Är det disken, kabeln eller porten? (smartctl finns i smartmontools.)")],
    repair: [step([], "Take a backup now, before you touch the disks. Rebuilding reads the whole remaining disk.", "Ta en backup nu, innan du rör diskarna. Ombyggnaden läser hela den disk som är kvar."),
      step([`mdadm --manage /dev/md0 --fail ${f.rootPart.replace("sda", "sdb")} --remove ${f.rootPart.replace("sda", "sdb")}`], "If the bad disk is still listed: take it out of the array, then replace it.", "Om den trasiga disken fortfarande är med: ta ut den ur spegeln och byt den sedan.", { warn: T("Name the wrong disk and you take out the only good half. Compare the serial number (lsblk -o NAME,SERIAL) with the label on the disk.", "Anger du fel disk tar du bort den enda hela halvan. Jämför serienumret (lsblk -o NAME,SERIAL) med etiketten på disken.") }),
      step(["lsblk -o NAME,SIZE,MODEL,SERIAL", "sfdisk --dump /dev/sda | sed -e '/^label-id:/d' -e 's/, uuid=[0-9A-F-]*//' | sfdisk /dev/sdb"], "Copies the partition layout from the good disk (sda) to the new, empty one (sdb), with new identifiers.", "Kopierar partitionslayouten från den hela disken (sda) till den nya, tomma (sdb), med nya identiteter.", { warn: T("Overwrites the partition table of the disk that is named last. Swapped names destroy the disk that still works. Compare serial numbers first.", "Skriver över partitionstabellen på disken som står sist. Förväxlade namn förstör disken som fortfarande fungerar. Jämför serienumren först.") }),
      step([`mdadm --manage /dev/md0 --add ${f.rootPart.replace("sda", "sdb")}`, "cat /proc/mdstat"], "Adds the new half and shows the rebuild.", "Lägger till den nya halvan och visar ombyggnaden.", { warn: T("Everything on the added partition is overwritten. Until the rebuild is done, one more disk failure loses the data.", "Allt på partitionen som läggs till skrivs över. Tills ombyggnaden är klar räcker ett diskfel till för att förlora allt.") }),
      ...(cfg.fw === "bios" ? [step("grub-install --target=i386-pc /dev/sdb", "The new disk needs boot code too.", "Den nya disken behöver också startkod.")] : [])],
    prevent: T(`Set MAILADDR in ${f.debian ? "/etc/mdadm/mdadm.conf" : "/etc/mdadm.conf"} so that mdadm --monitor can tell you, and test it. RAID is not a backup, and the EFI system partition is usually on one disk only.`, `Sätt MAILADDR i ${f.debian ? "/etc/mdadm/mdadm.conf" : "/etc/mdadm.conf"} så att mdadm --monitor kan larma, och prova att det fungerar. RAID är ingen backup, och EFI-systempartitionen finns oftast bara på en disk.`),
    src: ["mdadm", "sfdisk", "raid1-c"],
  }),
  noinit: (cfg, f) => ({
    why: T("The root file system was mounted, but what should take over is missing. Here an interrupted upgrade damaged /usr. A root= that points to the wrong partition looks the same.", "Rotfilsystemet monterades, men det som ska ta över saknas. Här har en avbruten uppgradering skadat /usr. Ett root= som pekar på fel partition ser likadant ut."),
    diagnose: [step(f.systemdInitrd ? ["ls -l /sysroot", "ls -l /sysroot/sbin/init"] : ["ls -l /root", "ls -l /root/sbin/init"], f.systemdInitrd ? "The real root is at /sysroot in this initramfs. Does it look like the right partition?" : "The real root is at /root in this initramfs. Does it look like the right partition?", f.systemdInitrd ? "Det riktiga rotfilsystemet ligger på /sysroot i den här initramfs. Ser det ut som rätt partition?" : "Det riktiga rotfilsystemet ligger på /root i den här initramfs. Ser det ut som rätt partition?"),
      step("grep -o 'init=[^ ]*' /proc/cmdline", "Did someone leave an init= on the command line?", "Har någon lämnat kvar ett init= på kommandoraden?")],
    repair: [step([], "From live media: copy anything important that is not in a backup before you change the disk.", "Från live-mediet: kopiera sådant som är viktigt och inte finns i backup innan du ändrar på disken."),
      f.debian
        ? step(["dpkg --configure -a", "apt install --reinstall systemd systemd-sysv", "dpkg --verify"], "If the chroot starts: finish the upgrade and list files that differ from their packages.", "Om chroot går att starta: slutför uppgraderingen och lista filer som avviker från sina paket.", live)
        : step("pacman --sysroot /mnt -S base systemd", "Run from the live system, not in the chroot: installs the packages with the live system's pacman.", "Kör från live-systemet, inte i chroot: installerar paketen med live-systemets pacman."),
      ...(f.debian ? [] : [step(["pacman -S linux", ...rebuildMenu(cfg)], "When the chroot starts again: install the kernel too. Its hook writes the initramfs and needs /proc, which arch-chroot mounts.", "När chroot går att starta igen: installera kärnan också. Dess krok skriver initramfs och behöver /proc, som arch-chroot monterar.", live)]),
      step([], "If /usr is too damaged for that, restore the system from backup.", "Om /usr är för skadat för det: återställ systemet från backup.")],
    prevent: T("Do not cut the power during upgrades; run them in tmux or screen over SSH. A snapshot before each upgrade makes this a two-minute repair.", "Bryt inte strömmen under uppgraderingar, och kör dem i tmux eller screen över SSH. En ögonblicksbild före varje uppgradering gör det här till en reparation på två minuter."),
    src: ["initramfs-tools", "switch-root", "pacman-sysroot"],
  }),
  cycle: () => ({
    why: T("prepare-data.service must run before local-fs.target. But an ordinary service automatically starts after basic.target, which comes after local-fs.target. A before B before A cannot be ordered, so systemd drops one of the jobs. Which one can differ from boot to boot.", "prepare-data.service ska köras före local-fs.target. Men en vanlig tjänst startar automatiskt efter basic.target, som kommer efter local-fs.target. A före B före A går inte att ordna, så systemd stryker ett av jobben. Vilket kan skilja från start till start."),
    diagnose: [step("journalctl -b -g 'ordering cycle'", "Shows the chain and which job was dropped. The wording varies between versions.", "Visar kedjan och vilket jobb som ströks. Ordalydelsen varierar mellan versioner."),
      step(["systemctl cat prepare-data.service", "systemctl show -p Before,After,DefaultDependencies prepare-data.service"], "Shows the file and the orderings that were added automatically.", "Visar filen och de ordningar som har lagts till automatiskt."),
      step("systemd-analyze verify /etc/systemd/system/prepare-data.service", "Loads the unit and reports problems, cycles included.", "Läser in enheten och rapporterar problem, även cykler.")],
    repair: [step("systemctl edit prepare-data.service", "Add a drop-in with these lines: [Unit], DefaultDependencies=no, Conflicts=shutdown.target, Before=shutdown.target. Then the unit no longer waits for basic.target.", "Lägg till en drop-in med raderna [Unit], DefaultDependencies=no, Conflicts=shutdown.target, Before=shutdown.target. Då väntar enheten inte längre på basic.target."),
      step(["systemd-analyze verify /etc/systemd/system/prepare-data.service", "systemctl reboot"], "Check, then restart to see that the message is gone.", "Kontrollera, och starta om för att se att meddelandet är borta.")],
    prevent: T("Only units that belong to early boot should be ordered before local-fs.target or sysinit.target. Try the dependency explorer below: the example is there.", "Bara enheter som hör till den tidiga starten ska ordnas före local-fs.target eller sysinit.target. Prova beroendeutforskaren nedan: exemplet finns där."),
    src: ["transaction-c", "unit5", "service5", "analyze"],
  }),
  sbmodule: (cfg, f) => ({
    why: f.debian
      ? T("When Secure Boot is on, Debian's kernel turns on lockdown, and then only modules signed with a trusted key are loaded. A module built on this machine by DKMS is signed with a local key that nobody has approved.", "När Secure Boot är på slår Debians kärna på lockdown, och då läses bara moduler som är signerade med en betrodd nyckel in. En modul som DKMS har byggt på datorn är signerad med en lokal nyckel som ingen har godkänt.")
      : T("On Arch, Secure Boot alone does not stop modules. Here module.sig_enforce=1 is on the command line, and then the kernel refuses modules it has no key for, such as those built by DKMS.", "På Arch stoppar Secure Boot i sig inga moduler. Här finns module.sig_enforce=1 på kommandoraden, och då vägrar kärnan moduler den saknar nyckel till, till exempel sådana som DKMS har byggt."),
    diagnose: [step(["journalctl -b -k -g 'lockdown|unsigned|rejected'", "systemctl status systemd-modules-load.service"], "Which module was refused, and why?", "Vilken modul nekades, och varför?"),
      step("modinfo -F signer example_dkms", "Who signed it? No answer means nobody. (example_dkms stands for your module.)", "Vem har signerat den? Inget svar betyder ingen. (example_dkms står för din modul.)"),
      step(f.debian ? "mokutil --test-key /var/lib/dkms/mok.pub" : "cat /sys/kernel/security/lockdown", f.debian ? "Is DKMS's key already enrolled in shim?" : "The word in square brackets is the lockdown level.", f.debian ? "Är DKMS nyckel redan inlagd i shim?" : "Ordet inom hakparentes är lockdown-nivån.")],
    repair: f.debian
      ? [step(["mokutil --import /var/lib/dkms/mok.pub", "systemctl reboot"], "Asks shim to enrol DKMS's key. Choose a one-time password, and at the next boot choose Enroll MOK in the blue menu. You need the console for that.", "Ber shim att lägga in DKMS nyckel. Välj ett engångslösenord, och välj Enroll MOK i den blå menyn vid nästa start. Till det behövs konsolen.", { warn: T("After this the machine trusts everything signed with that key. The private half is on the same disk, so root on this machine can then load any module.", "Efter det här litar datorn på allt som är signerat med den nyckeln. Den privata halvan ligger på samma disk, så root på datorn kan då läsa in vilken modul som helst.") }),
        step(["dkms status", "modprobe example_dkms"], "Afterwards: is the module built for this kernel, and does it load?", "Efteråt: är modulen byggd för den här kärnan, och går den att läsa in?")]
      : [step([`nano ${cmdlineFile(cfg)}`, ...rebuildMenu(cfg)], "Either remove module.sig_enforce=1, or use only modules that come signed with the kernel package.", "Ta antingen bort module.sig_enforce=1, eller använd bara moduler som följer med kärnpaketet och är signerade.", { warn: T("Without the parameter root can load any module. Decide whether you need the protection or the module.", "Utan parametern kan root läsa in vilken modul som helst. Avgör om du behöver skyddet eller modulen.") })],
    prevent: T("Prefer drivers that are part of the kernel. After each kernel upgrade, check that the extra modules were built before you restart.", "Välj hellre drivrutiner som ingår i kärnan. Kontrollera efter varje kärnuppgradering att de extra modulerna byggdes innan du startar om."),
    src: ["lockdown", "module-signing", "debian-sb", "mokutil"],
  }),
  fstab: () => ({
    why: T("/etc/fstab lists a file system that is not there: a removed disk or a mistyped UUID. Without nofail every local file system in fstab is required, so after 90 seconds local-fs.target fails and systemd goes to emergency mode.", "/etc/fstab har med ett filsystem som inte finns: en borttagen disk eller ett felskrivet UUID. Utan nofail är varje lokalt filsystem i fstab ett krav, så efter 90 sekunder misslyckas local-fs.target och systemd går till nödläget."),
    diagnose: [step(["systemctl --failed", "journalctl -xb -p err"], "Log in with the root password. Which mount failed?", "Logga in med root-lösenordet. Vilken montering misslyckades?"),
      step(["findmnt --verify --verbose", "blkid"], "Checks fstab and shows which UUIDs really exist.", "Kontrollerar fstab och visar vilka UUID som finns på riktigt.")],
    repair: [step(["mount -o remount,rw /", "cp /etc/fstab /etc/fstab.bak"], "Make the root file system writable if it is not, and save a copy.", "Gör rotfilsystemet skrivbart om det inte är det, och spara en kopia."),
      step(["nano /etc/fstab", "findmnt --verify", "systemctl daemon-reload", "mount -a"], `Correct UUID=${DATA_UUID}, or add nofail,x-systemd.device-timeout=10s to the options. Then check, and mount everything.`, `Rätta UUID=${DATA_UUID}, eller lägg till nofail,x-systemd.device-timeout=10s bland flaggorna. Kontrollera sedan och montera allt.`),
      step("systemctl reboot", "Restart and see that it holds.", "Starta om och se att det håller."),
      step([], "If the root account is locked you cannot log in here. Then use live media and edit the file from there.", "Om root-kontot är låst går det inte att logga in här. Använd då ett live-medium och redigera filen därifrån.")],
    prevent: T("Put nofail on everything the system can live without. After each change: findmnt --verify, then mount -a, before you restart.", "Sätt nofail på allt som systemet klarar sig utan. Efter varje ändring: findmnt --verify och sedan mount -a, innan du startar om."),
    src: ["fstab5", "mount5", "findmnt", "special"],
  }),
  service: (_cfg, f) => ({
    why: T("A line in /etc/ssh/sshd_config is wrong, so the SSH server refuses to start. The boot goes on: a failed service only stops the units that require it. You notice when you cannot connect.", "En rad i /etc/ssh/sshd_config är fel, så SSH-servern vägrar starta. Starten går vidare: en tjänst som misslyckas stoppar bara de enheter som kräver den. Du märker det när du inte kan ansluta."),
    diagnose: [step(["systemctl --failed", `systemctl status ${f.ssh}`, `journalctl -b -u ${f.ssh}`], "At the console: which unit failed, and what did it say?", "Vid konsolen: vilken enhet misslyckades, och vad sade den?"),
      step("sshd -t", "Checks the configuration and names the file and line. No output means that it is correct.", "Kontrollerar konfigurationen och anger fil och rad. Ingen utskrift betyder att den är korrekt.")],
    repair: [step(["cp /etc/ssh/sshd_config /etc/ssh/sshd_config.bak", "nano /etc/ssh/sshd_config"], "Save a copy and correct the line.", "Spara en kopia och rätta raden."),
      step(`sshd -t && systemctl restart ${f.ssh}`, "Restarts only if the check passes. Then log in from another window before you close this one.", "Startar om bara om kontrollen går igenom. Logga sedan in från ett annat fönster innan du stänger det här.")],
    prevent: T("Always run sshd -t before a restart, keep one session open, and know how to reach the console (keyboard, IPMI or the hosting provider's web console).", "Kör alltid sshd -t före en omstart, ha en session öppen och ta reda på hur du når konsolen (tangentbord, IPMI eller leverantörens webbkonsol)."),
    src: ["ssh-unit", "systemctl", "unit5"],
  }),
  rofs: (_cfg, f) => ({
    why: T("The disk returned errors, and ext4 switched the file system to read-only to protect what is there. The system runs, but nothing can be saved: services fail, logs stop.", "Disken gav fel, och ext4 gjorde filsystemet skrivskyddat för att skydda det som finns. Systemet kör men inget kan sparas: tjänster misslyckas och loggar stannar."),
    diagnose: [step("findmnt -no OPTIONS /", "Does the list start with ro?", "Börjar listan med ro?"),
      step(["journalctl -k -b -p err", "smartctl -a /dev/sda"], "Is it the disk (I/O error) or only the file system? (smartctl is in smartmontools.)", "Är det disken (I/O error) eller bara filsystemet? (smartctl finns i smartmontools.)")],
    repair: [step([], "Copy important data to another machine first. A failing disk can stop at any moment.", "Kopiera viktiga data till en annan dator först. En disk på väg att gå sönder kan stanna när som helst.", { warn: T("Do not force the file system back to read-write before it has been checked. That can turn a small error into a large one.", "Tvinga inte tillbaka filsystemet till skrivbart läge innan det är kontrollerat. Det kan göra ett litet fel stort.") }),
      step([`e2fsck -fn ${f.rootDev}`], "From live media, with the file system not mounted: shows what is wrong and changes nothing.", "Från live-mediet, med filsystemet avmonterat: visar vad som är fel och ändrar inget."),
      step([`e2fsck -f ${f.rootDev}`], "Then repair. Answer the questions one by one, and look in lost+found afterwards.", "Reparera sedan. Svara på frågorna en i taget och titta i lost+found efteråt.", { warn: T("Never run a repair on a mounted file system. If the disk itself is failing, replace it and restore instead.", "Kör aldrig en reparation på ett monterat filsystem. Om själva disken är på väg att gå sönder: byt den och återställ i stället.") })],
    prevent: T("Backups that are tested, smartd that sends mail, and an alarm when / becomes read-only.", "Backuper som är provade, smartd som skickar mejl och ett larm när / blir skrivskyddat."),
    src: ["ext4-c", "e2fsck", "findmnt"],
  }),
  netwait: (_cfg, f) => ({
    why: T("example-app.service asks for network-online.target. That pulls in a service that waits until every managed network interface is configured, here also a port without a cable. It gives up after 120 seconds. The login prompt does not wait, but the boot is not finished until then. The example machine uses systemd-networkd; with NetworkManager the service is NetworkManager-wait-online.service.", "example-app.service ber om network-online.target. Det drar in en tjänst som väntar tills varje nätverkskort är konfigurerat, här också en port utan kabel. Den ger upp efter 120 sekunder. Inloggningen väntar inte, men starten är inte klar förrän då. Exempeldatorn använder systemd-networkd; med NetworkManager heter tjänsten NetworkManager-wait-online.service."),
    diagnose: [step(["systemd-analyze", "systemd-analyze blame", "systemd-analyze critical-chain"], "Total time, slowest units, and the chain that decided it.", "Total tid, långsammaste enheterna och kedjan som avgjorde."),
      step(["networkctl", "systemctl list-dependencies --reverse network-online.target"], "Which interface is not ready, and who asked to wait?", "Vilket nätverkskort är inte klart, och vem bad om att få vänta?")],
    repair: [step("nano /etc/systemd/network/20-unused.network", "For a port that is not always used: put RequiredForOnline=no under [Link] in its .network file (the name is an example).", "För en port som inte alltid används: sätt RequiredForOnline=no under [Link] i dess .network-fil (namnet är ett exempel)."),
      step(`systemctl edit ${f.network}`, "Or let one ready interface be enough. In the drop-in: [Service], then an empty ExecStart=, then ExecStart=/usr/lib/systemd/systemd-networkd-wait-online --any", "Eller låt det räcka att ett kort är klart. I drop-in-filen: [Service], sedan ett tomt ExecStart=, sedan ExecStart=/usr/lib/systemd/systemd-networkd-wait-online --any")],
    prevent: T("A server that listens on all addresses does not need network-online.target. Use it only for programs that must reach the network when they start, and better still teach them to try again.", "En server som lyssnar på alla adresser behöver inte network-online.target. Använd det bara för program som måste nå nätet när de startar, och lär dem hellre att försöka igen."),
    src: ["wait-online", "network-online", "network5", "analyze"],
  }),
};

/** Everything about a fault on a machine: { why, diagnose, repair, prevent, src }. */
export function repairOf(id, cfg) {
  if (!Object.hasOwn(BUILD, id)) throw new RangeError("unknown fault");
  return BUILD[id](cfg, facts(cfg));
}
export const EXAMPLE_IDS = Object.freeze({ LUKS_UUID, ROOT_UUID, DATA_UUID });

/** Notes for the steps that open the installed system from live media. */
export const CHROOT_NOTES = Object.freeze({
  find: T("Find the partitions. The names here (sda, sda2 …) are examples.", "Hitta partitionerna. Namnen här (sda, sda2 …) är exempel."),
  raid: T("Start the array.", "Starta spegeln."),
  luks: T("Unlock the encrypted partition. Use the name from /etc/crypttab or the kernel command line, or the initramfs may be built wrong.", "Lås upp den krypterade partitionen. Använd namnet i /etc/crypttab eller på kärnans kommandorad, annars kan initramfs byggas fel."),
  lvm: T("Activate the logical volumes.", "Aktivera de logiska volymerna."),
  root: T("Mount the root file system.", "Montera rotfilsystemet."),
  boot: T("Mount /boot. Forgotten, everything is written to the wrong place.", "Montera /boot. Glöms det skrivs allt på fel ställe."),
  esp: T("Mount the EFI system partition.", "Montera EFI-systempartitionen."),
  bind: T("Lend the live system's /dev, /proc, /sys and /run.", "Låna ut live-systemets /dev, /proc, /sys och /run."),
  chroot: T("Now the commands work on the installed system.", "Nu gäller kommandona det installerade systemet."),
  archchroot: T("Does the bind mounts and the chroot in one step. Commands now work on the installed system.", "Gör bindmonteringarna och chroot i ett steg. Nu gäller kommandona det installerade systemet."),
});
