// The page in a real browser: every tool is used once from start to end, by mouse and by keyboard.
import { EXAMPLES } from '../examples.js';
import { PROFILES } from '../harden.js';
import { MISSION_IDS, QUESTIONS } from '../learn.js';
import { SCENARIO_IDS } from '../scenarios.js';
import { expect, expectNoBrokenText, NS, open, overflow, PAGE, step, stored, test } from './helpers.mjs';

const text = (page) => page.locator('#unit-text');
const hash = (page) => page.evaluate(() => decodeURIComponent(window.location.hash));

test('units: examples, checks, lines, versions and pasted text that stays out of the address', async ({ page }) => {
  await open(page);
  await expect(page.locator('#unit-summary')).toHaveText('1 unit read. systemd 257 loads it. Warnings: 1.');
  await expect(page.locator('[data-code="folderMoves"]')).toBeVisible();
  await expect(page.locator('[data-code="folderMoves"]')).toContainText('sudo ls -ld /var/lib/api /var/lib/private/api');
  await page.locator('#unit-example').selectOption('pipe');
  await expect(page.locator('[data-code="shellSigns"]')).toBeVisible();
  expect(await hash(page)).toBe('#t=unit&v=257&ex=pipe');

  // from a remark to its line, and the line is explained
  await page.locator('[data-code="shellSigns"] .line-link').click();
  await expect(text(page)).toBeFocused();
  expect(await text(page).evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd))).toMatch(/^ExecStart=\/usr\/bin\/pg_dump/);
  await expect(page.locator('#unit-line')).toContainText('ExecStart=');

  // own text: unknown settings are unknown to this page, and nothing of it reaches the address or the store
  await text(page).fill('[Service]\nExecStart=/usr/bin/env\nTotallyNew=secret-word\n');
  await expect(page.locator('[data-code="unknownKey"]')).toContainText('Unknown to this page');
  await expect(page.locator('#unit-example')).toHaveValue('');
  expect(await hash(page)).toBe('#t=unit&v=257');
  expect(await page.evaluate(() => JSON.stringify(window.localStorage))).not.toContain('secret-word');

  // refused by systemd, with the drop-in's place in the merged table
  await page.locator('#unit-example').selectOption('dropin');
  await expect(page.locator('#unit-summary')).toHaveText('systemd 257 refuses site.service.');
  await expect(page.locator('[data-verdict="no"]')).toBeVisible();
  await expect(page.locator('[data-merged="used"]').first()).toBeVisible();

  // 263 knows a setting that 257 does not
  await text(page).fill('[Unit]\nConditionVersion=>=250\n[Service]\nExecStart=/usr/bin/env\n');
  await expect(page.locator('[data-code="otherVersion"]')).toBeVisible();
  await page.locator('#version').selectOption('263');
  await expect(page.locator('[data-code="otherVersion"]')).toHaveCount(0);
  await expect(page.locator('#unit-summary')).toContainText('systemd 263 loads it');
  expect(await stored(page, 'version')).toBe('263');

  // markup in a unit is only text
  await text(page).fill('[Service]\nExecStart=/bin/<img src=x onerror=alert(1)>\nDescription=<b>x</b>\n');
  await expect(page.locator('#unit-results')).toContainText('Description');
  expect(await page.locator('#unit-results img, #unit-results b').count()).toBe(0);
  await page.locator('#unit-clear').click();
  await expect(page.locator('#unit-summary')).toHaveText('Paste a unit, pick an example or build a new one.');
});

test('units: the form writes a unit, a timer opens under Timers, and text is kept only when the box is ticked', async ({ page }) => {
  await open(page);
  await page.locator('#unit-build > summary').click();
  await page.locator('#build-name').fill('Bad Name');
  await page.locator('#build-form button').click();
  await expect(page.locator('#build-problem')).not.toBeEmpty();
  await expect(page.locator('#build-name')).toBeFocused();
  await page.locator('#build-kind').selectOption('job');
  await page.locator('#build-when').selectOption('workdays');
  await page.locator('#build-name').fill('nightly');
  await page.locator('#build-program').press('Enter');
  await expect(text(page)).toHaveValue(/nightly\.timer[\s\S]*OnCalendar=Mon\.\.Fri 08:00[\s\S]*nightly\.service/);
  await expect(page.locator('#unit-summary')).toContainText('2 units read. systemd 257 loads all of them. Warnings: 1.');
  // a new unit starts with the question whether its name is free
  const free = page.locator('#unit-free');
  await expect(free).toContainText('is the name nightly free?');
  await expect(free.locator('pre')).toHaveText('systemctl cat nightly.timer nightly.service\nsudo ls -ld /var/lib/nightly /var/lib/private/nightly\ngetent passwd nightly\ngetent group nightly');
  await expect(free).toContainText('pick another name');
  await expect(free).toContainText('It cannot find every secret');
  expect(await stored(page, 'text')).toBeNull();
  await page.locator('#unit-keep').check();
  expect(await stored(page, 'text')).toContain('nightly.timer');
  await page.locator('[data-open-timer]').click();
  await expect(page.locator('#panel-timers')).toBeVisible();
  await expect(page.locator('#timer-calendar')).toHaveValue('Mon..Fri 08:00');
  await expect(page.locator('#tab-timers')).toBeFocused();

  await page.goto('/sites/systemd-lab/');
  await expect(text(page)).toHaveValue(/nightly\.timer/);
  await expect(free).toBeEmpty();
  await page.locator('#unit-keep').uncheck();
  expect(await stored(page, 'text')).toBeNull();
  // an account of its own has to be made, root needs none
  await page.locator('#unit-build > summary').click();
  await page.locator('#build-name').fill('nightly');
  await page.locator('#build-account').selectOption('user');
  await page.locator('#build-form button').click();
  await expect(free.locator('pre').last()).toHaveText('sudo useradd --system --no-create-home --shell /usr/sbin/nologin nightly');
  await page.locator('#build-account').selectOption('root');
  await page.locator('#build-form button').click();
  await expect(free.locator('pre')).toHaveText('systemctl cat nightly.service');
  await page.locator('#unit-example').selectOption('api');
  await expect(free).toBeEmpty();
});

