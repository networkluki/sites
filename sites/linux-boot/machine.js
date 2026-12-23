// The example computer: its choices, which of them fit together, and everything that follows from
// them (paths, devices, kernel command line, repair commands). Pure data and functions.
export const OPTIONS = Object.freeze({
  fw: Object.freeze(["uefi", "bios"]),
  distro: Object.freeze(["debian", "arch"]),
  loader: Object.freeze(["grub", "sdboot", "uki"]),
  initrd: Object.freeze(["itools", "dracut", "mkinitcpio"]),
  storage: Object.freeze(["plain", "lvm", "raid"]),
  goal: Object.freeze(["server", "desktop"]),
});
export const FLAGS = Object.freeze(["luks", "sb"]);
export const DEFAULTS = Object.freeze({ fw: "uefi", distro: "debian", loader: "grub", initrd: "itools", storage: "plain", goal: "server", luks: false, sb: false });

/** Which values of a choice can be used with the rest of the machine. */
export function allowed(cfg, key) {
  if (key === "loader") return cfg.fw === "bios" ? ["grub"] : [...OPTIONS.loader];
  if (key === "initrd") return cfg.distro === "arch" ? ["mkinitcpio"] : ["itools", "dracut"];
  if (key === "sb") return cfg.fw === "bios" ? [false] : [false, true];
  if (key === "luks") return [false, true];
  return [...OPTIONS[key]];
}
/** A complete, consistent machine: { cfg, changed } where changed lists what had to give way. */
export function normalize(input) {
  const cfg = { ...DEFAULTS };
  for (const key of Object.keys(OPTIONS)) if (OPTIONS[key].includes(input?.[key])) cfg[key] = input[key];
  for (const key of FLAGS) if (typeof input?.[key] === "boolean") cfg[key] = input[key];
  const changed = [];
  for (const key of ["loader", "initrd", "sb"]) {
    const list = allowed(cfg, key);
    if (list.includes(cfg[key])) continue;
    cfg[key] = list[0];
    changed.push(key);
  }
  return { cfg, changed };
}

// Made-up identifiers for the example computer.
export const ROOT_UUID = "0b5e6f10-1111-4222-8333-444455556666";
export const WRONG_UUID = "0b5e6f10-1111-4222-8333-44445555666f";
export const LUKS_UUID = "7c1d2e30-aaaa-4bbb-8ccc-ddddeeee0001";
export const DATA_UUID = "c0ffee00-2222-4333-8444-555566667777";
export const KVER = Object.freeze({ debian: "6.12.57+deb13-amd64", arch: "6.18.2-arch1-1" });
export const OLD_KVER = "6.12.48+deb13-amd64";
export const HOST = "server01";

/** Everything that follows from the choices. */
export function facts(cfg) {
  const debian = cfg.distro === "debian";
  const uefi = cfg.fw === "uefi";
  const kver = KVER[cfg.distro];
  // Arch with systemd-boot keeps the kernels on the ESP; with a UKI, /boot is a folder on the root file system.
  const bootPart = debian || cfg.loader === "grub" ? "/dev/sda2" : null;
  const rootPart = bootPart ? "/dev/sda3" : "/dev/sda2";
  const espMount = !uefi ? null : debian ? "/boot/efi" : cfg.loader === "sdboot" ? "/boot" : "/efi";
  const base = cfg.storage === "raid" ? "/dev/md0" : rootPart;
  const rootDev = cfg.storage === "lvm" ? "/dev/mapper/vg0-root" : cfg.luks ? "/dev/mapper/cryptroot" : base;
  const rootSpec = cfg.storage === "lvm" || cfg.luks ? rootDev : `UUID=${ROOT_UUID}`;
  const kernel = debian ? `/boot/vmlinuz-${kver}` : "/boot/vmlinuz-linux";
  const initrd = debian ? `/boot/initrd.img-${kver}` : "/boot/initramfs-linux.img";
  const uki = debian ? `/boot/efi/EFI/Linux/<machine-id>-${kver}.efi` : "/efi/EFI/Linux/arch-linux.efi";
  const entry = debian ? `/boot/efi/loader/entries/<machine-id>-${kver}.conf` : "/boot/loader/entries/arch.conf";
  const loaderFile = !uefi ? "/boot/grub/i386-pc/core.img" : cfg.loader === "sdboot" ? `${espMount}/EFI/systemd/systemd-bootx64.efi` : cfg.loader === "uki" ? uki : debian ? "/boot/efi/EFI/debian/grubx64.efi" : "/efi/EFI/GRUB/grubx64.efi";
  // Kernel and initramfs as the boot loader names them.
  const seen = cfg.loader === "sdboot" && debian ? { kernel: `/<machine-id>/${kver}/linux`, initrd: `/<machine-id>/${kver}/initrd.img-${kver}` } : { kernel: kernel.replace("/boot", ""), initrd: initrd.replace("/boot", "") };
  const systemdInitrd = cfg.initrd !== "itools";
  const words = [];
  if (cfg.loader === "grub") words.push(`BOOT_IMAGE=${seen.kernel}`);
  if (cfg.luks && systemdInitrd) words.push(`rd.luks.name=${LUKS_UUID}=cryptroot`);
  words.push(`root=${rootSpec}`, debian ? "ro" : "rw");
  const short = rootDev === "/dev/md0" ? "md0" : rootDev.startsWith("/dev/mapper") ? (cfg.storage === "lvm" && cfg.luks ? "dm-1" : "dm-0") : rootDev.slice(5);
  return Object.freeze({
    debian, uefi, kver, bootPart, rootPart, espMount, rootDev, rootSpec, kernel, initrd, uki, entry, loaderFile, seen, systemdInitrd,
    esp: uefi ? "/dev/sda1" : null,
    luksDev: cfg.luks ? base : null,
    cmdline: words.join(" "),
    rootShort: short,
    // The file system that fills up when old kernels pile up.
    kernelMount: cfg.loader === "uki" || (cfg.loader === "sdboot" && debian) ? espMount : "/boot",
    grubCfg: "/boot/grub/grub.cfg",
    os: debian ? "Debian GNU/Linux 13 (trixie)" : "Arch Linux",
    ssh: debian ? "ssh.service" : "sshd.service",
    network: "systemd-networkd-wait-online.service",
    display: debian ? "gdm.service" : "gdm.service",
    defaultTarget: cfg.goal === "server" ? "multi-user.target" : "graphical.target",
  });
}

