// Looks for passwords, keys and tokens that are written out in a unit or a command. It goes by names, options and
// well-known shapes, so it can never find all of them. What it gives back is the name, never the value.
// Every step goes through the text once: a pasted text can be 200,000 characters long.

const ENDINGS = ['PASSWORD', 'PASSWD', 'PASSPHRASE', 'SECRET', 'TOKEN', 'CREDENTIAL', 'CREDENTIALS', 'APIKEY'];
const OTHER_PASS = ['COMPASS', 'BYPASS', 'TRESPASS', 'OVERPASS', 'UNDERPASS', 'SURPASS', 'ASKPASS'];
const KEY_OF = ('API APP PRIVATE SECRET ACCESS ENCRYPTION ENCRYPT SIGNING SIGN SIGNATURE MASTER AUTH SESSION COOKIE JWT DEPLOY ADMIN SERVICE WEBHOOK HMAC AES LICENSE ACCOUNT STORAGE SHARED ROOT').split(' ');
/** Last words that make it something about a secret, not the secret itself. */
const ABOUT = new Set(('FILE FILES PATH PATHS DIR DIRECTORY FOLDER URL URI ENDPOINT TTL LENGTH LEN MIN MAX SIZE AGE EXPIRY EXPIRES EXPIRATION LIFETIME TIMEOUT NAME ID IDS HASHER ALGORITHM ALG TYPE PREFIX SUFFIX COMMAND CMD POLICY '
  + 'ENABLED DISABLED REQUIRED ISSUER HEADER FORMAT COUNT LIMIT RATE ROUNDS COST VERSION HOST PORT USER USERNAME MANAGER STORE BACKEND PROVIDER SOURCE FD SOCKET STDIN ENV PROMPT MODE METHOD PARALLELISM SERVER CHECK '
  + 'AUTHENTICATION AUTH REALM SCOPE AUDIENCE ROTATION INTERVAL DAYS HOURS PLUGIN').split(' '));
/** Only when they are the last word: JWT_LEEWAY is a setting. */
const TOKENS = ['JWT', 'BEARER'];
const SWITCH_WORDS = ['NO', 'ENABLE', 'DISABLE', 'REQUIRE', 'USE', 'ASK', 'PROMPT', 'ALLOW', 'SKIP', 'WITHOUT'];

const short = (name) => (name.length > 40 ? `${name.slice(0, 40)}…` : name);
const partsOf = (name) => name.slice(0, 200).replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase().split(/[^A-Z0-9]+/).map((word) => word.replace(/\d{1,3}$/, '')).filter(Boolean);
const secretWord = (word, before) => ENDINGS.some((end) => word.endsWith(end)) || (word.endsWith('PASS') && !OTHER_PASS.some((end) => word.endsWith(end)))
  || (word.endsWith('PWD') && (word === 'PWD' ? Boolean(before) && before !== 'OLD' : word !== 'OLDPWD')) || word === 'PW' || word === 'PSK' || (word === 'KEY' && KEY_OF.includes(before));

/** "last" when a name stands for a secret (PGPASSWORD, db-password), "inside" when it only holds such a word (SECRET_KEY_BASE), or null. */
export function secretName(name) {
  const parts = partsOf(name);
  if (!parts.length || parts.includes('PUBLIC')) return null;
  if (secretWord(parts.at(-1), parts.at(-2)) || TOKENS.includes(parts.at(-1))) return 'last';
  return !ABOUT.has(parts.at(-1)) && parts.some((word, i) => secretWord(word, parts[i - 1])) ? 'inside' : null;
}
/**
 * How an option for a secret is shown, or null. With one dash, the rest can be a value (-psecret), so such a name is only
 * repeated when it is one of the usual words.
 */