test('units: an example, a link or the form never takes the place of the reader\'s own text', async ({ page }) => {
  const mine = '[Service]\nExecStart=/bin/mine\n', second = '[Service]\nExecStart=/bin/second\n';
  await open(page, { local: { [`${NS}.keep`]: '1', [`${NS}.text`]: mine }, hash: '#t=unit&ex=pipe' });
  // the link shows its example, and the stored text is still there
  await expect(text(page)).toHaveValue(EXAMPLES.pipe);
  await expect(page.locator('#unit-before')).toContainText('Your own text is not lost');
  await page.locator('#version').selectOption('263');
  const kept = async () => [await stored(page, 'text'), JSON.parse(await stored(page, 'text.old') || '[]')];
  expect(await kept()).toEqual([mine, []]);
  await page.locator('#unit-back').click();
  await expect(text(page)).toHaveValue(mine);
  expect(await kept()).toEqual([mine, []]);
  await expect(page.locator('#unit-before')).toBeHidden();
  // without the link the page opens with the reader's text again
  await page.goto('/sites/systemd-lab/?next#t=unit&ex=pipe');
  await expect(text(page)).toHaveValue(EXAMPLES.pipe);
  await page.goto('/sites/systemd-lab/?last');
  await expect(text(page)).toHaveValue(mine);

  // an example is not remembered until it is changed, and then both texts are
  await page.locator('#unit-example').selectOption('secret');
  expect(await kept()).toEqual([mine, []]);
  await text(page).fill(second);
  await expect.poll(kept).toEqual([second, [mine]]);
  await page.locator('#unit-build > summary').click();
  for (const name of ['one', 'two']) { await page.locator('#build-name').fill(name); await page.locator('#build-form button').click(); }
  expect((await kept())[1]).toEqual([mine, second]);
  // pressing again goes through all of them, and nothing is lost on the way
  await page.locator('#unit-back').click();
  await expect(text(page)).toHaveValue(second);
  await page.locator('#unit-back').click();
  await expect(text(page)).toHaveValue(mine);
  expect((await kept())[1]).toHaveLength(2);
  await page.reload();
  await expect(text(page)).toHaveValue(mine);

  // emptying makes the browser forget everything. This open page can still take it back
  await page.locator('#unit-clear').click();
  expect(await kept()).toEqual([null, []]);
  await expect(page.locator('#unit-before')).toContainText('gone when you close the page');
  await page.locator('#unit-back').click();
  await expect(text(page)).toHaveValue(mine);

  // too long to remember: the page says so instead of keeping quiet
  await text(page).evaluate((box) => { box.value = 'x'.repeat(200001); box.dispatchEvent(new Event('input')); });
  await expect(page.locator('#notice')).toContainText('could not save your text');
});

