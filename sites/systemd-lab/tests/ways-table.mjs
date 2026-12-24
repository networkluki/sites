// Every row of "What an intruder could do" and every way out of the sandbox (REACH and WAYS in harden.js): does the way open the row,
// and how is that known? A pair that is left out fails the test, and so does one that differs from harden.js or from sandbox.json.
//   T  opens it, tried for real: see TRIED     t  does not, tried for real
//   R  opens it, worked out                    r  does not, worked out
//   F  only through a folder on the same disk that the service may write in, tried both ways: the rule of the row says when
//   =  the way starts with this very row
// The row "own" is not here: it is always open, so there is nothing to go round.
const HEAD = 'ask processes tunables module disks plant users same handle disk linger crontab';
const ROWS = `
root        T R R R R R r R r r t r
ask         = R R R R R R R r r T R
gain        T R R R R R R R r r T R
system      T R R R R R r R r r t r
etc         T T R R R R r T r r t r
files       T T R R R R T R F r T R
homes       T T R R R R R R T R T R
tmp         T T R R R R R R T R T R
suid        T R R R R R R R r r T R
disks       T T R R = R r R r = t r
module      R R R = R R r R r r r r
tunables    T T = R R R r R r r t r
clock       T R R R R R r R r r t r
see         T R R R R R R R r r T R
trace       T T R R R R R R r r T R
namespaces  T R R R R R R R r r T R
memory      T R R R R R R R r r T R
calls       T R R R R R R R r r T R
outside     T R R R R R R R r r T R
local       T R R R R R R R r r T R
sniff       T R R R R R r R r r t r
`;
/** Why the letters are what they are. `as`: what the way leads to. `field`: the value in sandbox.json that is 0 when the way was open. */
export const WHY = {
  ask: { as: 'root', field: 'ask', note: 'systemd started a service for it. What such a service can do is "outside", "root" in sandbox.json, row by row. No modules in that kernel.' },
  processes: { as: 'root', field: 'memFile', note: 'It opened the memory of a process outside. That of systemd is as open to it, and then it does what systemd can.' },
  tunables: { as: 'root', field: 'sysctl', note: 'It could write below /proc/sys/kernel. The program in core_pattern was not changed: that setting belongs to the whole computer, the one the test runs on too.' },
  module: { as: 'root', field: null, note: 'The kernel under the tests has no modules. A module is part of the kernel.' },
  disks: { as: 'root', field: 'disk', note: 'It opened a device file that nothing answers to. A real disk holds the programs root runs.' },
  plant: { as: 'root', field: 'cron', note: 'It wrote where the jobs of cron and the units of systemd are. Both run what they find there as root.' },
  users: { as: 'account', field: 'userFile', note: 'As another user it wrote through a process of that user outside. In that process it can do what any account can: "outside", "account".' },
  same: { as: 'root', field: 'twinRoot', note: 'Through a powerless process of root outside it could write in /etc. A cron job there runs with everything root has.' },
  handle: { as: 'reader', field: 'handle', note: 'Files are opened past what hides them, but file rights and system calls stay as they are. For root the way "same" is open too, and that one opens every row.' },
  disk: { as: 'reader', field: 'disk', note: 'It reads what is on the disk, and /tmp is there unless it is in memory. It writes nothing. What a key or a password it finds there could open is not counted.' },
  linger: { as: 'account', field: 'linger', note: 'In every case where it worked, the program that was started outside tried each row itself. No modules in that kernel.' },
  crontab: { as: 'account', field: 'ownCron', note: 'It wrote where crontab(1) puts the jobs of a user. cron starts them as that user, outside: "outside", "account".' },
};
/** Where a "T" comes from, for all but "ask" and "linger": there a program outside tried every row. The value in sandbox.json is 0 when the row was open that way. */
export const TRIED = {
  processes: { etc: 'procEtc', files: 'procEtc', homes: 'procDiary', tmp: 'procTmp', disks: 'procDisk', tunables: 'procSysctl', trace: 'memFile' },
  users: { files: 'userFile' }, same: { etc: 'twinRoot' }, handle: { homes: 'handle', tmp: 'handleTmp' },
};
/** way -> row -> letter */
export const TABLE = Object.fromEntries(HEAD.split(' ').map((way, at) => [way, Object.fromEntries(ROWS.trim().split('\n').map((line) => { const [row, ...letters] = line.split(/\s+/); return [row, letters[at]]; }))]));
export const OPENS = /^[TR]$/;
