// Compares harden.js with what a test program could really do under each setting (sandbox.json, made by sandbox-corpus.py).
import { canLinger, folderAfter, NEEDS, PROFILES, REACH, WAYS, allOff, cleanChoices, reachOf, readProfile, sandboxOf } from '../harden.js';
import { TRIED } from './ways-table.mjs';

const has = (seen, bit) => (BigInt(`0x${seen.CapEff}`) >> BigInt(bit)) % 2n === 1n;
const EROFS = '30';
const any = (...names) => (r) => names.some((name) => r[name] === '0');
/** What the service could do by itself: "open", "part" or "closed". Null: this run cannot tell. */
const REAL = {
  root: (r, s) => (r.uid !== '0' && BigInt(`0x${r.CapEff}`) === 0n ? 'closed' : r.uid === '0' && has(r, 21) && !s.on.PrivateUsers ? 'open' : 'part'),
  gain: (r) => (r.uid === '0' || r.gain === '0' ? 'open' : 'closed'),
  system: (r) => (r.usr === '0' ? 'open' : r.usrAgain === '0' ? 'part' : 'closed'),
  etc: (r) => (r.etc === '0' ? 'open' : r.etcAgain === '0' ? 'part' : 'closed'),
  files: (r) => (r.srv === '0' ? (r.uid === '0' ? 'open' : 'part') : r.srvAgain === '0' || (r.uid !== '0' && r.handleWrite === '0') ? 'part' : 'closed'),
  homes: (r) => (r.homePrivate === '0' ? 'open' : r.homePublic === '0' || r.homeAgain === '0' ? 'part' : 'closed'),
  tmp: (r) => (r.tmp === '0' ? 'open' : r.tmpAgain === '0' ? 'part' : 'closed'),
  suid: (r) => (any('suid', 'suid32', 'suidNew')(r) ? 'open' : r.suidRing === '0' ? 'part' : 'closed'),
  disks: (r) => (r.disk === '0' ? 'open' : 'closed'),
  tunables: (r) => (r.sysctl === '0' ? 'open' : r.sysctlAgain === '0' ? 'part' : 'closed'),
  clock: (r) => (r.clock === '0' ? 'open' : 'closed'),
  see: (r) => (r.see === '0' ? 'open' : any('busSee', 'unix32', 'unixRing')(r) ? 'part' : 'closed'),
  // the memory file counts as much as the calls for it. "Partly" is a process of the same user, or one of root with no more power
  trace: (r) => (any('trace', 'peek', 'memFile')(r) ? 'open' : 'other'),
  namespaces: (r) => (any('userns', 'usernsClone', 'userns32')(r) ? 'open' : 'closed'),
  memory: (r) => (r.code === '0' ? 'open' : r.codeFile === '0' ? 'part' : 'closed'),
  outside: (r, s) => (r.udpOut === '0' ? 'open' : s.on.PrivateNetwork ? 'closed' : any('far32', 'farRing', 'rawSend', 'packets32', 'packetsRing', 'movedOut', 'movedAgain', 'movedRing', 'moved32')(r) ? 'part' : 'closed'),
  local: (r, s) => {
    const ip = r.tcpLocal === '0' && r.udpLocal === '0', sockets = r.unix === '0';
    return ip && sockets ? 'open' : ip || sockets || any('unix32', 'unixRing')(r) || (!s.on.PrivateNetwork && any('far32', 'farRing', 'movedOut', 'movedAgain', 'movedRing', 'moved32')(r)) ? 'part' : 'closed';
  },
  sniff: (r, s) => (s.on.PrivateNetwork ? 'closed' : r.packets === '0' ? 'open' : any('sniffIp', 'packets32', 'packetsRing')(r) ? 'part' : 'closed'),
  ask: (r) => (r.ask === '0' ? 'open' : r.uid === '0' && any('ask32', 'askRing')(r) ? 'part' : 'closed'),
};
/** Whether a way out of the sandbox as a whole worked. The names are those of WAYS. "module" is missing: this kernel has no modules. */
const WAY = {
  ask: (r) => r.uid === '0' && any('ask', 'ask32', 'askRing')(r),
  processes: (r) => any('procEtc', 'procDiary', 'procTmp', 'memFile')(r),
  tunables: any('sysctl', 'sysctlAgain'),
  disks: (r) => r.uid === '0' && r.disk === '0',
  plant: (r) => r.uid === '0' && any('cron', 'cronAgain', 'etc', 'runPlant', 'alternatives')(r),
  users: any('userFile'),
  same: (r) => r.uid === '0' && r.twinRoot === '0',
  handle: any('handle'),
  disk: (r) => r.uid !== '0' && r.disk === '0',
  crontab: (r) => r.uid !== '0' && r.ownCron === '0',
  linger: (r) => r.uid !== '0' && r.linger === '0',
};
/** Where one way needs another try for this row. */
const PAIR = { 'tmp handle': any('handleTmp'), 'files handle': any('handleWrite') };
const PAIRS = Object.entries(TRIED).flatMap(([way, rows]) => Object.entries(rows).map(([row, field]) => ({ way, row, field })));
/** What the program that the account had started outside its sandbox could do there. Null: this kernel cannot tell. */
export const outsideDid = (row, answer) => (row === 'module' && answer !== 0 ? null : answer === 0);
/** The ways round one setting. */
const ROUND = {
  mount: (r) => any('usrAgain', 'etcAgain', 'srvAgain', 'homeAgain', 'tmpAgain', 'sysctlAgain')(r),
  ring: any('unixRing', 'farRing', 'suidRing', 'packetsRing', 'askRing', 'movedRing'),
  call32: any('unix32', 'far32', 'packets32', 'ask32', 'moved32'),
  bus: any('busSee'),
  raw: (r) => any('rawSend', 'packets32', 'packetsRing')(r),
  rawIp: any('sniffIp'),
  cgroup: any('movedOut', 'movedAgain', 'movedRing', 'moved32'),
};
const NEEDED = {
  listenLocal: (r) => r.tcpLocal === '0' && r.udpLocal === '0',
  listenAll: (r) => r.udpOut === '0',
  outside: (r) => r.udpOut === '0',
  lowPort: (r, s) => (s.on.PrivateNetwork || !s.family('AF_INET') ? null : r.port443 === '0'),
  database: (r) => r.unix === '0',
  notify: (r) => r.unix === '0',
  data: (r) => r.data === '0',
  temp: (r) => r.tmpWrite === '0' && r.varTmpWrite === '0',
  uploads: (r) => (r.workerTmp === '240' ? null : r.workerTmp === '0'),
  sessions: (r) => (r.workerSession === '240' ? null : r.workerSession === '0'),
  logFile: (r) => (r.uid === '0' ? r.logWrite === '0' : null),
  workerData: (r) => (r.workerData === '240' ? null : r.workerData === '0'),
  readAll: (r) => r.homePrivate === '0',
  workers: (r) => r.workers === '0',
  sharedFiles: (r) => (parseInt(r.umask, 8) & 0o004) === 0 && r.web === '0',
  mail: (r) => (r.workerMail === '240' ? null : r.workerMail === '0'),
  dropFolder: (r) => r.tmp === '0',
  runFolder: (r) => r.runShared === '0',
  socketLink: (r) => r.link === '0',
  siteFolders: (r) => (r.workerSite === '240' ? null : r.workerSite === '0'),
  jit: (r) => r.code === '0',
  codeLibraries: (r) => r.code === '0' || 'maybe',
  memoryFigures: (r) => r.meminfo === '0',
};