test('units: two open tabs that remember do not write over each other', async ({ page, context }) => {
  const [first, second, third] = ['one', 'two', 'three'].map((name) => `[Service]\nExecStart=/bin/${name}\n`);
  await open(page);
  const other = await context.newPage();
  await other.goto(PAGE);
  await expect(other.locator('html')).toHaveAttribute('data-ready', 'true');
  // what is chosen in one tab counts in the other
  await page.locator('#unit-keep').check();
  await expect(other.locator('#unit-keep')).toBeChecked();
  const all = async () => [await stored(page, 'text'), ...JSON.parse(await stored(page, 'text.old') || '[]')].filter(Boolean).sort();
  await text(page).fill(first);
  await expect.poll(all).toEqual([first]);
  // an example in the other tab is nobody's text: the stored one stays where it is
  await other.locator('#unit-example').selectOption('pipe');
  expect(await stored(page, 'text')).toBe(first);
  await text(other).fill(second);
  await expect.poll(all).toEqual([first, second].sort());
  await expect(other.locator('#unit-before')).toBeVisible();
  await text(page).fill(third);
  await expect.poll(all).toEqual([second, third].sort());
  // emptied here, so the other tab does not bring it back
  await page.locator('#unit-clear').click();
  await other.locator('#version').selectOption('263');
  expect(await all()).toEqual([second]);
  await other.locator('#unit-keep').uncheck();
  await expect(page.locator('#unit-keep')).not.toBeChecked();
  await text(page).fill(first);
  await expect(page.locator('#unit-results')).toContainText('/bin/one');
  expect(await all()).toEqual([]);
});

test('units: times from a pasted timer stay out of the link until they are changed', async ({ page }) => {
  await open(page);
  await text(page).fill('# /etc/systemd/system/a.timer\n[Timer]\nOnCalendar=Sun 04:44\nRandomizedDelaySec=7min\nPersistent=no\n\n# /etc/systemd/system/a.service\n[Service]\nExecStart=/bin/a\n');
  await page.locator('[data-open-timer]').click();
  await expect(page.locator('#timer-calendar')).toHaveValue('Sun 04:44');
  await expect(page.locator('#timer-own')).toContainText('not in the link');
  expect(await hash(page)).toBe('#t=timers&v=257&tz=UTC'.replace('UTC', await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)));
  await page.locator('#timer-change').click();
  expect(await hash(page)).not.toMatch(/04:44|7min|per=/);
  // a field the reader changes is the reader's choice, the others are still left out
  await page.locator('#timer-calendar').fill('Sun 05:55');
  await expect.poll(() => hash(page)).toContain('cal=Sun+05:55');
  expect(await hash(page)).not.toMatch(/7min|per=/);
  await page.locator('#tab-unit').click();
  await page.locator('#unit-example').selectOption('timer');
  await page.locator('[data-open-timer]').click();
  await expect(page.locator('#timer-own')).toBeHidden();
  expect(await hash(page)).toContain('rnd=5min');
});

