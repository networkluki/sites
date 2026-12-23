// The lab "do not lock yourself out": an admin who is logged in over SSH changes the firewall. Pure.
// The rules are run through the same kernel model as the traffic, so the outcome is not scripted.
import { filterPacket, loadRules, makeKernel } from "./netfilter.js?v=9f23131f69";
import { PRESETS, rulesetText } from "./rules.js?v=9f23131f69";
import { ADMIN4, SERVER4 } from "./scenarios.js?v=9f23131f69";

const OLD = PRESETS.web;
/** The files to try. "typo" does not even parse. */
export const FILES = Object.freeze({
  nossh: PRESETS.nossh,
  noest: Object.freeze({ ...PRESETS.nossh, rules: Object.freeze(PRESETS.nossh.rules.filter((r) => r.ct !== "established")) }),
  typo: null,
  good: PRESETS.adminssh,
});
export const FILE_IDS = Object.freeze(Object.keys(FILES));
export const TIMER_SECONDS = 120;
const WAIT_SECONDS = 150;
export const COMMANDS = Object.freeze({
  check: "nft -c -f /root/new.nft",
  backup: "(echo 'table inet filter'; echo 'delete table inet filter'; nft -s list table inet filter) > /root/rollback.nft",
  arm: "systemd-run --on-active=2min --timer-property=AccuracySec=1s --unit=nft-rollback /usr/sbin/nft -f /root/rollback.nft",
  load: "nft -f /root/new.nft",
  test: `ssh -o ControlPath=none admin@${SERVER4}`,
  cancel: "systemctl stop nft-rollback.timer",
  save: "cp --backup=numbered /root/new.nft /etc/nftables.conf",
});
/** The safe order, as a list to follow. */
export const SAFE_ORDER = Object.freeze(["check", "backup", "arm", "load", "test", "cancel", "save"]);
/** The file as text. In the file "typo", "dport" is misspelt in the first rule about SSH. */
export function fileText(file) {
  const text = rulesetText(FILES[file] ?? PRESETS.adminssh);
  return file === "typo" ? text.replace("tcp dport 22 ", "tcp dprot 22 ") : text;
}
/** What the real nft 1.0.9 prints for that file (compared in the tests' fixtures). */
export const TYPO_OUTPUT = "/root/new.nft:26:7-11: Error: syntax error, unexpected string\n\t\ttcp dprot 22 ip saddr @admin4 accept\n\t\t    ^^^^^";

const packet = (sport, flags) => ({ proto: "tcp", src: ADMIN4, dst: SERVER4, sport, dport: 22, flags, iif: "eth0" });
const SESSION = 50222;

export function makeLab(file = "nossh") {
  const kernel = makeKernel(OLD, 0);
  filterPacket(kernel, packet(SESSION, "S"), 0);
  filterPacket(kernel, packet(SESSION, "A"), 0);
  return { file, kernel, now: 0, loaded: "old", checked: false, backup: false, timer: null, testedAt: null, loadedAt: null, saved: false, safe: { check: false, backup: false, arm: false, load: false, test: false, cancel: false }, session: true, attempts: 0, log: [], facts: new Set() };
}
export function chooseFile(lab, file) {
  if (!FILE_IDS.includes(file)) return;
  lab.file = file;
  lab.checked = false;
  lab.safe = { ...lab.safe, check: false, load: false, test: false, cancel: false };
}
const works = (lab, sport, flags) => filterPacket(lab.kernel, packet(sport, flags), lab.now).verdict === "accept";
const note = (lab, action, result, output = null) => {
  lab.log.push({ action, result, output, time: lab.now, command: COMMANDS[action] ?? null });
  if (lab.log.length > 30) lab.log.shift();
};
/** Can the admin still type in the session that was open from the start? */
export const canType = (lab) => lab.session;
export const isLockedOut = (lab) => !lab.session && lab.loginWorks === false;

function pass(lab, seconds) {
  lab.now += seconds;
  if (lab.timer !== null && lab.now >= lab.timer) {
    lab.timer = null;
    const broken = lab.loaded !== "old" && !isOk(lab);
    loadRules(lab.kernel, OLD, lab.now);
    lab.loaded = "old";
    lab.loginWorks = undefined;
    lab.session = works(lab, SESSION, "A"); // TCP has kept trying, so the old session comes back too
    note(lab, "rollback", "rolledBack");
    if (broken) lab.facts.add("rollback");
  }
}
const isOk = (lab) => lab.loaded === "good";

/** Does one thing; an action that cannot be done right now is noted with the reason. */
export function act(lab, action) {
  const typed = Object.hasOwn(COMMANDS, action) && action !== "test";
  if (typed && !lab.session) return note(lab, action, "noSession");
  if (typed) pass(lab, 5);
  if (typed && !lab.session) return note(lab, action, "noSession");
  if (action === "check") {
    lab.checked = lab.file !== "typo";
    lab.safe.check = lab.checked;
    return note(lab, action, lab.checked ? "checkOk" : "checkBad", lab.checked ? null : TYPO_OUTPUT);
  }
  if (action === "backup") {
    if (lab.loaded !== "old") return note(lab, action, "backupLate");
    lab.backup = true;
    lab.safe.backup = true;
    return note(lab, action, "backupOk");
  }
  if (action === "arm") {
    if (!lab.backup) return note(lab, action, "armNoFile");
    if (lab.timer !== null) return note(lab, action, "armTwice");
    lab.timer = lab.now + TIMER_SECONDS;
    lab.safe.arm = true;
    return note(lab, action, "armOk", "Running timer as unit: nft-rollback.timer\nWill run service as unit: nft-rollback.service");
  }
  if (action === "load") {
    if (lab.file === "typo") return note(lab, action, "loadBad", TYPO_OUTPUT);
    loadRules(lab.kernel, FILES[lab.file], lab.now);
    lab.loaded = lab.file;
    lab.loginWorks = undefined;
    lab.safe.load = lab.timer !== null;
    lab.safe.test = false;
    lab.session = works(lab, SESSION, "A");
    if (!lab.session) return note(lab, action, lab.timer === null ? "loadCutForGood" : "loadCut");
    return note(lab, action, lab.timer === null ? "loadNoTimer" : "loadOk");
  }
  if (action === "test") {
    pass(lab, 5);
    lab.attempts += 1;
    lab.loginWorks = works(lab, SESSION + lab.attempts, "S");
    if (lab.loginWorks) {
      lab.safe.test = lab.loaded !== "old" && lab.safe.load;
      return note(lab, action, "loginOk");
    }
    if (lab.session) lab.facts.add("survived"); // the old session lives, a new login does not
    return note(lab, action, "loginFails", `ssh: connect to host ${SERVER4} port 22: Connection timed out`);
  }
  if (action === "cancel") {
    if (lab.timer === null) return note(lab, action, "cancelNothing");
    lab.timer = null;
    lab.safe.cancel = lab.safe.test;
    return note(lab, action, lab.safe.test ? "cancelOk" : "cancelUntested");
  }
  if (action === "save") {
    lab.saved = true;
    if (lab.loaded === "good" && lab.loaded === lab.file && Object.values(lab.safe).every(Boolean)) {
      lab.facts.add("safe");
      return note(lab, action, "saveSafe");
    }
    return note(lab, action, lab.loginWorks && lab.loaded === lab.file ? "saveOk" : "saveUntested");
  }
  if (action === "wait") {
    const armed = lab.timer !== null;
    pass(lab, WAIT_SECONDS);
    return armed ? undefined : note(lab, action, lab.session ? "waited" : "waitedLocked");
  }
  return undefined;
}
