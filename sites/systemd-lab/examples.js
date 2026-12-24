// Ready-made units for the Unit part, and what the small form there writes.
const ETC = '/etc/systemd/system/';
const file = (name, text) => `# ${ETC}${name}\n${text.trim()}\n`;

export const EXAMPLES = {
  api: file('api.service', `
[Unit]
Description=Python API
Wants=network-online.target
After=network-online.target postgresql.service

[Service]
Type=exec
DynamicUser=yes
StateDirectory=api
StateDirectoryMode=0700
WorkingDirectory=/opt/api
LoadCredential=db_password:/etc/api/db_password
ExecStart=/opt/api/venv/bin/gunicorn --bind 127.0.0.1:8000 app:api
Restart=on-failure
RestartSec=2s

[Install]
WantedBy=multi-user.target`),
  pipe: file('backup.service', `
[Unit]
Description=Nightly database backup

[Service]
Type=oneshot
User=backup
ExecStart=/usr/bin/pg_dump shop | /usr/bin/gzip > /var/backups/shop.sql.gz`),
  secret: file('api.service', `
[Unit]
Description=API
Requires=postgresql.service

[Service]
User=api
Environment=DB_PASSWORD=example-only
Environment=LOG_LEVEL=info
ExecStart=/opt/api/bin/server --listen 127.0.0.1:8000
Restart=always

[Install]
WantedBy=multi-user.target`),
  dropin: [file('site.service', `
[Unit]
Description=Static web app
After=network.target

[Service]
Type=exec
User=site
ExecStart=/usr/local/bin/webserver --port 8080
Restart=on-failure
RestartSec=2s

[Install]
WantedBy=multi-user.target`), file('site.service.d/override.conf', `
[Service]
ExecStart=/usr/local/bin/webserver --port 9090
RestartSec=10s`)].join('\n'),
  timer: [file('report.timer', `
[Unit]
Description=Weekly report

[Timer]
OnCalendar=Mon *-*-* 07:30
Persistent=yes
RandomizedDelaySec=5min

[Install]
WantedBy=timers.target`), file('report.service', `
[Unit]
Description=Make the weekly report

[Service]
Type=oneshot
DynamicUser=yes
StateDirectory=report
StateDirectoryMode=0700
ExecStart=/usr/local/bin/weekly-report --out %S/report`)].join('\n'),
  socket: [file('echo.socket', `
[Unit]
Description=Echo on port 7000

[Socket]
ListenStream=127.0.0.1:7000
Accept=yes
MaxConnections=20

[Install]
WantedBy=sockets.target`), file('echo@.service', `
[Unit]
Description=Echo for one connection

[Service]
DynamicUser=yes
ExecStart=-/bin/cat
StandardInput=socket
StandardError=journal`)].join('\n'),
  errors: file('worker.service', `
[Unit]
Description=Worker with many mistakes
Requires=redis.service
WantedBy=multi-user.target

[Service]
Type=notify
ExecStart=bin/worker --daemonize
RestartSecs=5
Restart=on-crash
MemoryMax=512 MB   # half a gigabyte
User=nobody
CPUQuota=50
PrivateTmp=maybe`),
};
export const EXAMPLE_IDS = Object.keys(EXAMPLES);

export const FORM = {
  kind: ['daemon', 'job', 'socket', 'path'],
  account: ['dynamic', 'user', 'root'],
  restart: ['failure', 'always', 'no'],
  when: ['daily', 'hourly', 'workdays', 'boot'],
};
export const FORM_DEFAULTS = { kind: 'daemon', name: 'my-app', program: '/usr/local/bin/my-app --config /etc/my-app.conf', account: 'dynamic', restart: 'failure', when: 'daily' };
const WHEN = { daily: 'OnCalendar=*-*-* 03:00\nPersistent=yes\nRandomizedDelaySec=10min', hourly: 'OnCalendar=hourly', workdays: 'OnCalendar=Mon..Fri 08:00\nPersistent=yes', boot: 'OnBootSec=5min\nOnUnitActiveSec=1h' };
// without StateDirectoryMode= the folder is open to everybody
const state = (name) => `StateDirectory=${name}\nStateDirectoryMode=0700\n`;
const ACCOUNT = { dynamic: (name) => `DynamicUser=yes\n${state(name)}`, user: (name) => `User=${name}\n${state(name)}`, root: () => '' };

/** The text for the choices in the form. The program line is used as it is; the checker then looks at it. */
export function buildUnits({ kind, name, program, account, restart, when }) {
  const command = `ExecStart=${program.replace(/[\r\n]+/g, ' ').trim()}`;
  const who = ACCOUNT[account](name);
  const again = { failure: 'Restart=on-failure\nRestartSec=2s\n', always: 'Restart=always\nRestartSec=2s\n', no: '' }[restart];
  if (kind === 'daemon') return file(`${name}.service`, `[Unit]\nDescription=${name}\nWants=network-online.target\nAfter=network-online.target\n\n[Service]\nType=exec\n${who}${command}\n${again}\n[Install]\nWantedBy=multi-user.target`);
  if (kind === 'socket') {
    return [file(`${name}.socket`, `[Unit]\nDescription=Socket for ${name}\n\n[Socket]\nListenStream=127.0.0.1:8000\n\n[Install]\nWantedBy=sockets.target`),
      file(`${name}.service`, `[Unit]\nDescription=${name}\nRequires=${name}.socket\nAfter=${name}.socket\n\n[Service]\nType=exec\n${who}${command}\n${again}`)].join('\n');
  }
  const job = file(`${name}.service`, `[Unit]\nDescription=${name}\n\n[Service]\nType=oneshot\n${who}${command}`);
  if (kind === 'path') return [file(`${name}.path`, `[Unit]\nDescription=Watch the inbox of ${name}\n\n[Path]\nDirectoryNotEmpty=/srv/${name}/inbox\n\n[Install]\nWantedBy=multi-user.target`), job].join('\n');
  return [file(`${name}.timer`, `[Unit]\nDescription=Timer for ${name}\n\n[Timer]\n${WHEN[when]}\n\n[Install]\nWantedBy=timers.target`), job].join('\n');
}
/** A name for the form: one that can stand before .service and as a folder and user name. */
export const goodName = (text) => /^[a-z][a-z0-9-]{0,30}$/.test(text) && !/-$/.test(text);
