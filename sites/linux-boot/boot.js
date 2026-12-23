// The boot simulator: turns a machine and a fault into a list of console messages with times.
// Pure and deterministic. The messages are written for this page after the wording in the
// programs' own source code; times, versions and names are examples.
import { DATA_UUID, HOST, LUKS_UUID, ROOT_UUID, WRONG_UUID, facts } from "./machine.js?v=e264f95735";
import { FAULT_IDS, applies } from "./faults.js?v=e264f95735";

export const STAGES = Object.freeze(["firmware", "loader", "kernel", "initramfs", "root", "pid1", "targets", "login"]);
export const KINDS = Object.freeze(["past", "fw", "loader", "kernel", "initrd", "log", "ok", "warn", "fail", "wait", "prompt"]);
export const MAX_EVENTS = 200;

/** The root= value with a typing error, in the same form as the right one. */
export const wrongRoot = (f) => (f.rootSpec.startsWith("UUID=") ? `UUID=${WRONG_UUID}` : f.rootSpec.replace(/root$/, "rot"));
export const wrongCmdline = (f) => f.cmdline.replace(`root=${f.rootSpec}`, `root=${wrongRoot(f)}`);

function recorder(f) {
  const events = [];
  let t = 0;
  let stage = "firmware";
  let kernelStart = 0;
  const say = (dt, kind, text) => {
    t += dt;
    events.push(Object.freeze({ t, stage, kind, text }));
  };
  const status = (dt, kind, tag, words, unit, description) =>
    // Debian shows unit name and description, Arch the description only (StatusUnitFormat=).
    say(dt, kind, `[${tag}] ${words}${f.debian && unit ? `${unit} - ${description}` : description}.`);
  return {
    events,
    enter(name, dt = 0) {
      stage = name;
      t += dt;
      if (name === "kernel") kernelStart = t;
    },
    now: () => t,
    say,
    kernel(dt, text, kind = "kernel") {
      t += dt;
      // The digits after the milliseconds are for show, but they only ever grow.
      const us = (t - kernelStart) * 1000 + Math.min(999, events.length * 13 + 7);
      events.push(Object.freeze({ t, stage, kind, text: `[${(us / 1e6).toFixed(6).padStart(12)}] ${text}` }));
    },
    started: (dt, unit, description) => status(dt, "ok", "  OK  ", "Started ", unit, description),
    finished: (dt, unit, description) => status(dt, "ok", "  OK  ", "Finished ", unit, description),
    reached: (dt, unit, description) => status(dt, "ok", "  OK  ", "Reached target ", unit, description),
    mounted: (dt, unit, description) => status(dt, "ok", "  OK  ", "Mounted ", unit, description),
    failed(dt, unit, description) {
      status(dt, "fail", "FAILED", "Failed to start ", unit, description);
      say(20, "fail", `See 'systemctl status ${unit}' for details.`);
    },
    depend: (dt, unit, description) => status(dt, "fail", "DEPEND", "Dependency failed for ", unit, description),
    timedOut: (dt, device) => say(dt, "fail", `[ TIME ] Timed out waiting for device ${device}.`),
  };
}
const byUuid = (uuid) => `/dev/disk/by-uuid/${uuid}`;

/**
 * Runs a boot. Returns { events, starts, end } where starts gives the time each stage begins (only
 * stages that were reached) and end is { stage, how: "login" | "stopped", t, impaired }.
 * Throws RangeError for a fault that cannot happen on the machine.
 */