function secretOption(name) {
  const parts = partsOf(name);
  if (SWITCH_WORDS.includes(parts[0]) || secretName(name) !== 'last') return null;
  if (name.startsWith('--')) return short(name);
  const end = [...ENDINGS, ...TOKENS, 'PASS', 'PWD', 'PW', 'PSK', 'KEY'].find((one) => parts.at(-1).endsWith(one)).toLowerCase();
  return parts.length > 1 ? `-…${end}` : name.toLowerCase() === `-${end}` ? `-${end}` : null;
}

const PLAIN = /^(?:true|false|yes|no|on|off|none|null|nil|enabled|disabled|optional|required|prompt|ask|auto|default|0|1|\*+)$/i;
const PLACE = /^(?:(?:~|\.{1,2})\/|\/(?:etc|run|var|usr|home|root|srv|opt|mnt|media|tmp|dev|proc|sys|lib|nix|boot|data|app|config|secrets?|credentials?|certs?|keys?)(?:\/|$)|%[dhtSCLET]\/|\$\{?CREDENTIALS_DIRECTORY\b)/;
const FILE_NAME = /^[\w./-]{1,200}\.(?:pem|key|crt|cer|p12|pfx|jks|json|ya?ml|txt|conf|cnf|ini|env|cfg|toml|age|asc|gpg)$/i;
/** A place where the secret can be read, a yes or no, or an address: not the secret itself. */
const elsewhere = (value) => value === '' || PLAIN.test(value) || PLACE.test(value) || FILE_NAME.test(value) || /^[a-z][a-z0-9+.-]{0,30}:\/\//i.test(value) || /^(?:<|\{\{)/.test(value);
/** A value that is written out, and not taken from a variable or another command. */
const written = (value) => !elsewhere(value) && !/^[$`]/.test(value);

const TOKEN_SHAPE = /^(?:gh[pousr]_|github_pat_|glpat-|xox[abeprs]-|[sr]k_live_|sk-|AIza|hvs\.|dop_v1_|npm_|pypi-|SG\.)[\w.-]{16}|^eyJ[\w-]{8,500}\.[\w-]{8}|^-----BEGIN /;
/** Addresses where whoever knows the path may send: [the shape, how it is shown]. */
const SECRET_PATHS = [
  [/\bapi\.telegram\.org\/bot\d{3,20}:[\w-]{16}/i, 'api.telegram.org/bot…'],
  [/\bhooks\.slack(?:-gov)?\.com\/(?:services|workflows|triggers)\/\w{3,40}\/\w{3,40}\/\w{8}/i, 'hooks.slack.com/…'],
  [/\bdiscord(?:app)?\.com\/api\/(?:v\d{1,3}\/)?webhooks\/\d{3,30}\/[\w-]{16}/i, 'discord.com/api/webhooks/…'],
];

/** The password in an address such as redis://:pw@host: gives "redis://…@" or null. */
export function urlSecret(text) {
  for (let at = text.indexOf('://'); at >= 0; at = text.indexOf('://', at + 3)) {
    let end = at + 3;
    while (end < text.length && !'/?# \t\n\r"\'<>'.includes(text[end])) end += 1;
    const place = text.slice(at + 3, end), sign = place.lastIndexOf('@');
    if (sign < 0) continue;
    const colon = place.indexOf(':');
    const secret = colon >= 0 && colon < sign ? place.slice(colon + 1, sign) : place.slice(0, sign);
    if (colon >= 0 && colon < sign ? secret !== '' && !/^[$%{<*]/.test(secret) : TOKEN_SHAPE.test(secret)) return `${/[a-z][a-z0-9+.-]*$/i.exec(text.slice(Math.max(0, at - 20), at))?.[0] || ''}://…@`;
  }
  return text.includes('://') ? SECRET_PATHS.find(([shape]) => shape.test(text))?.[1] ?? null : null;
}
/** A header in one piece, X-Api-Key:xyz. `before` is the word in front of it. */
function headerSecret(word, before) {
  const text = /^-H./.test(word) ? word.slice(2) : /^--(?:proxy-)?header=/.test(word) ? word.slice(word.indexOf('=') + 1) : /^(?:-H|--(?:proxy-)?header)$/.test(before ?? '') || /^x-/i.test(word) ? word : '';
  const colon = text.indexOf(':'), name = text.slice(0, Math.max(0, colon));
  return colon < 100 && /^[\w-]+$/.test(name) && secretName(name) === 'last' && !elsewhere(text.slice(colon + 1).trim()) ? `${name}:` : null;
}
/** "password":"xyz" in the JSON that a command sends: the name, or null. */
function jsonSecret(text) {
  for (const [, name, value] of text.matchAll(/"([\w.-]{1,60})"\s{0,9}:\s{0,9}"([^"]{1,200})/g)) if (secretName(name) === 'last' && written(value)) return name;
  return null;
}

