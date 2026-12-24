// usage: node sandbox-plans.mjs <out.json> [random cases per profile] [seed]
// Settings of the hardening bench to try for real with sandbox-corpus.py.
import { writeFileSync } from 'node:fs';
import { LINGER_RULE, lingerRule } from '../commands.js';
import { PROFILE_IDS, PROFILES, SWITCHES, allOff, choicesOf, dropinLines, everything, recommended } from '../harden.js';
import { random } from './manager-plans.mjs';

export function sandboxPlans(extra, seed) {
  const cases = [];
  const seen = new Set();
  const add = (profile, choices) => {
    const lines = dropinLines(profile, choices);
    const key = `${profile} ${lines.join('|')}`;
    if (seen.has(key)) return;
    seen.add(key);
    cases.push({ profile, choices: Object.fromEntries(Object.entries(choices).filter(([, value]) => value !== 'off')), lines });
  };
  const next = random(seed);
  for (const profile of PROFILE_IDS) {
    add(profile, allOff(profile)); add(profile, recommended(profile)); add(profile, everything(profile));
    for (const item of SWITCHES) {
      for (const choice of choicesOf(item, profile).slice(1)) add(profile, { ...allOff(profile), [item.id]: choice });
      add(profile, { ...recommended(profile), [item.id]: 'off' });
    }
    // a systemd of the account's own (WAYS, "linger"): every preset with every account, and what decides whether it is reached
    for (const preset of [allOff, recommended, everything]) for (const account of choicesOf(SWITCHES[0], profile)) add(profile, { ...preset(profile), account });
    if (['web', 'php'].includes(profile)) for (const home of ['off', 'read-only', 'tmpfs', 'yes']) for (const users of ['off', 'yes']) for (const families of ['usual', 'ip']) for (const calls of ['off', 'service']) add(profile, { ...allOff(profile), account: profile === 'web' ? 'user' : 'off', nnp: 'yes', home, users, families, calls });
    // files by their number (WAYS, "handle"): what is hidden or read-only, and whether the service may write anywhere else on that disk
    if (profile === 'backup') for (const account of ['user', 'dynamic']) for (const tmp of ['off', 'yes']) for (const place of [{}, { state: 'yes' }, { write: 'yes' }]) for (const calls of ['off', 'service']) add(profile, { ...allOff(profile), account, ambient: 'needed', system: 'strict', home: 'yes', tmp, calls, ...place });
    // what is left of the network when all the ways round a filter are closed
    if (profile === 'web') for (const families of ['usual', 'ip', 'unix']) for (const addresses of ['off', 'local', 'none']) add(profile, { ...allOff(profile), families, addresses, archs: 'yes', calls: 'service', cgroups: 'yes' });
    for (let i = 0; i < extra; i += 1) {
      const share = next();
      add(profile, Object.fromEntries(SWITCHES.map((item) => {
        const choices = choicesOf(item, profile);
        return [item.id, next() < share ? choices[Math.floor(next() * choices.length)] : 'off'];
      })));
    }
  }
  return { rule: { on: lingerRule(), off: `sudo rm ${LINGER_RULE}` }, profiles: Object.fromEntries(PROFILE_IDS.map((id) => [id, { name: PROFILES[id].name, data: PROFILES[id].data, owner: PROFILES[id].owner, account: PROFILES[id].account, credential: PROFILES[id].text.includes('LoadCredential'), runtime: PROFILES[id].text.includes('RuntimeDirectory') }])), cases };
}
if (import.meta.url === `file://${process.argv[1]}`) writeFileSync(process.argv[2], JSON.stringify(sandboxPlans(Number(process.argv[3] || 20), Number(process.argv[4] || 1))));