export function buildBoot(cfg, fault = null) {
  if (fault !== null && (!FAULT_IDS.includes(fault) || !applies(fault, cfg))) throw new RangeError(`fault ${fault} does not fit this machine`);
  const f = facts(cfg);
  const b = recorder(f);
  const stop = (stage) => result(b, { stage, how: "stopped", impaired: true });
  const cmdline = fault === "rootuuid" ? wrongCmdline(f) : cfg.distro === "arch" && fault === "sbmodule" ? `${f.cmdline} module.sig_enforce=1` : f.cmdline;

  if (fault === "fullboot") {
    b.say(0, "past", "# Earlier, during the last upgrade:");
    if (f.debian) {
      if (cfg.initrd === "itools") b.say(150, "past", `update-initramfs: Generating ${f.initrd}`);
      else b.say(150, "past", `dracut: Generating ${f.initrd}`);
      b.say(150, "past", "No space left on device");
      if (cfg.initrd === "itools") b.say(50, "past", `update-initramfs: failed for ${f.initrd} with 1.`);
      b.say(50, "past", `dpkg: error processing package linux-image-${f.kver} (--configure):`);
    } else {
      b.say(150, "past", "No space left on device");
      b.say(150, "past", "==> ERROR: Initcpio image generation FAILED: 'zstd' reported an error");
    }
  }

  // --- Firmware -----------------------------------------------------------------------------------------------
  b.say(200, "fw", f.uefi ? "UEFI firmware: power-on self-test, memory and devices" : "BIOS: power-on self-test, memory and devices");
  if (f.uefi) b.say(900, "fw", `Secure Boot: ${cfg.sb ? "enabled" : "disabled"}`);
  if (fault === "noentry") {
    b.say(1400, "fw", f.uefi ? "Boot order: trying each entry ..." : "Booting from Hard Disk...");
    b.say(1200, "fail", f.uefi ? "No bootable device found." : "No bootable device.");
    return stop("firmware");
  }
  const image = f.uefi ? f.loaderFile.replace(f.espMount, "").replaceAll("/", "\\") : null;
  if (fault === "sbloader" && cfg.loader !== "grub" && cfg.loader !== "sdboot") {
    b.say(700, "fw", `Starting Boot0001 "Linux" from ${image}`);
    b.say(400, "fail", "Secure Boot: the image is not signed with a trusted key and was not started.");
    return stop("firmware");
  }
  b.say(900, "fw", f.uefi ? `Starting Boot0001 "Linux" from ${cfg.sb && cfg.loader === "grub" && f.debian ? "\\EFI\\debian\\shimx64.efi" : image}` : "Booting from Hard Disk...");

  // --- Boot loader --------------------------------------------------------------------------------------------
  b.enter("loader", 300);
  if (cfg.loader === "grub") {
    b.say(100, "loader", "GNU GRUB  version 2.12");
    b.say(200, "loader", `*${f.debian ? "Debian GNU/Linux" : "Arch Linux"}`);
    b.say(1600, "loader", `Loading Linux ${f.debian ? f.kver : "linux"} ...`);
    if (fault === "kernelgone") {
      b.say(200, "fail", `error: file \`${f.seen.kernel}' not found.`);
    } else if (fault === "sbloader") b.say(200, "fail", "error: bad shim signature.");
    if (fault !== "panic" && !(fault === "fullboot" && f.debian)) b.say(300, "loader", "Loading initial ramdisk ...");
    if (fault === "kernelgone" || fault === "sbloader") {
      b.say(150, "fail", "error: you need to load the kernel first.");
      b.say(200, "prompt", "Press any key to continue...");
      return stop("loader");
    }
  } else if (cfg.loader === "sdboot") {
    b.say(100, "loader", "systemd-boot");
    if (fault === "kernelgone") {
      b.say(700, "fail", "No loader found. Configuration files in \\loader\\entries\\*.conf are needed.");
      return stop("loader");
    }
    b.say(300, "loader", `> ${f.os}`);
    if (fault === "sbloader") {
      b.say(1700, "fail", `Error loading ${f.seen.kernel.replaceAll("/", "\\")}: Access denied`);
      return stop("loader");
    }
    b.say(1700, "loader", `Booting ${f.seen.kernel}`);
  } else {
    b.say(100, "loader", "systemd-stub: kernel, initramfs and command line are in this one file (UKI)");
  }

  // --- Kernel -------------------------------------------------------------------------------------------------
  b.enter("kernel", 300);
  b.kernel(0, `Linux version ${f.kver} (example build)`);
  b.kernel(0, `Command line: ${cmdline}`);
  if (f.uefi) b.kernel(10, `Secure boot ${cfg.sb ? "enabled" : "disabled"}`);
  if (cfg.sb && f.debian) b.kernel(0, "Kernel is locked down from EFI Secure Boot; see man kernel_lockdown.7");
  b.kernel(120, "Memory: 16252928K/16700000K available (example)");
  b.kernel(180, "smp: Brought up 1 node, 4 CPUs");
  if (fault === "panic" || fault === "fullboot") {
    if (fault === "fullboot" && !f.debian) {
      b.kernel(60, "Trying to unpack rootfs image as initramfs...");
      b.kernel(120, "Initramfs unpacking failed: ZSTD-compressed data is truncated", "fail");
    }
    b.kernel(400, `VFS: Cannot open root device "${f.rootSpec}" or unknown-block(0,0): error -6`, "fail");
    b.kernel(0, "Please append a correct \"root=\" boot option; here are the available partitions:");
    b.kernel(100, "Kernel panic - not syncing: VFS: Unable to mount root fs on unknown-block(0,0)", "fail");
    return stop("kernel");
  }
  b.kernel(60, "Trying to unpack rootfs image as initramfs...");
  b.kernel(260, "Run /init as init process");

  // --- Initramfs ---------------------------------------------------------------------------------------------
  b.enter("initramfs", 40);
  if (!initramfs(b, cfg, f, fault)) return stop("initramfs");

  // --- Real root ----------------------------------------------------------------------------------------------
  b.enter("root", 60);
  b.kernel(60, `EXT4-fs (${f.rootShort}): mounted filesystem ${ROOT_UUID} ${f.debian ? "ro" : "r/w"} with ordered data mode. Quota mode: none.`);
  if (fault === "noinit") {
    if (f.systemdInitrd) {
      b.say(300, "initrd", "         Starting Switch Root...");
      b.say(100, "fail", "Failed to switch root: Specified switch root path '/sysroot' does not seem to be an OS tree. os-release file is missing.");
      emergency(b, cfg.distro === "arch");
    } else {
      b.say(300, "fail", "Target filesystem doesn't have requested /sbin/init.");
      b.say(40, "fail", "No init found. Try passing init= bootarg.");
      b.say(60, "prompt", "(initramfs) ");
    }
    return stop("root");
  }
  if (f.systemdInitrd) {
    b.reached(60, "initrd-switch-root.target", "Switch Root");
    b.say(60, "initrd", "         Starting Switch Root...");
  } else b.say(80, "initrd", "Begin: Running /scripts/init-bottom ... done.");

  // --- PID 1 -------------------------------------------------------------------------------------------------
  b.enter("pid1", 200);
  b.say(0, "log", "systemd[1]: systemd running in system mode");
  b.say(30, "log", `Welcome to ${f.os}!`);
  b.say(30, "log", `systemd[1]: Hostname set to <${HOST}>.`);
  if (fault === "cycle") {
    b.say(150, "fail", "systemd[1]: local-fs.target: Found ordering cycle on prepare-data.service/start");
    b.say(0, "fail", "systemd[1]: local-fs.target: Found dependency on basic.target/start");
    b.say(0, "fail", "systemd[1]: local-fs.target: Found dependency on sysinit.target/start");
    b.say(0, "fail", "systemd[1]: local-fs.target: Found dependency on local-fs.target/start");
    b.say(0, "fail", "systemd[1]: local-fs.target: Job prepare-data.service/start deleted to break ordering cycle starting with local-fs.target/start");
    b.say(20, "fail", `[ SKIP ] Ordering cycle found, skipping ${f.debian ? "prepare-data.service - " : ""}Prepare the data disk.`);
  }
  b.say(150, "log", `systemd[1]: Queued start job for default target ${f.defaultTarget}.`);
  b.started(120, "systemd-journald.service", "Journal Service");
  if (fault === "sbmodule") {
    if (f.debian) b.kernel(60, "Lockdown: systemd-modules: unsigned module loading is restricted; see man kernel_lockdown.7", "fail");
    else b.kernel(60, "Loading of unsigned module is rejected", "fail");
    b.say(20, "fail", `systemd-modules-load[312]: Failed to insert module 'example_dkms': ${f.debian ? "Operation not permitted" : "Key was rejected by service"}`);
    b.failed(20, "systemd-modules-load.service", "Load Kernel Modules");
  } else b.finished(80, "systemd-modules-load.service", "Load Kernel Modules");
  b.finished(100, "systemd-remount-fs.service", "Remount Root and Kernel File Systems");
  if (f.debian) b.kernel(20, `EXT4-fs (${f.rootShort}): re-mounted ${ROOT_UUID} r/w. Quota mode: none.`);

  // --- Targets ------------------------------------------------------------------------------------------------
  b.enter("targets", 120);
  if (fault === "fstab") {
    b.say(1500, "wait", f.debian ? `[***   ] Job dev-disk-by\\x2duuid-….device/start running (5s / 1min 30s)` : `[***   ] A start job is running for ${byUuid(DATA_UUID)} (5s / 1min 30s)`);
    b.say(40000, "wait", f.debian ? `[ ***  ] Job dev-disk-by\\x2duuid-….device/start running (45s / 1min 30s)` : `[ ***  ] A start job is running for ${byUuid(DATA_UUID)} (45s / 1min 30s)`);
    b.timedOut(45000, byUuid(DATA_UUID));
    b.depend(20, "srv-data.mount", "/srv/data");
    b.depend(20, "local-fs.target", "Local File Systems");
    emergency(b, false);
    return stop("targets");
  }
  b.reached(300, "local-fs.target", "Local File Systems");
  b.finished(160, "systemd-tmpfiles-setup.service", f.debian ? "Create System Files and Directories" : "Create System Files and Directories");
  b.reached(180, "sysinit.target", "System Initialization");
  b.reached(60, "sockets.target", "Socket Units");
  b.reached(30, "basic.target", "Basic System");
  b.started(200, "dbus.service", "D-Bus System Message Bus");
  b.started(180, "systemd-logind.service", "User Login Management");
  b.started(160, "systemd-networkd.service", "Network Configuration");
  b.reached(30, "network.target", "Network");
  if (fault === "rofs") {
    b.kernel(500, "I/O error, dev sda, sector 41943040 op 0x1:(WRITE) flags 0x800 phys_seg 1 prio class 2", "fail");
    b.kernel(20, `Aborting journal on device ${f.rootShort}-8.`, "fail");
    b.kernel(20, `EXT4-fs (${f.rootShort}): Remounting filesystem read-only`, "fail");
    b.failed(200, "cron.service", "Regular background program processing daemon");
    b.say(20, "fail", "example-app[611]: cannot write /var/lib/example-app/state: Read-only file system");
  }
  if (fault === "service") b.failed(200, f.ssh, f.debian ? "OpenBSD Secure Shell server" : "OpenSSH Daemon");
  else b.started(200, f.ssh, f.debian ? "OpenBSD Secure Shell server" : "OpenSSH Daemon");
  b.finished(80, "systemd-user-sessions.service", "Permit User Sessions");
  if (cfg.goal === "desktop") b.started(500, f.display, "GNOME Display Manager");
  else b.started(80, "getty@tty1.service", "Getty on tty1");
  if (fault !== "netwait") finish(b, f);

  // --- Login --------------------------------------------------------------------------------------------------
  b.enter("login", 300);
  if (cfg.goal === "desktop") b.say(0, "prompt", `${f.os}: graphical login screen (display manager)`);
  else {
    b.say(0, "log", f.debian ? `Debian GNU/Linux 13 ${HOST} tty1` : `Arch Linux ${f.kver} (tty1)`);
    b.say(40, "prompt", `${HOST} login: `);
  }
  if (fault === "netwait") {
    const waiting = (time) => (f.debian ? `Job ${f.network}/start running (${time} / no limit)` : `A start job is running for Wait for Network to be Configured (${time} / no limit)`);
    b.say(8000, "wait", `[***   ] ${waiting("10s")}`);
    b.say(50000, "wait", `[ ***  ] ${waiting("1min")}`);
    b.failed(60000, f.network, "Wait for Network to be Configured");
    b.reached(20, "network-online.target", "Network is Online");
    b.started(300, "example-app.service", "Example application");
    finish(b, f);
  }
  return result(b, { stage: "login", how: "login", impaired: fault !== null });
}

