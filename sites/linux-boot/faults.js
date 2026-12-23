// The faults: where each one stops the boot, which machines it fits, and which machine to switch to
// when it does not fit. Causes and commands are in repairs.js.
const F = (id, stage, effect, needs = {}) => Object.freeze({ id, stage, effect, needs: Object.freeze(needs) });
// effect: "stop" the boot ends there, "impaired" a login prompt appears but something is missing, "slow" it takes long.
export const FAULTS = Object.freeze([
  F("noentry", "firmware", "stop"),
  F("kernelgone", "loader", "stop", { loader: ["grub", "sdboot"] }),
  F("sbloader", "loader", "stop", { fw: ["uefi"], sb: [true] }),
  F("panic", "kernel", "stop", { loader: ["grub", "sdboot"] }),
  F("fullboot", "kernel", "stop", { loader: ["grub", "sdboot"] }),
  F("rootuuid", "initramfs", "stop"),
  F("nodriver", "initramfs", "stop"),
  F("lukspw", "initramfs", "stop", { luks: [true] }),
  F("raid", "initramfs", "impaired", { storage: ["raid"] }),
  F("noinit", "root", "stop"),
  F("cycle", "pid1", "impaired"),
  F("sbmodule", "pid1", "impaired", { fw: ["uefi"], sb: [true] }),
  F("fstab", "targets", "stop"),
  F("service", "targets", "impaired"),
  F("rofs", "targets", "impaired"),
  F("netwait", "login", "slow"),
]);
export const FAULT_IDS = Object.freeze(FAULTS.map((x) => x.id));
export const getFault = (id) => FAULTS.find((x) => x.id === id) ?? null;

/** Can this fault happen on this machine? */
export function applies(id, cfg) {
  const fault = getFault(id);
  return fault !== null && Object.entries(fault.needs).every(([key, values]) => values.includes(cfg[key]));
}
/** The machine with as little changed as the fault needs: { cfg, changed }. */
export function adapt(id, cfg) {
  const fault = getFault(id);
  const next = { ...cfg };
  const changed = [];
  for (const [key, values] of Object.entries(fault?.needs ?? {})) {
    if (values.includes(next[key])) continue;
    [next[key]] = values;
    changed.push(key);
  }
  return { cfg: next, changed };
}
/** The stage where the boot shows the fault on this machine (a UKI is refused by the firmware itself). */
export const faultStage = (id, cfg) => (id === "sbloader" && cfg.loader === "uki" ? "firmware" : getFault(id).stage);

const T = (en, sv) => Object.freeze({ en, sv });
export const FAULT_NAMES = Object.freeze({
  noentry: T("The boot entry is gone", "Startposten är borta"),
  kernelgone: T("The menu points to a missing kernel", "Menyn pekar på en kärna som saknas"),
  sbloader: T("Secure Boot refuses an unsigned file", "Secure Boot nekar en osignerad fil"),
  panic: T("Kernel panic: no initramfs", "Kärnpanik: ingen initramfs"),
  fullboot: T("/boot was full during the upgrade", "/boot var full vid uppgraderingen"),
  rootuuid: T("Wrong root= on the command line", "Fel root= på kommandoraden"),
  nodriver: T("The disk driver is missing in the initramfs", "Diskdrivrutinen saknas i initramfs"),
  lukspw: T("Wrong disk passphrase", "Fel lösenfras till disken"),
  raid: T("One RAID disk is missing", "En RAID-disk saknas"),
  noinit: T("The system on the root disk is damaged", "Systemet på rotdisken är skadat"),
  cycle: T("A dependency cycle", "En cykel i beroenden"),
  sbmodule: T("An unsigned kernel module is refused", "En osignerad kärnmodul nekas"),
  fstab: T("A bad line in /etc/fstab", "En felaktig rad i /etc/fstab"),
  service: T("A service fails to start", "En tjänst startar inte"),
  rofs: T("The root file system becomes read-only", "Rotfilsystemet blir skrivskyddat"),
  netwait: T("The boot waits for the network", "Starten väntar på nätverket"),
});