const MYSQL = /^(?:mysql(?:dump|admin|import|check|show|slap|binlog|pump)?|mariadb(?:-[a-z]{1,20})?|mariabackup|xtrabackup|mytop)$/;
/** Programs with a short option for the password: [program, option, "glued" | "next" | "both", what the value looks like]. */
const SHORT = [
  [MYSQL, '-p', 'glued'], [/^sshpass$/, '-p', 'both'], [/^mongo(?:sh|dump|restore|export|import)?$/, '-p', 'both'], [/^redis-cli$/, '-a', 'next'], [/^ldap(?:search|add|modify|delete|passwd|whoami|modrdn|compare)$/, '-w', 'both'],
  [/^zip$/, '-P', 'next'], [/^mosquitto_(?:pub|sub|rr)$/, '-P', 'next'], [/^ncftp(?:put|get|ls|batch)?$/, '-p', 'both'], [/^(?:7z[ar]?|7zz|rar|unrar)$/, '-p', 'glued'], [/^openssl$/, '-k', 'next'], [/^login$/, '-p', 'both'],
  [/^curl$/, '-u', 'both', /:./], [/^curl$/, '--user', 'next', /:./], [/^curl$/, '-U', 'both', /:./], [/^curl$/, '--proxy-user', 'next', /:./], [/^lftp$/, '-u', 'both', /,./], [/^(?:smbclient|smbget|rpcclient)$/, '-U', 'both', /%./],
];
const KNOWN = new Set(('mysql mysqldump mysqladmin mysqlimport mysqlcheck mysqlshow mysqlslap mysqlbinlog mysqlpump mariabackup xtrabackup mytop sshpass redis-cli zip rar unrar openssl curl lftp smbclient smbget rpcclient htpasswd docker podman').split(' '));
const isKnown = (name) => KNOWN.has(name) || /^(?:mariadb|mongo|ldap|7z|mosquitto_|ncftp)/.test(name);
const baseName = (word) => word.slice(word.lastIndexOf('/') + 1);
const SEPARATORS = ';|&()\n<>';

/** The words of a shell command line, with ; | & and the like as words of their own. Quotes are taken away. */
export function shellWords(text) {
  const out = [];
  let word = '', any = false, quote = '';
  const end = () => { if (any) out.push(word); word = ''; any = false; };
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '\\' && quote !== "'") { i += 1; word += text[i] ?? ''; any = true; }
    else if (quote) { if (char === quote) quote = ''; else word += char; }
    else if (char === '"' || char === "'") { quote = char; any = true; }
    else if (SEPARATORS.includes(char)) { end(); out.push(char); }
    else if (char === ' ' || char === '\t' || char === '\r') end();
    else { word += char; any = true; }
  }
  end();
  return out;
}

/** NAME=value: the name when the value is a secret that is written out. */
function assigned(word) {
  const cut = word.indexOf('=');
  if (cut < 1 || cut > 200) return null;
  const name = word.slice(0, cut), value = word.slice(cut + 1);
  if (!/^[\w.[\]-]+$/.test(name)) return null;
  const kind = secretName(name);
  return kind && written(value) && (kind === 'last' || (value.length > 7 && !/^\d+$/.test(value))) ? short(name) : null;
}