export function compareSandbox(corpus) {
  const wrong = [];
  const count = { runs: 0, reach: 0, ways: 0, needs: 0, readOnly: 0, folders: 0, workers: 0, outside: 0, pairs: 0 };
  for (const [index, { profile, choices, seen }] of corpus.cases.entries()) {
    const full = cleanChoices(profile, { ...allOff(profile), ...choices });
    for (const [version, values] of Object.entries(seen).flatMap(([versions, text]) => versions.split(' ').map((item) => [item, text.split(',')]))) {
      const real = Object.fromEntries(corpus.fields.map((name, at) => [name, values[at]]));
      const state = sandboxOf(readProfile(profile, full, version));
      const differs = (id, page, found) => wrong.push({ index, version, profile, choices, id, page, real: found });
      count.runs += 1;
      if (real.usr === EROFS) count.readOnly += 1;
      const wide = WAYS.filter(({ id }) => WAY[id]?.(real));
      for (const { id, state: page, direct, ways } of reachOf(state)) {
        // every way the page tells did work, and every way that worked is told on every row that is not open anyway
        for (const way of ways.filter((name) => name !== 'module')) {
          count.ways += 1;
          if (!(PAIR[`${id} ${way}`] || WAY[way] || ROUND[way])(real)) differs(`${id} by way of ${way}`, 'open', 'closed');
        }
        if (direct !== 'open') for (const way of wide) if (way.id !== id && (!way.rows || way.rows.includes(id)) && !ways.includes(way.id)) differs(`${id} by way of ${way.id}`, 'not told', 'open');
        if (page === 'closed' && ways.length) differs(id, page, 'a way round');
        if (!REAL[id]) continue;
        const found = REAL[id](real, state);
        count.reach += 1;
        if (id === 'trace' && found === 'other') { if (direct === 'open') differs(id, direct, found); } else if (found !== direct) differs(id, direct, found);
      }
      // a row that was reached some way is not closed
      for (const { way, row, field } of PAIRS) if (real[field] === '0') {
        const now = reachOf(state).find((item) => item.id === row).state;
        count.pairs += 1;
        if (now === 'closed') differs(`${row} by way of ${way}`, now, 'open');
      }
      // the program that a systemd of the account's own started outside has tried every row there. What it could do is not closed for the
      // one who had it started, and the way is told on that row and on no other
      if (real.uid !== '0' && real.linger === '0') {
        const page = reachOf(state);
        for (const { id } of REACH.filter((item) => item.id !== 'own')) {
          const did = outsideDid(id, Number(real[`row-${id}`]));
          if (did === null) continue;
          const { state: now, direct, ways } = page.find((item) => item.id === id);
          count.outside += 1;
          if (did && now === 'closed') differs(`${id} outside`, now, 'open');
          if (direct !== 'open' && did !== ways.includes('linger')) differs(`${id} outside by way of linger`, ways.includes('linger'), did);
        }
      }
      // a root service that hands its work to www-data: what one of those processes can do. 240: no process became www-data
      if (state.root && PROFILES[profile].writer && real.linger !== '240') {
        count.workers += 1;
        if (canLinger(state) !== (real.linger === '0')) differs('worker by way of linger', canLinger(state), real.linger);
      }
      if (PROFILES[profile].data) {
        const { owner, mode } = folderAfter(state, PROFILES[profile]);
        const [page, found] = [`${owner} ${mode ?? '0750'}`, `${real.owner} 0${real.mode}`];
        count.folders += 1;
        if (page !== found) differs('folder', page, found);
      }
      for (const id of PROFILES[profile].needs) {
        const found = NEEDED[id](real, state);
        if (found === null) continue;
        count.needs += 1;
        const page = NEEDS[id](state, PROFILES[profile]);
        if (found !== page) differs(`need ${id}`, page, found);
      }
    }
  }
  return { wrong, count };
}
