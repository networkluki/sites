// The fstab reader: explains one line of /etc/fstab, what systemd makes of it and what happens at
// boot if the disk is missing. A strict local parser; nothing is sent anywhere. Pure functions.
// Rules: fstab(5), mount(8), systemd.mount(5).
const T = (en, sv) => Object.freeze({ en, sv });
export const MAX_LINE = 1000;

/** \040 and friends → the character, as getmntent does. Only the escapes that fstab(5) needs. */
export const unescape = (text) => text.replace(/\\([0-3][0-7]{2})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));

/** The mount unit's name for a path, as "systemd-escape --path --suffix=mount" makes it. */
export function unitName(path, suffix = "mount") {
  const clean = path.split("/").filter((p) => p && p !== ".").join("/");
  if (!clean) return `-.${suffix}`;
  let out = "";
  const bytes = new TextEncoder().encode(clean);
  bytes.forEach((b, i) => {
    const c = String.fromCharCode(b);
    if (c === "/") out += "-";
    else if (/[A-Za-z0-9:_]/.test(c) || (c === "." && i > 0)) out += c;
    else out += `\\x${b.toString(16).padStart(2, "0")}`;
  });
  return `${out}.${suffix}`;
}
const NETWORK_TYPES = ["afs", "ceph", "cifs", "smb3", "smbfs", "sshfs", "ncpfs", "ncp", "nfs", "nfs4", "gfs", "gfs2", "glusterfs", "pvfs2", "ocfs2", "lustre", "davfs"]; // as in systemd
const isNetwork = (type) => NETWORK_TYPES.includes(type.replace(/^fuse\./, ""));
const VIRTUAL = ["tmpfs", "proc", "sysfs", "devpts", "devtmpfs", "overlay", "none", "bind", "cgroup2", "debugfs", "tracefs", "hugetlbfs", "efivarfs"];
const TYPES = {
  ext4: T("ext4, the usual Linux file system", "ext4, det vanliga filsystemet i Linux"),
  xfs: T("XFS; it is checked with xfs_repair, not at boot", "XFS; kontrolleras med xfs_repair, inte vid start"),
  btrfs: T("Btrfs; it is checked with btrfs scrub, not at boot", "Btrfs; kontrolleras med btrfs scrub, inte vid start"),
  vfat: T("FAT, used for the EFI system partition; it has no owners or permissions of its own", "FAT, används för EFI-systempartitionen; saknar egna ägare och rättigheter"),
  swap: T("swap space, not a file system", "växlingsutrymme, inget filsystem"),
  tmpfs: T("a file system in memory; empty after each boot", "ett filsystem i minnet; tomt efter varje start"),
  nfs: T("a network share (NFS)", "en nätverksdelning (NFS)"),
  nfs4: T("a network share (NFS version 4)", "en nätverksdelning (NFS version 4)"),
  cifs: T("a Windows or Samba share", "en Windows- eller Samba-delning"),
  none: T("no type of its own; used for bind mounts", "ingen egen typ; används för bind-monteringar"),
  auto: T("mount finds out the type itself", "mount tar själv reda på typen"),
};
export const OPTIONS = Object.freeze({
  defaults: T("The usual settings: rw, suid, dev, exec, auto, nouser and async.", "De vanliga inställningarna: rw, suid, dev, exec, auto, nouser och async."),
  rw: T("Can be read and written.", "Går att läsa och skriva."),
  ro: T("Read-only.", "Skrivskyddat."),
  nofail: T("The boot goes on without waiting, also if the disk is missing.", "Starten går vidare utan att vänta, även om disken saknas."),
  noauto: T("Not mounted at boot, only on request.", "Monteras inte vid start, bara på begäran."),
  auto: T("Mounted at boot (the default).", "Monteras vid start (standard)."),
  _netdev: T("Needs the network: wait for it before mounting.", "Behöver nätverket: vänta på det före monteringen."),
  noatime: T("Does not write down when files were last read. Saves writes.", "Skriver inte ned när filer senast lästes. Sparar skrivningar."),
  relatime: T("Writes down the last read only now and then (the kernel's default).", "Skriver ned senaste läsning bara då och då (kärnans standard)."),
  nosuid: T("setuid programs on this file system get no extra rights.", "setuid-program på filsystemet får inga extra rättigheter."),
  nodev: T("Device files on this file system do not work.", "Enhetsfiler på filsystemet fungerar inte."),
  noexec: T("Programs on this file system cannot be run directly.", "Program på filsystemet kan inte köras direkt."),
  user: T("Ordinary users may mount it. Implies noexec, nosuid and nodev.", "Vanliga användare får montera det. Medför noexec, nosuid och nodev."),
  users: T("Any user may mount and unmount it. Implies noexec, nosuid and nodev.", "Alla användare får montera och avmontera det. Medför noexec, nosuid och nodev."),
  bind: T("Shows a folder that already exists in one more place.", "Visar en mapp som redan finns på ännu en plats."),
  discard: T("Tells an SSD at once which blocks are free. A weekly fstrim is often preferred.", "Talar direkt om för en SSD vilka block som är lediga. Ofta är fstrim varje vecka bättre."),
  sync: T("Every write goes to the disk at once. Safe but slow.", "Varje skrivning går till disken direkt. Säkert men långsamt."),
  sw: T("An old habit on swap lines; it does nothing.", "En gammal vana på swap-rader; gör inget."),
  "errors=": T("What ext4 does after an error: continue, remount-ro (read-only) or panic.", "Vad ext4 gör efter ett fel: continue, remount-ro (skrivskyddat) eller panic."),
  "umask=": T("Permissions taken away from all files, for file systems without their own.", "Rättigheter som tas bort från alla filer, för filsystem utan egna."),
  "fmask=": T("Permissions taken away from files.", "Rättigheter som tas bort från filer."),
  "dmask=": T("Permissions taken away from folders.", "Rättigheter som tas bort från mappar."),
  "uid=": T("Owner of all files, for file systems without owners.", "Ägare till alla filer, för filsystem utan ägare."),
  "gid=": T("Group of all files, for file systems without owners.", "Grupp för alla filer, för filsystem utan ägare."),
  "mode=": T("Permissions of the top folder.", "Rättigheter på översta mappen."),
  "size=": T("The largest size of a tmpfs.", "Största storleken på ett tmpfs."),
  "subvol=": T("The Btrfs subvolume to mount.", "Btrfs-delvolymen som ska monteras."),
  "compress=": T("Btrfs compression.", "Btrfs-komprimering."),
  "pri=": T("Priority among several swap areas.", "Prioritet bland flera swap-utrymmen."),
  "credentials=": T("File with the user name and password. Let only root read it.", "Fil med användarnamn och lösenord. Låt bara root läsa den."),
  "x-systemd.device-timeout=": T("How long to wait for the disk (otherwise 90 s).", "Hur länge systemd väntar på disken (annars 90 s)."),
  "x-systemd.mount-timeout=": T("How long the mount command may take.", "Hur lång tid mount-kommandot får ta."),
  "x-systemd.automount": T("Mounted when somebody opens the folder. The boot does not wait.", "Monteras när någon öppnar mappen. Starten väntar inte."),
  "x-systemd.idle-timeout=": T("Unmount again after this long without use (with automount).", "Avmontera igen efter så här lång tid utan användning (med automount)."),
  "x-systemd.requires=": T("Needs this unit first.", "Behöver den här enheten först."),
  "x-systemd.after=": T("Mount after this unit.", "Montera efter den här enheten."),
  "x-systemd.before=": T("Mount before this unit.", "Montera före den här enheten."),
  "x-systemd.growfs": T("Grow the file system to fill its partition.", "Låt filsystemet växa så att det fyller partitionen."),
  "x-systemd.makefs": T("Create the file system if the device is empty.", "Skapa filsystemet om enheten är tom."),
  "x-initrd.mount": T("Already mounted in the initramfs.", "Monteras redan i initramfs."),
});
const optionText = (name, value) => {
  if (value === null) return Object.hasOwn(OPTIONS, name) ? OPTIONS[name] : null;
  return Object.hasOwn(OPTIONS, `${name}=`) ? OPTIONS[`${name}=`] : null;
};