test('hardening: presets, single switches, what breaks, the drop-in and its steps', async ({ page }) => {
  await open(page, { hash: '#t=harden&p=api' });
  await expect(page.locator('#score-value')).toHaveText(/^9\.\d UNSAFE$/);
  await expect(page.locator('#harden-dropin')).toContainText('Switch something on');
  // the unit all of this is about is there from the beginning
  const base = page.locator('[data-step="base"]');
  await expect(base.locator('pre').first()).toHaveText(PROFILES.api.text.trim());
  await expect(page.locator('.steps > li')).toHaveCount(1);
  await page.locator('[data-preset="best"]').click();
  const best = await page.locator('#score-value').textContent();
  expect(Number(best.split(' ')[0])).toBeLessThan(2);
  await expect(page.locator('#harden-breaks')).toContainText('Nothing that the unit in step 1 under “How to use it” needs');
  for (const word of ['ProtectSystem=strict', 'sudo systemctl edit', 'systemd-analyze verify', 'systemctl revert']) await expect(page.locator('#harden-dropin')).toContainText(word);

  await expect(page.locator('.steps > li').first()).toHaveAttribute('data-step', 'base');
  await expect(base).toContainText('/etc/systemd/system/api.service');
  await expect(base).toContainText('add RuntimeDirectory=api');
  await expect(page.locator('#harden-score')).toContainText('In the unit shown in step 1 below, nothing stops working.');
  await expect(page.locator('[data-step="reads"]')).toContainText('sudo find /opt/api ! -type l ! -perm -o=r -ls');
  await expect(page.locator('[data-step="reads"]')).toContainText('the role in the database must be called the same as the account: api');
  await expect(page.locator('[data-step="dataMove"]')).toContainText('/var/lib/private');
  await expect(page.locator('[data-step="dataMove"] pre')).toContainText(`sudo sh -c 'set -C; umask 077; cd /var/lib/api && tar --acls --xattrs --xattrs-include="*" -cz . > /root/api-data.tar.gz'`);
  await expect(page.locator('[data-step="dataMove"] .notes')).toContainText('only root can read it');
  await expect(page.locator('[data-step="undoOwner"] pre')).toContainText('sudo mv -T /var/lib/private/api /var/lib/api');
  await expect(page.locator('[data-step="undoCopy"] pre')).toContainText('sudo mv -T /var/lib/private/api /var/lib/private/api-after');
  await expect(page.locator('[data-step="undoCopy"]')).toContainText('stays as /var/lib/private/api-after');
  await expect(page.locator('#harden-dropin')).not.toContainText(/\{(?:unit|name|owner|mode|aside|works|rule)\}/);
  await expect(page.locator('#harden-dropin pre').first()).toContainText('StateDirectoryMode=0700');
  // PHP-FPM: StateDirectory= would give the folder of www-data to root
  await page.locator('#harden-profile').selectOption('php');
  await page.locator('[data-preset="best"]').click();
  await expect(page.locator('#harden-breaks')).toContainText('Nothing that the unit in step 1 under “How to use it” needs');
  await expect(page.locator('[data-step="folder"]')).toContainText('sudo chown www-data:www-data /var/lib/php-shop');
  await expect(page.locator('#sw-write')).toHaveValue('all');
  await expect(page.locator('#harden-dropin pre').first()).toContainText('ReadWritePaths=/tmp /var/tmp /var/log -/var/lib/php/sessions');
  await page.locator('#harden-why > summary').click();
  await expect(page.locator('#harden-why')).toContainText('cannot plant files among your code by itself. But www-data can get help from outside the sandbox: from systemd');
  await expect(base).toContainText('/etc/php/8.4/fpm/shop.conf');
  await expect(base).toContainText('listen = /run/php-shop/fpm.sock');
  await expect(base).toContainText('php8.3-fpm from Ubuntu 24.04 does not start with this drop-in (status 78)');
  await expect(page.locator('[data-step="linger"] pre')).toContainText('org.freedesktop.login1.set-self-linger');
  await expect(page.locator('[data-step="works"] pre')).toContainText('sudo crontab -l -u www-data');
  // the one from the package has a drop-in of its own
  await page.locator('#harden-profile').selectOption('phppkg');
  await page.locator('[data-preset="best"]').click();
  await expect(base).toContainText('/usr/lib/systemd/system/php8.4-fpm.service');
  await expect(base).toContainText('not tried with the package of Debian 13');
  await expect(page.locator('#harden-breaks')).toContainText('Nothing that the unit in step 1');
  await page.locator('#harden-switches details').nth(1).evaluate((node) => { node.open = true; });
  await page.locator('#sw-write').selectOption('off');
  await expect(page.locator('#harden-dropin pre').first()).not.toContainText('ReadWritePaths=');
  await page.locator('#sw-write').selectOption('all');
  await expect(page.locator('#harden-dropin pre').first()).toContainText('ReadWritePaths=-/run/php -/etc/alternatives');
  await page.locator('#sw-caps').selectOption('none');
  await expect(page.locator('[data-break="runFolder"]')).toContainText('CapabilityBoundingSet=');
  await page.locator('#harden-profile').selectOption('php');
  await page.locator('[data-preset="best"]').click();
  // the main process is root: what is hidden from it can still be reached, and the page tells how
  await expect(page.locator('[data-reach="homes"]')).toHaveAttribute('data-state', 'part');
  await page.locator('[data-reach="homes"] > summary').click();
  await expect(page.locator('[data-reach="homes"] [data-way="ask"]')).toContainText('second row');
  await page.locator('[data-preset="off"]').click();
  await page.locator('#harden-switches details').nth(1).evaluate((node) => { node.open = true; });
  await page.locator('[data-switch="home"]').selectOption('yes');
  await expect(page.locator('[data-reach="homes"] [data-way="processes"]')).toContainText('CAP_SYS_PTRACE');
  await page.locator('[data-switch="system"]').selectOption('strict');
  for (const id of ['uploads', 'sessions', 'logFile', 'mail']) await expect(page.locator(`[data-break="${id}"]`)).toContainText('ProtectSystem=strict');
  await page.locator('[data-preset="best"]').click();
  await page.locator('#sw-state').evaluate((node) => node.click());
  await expect(page.locator('[data-break="workerData"]')).toContainText('StateDirectory=php-shop');
  await expect(page.locator('[data-step="dataOwner"]')).toContainText('every file in it to root and sets the mode 0750');
  await page.locator('#harden-profile').selectOption('api');

  // everything: the internet goes, and the page says which line did it
  await page.locator('[data-preset="all"]').click();
  await expect(page.locator('[data-break="outside"]')).toContainText('PrivateNetwork=yes');
  await expect(page.locator('[data-reach="outside"]')).toHaveAttribute('data-state', 'closed');
  await page.locator('details[data-fold="group-network"] summary, #harden-switches details').last().locator('summary').click();
  const network = page.locator('[data-switch="network"]');
  await network.uncheck();
  await expect(page.locator('#harden-dropin')).not.toContainText('PrivateNetwork=yes');
  await expect(network).toBeFocused();

  // the address brings it all back
  const address = await hash(page);
  expect(address).toContain('p=api&s=');
  const score = await page.locator('#score-value').textContent();
  await page.goto(`/sites/systemd-lab/?again${address}`);
  await expect(page.locator('#score-value')).toHaveText(score);
  await expect(page.locator('#harden-table tbody tr')).toHaveCount(81, { timeout: 5000 });
  await page.locator('#harden-profile').selectOption('go');
  await expect(page.locator('#score-value')).toHaveText(/^9\.\d UNSAFE$/);
});