function finish(b, f) {
  b.reached(60, "multi-user.target", "Multi-User System");
  if (f.defaultTarget === "graphical.target") b.reached(40, "graphical.target", "Graphical Interface");
}
function emergency(b, locked) {
  b.say(200, "ok", "[  OK  ] Reached target Emergency Mode.");
  b.say(100, "fail", "You are in emergency mode. After logging in, type \"journalctl -xb\" to view system logs, \"systemctl reboot\" to reboot, or \"exit\" to continue bootup.");
  if (locked) b.say(40, "prompt", "Cannot open access to console, the root account is locked.");
  else b.say(40, "prompt", "Give root password for maintenance (or press Control-D to continue): ");
}

/** The initramfs stage. Returns false if the boot ends there. */
function initramfs(b, cfg, f, fault) {
  const bad = fault === "rootuuid" ? wrongRoot(f) : f.rootSpec;
  const busybox = () => {
    b.say(40, "prompt", "(initramfs) ");
    return false;
  };
  // What the initramfs waits for when no disk shows up: the encrypted partition, or root itself.
  const waitsFor = fault === "nodriver" && cfg.luks ? `UUID=${LUKS_UUID}` : bad;
  const path = waitsFor.startsWith("UUID=") ? byUuid(waitsFor.slice(5)) : waitsFor;

  if (!f.systemdInitrd) {
    b.say(60, "initrd", "Loading, please wait...");
    b.say(200, "initrd", "Begin: Running /scripts/init-premount ... done.");
    b.say(60, "initrd", "Begin: Mounting root file system ... Begin: Running /scripts/local-top ...");
    if (fault !== "nodriver") disks(b, cfg, f, fault);
    if (cfg.luks && fault === "nodriver") {
      b.say(1000, "wait", `cryptsetup: Waiting for encrypted source device ${waitsFor}...`);
      b.say(30000, "fail", `ALERT! encrypted source device ${waitsFor} does not exist, can't unlock cryptroot.`);
      return busybox();
    }
    if (cfg.luks && fault === "lukspw") {
      for (let i = 0; i < 3; i += 1) {
        b.say(1500, "prompt", "Please unlock disk cryptroot: ");
        b.say(2500, "fail", "No key available with this passphrase.");
        b.say(20, "fail", "cryptsetup: ERROR: cryptroot: cryptsetup failed, bad password or options?");
      }
      b.say(20, "fail", "cryptsetup: ERROR: cryptroot: maximum number of tries exceeded");
      b.say(30000, "fail", `ALERT!  ${f.rootSpec} does not exist.  Dropping to a shell!`);
      return busybox();
    }
    if (cfg.luks) {
      b.say(300, "prompt", "Please unlock disk cryptroot: ********");
      b.say(2200, "initrd", "cryptsetup: cryptroot: set up successfully");
    }
    if (cfg.storage === "lvm") b.say(200, "initrd", "2 logical volume(s) in volume group \"vg0\" now active");
    b.say(20, "initrd", "done.");
    if (fault === "rootuuid" || fault === "nodriver") {
      b.say(300, "wait", "Begin: Waiting for root file system ... Begin: Running /scripts/local-block ... done.");
      b.say(30000, "fail", "Gave up waiting for root file system device.  Common problems:");
      for (const line of [" - Boot args (cat /proc/cmdline)", "   - Check rootdelay= (did the system wait long enough?)", " - Missing modules (cat /proc/modules; ls /dev)"]) b.say(0, "fail", line);
      b.say(0, "fail", `ALERT!  ${bad} does not exist.  Dropping to a shell!`);
      return busybox();
    }
    b.say(150, "initrd", "Begin: Running /scripts/local-premount ... done.");
    b.say(80, "initrd", "Begin: Will now check root file system ... done.");
    return true;
  }

  b.say(60, "log", "systemd[1]: Running in initrd.");
  b.say(20, "log", `Welcome to ${f.os}${cfg.initrd === "dracut" ? " dracut (Initramfs)" : " (Initramfs)"}!`);
  if (fault !== "nodriver") disks(b, cfg, f, fault);
  if (cfg.luks && fault === "lukspw") {
    for (let i = 0; i < 3; i += 1) b.say(3000, i ? "fail" : "prompt", "Please enter passphrase for disk cryptroot:");
    b.say(2500, "fail", "systemd-cryptsetup[298]: Too many attempts to activate; giving up.");
    b.failed(20, `systemd-cryptsetup@cryptroot.service`, "Cryptography Setup for cryptroot");
  } else if (cfg.luks && fault !== "nodriver") {
    b.say(300, "prompt", "Please enter passphrase for disk cryptroot: ********");
    b.finished(2200, "systemd-cryptsetup@cryptroot.service", "Cryptography Setup for cryptroot");
  }
  if (fault === "rootuuid" || fault === "nodriver" || fault === "lukspw") {
    if (cfg.initrd === "dracut") {
      b.say(180000, "fail", "dracut-initqueue[410]: Warning: dracut-initqueue: timeout, still waiting for following initqueue hooks:");
      b.say(20, "fail", `Warning: "${path}" does not exist`);
      b.say(200, "fail", "Generating \"/run/initramfs/rdsosreport.txt\"");
      b.say(40, "fail", "Entering emergency mode. Exit the shell to continue.");
      b.say(40, "prompt", "dracut:/# ");
      return false;
    }
    b.say(2000, "wait", `[***   ] A start job is running for ${path} (3s / 1min 30s)`);
    b.timedOut(87000, path);
    b.depend(20, "sysroot.mount", "/sysroot");
    b.depend(20, "initrd-root-fs.target", "Initrd Root File System");
    emergency(b, true);
    return false;
  }
  b.reached(200, "initrd-root-device.target", "Initrd Root Device");
  b.finished(200, "systemd-fsck-root.service", `File System Check on ${path}`);
  b.mounted(120, "sysroot.mount", "/sysroot");
  b.reached(60, "initrd-root-fs.target", "Initrd Root File System");
  return true;
}
/** The kernel finds the disks (and the array) while the initramfs runs. */
function disks(b, cfg, f, fault) {
  b.kernel(250, "sd 0:0:0:0: [sda] Attached SCSI disk");
  if (cfg.storage !== "raid") return;
  const degraded = fault === "raid";
  if (!degraded) b.kernel(40, "sd 1:0:0:0: [sdb] Attached SCSI disk");
  b.kernel(degraded ? 20000 : 200, `md/raid1:md0: active with ${degraded ? 1 : 2} out of 2 mirrors`);
}
function result(b, end) {
  const starts = {};
  for (const e of b.events) if (!Object.hasOwn(starts, e.stage)) starts[e.stage] = e.t;
  return Object.freeze({ events: Object.freeze(b.events), starts: Object.freeze(starts), end: Object.freeze({ ...end, t: b.now() }) });
}

/** How many events have been shown at time t. */
export function shownAt(boot, t) {
  let n = 0;
  while (n < boot.events.length && boot.events[n].t <= t) n += 1;
  return n;
}
/** The stage that is running at time t. */
export function stageAt(boot, t) {
  const n = shownAt(boot, t);
  return n ? boot.events[n - 1].stage : "firmware";
}
/** What each stage looks like at time t: "todo" | "now" | "done" | "failed" | "impaired". */
export function stageStates(boot, t) {
  const now = stageAt(boot, t);
  const over = t >= boot.end.t;
  const out = {};
  for (const stage of STAGES) {
    const i = STAGES.indexOf(stage);
    const at = STAGES.indexOf(now);
    if (i > at) out[stage] = "todo";
    else if (i < at) out[stage] = "done";
    else out[stage] = over ? (boot.end.how === "stopped" ? "failed" : "done") : "now";
  }
  return out;
}
