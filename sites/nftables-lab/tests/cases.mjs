// What the site itself shows as rules: every example, every suggested line and a solution for every mission.
// The unit tests use it, and regenerate.py reads it: node tests/cases.mjs texts | packets (the other modes have all they need in their file)
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { formatAddress } from "../addr.js";
import { EXAMPLE_IDS, exampleText } from "../examples.js";
import { FIXES } from "../fixes.js";
import { MISSIONS } from "../missions.js";
import { makePacket } from "../packet.js";

/** For each mission: what is changed in its example (the Swedish and the English text alike). */
export const SOLUTIONS = {
  broken: [["policy deny", "policy drop"], ["iifname lo acept", "iifname lo accept"], ["tcp dport 80, 443 accept", "tcp dport { 80, 443 } accept"], ["198.51.100.300", "198.51.100.30"], ["jump webb", "jump web"]],
  moved: [["define SSH = 22", "define SSH = 2222"]],
  replies: [["\t\tmeta l4proto {", '\t\tct state established,related accept\n\t\tiifname "lo" accept\n\t\tmeta l4proto {']],
  six: [["table ip filter\ndelete table ip filter", "table inet filter\ndelete table inet filter"], ["table ip filter {", "table inet filter {"], ["\t\ttcp dport { 22", "\t\tmeta l4proto ipv6-icmp accept\n\t\ttcp dport { 22"]],
  neighbour: [["icmpv6 type echo-request accept", "meta l4proto ipv6-icmp accept"]],
  order: [["\t\ttcp dport 80-443 accept\n", ""], ["\t\ttcp dport 443 limit rate 100/second accept", "\t\ttcp dport { 80, 443 } accept"], ["ip saddr 198.51.100.7 tcp", "ip saddr { 198.51.100.7, 198.51.100.8 } tcp"], ["\t\tip saddr 198.51.100.8 tcp dport 22 accept\n", ""], ['oifname "eth0" tcp dport 8443 accept', 'iifname "eth0" tcp dport 8443 accept']],
  list: [["ct state != established,related", "ct state != { established, related }"]],
  both: [["\t\ttcp dport { 22, 443 } accept", "\t\ttcp dport { 22, 443, 8443 } accept"]],
  limit: [["ip saddr @admin tcp dport 22 accept", "ip saddr @admin tcp dport 22 limit rate 6/minute accept"]],
  forward: [["ip daddr $WEB tcp dport 80 accept", "ip daddr $WEB tcp dport { 80, 443 } accept"], ["\t\tiifname $WAN tcp dport 8080 dnat to $WEB:80", "\t\tiifname $WAN tcp dport 8080 dnat to $WEB:80\n\t\tiifname $WAN tcp dport 8443 dnat to $WEB:443"]],
};
export function solve(id, lang) {
  let text = exampleText(MISSIONS.find((m) => m.id === id).example, lang);
  for (const [from, to] of SOLUTIONS[id]) {
    if (text.split(from).length !== 2) throw new Error(`${id}: not found once: ${from}`);
    text = text.replace(from, to);
  }
  return text;
}
/** A suggested line in a small file of its own. */
export function fixText(id, settings) {
  const fix = FIXES[id];
  const code = fix.code(settings, { names: "wan0, lan0" });
  if (fix.at === "file") return `${code}\n`;
  return `table inet t {\n\tchain c {\n\t\t${fix.at === "head" ? code : `type filter hook ${fix.at} priority filter; policy drop;\n\t\t${code}`}\n\t}\n}\n`;
}
/** Statements that were read wrongly once, and what nft says of each: they are in the group "order" of nft-check.json. */
export const STATEMENTS = {
  accepted: ["tcp dport 123 add @two { ip saddr . 234 timeout 1s } drop", "add @a4 { 1.2.3.4 } drop", "set add ip saddr @a4", "set update ip saddr timeout 1m @a4 accept", "ct state not new accept", "meta priority 1:10 accept", 'log prefix "a" level warn accept', "limit rate 100 kbytes / day accept", "nftrace set 1", "tcp dport {22,23}drop", "tcp dport 22;drop", "tcp dport 22accept", "ip saddr 1.2.3.4drop"],
  refused: ["tcp dport 23drop", "tcp dport 22-23drop", "ip saddr 10.0.0.0/8drop", "ip6 saddr ::1accept", "ct state newaccept", "limit rate 5/minuteaccept"],
};
export const statementText = (line) => `flush ruleset\ntable inet t {\n\tset a4 {\n\t\ttype ipv4_addr\n\t\tflags dynamic,timeout\n\t}\n\tset two {\n\t\ttype ipv4_addr . inet_service\n\t\tflags dynamic,timeout\n\t}\n\tchain c {\n\t\ttype filter hook input priority 0;\n\t\t${line}\n\t}\n}\n`;
const table = (...items) => `table inet t {\n${items.map((x) => `\t${x}\n`).join("")}}\n`;
const SHUT = "chain i {\n\t\ttype filter hook input priority 0; policy drop;\n\t\ttcp dport 443 accept\n\t}";
const inner = (...rules) => `chain i {\n\t\ttype filter hook input priority 0; policy drop;\n${rules.map((r) => `\t\t${r}\n`).join("")}\t}`;
/** Whole files that were judged wrongly once. The kernel refuses secmark without SELinux: "not understood" is right. */
export const FILES = {
  // Each block of a table says anew whether the table sleeps.
  asleep: `flush ruleset\n${table("flags dormant", SHUT)}`,
  woken: `flush ruleset\n${table("flags dormant", SHUT)}${table()}`,
  wokenByRule: `flush ruleset\n${table("flags dormant", SHUT)}${table("chain x {\n\t\taccept\n\t}")}`,
  stillAsleep: `flush ruleset\n${table("flags dormant", SHUT)}add chain inet t x\n`,
  putToSleep: `flush ruleset\n${table(SHUT)}${table("flags dormant")}`,
  // An element for everything else, also in a map with names of interfaces.
  everythingElse: `flush ruleset\n${table("chain w {\n\t\ttcp dport 22 accept\n\t}", inner('iifname vmap { "lo" : accept, "eth0" : jump w, * : drop }', "tcp dport 443 accept"))}`,
  everythingElseAccept: `flush ruleset\n${table(inner('iifname vmap { "eth0" : drop, * : accept }'))}`,
  // Maps to named objects.
  counters: `flush ruleset\n${table("counter web {\n\t}", "counter ssh {\n\t}", "map ports {\n\t\ttype inet_service : counter\n\t\telements = { 443 : \"web\", 22 : \"ssh\" }\n\t}", inner("counter name tcp dport map @ports", "tcp dport 22 accept"))}`,
  quotas: `flush ruleset\n${table("quota much {\n\t\tover 500 mbytes\n\t}", "map ports {\n\t\ttype inet_service : quota\n\t\telements = { 443 : \"much\" }\n\t}", inner("quota name tcp dport map @ports drop", "tcp dport { 22, 443 } accept"))}`,
  secmark: `flush ruleset\n${table("secmark ssh_server {\n\t\t\"system_u:object_r:ssh_server_packet_t:s0\"\n\t}", "map secmapping_in {\n\t\ttype inet_service : secmark\n\t\telements = { 22 : \"ssh_server\" }\n\t}", "chain y {\n\t\ttype filter hook input priority -225;\n\t\tct state new meta secmark set tcp dport map @secmapping_in\n\t\tct state new ct secmark set meta secmark\n\t\tct state established,related meta secmark set ct secmark\n\t}")}`,
  neighbour: `flush ruleset\n${table(inner("icmpv6 type nd-neighbor-solicit icmpv6 taddr fe80::1 accept", "icmpv6 type mld-listener-query icmpv6 taddr ff02::1 accept", "icmpv6 type nd-redirect icmpv6 daddr fe80::/10 drop"))}`,
};
export const FIX_SETTINGS = [{}, { admin: "2001:db8::7", port: 2222 }];
export const siteTexts = () => [
  ...EXAMPLE_IDS.flatMap((id) => [exampleText(id, "en"), exampleText(id, "sv")]),
  ...Object.keys(FIXES).flatMap((id) => FIX_SETTINGS.map((s) => fixText(id, s))),
  ...Object.keys(SOLUTIONS).flatMap((id) => [solve(id, "en"), solve(id, "sv")]),
  ...Object.values(FILES),
];

/** A packet of kernel-traces.json with numbers instead of names, as regenerate.py needs it. */
function numbers(keys, list) {
  const { packet, errors } = makePacket(Object.fromEntries(keys.map((k, i) => [k, list[i]]).filter(([, v]) => v !== null && v !== undefined)));
  if (!packet) throw new Error(errors.join());
  return { ...packet, saddr: formatAddress(packet.fam, packet.saddr), daddr: formatAddress(packet.fam, packet.daddr) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "texts") process.stdout.write(JSON.stringify([...new Set(siteTexts())]));
  if (["logins", "answers", "strangers", "neighbours", "timed"].includes(process.argv[2])) process.stdout.write("[]");
  if (process.argv[2] === "packets") {
    const { keys, cases } = JSON.parse(readFileSync(new URL("kernel-traces.json", import.meta.url), "utf8"));
    process.stdout.write(JSON.stringify(cases.map((c) => ({ ...c, packets: c.packets.map(([list]) => numbers(keys, list)) }))));
  }
}
