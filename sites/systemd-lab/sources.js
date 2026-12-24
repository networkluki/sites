// Where the facts come from, and how each was checked: "compared" the page's answers were compared with the program,
// "read" read as a whole or the parts used here, "excerpt" only seen as an excerpt in a search result.
const MAN = 'https://www.freedesktop.org/software/systemd/man/257/';
const CODE = 'https://github.com/systemd/systemd/tree/v257.13/src/';
export const SOURCES = [
  ['unit', 'systemd.unit(5), version 257', 'systemd', `${MAN}systemd.unit.html`, 'read'],
  ['service', 'systemd.service(5), version 257', 'systemd', `${MAN}systemd.service.html`, 'read'],
  ['timer', 'systemd.timer(5), version 257', 'systemd', `${MAN}systemd.timer.html`, 'read'],
  ['time', 'systemd.time(7), version 257', 'systemd', `${MAN}systemd.time.html`, 'read'],
  ['exec', 'systemd.exec(5), version 257', 'systemd', `${MAN}systemd.exec.html`, 'read'],
  ['resource', 'systemd.resource-control(5), version 257', 'systemd', `${MAN}systemd.resource-control.html`, 'read'],
  ['socket', 'systemd.socket(5), version 257', 'systemd', `${MAN}systemd.socket.html`, 'read'],
  ['systemctl', 'systemctl(1), version 257', 'systemd', `${MAN}systemctl.html`, 'read'],
  ['journalctl', 'journalctl(1), version 257', 'systemd', `${MAN}journalctl.html`, 'read'],
  ['analyze', 'systemd-analyze(1), version 257', 'systemd', `${MAN}systemd-analyze.html`, 'compared'],
  ['calendarcode', 'calendarspec.c: calendar expressions', 'systemd', `${CODE}shared/calendarspec.c`, 'compared'],
  ['securitycode', 'analyze-security.c: the exposure table', 'systemd', `${CODE}analyze/analyze-security.c`, 'compared'],
  ['loadcode', 'load-fragment.c and conf-parser.c: how unit files are read', 'systemd', `${CODE}core/load-fragment.c`, 'compared'],
  ['jobcode', 'transaction.c, job.c and service.c: jobs, order and restarts', 'systemd', `${CODE}core/transaction.c`, 'compared'],
  ['login', 'logind-dbus.c and its rules for polkit: who may have a systemd of their own', 'systemd', `${CODE}login/logind-dbus.c`, 'compared'],
  ['cron', 'cron(8) and crontab(5), package cron 3.0pl1-184ubuntu2', 'Debian / Ubuntu', 'https://manpages.debian.org/stable/cron/crontab.5.en.html', 'compared'],
  ['cgroup', 'Control Group v2', 'The Linux kernel', 'https://docs.kernel.org/admin-guide/cgroup-v2.html', 'memory'],
  ['tz', 'Time Zone Database, version 2026f', 'IANA', 'https://www.iana.org/time-zones', 'compared'],
  ['debian', 'Package systemd in Debian', 'Debian', 'https://packages.debian.org/systemd', 'excerpt'],
  ['arch', 'Package systemd in Arch Linux', 'Arch Linux', 'https://archlinux.org/packages/core/x86_64/systemd/', 'excerpt'],
].map(([id, title, publisher, url, how]) => ({ id, title, publisher, url, how }));
export const getSource = (id) => SOURCES.find((source) => source.id === id);
/** Only plain https links to a public host name. */
export function isSafeUrl(text) {
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(url.hostname);
  } catch {
    return false;
  }
}
