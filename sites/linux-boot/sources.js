// Sources: [id, title, publisher, url, how]. how: "read" when the text itself was read while the page
// was made (from the distribution's package or the project's source code; the link leads to an online
// copy that may be newer), "excerpt" when only a search excerpt could be read, "memory" when not opened.
const SD = "https://www.freedesktop.org/software/systemd/man/latest/";
const M7 = "https://man7.org/linux/man-pages/";
const DEB = "https://manpages.debian.org/stable/";
const SRC = "https://github.com/";
const S = "systemd 255 and 257";
const ROWS = [
  ["bootup", "bootup(7): System bootup process", S, `${SD}bootup.html`, "read"],
  ["systemd1", "systemd(1): systemd system and service manager", S, `${SD}systemd.html`, "read"],
  ["unit5", "systemd.unit(5): Unit configuration", S, `${SD}systemd.unit.html`, "read"],
  ["service5", "systemd.service(5): Service unit configuration", S, `${SD}systemd.service.html`, "read"],
  ["exec5", "systemd.exec(5): Execution environment configuration", S, `${SD}systemd.exec.html`, "read"],
  ["mount5", "systemd.mount(5): Mount unit configuration", S, `${SD}systemd.mount.html`, "read"],
  ["special", "systemd.special(7): Special systemd units", S, `${SD}systemd.special.html`, "read"],
  ["analyze", "systemd-analyze(1): Analyze and debug system manager", S, `${SD}systemd-analyze.html`, "read"],
  ["systemctl", "systemctl(1): Control the systemd system and service manager", S, `${SD}systemctl.html`, "read"],
  ["journalctl", "journalctl(1): Print log entries from the systemd journal", S, `${SD}journalctl.html`, "read"],
  ["kcl", "kernel-command-line(7): Kernel command line parameters", S, `${SD}kernel-command-line.html`, "read"],
  ["fstab-gen", "systemd-fstab-generator(8): Unit generator for /etc/fstab", S, `${SD}systemd-fstab-generator.html`, "read"],
  ["getty", "getty@.service, the login prompt's unit file", S, `${SRC}systemd/systemd/blob/v257/units/getty%40.service.in`, "read"],
  ["wait-online", "systemd-networkd-wait-online.service(8): Wait for network to come online", S, `${SD}systemd-networkd-wait-online.service.html`, "read"],
  ["network5", "systemd.network(5): Network configuration", S, `${SD}systemd.network.html`, "read"],
  ["network-online", "Running services after the network is up", "systemd project", "https://systemd.io/NETWORK_ONLINE/", "read"],
  ["cryptenroll", "systemd-cryptenroll(1): Enroll TPM2 and other keys to LUKS2 volumes", S, `${SD}systemd-cryptenroll.html`, "read"],
  ["bootctl", "bootctl(1): Control EFI firmware boot settings and manage the boot loader", S, `${SD}bootctl.html`, "read"],
  ["sdboot", "systemd-boot(7): A simple UEFI boot manager", S, `${SD}systemd-boot.html`, "read"],
  ["stub", "systemd-stub(7): A simple UEFI kernel boot stub", S, `${SD}systemd-stub.html`, "read"],
  ["kernel-install", "kernel-install(8): Add and remove kernel and initrd images", S, `${SD}kernel-install.html`, "read"],
  ["transaction-c", "transaction.c: how systemd orders jobs and breaks cycles", "systemd 257, source code", `${SRC}systemd/systemd/blob/v257/src/core/transaction.c`, "read"],
  ["bls", "Boot Loader Specification", "UAPI Group", "https://uapi-group.org/specifications/specs/boot_loader_specification/", "read"],
  ["uki", "Unified Kernel Image", "UAPI Group", "https://uapi-group.org/specifications/specs/unified_kernel_image/", "read"],
  ["pcrs", "Linux TPM PCR Registry", "UAPI Group", "https://uapi-group.org/specifications/specs/linux_tpm_pcr_registry/", "read"],
  ["ramfs", "Ramfs, rootfs and initramfs", "Linux 6.12, kernel documentation", "https://docs.kernel.org/filesystems/ramfs-rootfs-initramfs.html", "read"],
  ["kparams", "The kernel's command-line parameters", "Linux 6.12, kernel documentation", "https://docs.kernel.org/admin-guide/kernel-parameters.html", "read"],
  ["module-signing", "Kernel module signing facility", "Linux 6.12, kernel documentation", "https://docs.kernel.org/admin-guide/module-signing.html", "read"],
  ["lockdown", "kernel_lockdown(7): Kernel image access prevention feature", "Linux man-pages 6.7", `${M7}man7/kernel_lockdown.7.html`, "read"],
  ["do-mounts", "do_mounts.c: how the kernel mounts root without an initramfs", "Linux 6.12, source code", `${SRC}torvalds/linux/blob/v6.12/init/do_mounts.c`, "read"],
  ["initramfs-c", "initramfs.c: how the kernel unpacks the initramfs", "Linux 6.12, source code", `${SRC}torvalds/linux/blob/v6.12/init/initramfs.c`, "read"],
  ["ext4-c", "ext4/super.c: what ext4 does after an error", "Linux 6.12, source code", `${SRC}torvalds/linux/blob/v6.12/fs/ext4/super.c`, "read"],
  ["raid1-c", "raid1.c: messages from a mirror", "Linux 6.12, source code", `${SRC}torvalds/linux/blob/v6.12/drivers/md/raid1.c`, "read"],
  ["initramfs-tools", "initramfs-tools(7): The scripts in the initramfs", "initramfs-tools 0.142", `${DEB}initramfs-tools-core/initramfs-tools.7.en.html`, "read"],
  ["initramfs-conf", "initramfs.conf(5): Configuration file for mkinitramfs", "initramfs-tools 0.142", `${DEB}initramfs-tools-core/initramfs.conf.5.en.html`, "read"],
  ["dracut", "dracut.cmdline(7): Kernel command line options for dracut", "dracut 060", `${DEB}dracut-core/dracut.cmdline.7.en.html`, "read"],
  ["mkinitcpio", "mkinitcpio(8), its hooks and scripts", "Arch Linux, source code", `${SRC}archlinux/mkinitcpio`, "read"],
  ["grub-install", "grub-install(8): Install GRUB to a device", "GRUB 2.12", `${DEB}grub2-common/grub-install.8.en.html`, "read"],
  ["grub-mkconfig", "update-grub(8) and the scripts in /etc/grub.d", "GRUB 2.12", `${DEB}grub2-common/update-grub.8.en.html`, "read"],
  ["grub-src", "GRUB's own error messages (from the package's modules)", "GRUB 2.12", "https://www.gnu.org/software/grub/", "read"],
  ["grub-mkpasswd", "grub-mkpasswd-pbkdf2(1): Generate hashed password for GRUB", "GRUB 2.12", `${DEB}grub-common/grub-mkpasswd-pbkdf2.1.en.html`, "read"],
  ["grub-auth", "GRUB manual: Authentication and authorisation", "GNU", "https://www.gnu.org/software/grub/manual/grub/html_node/Authentication-and-authorisation.html", "excerpt"],
  ["fstab5", "fstab(5): Static information about the filesystems", "util-linux 2.39", `${M7}man5/fstab.5.html`, "read"],
  ["findmnt", "findmnt(8): Find a filesystem", "util-linux 2.39", `${M7}man8/findmnt.8.html`, "read"],
  ["switch-root", "switch_root(8): Switch to another filesystem as the root", "util-linux 2.39", `${M7}man8/switch_root.8.html`, "read"],
  ["sfdisk", "sfdisk(8): Display or manipulate a disk partition table (tried on image files)", "util-linux 2.39", `${M7}man8/sfdisk.8.html`, "read"],
  ["e2fsck", "e2fsck(8): Check a Linux ext2/ext3/ext4 file system", "e2fsprogs 1.47", `${M7}man8/e2fsck.8.html`, "read"],
  ["cryptsetup", "cryptsetup(8) and cryptsetup-luksHeaderBackup(8)", "cryptsetup 2.7", `${M7}man8/cryptsetup.8.html`, "read"],
  ["crypttab", "crypttab(5): Configuration for encrypted block devices", S, `${SD}crypttab.html`, "read"],
  ["mdadm", "mdadm(8): Manage Linux software RAID", "mdadm 4.3", `${M7}man8/mdadm.8.html`, "read"],
  ["efibootmgr", "efibootmgr(8): Manipulate the UEFI boot manager", "efibootmgr 18", `${DEB}efibootmgr/efibootmgr.8.en.html`, "read"],
  ["mokutil", "mokutil(1): Utility to manipulate machine owner keys", "mokutil 0.6", `${DEB}mokutil/mokutil.1.en.html`, "read"],
  ["sbsign", "sbsign(1) and sbverify(1): UEFI Secure Boot signing", "sbsigntool 0.9.4", `${DEB}sbsigntool/sbsign.1.en.html`, "read"],
  ["ssh-unit", "ssh.service from the package openssh-server", "OpenSSH 9.6", "https://www.openssh.com/manual.html", "read"],
  ["debian-sb", "SecureBoot", "Debian Wiki", "https://wiki.debian.org/SecureBoot", "excerpt"],
  ["sbctl", "sbctl(8): Secure Boot key manager", "Arch manual pages", "https://man.archlinux.org/man/sbctl.8", "excerpt"],
  ["pacman-sysroot", "chroot and pacman --sysroot", "ArchWiki and Arch forums", "https://wiki.archlinux.org/title/Chroot", "excerpt"],
  ["uefi", "UEFI Specification: Boot Manager, Secure Boot and Driver Signing", "UEFI Forum", "https://uefi.org/specifications", "memory"],
];
export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, how]) => Object.freeze({ id, title, publisher, url, how })));
export const SOURCE_IDS = Object.freeze(SOURCES.map((s) => s.id));
export const getSource = (id) => SOURCES.find((s) => s.id === id) ?? null;
/** Only https links to other sites are shown as links. */
export function isSafeUrl(url) {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}
