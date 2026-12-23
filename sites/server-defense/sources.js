// Sources: [id, title, publisher, url, how]. how: "ran" when the program itself was run and compared,
// "read" for files and manuals that were read, "excerpt" when only a search excerpt could be read
// while the page was made, "memory" when the entry is a pointer that was not opened.
const ROWS = [
  ["kernel-run", "nftables 1.0.9 on Linux 6.18: verdicts and traces of test packets", "netfilter.org", "https://netfilter.org/projects/nftables/", "ran"],
  ["f2b-run", "fail2ban 1.0.2: filters, counting, banning and the nftables action", "fail2ban", "https://github.com/fail2ban/fail2ban/tree/1.0.2", "ran"],
  ["apache-run", "Apache HTTP Server 2.4.58: log lines for refused and missing pages, with and without mod_remoteip", "Apache Software Foundation", "https://httpd.apache.org/docs/2.4/", "ran"],
  ["man-nft", "nft(8), version 1.0.9: verdicts, chains, sets, limit", "netfilter.org", "https://netfilter.org/projects/nftables/manpage.html", "read"],
  ["jail-conf", "jail.conf and action.d/nftables.conf, version 1.0.2", "fail2ban", "https://github.com/fail2ban/fail2ban/blob/1.0.2/config/jail.conf", "read"],
  ["man-systemd", "systemd-run(1) and systemd.timer(5), version 255", "systemd", "https://www.freedesktop.org/software/systemd/man/latest/systemd-run.html", "read"],
  ["man-ssh", "ssh_config(5), OpenSSH 9.6: ControlPath", "OpenBSD", "https://man.openbsd.org/ssh_config", "read"],
  ["wiki-chains", "Configuring chains", "nftables wiki", "https://wiki.nftables.org/wiki-nftables/index.php/Configuring_chains", "excerpt"],
  ["wiki-timeouts", "Element timeouts", "nftables wiki", "https://wiki.nftables.org/wiki-nftables/index.php/Element_timeouts", "memory"],
  ["wiki-meters", "Meters", "nftables wiki", "https://wiki.nftables.org/wiki-nftables/index.php/Meters", "excerpt"],
  ["conntrack", "Netfilter Conntrack Sysfs variables", "The Linux kernel", "https://docs.kernel.org/networking/nf_conntrack-sysctl.html", "excerpt"],
  ["remoteip", "Apache Module mod_remoteip", "Apache Software Foundation", "https://httpd.apache.org/docs/2.4/mod/mod_remoteip.html", "excerpt"],
  ["rfc4890", "RFC 4890: Recommendations for Filtering ICMPv6 Messages in Firewalls", "IETF", "https://www.rfc-editor.org/rfc/rfc4890.html", "excerpt"],
  ["rfc5737", "RFC 5737: IPv4 Address Blocks Reserved for Documentation", "IETF", "https://www.rfc-editor.org/rfc/rfc5737", "excerpt"],
  ["debian-nft", "nftables", "Debian wiki", "https://wiki.debian.org/nftables", "excerpt"],
  ["debian-ssh98", "fail2ban 1.1.0-8, patch update-ssh-9.8.diff", "Debian", "https://sources.debian.org/src/fail2ban/1.1.0-8/debian/patches/update-ssh-9.8.diff", "excerpt"],
  ["arch-nft", "nftables", "ArchWiki", "https://wiki.archlinux.org/title/Nftables", "memory"],
  ["arch-f2b", "Fail2ban", "ArchWiki", "https://wiki.archlinux.org/title/Fail2ban", "memory"],
  ["arch-ssh", "OpenSSH", "ArchWiki", "https://wiki.archlinux.org/title/OpenSSH", "memory"],
];
export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, how]) => Object.freeze({ id, title, publisher, url, how })));
export const SOURCE_IDS = Object.freeze(SOURCES.map((s) => s.id));
export const getSource = (id) => SOURCES.find((s) => s.id === id) ?? null;
/** Only plain https links without credentials may become links on the page. */
export function isSafeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