test('timers: runs, clock changes, errors and crontab lines', async ({ page }) => {
  await open(page, { hash: '#t=timers&cal=02:30&tz=Europe/Stockholm&from=2027-03-27T00:00' });
  const runs = page.locator('#runs tbody tr');
  await expect(runs).toHaveCount(10);
  await expect(runs.nth(0)).toContainText('Sat 2027-03-27 02:30:00 CET');
  await expect(runs.nth(1)).toContainText('Mon 2027-03-29 02:30:00 CEST');
  await expect(page.locator('[data-change="forward"]')).toContainText('02:30 does not exist that day. The run is left out.');
  await expect(page.locator('[data-change="back"]')).toContainText('only the first time');
  await expect(page.locator('#timer-explain')).toHaveText('Every day, at 02:30.');

  await page.locator('#timer-calendar').fill('Mon *-*-1..7 25:00');
  await expect(page.locator('#timer-calendar')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#timer-problem')).not.toBeEmpty();
  await expect(runs).toHaveCount(0);
  await page.locator('#timer-example').selectOption('*-*~1 18:00');
  await expect(page.locator('#timer-explain')).toHaveText('On the last day of every month, at 18:00.');
  await page.locator('#timer-now').click();
  await expect(runs.nth(0)).toContainText('Sun 2027-01-31 18:00:00 CET');
  await page.locator('#timer-change').click();
  await expect(page.locator('#timer-from')).toHaveValue('2027-03-27T01:00');

  // two ways to start: the reason for every run is shown
  await page.locator('#timer-more > summary').click();
  await page.locator('#timer-boot').fill('5min');
  await page.locator('#timer-active').fill('6h');
  await page.locator('#timer-random').fill('soon');
  await expect(page.locator('#timer-problem')).toContainText('RandomizedDelaySec= is not a time span');
  await page.locator('#timer-random').fill('10min');
  await expect(runs.nth(0)).toContainText('OnBootSec=5min');
  await expect(page.locator('#timer-file pre')).toContainText('RandomizedDelaySec=10min');

  await page.locator('#cron-line').fill('30 4 1,15 * 5 /usr/local/bin/report.sh --quiet');
  await expect(page.locator('#cron-result')).toContainText('OnCalendar=Fri *-*-* 04:30:00');
  await expect(page.locator('#cron-result')).toContainText('OnCalendar=*-*-01,15 04:30:00');
  await expect(page.locator('#cron-result [data-note="eitherDay"]')).toBeVisible();
  await page.locator('#cron-line').fill('99 4 * * * x');
  await expect(page.locator('#cron-problem')).toContainText('minutes');
  await expect(page.locator('#cron-result')).toBeEmpty();
  await page.locator('#cron-line').fill('0 22-6 * * * x');
  await expect(page.locator('#cron-problem')).toContainText('22-6 goes backwards');
  await page.locator('#cron-line').fill('@daily root tr a b%a\\\\b');
  await expect(page.locator('#cron-result [data-note="looksSystem"]')).toBeVisible();
  await page.locator('#cron-system').check();
  await expect(page.locator('#cron-result pre').nth(1)).toContainText('StandardInputText=a\\\\\\\\b');
  expect(await hash(page)).not.toMatch(/report|daily|root/);

  // a personal crontab: whose it is comes first, and until then the service cannot start
  const result = page.locator('#cron-result'), service = result.locator('pre').filter({ hasText: '[Service]' });
  await page.locator('#cron-system').uncheck();
  await page.locator('#cron-line').fill('@reboot /home/anna/run.sh');
  await expect(service).toContainText('User=CHANGE-ME');
  await expect(result.locator('li').first()).toHaveAttribute('data-note', 'whichUser');
  await page.locator('#cron-who').fill('anna b');
  await expect(page.locator('#cron-problem')).toContainText('not a user name');
  await expect(service).toContainText('User=CHANGE-ME');
  await page.locator('#cron-who').fill('anna');
  await expect(service).toContainText('User=anna');
  await expect(result.locator('[data-note="whichUser"]')).toHaveCount(0);
  // a secret in the command: the check of the new unit is shown before the unit
  await page.locator('#cron-line').fill('0 3 * * * mysqldump -pzQ9x db');
  await expect(result.locator('li').first()).toHaveAttribute('data-check', 'secretArgument');
  await expect(result.locator('li').first()).toContainText('EnvironmentFile=');
  await expect(result.locator('[data-note="readable"]')).toContainText('Everybody on the computer can read a unit');
  await page.locator('#cron-line').fill('0 3 * * * mysqldump db');
  await expect(result.locator('[data-check]')).toHaveCount(0);
  // a variable: Environment= only when it is not a secret, and then its value is not written out again
  await page.locator('#cron-line').fill('MYSQL_PWD=zQ9x');
  await expect(result.locator('[data-note="secret"]')).toContainText('MYSQL_PWD looks like a secret');
  await expect(result).not.toContainText('zQ9x');
  await expect(result).not.toContainText('Environment=');
  await expect(result.locator('pre').first()).toHaveText("sudo sh -c 'set -C; umask 077; > /etc/my-job.env'\nsudoedit /etc/my-job.env");
  await expect(result).toContainText('EnvironmentFile=/etc/my-job.env');
  await page.locator('#cron-line').fill('LC_ALL=C.UTF-8');
  await expect(result.locator('pre').first()).toContainText('Environment="LC_ALL=C.UTF-8"');
  await expect(result).toContainText('do not write it in the unit');
  await page.locator('#cron-line').fill('MAILTO=ops');
  await expect(result).toContainText('MAILTO is for cron itself');
});

test('order: step, play, pause, an own event, own units and every situation', async ({ page }) => {
  await open(page, { hash: '#t=order&sc=three' });
  const look = (name) => page.locator(`[data-node="${name}"]`);
  await expect(look('db.service')).toHaveAttribute('data-look', 'start');
  await step(page, 1);
  await expect(page.locator('#order-clock')).toHaveText('2 s');
  await expect(look('db.service')).toHaveAttribute('data-look', 'on');
  await expect(look('proxy.service')).toHaveAttribute('data-look', 'start');
  await page.locator('#order-time').fill('10500');
  await page.locator('#act-unit').selectOption('db.service');
  await page.locator('#act-do').selectOption('crash');
  await page.locator('#act-go').click();
  // BindsTo= takes proxy down, Wants= leaves report running
  await expect(look('proxy.service')).toHaveAttribute('data-look', 'stop');
  await expect(look('report.service')).toHaveAttribute('data-look', 'on');
  await expect(page.locator('#order-log')).toContainText('db.service ends with an error');

  await page.locator('#order-play').click();
  await expect(page.locator('html')).toHaveAttribute('data-playing', 'true');
  await expect.poll(async () => Number(await page.locator('#order-time').inputValue())).toBeGreaterThan(10600);
  await page.locator('#order-play').click();
  const at = await page.locator('#order-time').inputValue();
  await page.waitForTimeout(200);
  expect(await page.locator('#order-time').inputValue()).toBe(at);

  // an own unit with an own link, and its file
  await page.locator('#order-edit > summary').click();
  await page.locator('#new-unit').fill('bad name');
  await page.locator('#new-add').click();
  await expect(page.locator('#new-problem')).not.toBeEmpty();
  await page.locator('#new-unit').fill('mail.service');
  await page.locator('#new-add').click();
  await page.locator('#link-kind').selectOption('BindsTo');
  await page.locator('#link-to').selectOption('db.service');
  await page.locator('#link-add').click();
  await expect(page.locator('#order-editor pre')).toContainText('BindsTo=db.service');
  await expect(look('mail.service')).toBeVisible();
  expect(await hash(page)).toBe('#t=order&v=257&sc=three');
  await page.locator('#edit-remove').click();
  await expect(look('mail.service')).toHaveCount(0);

  for (const id of SCENARIO_IDS) {
    await page.locator('#order-scenario').selectOption(id);
    await step(page, 60);
    const total = await page.locator('#order-time').getAttribute('max');
    await expect(page.locator('#order-time')).toHaveValue(total);
    if (id === 'circle') await expect(page.locator('[data-warning="circle"]')).toBeVisible();
    await expectNoBrokenText(page);
    expect(await overflow(page)).toBe(0);
  }
  await page.locator('#order-play').click(); // from the end it starts over
  await page.locator('#tab-limits').click(); // and leaving the tab pauses it
  await expect(page.locator('html')).toHaveAttribute('data-playing', 'false');
});

test('limits: every kind, a slider by keyboard, and the lines to copy', async ({ page }) => {
  await open(page, { hash: '#t=limits&lim=memory&val=growth:20' });
  await expect(page.locator('#limit-growth')).toHaveValue('20');
  await expect(page.locator('#limit-lines')).toContainText('MemoryMax=500M');
  // what it uses now is looked at before the limit is set
  await expect(page.locator('#limit-lines pre').nth(1)).toHaveText('systemctl show my-app.service -p MemoryCurrent,MemoryHigh,MemoryMax');
  await expect(page.locator('#limit-lines pre').nth(1).locator('xpath=../following-sibling::*[1]')).toContainText('kills something in the service at once');
  await expect(page.locator('#limit-lines pre').nth(2)).toContainText('sudo systemctl set-property');
  await page.locator('#limit-high').fill('2000');
  await expect(page.locator('#limit-summary')).toContainText('killed');
  await page.locator('[data-kind-limit="cpu"]').click();
  const before = await page.locator('#limit-summary').textContent();
  await page.locator('#limit-quota').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#limit-quota-out')).toHaveText('45%');
  await expect(page.locator('#limit-quota')).toBeFocused();
  expect(await page.locator('#limit-summary').textContent()).not.toBe(before);
  expect(await hash(page)).toBe('#t=limits&v=257&lim=cpu&val=quota:45');
  // MemoryMax= and TasksMax= share a name in the code, not a unit
  await page.locator('[data-kind-limit="memory"]').click();
  await expect(page.locator('#limit-max-out')).toHaveText('500 MB');
  await page.locator('[data-kind-limit="tasks"]').click();
  await expect(page.locator('#limit-max-out')).toHaveText('60');
  for (const kind of ['tasks', 'io']) { await page.locator(`[data-kind-limit="${kind}"]`).click(); await expect(page.locator('#limit-chart .share')).toBeVisible(); await expect(page.locator('#limit-lines pre').first()).toContainText('[Service]'); }
  await expectNoBrokenText(page);
});

test('all ten missions can be solved, are not solved from the start, and are remembered', async ({ page }) => {
  await open(page);
  await expect(page.locator('#missions-score')).toHaveText('0 of 10 solved');
  const go = async (id) => {
    await expect(page.locator(`[data-mission="${id}"]`), `${id} is not solved by itself`).not.toHaveClass(/done/);
    await page.locator(`[data-go="${id}"]`).click();
    await expect(page.locator(`[data-mission="${id}"]`), `${id} is not solved by going there`).not.toHaveClass(/done/);
  };
  const done = (id) => expect(page.locator(`[data-mission="${id}"]`), id).toHaveClass(/done/);
  await go('shell');
  await text(page).fill(EXAMPLES.pipe.replace(/ExecStart=(.*)/, "ExecStart=/bin/sh -c '$1'"));
  await done('shell');
  await go('secret');
  await text(page).fill(EXAMPLES.secret.replace(/Environment=DB_PASSWORD=.*/, 'LoadCredential=db_password:/etc/api/db_password'));
  await done('secret');
  await go('dropin');
  await text(page).fill(EXAMPLES.dropin.replace('[Service]\nExecStart=/usr/local/bin/webserver --port 9090', '[Service]\nExecStart=\nExecStart=/usr/local/bin/webserver --port 9090'));
  await done('dropin');
  await go('tight');
  await page.locator('[data-preset="best"]').click();
  await done('tight');
  await go('port');
  await page.locator('[data-switch="account"]').selectOption('user');
  await page.locator('[data-switch="ambient"]').selectOption('needed');
  await done('port');
  await go('lastday');
  await page.locator('#timer-calendar').fill('*-*~1 07:00');
  await done('lastday');
  await go('gap');
  await page.locator('#timer-zone').selectOption('Europe/Stockholm');
  await page.locator('#timer-calendar').fill('02:15');
  await done('gap');
  await go('cron');
  await page.locator('#cron-line').fill('0 6 1 * mon /usr/bin/true');
  await done('cron');
  await go('limit');
  await page.locator('#order-edit > summary').click();
  await page.locator('#prop-burst').fill('3');
  await page.locator('#prop-burst').press('Tab');
  await done('limit');
  await go('bound');
  await page.locator('#order-time').fill('9000');
  await page.locator('#act-unit').selectOption('db.service');
  await page.locator('#act-go').click();
  await done('bound');
  await expect(page.locator('#missions-score')).toHaveText('10 of 10 solved');
  await expect(page.locator('#notice')).toContainText('✓');
  expect(JSON.parse(await stored(page, 'progress')).solved).toEqual(MISSION_IDS);
  await page.reload();
  await expect(page.locator('#missions-score')).toHaveText('10 of 10 solved');
});

test('commands, quiz, glossary and sources', async ({ page }) => {
  await open(page);
  await page.locator('#command-unit').fill('nginx');
  await expect(page.locator('#command-list')).toContainText('systemctl status nginx.service');
  await page.locator('#command-unit').fill('a; rm -rf /');
  await expect(page.locator('#command-problem')).not.toBeEmpty();
  await expect(page.locator('#command-list')).not.toContainText('rm -rf');
  await page.locator('#command-group').selectOption('logs');
  await expect(page.locator('#command-list > details').first()).toBeVisible();

  for (const [i, question] of QUESTIONS.entries()) await page.locator(`#q-${question.id}-${i ? question.answer : (question.answer + 1) % question.en.options.length}`).check();
  await expect(page.locator('#quiz-score')).toContainText('11 right of 12');
  await expect(page.locator(`#q-${QUESTIONS[0].id} .feedback`)).toHaveClass(/bad/);
  await expect(page.locator(`#q-${QUESTIONS[11].id}-${QUESTIONS[11].answer}`)).toBeFocused();
  await page.locator('#quiz .ref').first().click();
  await expect(page.locator('#source-list li:focus')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('#quiz-score')).toContainText('11 right of 12');
  await page.locator('#quiz-reset').click();
  await expect(page.locator('#quiz-score')).toContainText('0 right');

  await page.locator('#glossary-q').fill('drop');
  expect(await page.locator('#glossary-list dt').count()).toBeLessThan(8);
  await expect(page.locator('#glossary-list')).toContainText('drop-in');
  await page.locator('#glossary-q').fill('zzzz');
  await expect(page.locator('#glossary-list dt')).toHaveCount(0);
});

test('Swedish: the switch, the browser\'s own choice, and no English left behind', async ({ browser, page }) => {
  await open(page, { hash: '#t=harden&p=web' });
  await page.locator('[data-ui-lang="sv"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'sv');
  await expect(page.locator('#tab-harden')).toHaveText('Härda');
  await expect(page.locator('#score-value')).toHaveText(/^9,\d UNSAFE$/);
  expect(await stored(page, 'lang')).toBe('sv');
  for (const tab of ['unit', 'harden', 'timers', 'order', 'limits']) {
    await page.locator(`#tab-${tab}`).click();
    await page.evaluate(() => { for (const details of document.querySelectorAll('details')) details.open = true; });
    const english = await page.evaluate(() => {
      const found = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.parentElement.checkVisibility() || node.parentElement.closest('pre, code, noscript, textarea, script, [lang="en"], #source-list, option, title')) continue;
        if (/\b(?:the|and|with|this|what|when|runs|from|your)\b/i.test(node.nodeValue.replace(/”[^”]*”/g, '').replace(/how what when/i, ''))) found.push(node.nodeValue.trim().slice(0, 90));
      }
      return found;
    });
    expect(english, tab).toEqual([]);
    await expectNoBrokenText(page);
  }
  const context = await browser.newContext({ locale: 'sv-SE' });
  const other = await context.newPage();
  await other.goto(new URL('/sites/systemd-lab/', page.url()).href);
  await expect(other.locator('html')).toHaveAttribute('lang', 'sv');
  await context.close();
});

