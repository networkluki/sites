// Sources: [id, title, publisher, url, how]. how: "ran" when the program itself was run and compared,
// "read" for manuals and code that were read, "excerpt" when only a search excerpt could be read while the
// page was made, "memory" when the entry is a pointer that was not opened.
const ROWS = [
  ["nft-run", "nftables 1.0.9 (also 1.0.2, 1.1.1, 1.1.5 and 1.1.7): which files are refused, and what is loaded", "netfilter.org", "https://netfilter.org/projects/nftables/", "ran"],
  ["kernel-run", "Linux 6.18 and 6.8: verdicts and traces of test packets, and real TCP logins", "kernel.org", "https://www.kernel.org/", "ran"],
  ["man-nft", "nft(8), version 1.1.1", "netfilter.org", "https://netfilter.org/projects/nftables/manpage.html", "read"],
  ["man-systemd", "systemd-run(1) and systemd.timer(5), version 255", "systemd", "https://www.freedesktop.org/software/systemd/man/latest/systemd-run.html", "read"],
  ["man-ssh", "ssh(1) and ssh_config(5), OpenSSH 9.6", "OpenBSD", "https://man.openbsd.org/ssh_config", "read"],
  ["destroy", "nftables 1.0.7 release", "LWN.net", "https://lwn.net/Articles/926067/", "excerpt"],
  ["debian-versions", "nftables in Debian: 1.0.6 in Debian 12, 1.1.3 in Debian 13", "Debian", "https://tracker.debian.org/pkg/nftables", "excerpt"],
  ["wiki-chains", "Configuring chains", "nftables wiki", "https://wiki.nftables.org/wiki-nftables/index.php/Configuring_chains", "excerpt"],
  ["rfc4890", "RFC 4890: Recommendations for Filtering ICMPv6 Messages in Firewalls", "IETF", "https://www.rfc-editor.org/rfc/rfc4890.html", "excerpt"],
  ["docker", "Docker with nftables", "Docker", "https://docs.docker.com/engine/network/firewall-nftables/", "excerpt"],
  ["rfc4861", "RFC 4861: Neighbor Discovery for IP version 6", "IETF", "https://www.rfc-editor.org/rfc/rfc4861.html", "memory"],
  ["rfc8201", "RFC 8201: Path MTU Discovery for IP version 6", "IETF", "https://www.rfc-editor.org/rfc/rfc8201.html", "memory"],
  ["rfc5737", "RFC 5737 and RFC 3849: addresses for documentation", "IETF", "https://www.rfc-editor.org/rfc/rfc5737", "memory"],
  ["conntrack", "Netfilter Conntrack Sysfs variables", "The Linux kernel", "https://docs.kernel.org/networking/nf_conntrack-sysctl.html", "memory"],
  ["debian-wiki", "nftables", "Debian wiki", "https://wiki.debian.org/nftables", "memory"],
  ["arch-wiki", "nftables", "ArchWiki", "https://wiki.archlinux.org/title/Nftables", "memory"],
];
export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, how]) => Object.freeze({ id, title, publisher, url, how })));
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