function source(spec, type) {
  const m = /^(UUID|LABEL|PARTUUID|PARTLABEL)=(.*)$/.exec(spec);
  if (m) {
    return {
      UUID: T("The file system with this UUID, wherever the disk is connected. It changes if the disk is formatted again.", "Filsystemet med det här UUID:t, var disken än är ansluten. Det ändras om disken formateras om."),
      LABEL: T("The file system with this label. Two disks with the same label cause trouble.", "Filsystemet med den här etiketten. Två diskar med samma etikett ställer till problem."),
      PARTUUID: T("The partition with this identifier in the partition table. It survives formatting.", "Partitionen med den här identiteten i partitionstabellen. Den överlever en formatering."),
      PARTLABEL: T("The partition with this name in the GPT partition table.", "Partitionen med det här namnet i GPT-tabellen."),
    }[m[1]];
  }
  if (isNetwork(type)) return T("A share on another computer.", "En delning på en annan dator.");
  if (/^\/dev\/(sd|vd|nvme|hd|xvd|mmcblk)/.test(spec)) return T("A device name. It can change when disks are added or moved.", "Ett enhetsnamn. Det kan ändras när diskar läggs till eller flyttas.");
  if (/^\/dev\/(mapper|md|vg|disk)/.test(spec) || spec.startsWith("/dev/")) return T("A device with a fixed name (LVM, LUKS, RAID or a link made by udev).", "En enhet med fast namn (LVM, LUKS, RAID eller en länk som udev skapar).");
  if (spec.startsWith("/")) return T("A file or folder on a file system that is already mounted.", "En fil eller mapp på ett filsystem som redan är monterat.");
  return T("A name only; this type has no device.", "Bara ett namn; den här typen har ingen enhet.");
}