/** The first secret in the words of a command: its option, variable or shape, or null. */
export function secretInWords(list, depth = 0) {
  let program = null;
  for (let i = 0; i < list.length; i += 1) {
    const word = list[i], next = list[i + 1];
    if (word.length === 1 && SEPARATORS.includes(word)) { program = null; continue; }
    if (word === '') continue;
    const cut = word.indexOf('=');
    if (word[0] === '-') {
      const name = cut > 0 ? word.slice(0, cut) : word;
      const rule = program && SHORT.find(([one, option, how, shape]) => {
        if (!one.test(program) || !word.startsWith(option)) return false;
        const value = word.length > option.length ? (how === 'next' ? undefined : word.slice(option.length)) : how === 'glued' ? undefined : next;
        return value !== undefined && value !== '' && !(value === next && value[0] === '-') && (!shape || shape.test(value));
      });
      if (rule) return `${program} ${rule[1]}`;
      // an option is seen by everybody with ps, also when its value comes from a variable
      const option = name.length < 200 ? secretOption(name) : null;
      if (option && (cut > 0 ? !elsewhere(word.slice(cut + 1)) : next !== undefined && next[0] !== '-' && !SEPARATORS.includes(next) && !elsewhere(next))) return option;
      if (program === 'htpasswd' && /^-[a-zA-Z]{0,10}b/.test(word)) return 'htpasswd -b';
      if (cut > 0 && depth < 3 && word.indexOf('=', cut + 1) > 0) { const inner = secretInWords([word.slice(cut + 1)], depth + 1); if (inner) return inner; }
    } else {
      const name = baseName(word.slice(-60));
      if (program && /^(?:docker|podman)$/.test(program) && word === 'login') program = 'login';
      else if (isKnown(name)) program = name;
      const found = depth < 3 && /\s/.test(word) ? null : assigned(word); // several words: looked at one by one below
      if (found) return found;
      if (word.startsWith('pass:') && written(word.slice(5))) return 'pass:';
    }
    if (TOKEN_SHAPE.test(cut > 0 ? word.slice(cut + 1) : word)) return `${(cut > 0 ? word.slice(cut + 1) : word).slice(0, 4)}…`;
    const inside = urlSecret(word) || headerSecret(word, list[i - 1]) || jsonSecret(word);
    if (inside) return inside;
    // Authorization: Bearer xyz, X-Api-Key: xyz
    if (next !== undefined && /^(?:bearer|basic)$/i.test(word) && next.length > 7 && !elsewhere(next)) return word;
    if (next !== undefined && word.length < 100 && word.endsWith(':') && secretName(word.slice(word.lastIndexOf('=') + 1)) === 'last' && !elsewhere(next)) return word.slice(word.lastIndexOf('=') + 1);
    if (cut > 0 && /[,&?;]/.test(word) && !/\s/.test(word)) for (const part of word.split(/[,&?;]+/)) { const found = part === word ? null : assigned(part.replace(/^-+/, '')); if (found) return found; }
    if (depth < 3 && /\s/.test(word)) { const inner = secretInWords(shellWords(word), depth + 1); if (inner) return inner; }
  }
  return null;
}

/** The same for one variable, NAME and its value. */
export function secretInVariable(name, value) {
  const found = assigned(`${name.slice(0, 200)}=${value}`);
  if (found) return found;
  // the value can be an address with a password, or options for a program
  if (elsewhere(value) && !value.includes('://')) return null;
  return secretInWords(shellWords(value)) ? short(name) : null;
}
/** SetCredential=ID:text puts the text itself in the unit. */
export const secretInCredential = (id, value) => written(value) && (secretName(id) !== null || /(?:^|[^a-z])(?:key|pass|auth|cred)(?:[^a-z]|$)/i.test(id.slice(0, 200)) || secretInWords(shellWords(value)) !== null);