// --- Commands that depend on the machine ------------------------------------------------------------------

/** Writes the initramfs again. */
export function rebuildInitrd(cfg) {
  const f = facts(cfg);
  if (cfg.distro === "arch") return ["mkinitcpio -P"];
  const list = cfg.initrd === "itools" ? ["update-initramfs -u -k all"] : [`dracut --force ${f.initrd} ${f.kver}`];
  if (cfg.loader !== "grub") list.push(kernelInstall(f));
  return list;
}
const kernelInstall = (f) => `kernel-install add ${f.kver} ${f.kernel} ${f.initrd}`;

/** Writes the boot loader's menu again; empty where the entry is a file edited by hand. */
export function rebuildMenu(cfg) {
  const f = facts(cfg);
  if (cfg.loader === "grub") return [f.debian ? "update-grub" : "grub-mkconfig -o /boot/grub/grub.cfg"];
  if (f.debian) return [kernelInstall(f)];
  return cfg.loader === "uki" ? ["mkinitcpio -P"] : [];
}
/** Puts the boot loader back where the firmware looks for it. */
export function reinstallLoader(cfg) {
  const f = facts(cfg);
  if (cfg.loader === "sdboot") return ["bootctl install", "bootctl status"];
  if (cfg.loader === "uki") {
    const path = f.uki.replace(f.espMount, "").replaceAll("/", "\\");
    return [`efibootmgr --create --disk /dev/sda --part 1 --label "Linux" --loader '${path}'`];
  }
  const install = f.uefi
    ? [`grub-install --target=x86_64-efi --efi-directory=${f.espMount} --bootloader-id=${f.debian ? "debian" : "GRUB"}`]
    : ["grub-install --target=i386-pc /dev/sda", ...(cfg.storage === "raid" ? ["grub-install --target=i386-pc /dev/sdb"] : [])];
  return [...install, ...rebuildMenu(cfg)];
}
/** The file where the kernel command line is set for good. */
export function cmdlineFile(cfg) {
  if (cfg.loader === "grub") return "/etc/default/grub";
  return cfg.distro === "arch" && cfg.loader === "sdboot" ? "/boot/loader/entries/arch.conf" : "/etc/kernel/cmdline";
}
/** From live media to a shell inside the installed system: [command, note key]. */
export function chrootSteps(cfg) {
  const f = facts(cfg);
  const steps = [["lsblk -f", "find"]];
  if (cfg.storage === "raid") steps.push(["mdadm --assemble --scan", "raid"]);
  if (cfg.luks) steps.push([`cryptsetup open ${f.luksDev} cryptroot`, "luks"]);
  if (cfg.storage === "lvm") steps.push(["vgchange -ay vg0", "lvm"]);
  steps.push([`mount ${f.rootDev} /mnt`, "root"]);
  if (f.bootPart) steps.push([`mount ${f.bootPart} /mnt/boot`, "boot"]);
  if (f.esp) steps.push([`mount ${f.esp} /mnt${f.espMount}`, "esp"]);
  if (f.debian) {
    steps.push(["for d in dev proc sys run; do mount --rbind /$d /mnt/$d; mount --make-rslave /mnt/$d; done", "bind"], ["chroot /mnt /bin/bash", "chroot"]);
  } else steps.push(["arch-chroot /mnt", "archchroot"]);
  return steps;
}
export const LEAVE_CHROOT = Object.freeze(["exit", "umount -R /mnt", "reboot"]);