/**
 * Reads one line. Returns { kind: "empty" | "comment" | "error" | "entry", error?, fields?, options?,
 * unit?, effect?, warnings? }. effect: "required" | "wanted" | "manual" | "automount" | "root" | "swap".
 */
export function explainFstab(input) {
  const line = typeof input === "string" ? input.trim() : "";
  if (!line) return { kind: "empty" };
  if (line.length > MAX_LINE) return { kind: "error", error: T(`The line is longer than ${MAX_LINE} characters.`, `Raden är längre än ${MAX_LINE} tecken.`) };
  if (/[\r\n]/.test(line)) return { kind: "error", error: T("Paste one line at a time.", "Klistra in en rad i taget.") };
  if (line.startsWith("#")) return { kind: "comment" };
  const parts = line.split(/[ \t]+/);
  if (parts.length < 3) return { kind: "error", error: T(`Only ${parts.length} of the fields are there. At least device, folder and type are needed.`, `Bara ${parts.length} av fälten finns. Minst enhet, mapp och typ behövs.`) };
  if (parts.length > 6 && !parts[6].startsWith("#")) return { kind: "error", error: T("More than six fields. A space inside a path must be written \\040.", "Fler än sex fält. Ett mellanslag i en sökväg måste skrivas \\040.") };
  const [rawSpec, rawDir, type, opts = "defaults", freq = "0", pass = "0"] = parts;
  const spec = unescape(rawSpec).replace(/^([A-Z]+)="(.*)"$/, "$1=$2");
  const dir = unescape(rawDir);
  if (!/^\d+$/.test(freq) || !/^\d+$/.test(pass)) return { kind: "error", error: T("The last two fields must be numbers.", "De två sista fälten måste vara siffror.") };
  const swap = type === "swap";
  if (!swap && !dir.startsWith("/")) return { kind: "error", error: T("The folder must be a full path that begins with /.", "Mappen måste vara en fullständig sökväg som börjar med /.") };

  const options = opts.split(",").filter(Boolean).map((raw) => {
    const at = raw.indexOf("=");
    const name = at < 0 ? raw : raw.slice(0, at);
    const value = at < 0 ? null : raw.slice(at + 1);
    return { raw, name, value, text: optionText(name, value) };
  });
  const has = (name) => options.some((o) => o.name === name);
  const network = has("_netdev") || isNetwork(type);
  const virtual = VIRTUAL.includes(type) || has("bind") || has("rbind");
  // noauto and auto: the last one counts, and automount makes both irrelevant.
  const autos = options.filter((o) => o.name === "auto" || o.name === "noauto");
  const noauto = autos.length > 0 && autos.at(-1).name === "noauto";
  const effect = !swap && dir === "/" ? "root" : has("x-systemd.automount") && !swap ? "automount" : noauto ? "manual" : has("nofail") ? "wanted" : swap ? "swap" : "required";

  const warnings = [];
  const uuid = /^UUID=(.*)$/.exec(spec)?.[1];
  if (uuid !== undefined) {
    if (/^[0-9a-f-]{36}$/i.test(uuid) && uuid !== uuid.toLowerCase()) warnings.push(T("Write a long UUID in lower case. It is compared as text.", "Skriv ett långt UUID med små bokstäver. Det jämförs som text."));
    else if (!/^([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|[0-9A-F]{4}-[0-9A-F]{4}|[0-9A-F]{16})$/i.test(uuid)) warnings.push(T("This does not look like a UUID. Compare with blkid.", "Det här ser inte ut som ett UUID. Jämför med blkid."));
  }
  if (/^\/dev\/(sd|hd|vd|xvd)[a-z]/.test(spec)) warnings.push(T("Use UUID= instead: /dev/sda can be another disk after the next boot.", "Använd UUID= i stället: /dev/sda kan vara en annan disk efter nästa start."));
  if (effect === "required" && !virtual && dir !== "/usr" && dir !== "/var") warnings.push(network
    ? T("Without nofail the boot reports an error if the server does not answer.", "Utan nofail blir det fel vid starten om servern inte svarar.")
    : T("Without nofail a missing disk stops the boot in emergency mode. Add nofail if the system can do without it.", "Utan nofail stoppar en saknad disk starten i nödläget. Lägg till nofail om systemet klarar sig utan den."));
  if (network && Number(pass) > 0) warnings.push(T("A network share cannot be checked. Set the last field to 0.", "En nätverksdelning kan inte kontrolleras. Sätt sista fältet till 0."));
  if (dir === "/" && !swap && Number(pass) !== 1 && !["btrfs", "xfs", "tmpfs", "overlay", "nfs", "nfs4"].includes(type)) warnings.push(T("The root file system should have 1 in the last field.", "Rotfilsystemet ska ha 1 i sista fältet."));
  if (options.some((o) => o.name === "password" || o.name === "pass")) warnings.push(T("Every user can read /etc/fstab. Put the password in a file and use credentials=.", "Alla användare kan läsa /etc/fstab. Lägg lösenordet i en fil och använd credentials=."));
  for (const o of options) if (/^x-systemd\.(device|mount|idle)-timeout$/.test(o.name) && !/^\d+(\.\d+)?\s*(ms|s|sec|min|m|h)?$/.test(o.value ?? "")) warnings.push(T(`The time in ${o.raw} is not understood. Write for example 10s or 2min.`, `Tiden i ${o.raw} går inte att förstå. Skriv till exempel 10s eller 2min.`));
  if (swap && !["none", "swap"].includes(dir)) warnings.push(T("For swap the folder field should be none.", "För swap ska mappfältet vara none."));

  return {
    kind: "entry", network, effect, options, warnings, virtual,
    unit: swap ? unitName(spec.startsWith("/") ? spec : `/dev/disk/by-${spec.split("=")[0].toLowerCase()}/${spec.split("=")[1] ?? ""}`, "swap") : unitName(dir),
    fields: {
      spec: { raw: rawSpec, text: source(spec, type) },
      dir: { raw: rawDir, text: swap ? T("Swap space is not mounted in a folder.", "Växlingsutrymme monteras inte i någon mapp.") : dir === "/" ? T("The root file system.", "Rotfilsystemet.") : T(`The folder where it appears${dir === rawDir ? "" : `: ${dir}`}.`, `Mappen där det syns${dir === rawDir ? "" : `: ${dir}`}.`) },
      type: { raw: type, text: Object.hasOwn(TYPES, type) ? TYPES[type] : T("A file system type this reader has no words for.", "En filsystemstyp som läsaren saknar ord för.") },
      opts: { raw: parts[3] ?? "", text: T("Options, explained below.", "Flaggor, förklaras nedan.") },
      freq: { raw: parts[4] ?? "", text: Number(freq) ? T("Used by the old backup program dump. Hardly anyone needs it.", "Används av det gamla backupprogrammet dump. Behövs nästan aldrig.") : T("0: not used by the old backup program dump.", "0: används inte av det gamla backupprogrammet dump.") },
      pass: { raw: parts[5] ?? "", text: Number(pass) === 0 ? T("0: no file system check at boot.", "0: ingen kontroll av filsystemet vid start.") : Number(pass) === 1 ? T("1: checked at boot; meant for the root file system.", "1: kontrolleras vid start; avsett för rotfilsystemet.") : T(`${pass}: checked at boot, after the root file system.`, `${pass}: kontrolleras vid start, efter rotfilsystemet.`) },
    },
  };
}
/** What systemd does with the entry, as text. */
export function effectText(r) {
  const target = r.network ? "remote-fs.target" : "local-fs.target";
  return {
    required: r.network
      ? T(`Required by ${target}. If it cannot be mounted, that target fails, but login still works.`, `Krävs av ${target}. Går det inte att montera misslyckas det målet, men inloggningen fungerar ändå.`)
      : r.virtual
        ? T(`Required by ${target}. If it cannot be mounted, the boot ends in emergency mode.`, `Krävs av ${target}. Går det inte att montera slutar starten i nödläget.`)
        : T(`Required by ${target}. If the disk is missing, systemd waits 90 seconds (or x-systemd.device-timeout) and the boot ends in emergency mode.`, `Krävs av ${target}. Saknas disken väntar systemd 90 sekunder (eller x-systemd.device-timeout), och starten slutar i nödläget.`),
    wanted: T(`Wanted by ${target}, not required. The boot does not wait for it, and goes on if it is missing.`, `Önskas av ${target}, men är inget krav. Starten väntar inte på det och går vidare om det saknas.`),
    manual: T("Not part of the boot. Mount it with mount or systemctl start.", "Ingår inte i starten. Montera med mount eller systemctl start."),
    automount: T("systemd only watches the folder at boot. The mount happens when somebody opens it, and only that program has to wait.", "Vid start bevakar systemd bara mappen. Monteringen sker när någon öppnar den, och bara det programmet får vänta."),
    root: T("The initramfs has already mounted the root file system. Afterwards systemd-remount-fs.service applies the options on this line.", "Initramfs har redan monterat rotfilsystemet. Efteråt tillämpar systemd-remount-fs.service flaggorna på den här raden."),
    swap: T("Required by swap.target. If the device is missing, systemd waits 90 seconds, reports an error, and the boot goes on.", "Krävs av swap.target. Saknas enheten väntar systemd 90 sekunder, rapporterar ett fel, och starten går vidare."),
  }[r.effect];
}
export const FSTAB_SAMPLES = Object.freeze({
  data: "UUID=c0ffee00-2222-4333-8444-555566667777 /srv/data ext4 defaults,nofail,x-systemd.device-timeout=10s 0 2",
  risky: "/dev/sdb1 /srv/data ext4 defaults 0 2",
  esp: "UUID=A1B2-C3D4 /boot/efi vfat umask=0077 0 1",
  nfs: "files.example:/export/home /home nfs4 _netdev,x-systemd.automount,x-systemd.idle-timeout=10min 0 0",
  space: "LABEL=Photos /srv/my\\040photos xfs noatime,nofail 0 0",
});