test('keyboard: tabs, skip link, and what is open stays open when things change', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip')).toBeFocused();
  await page.locator('#tab-unit').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tab-harden')).toBeFocused();
  await expect(page.locator('#panel-harden')).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.locator('#panel-limits')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#panel-unit')).toBeVisible();
  expect(await page.locator('[role="tab"][tabindex="0"]').count()).toBe(1);

  const fold = page.locator('[data-fold="exposure-api.service"]');
  await fold.locator('summary').click();
  await expect(fold).toHaveAttribute('open', '');
  await page.locator('#version').selectOption('255');
  await expect(fold).toHaveAttribute('open', '');
  await page.locator('[data-ui-lang="sv"]').click();
  await expect(fold).toHaveAttribute('open', '');
  // no control without a name
  const unnamed = await page.evaluate(() => {
    for (const details of document.querySelectorAll('details')) details.open = true;
    return [...document.querySelectorAll('button, select, input, textarea, a[href], summary, [role="img"], [role="region"]')].filter((el) => !(el.getAttribute('aria-label') || el.labels?.length && el.labels[0].textContent.trim() || el.getAttribute('aria-labelledby') || el.textContent.trim())).map((el) => el.outerHTML.slice(0, 90));
  });
  expect(unnamed).toEqual([]);
  expect(await page.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map(({ id }) => id); return ids.filter((id, i) => ids.indexOf(id) !== i); })).toEqual([]);
});

test('copy, share, bad links, damaged and blocked storage', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, { hash: '#t=timers&cal=%3Cscript%3E&v=999', local: { [`${NS}.progress`]: '{broken' } });
  await expect(page.locator('#notice')).toContainText('Parts of the link could not be read');
  expect(await stored(page, 'progress.backup')).toBe('{broken');
  await page.locator('#notice-close').click();
  await expect(page.locator('#notice')).toBeHidden();
  await page.locator('#timer-files > summary').click();
  await page.locator('#timer-file .copy').click();
  await expect(page.locator('#timer-file .copy')).toContainText('✓');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('OnCalendar=Mon..Fri 08:00');
  await page.locator('#share').click();
  await expect(page.locator('#live')).toHaveText('Copied.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('#t=timers&v=257');
  // the way back in the browser and links to parts of the page
  await page.locator('.page-nav a[href="#quiz"]').click();
  await expect(page.locator('#quiz')).toBeInViewport();

  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
  await page.goto('/sites/systemd-lab/?again#t=unit&ex=timer');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-ui-lang="sv"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'sv');
  await page.locator('#unit-keep').check();
  await expect(page.locator('#unit-summary')).toContainText('2 enheter');
});
