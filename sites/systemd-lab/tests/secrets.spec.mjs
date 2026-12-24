// Passwords, keys and tokens that are written out: which forms the page knows, and which ordinary lines it leaves alone.
import { expect, test } from '@playwright/test';
import { readDesk } from '../desk.js';
import { EXAMPLES } from '../examples.js';
import { secretInCredential, secretInVariable, secretInWords, shellWords } from '../secrets.js';
import { FINDINGS } from '../words-findings.js';

const lines = (text) => text.trim().split('\n').map((line) => line.trim());
// VALUE stands for the secret, so that the test can see that the page never repeats it. SHAPE has the shape of a real one.
const VALUE = 'zQ9xV7', TOKEN = `gh${'p'}_${'k3Yk'.repeat(9)}`;
const HOLDS = lines(`
  mysqldump -pVALUE db
  mysqldump --password=VALUE db
  mysqldump --password VALUE db
  /usr/bin/mysql -uroot -pVALUE -e "select 1"
  /usr/bin/redis-server --requirepass VALUE
  redis-cli -a VALUE ping
  curl -u user:VALUE https://example.org
  curl -uuser:VALUE https://example.org
  curl --user user:VALUE https://example.org
  curl -H "Authorization: Bearer VALUEVALUE" https://example.org
  curl -H "X-Api-Key: VALUE" https://example.org
  curl https://user:VALUE@example.org/
  curl "https://example.org/hook?token=VALUEabc"
  env PGPASSWORD=VALUE pg_dump shop
  PGPASSWORD=VALUE pg_dump shop
  sh -c "PGPASSWORD=VALUE pg_dump shop | gzip > /x"
  /bin/bash -lc "cd /srv && mysqldump -pVALUE shop"
  ssh host "PGPASSWORD=VALUE pg_dump shop"
  sshpass -p VALUE ssh host
  sshpass -pVALUE ssh host
  SSHPASS=VALUE sshpass -e ssh host
  openssl enc -aes-256-cbc -pass pass:VALUE
  docker run -e POSTGRES_PASSWORD=VALUE postgres
  docker login -u me -p VALUE registry.example.org
  app --token VALUE --listen 8000
  app --db-password=VALUE
  app -password VALUE
  app --client-secret=/VALUE+/a
  java -Djavax.net.ssl.keyStorePassword=VALUE -jar app.jar
  mount -t cifs -o user=x,password=VALUE //a/b /mnt
  ldapsearch -x -w VALUE -b dc=example
  mongodump -u x -p VALUE
  git clone https://SHAPE@github.com/a/b
  systemd-run --setenv=PGPASSWORD=VALUE pg_dump
  app --password=$DB_PASSWORD
  smbclient //a/b -U me%VALUE
  psql "host=db user=me password=VALUE"
  wget --header="PRIVATE-TOKEN: VALUE" https://example.org
  curl -H X-Api-Key:VALUE https://example.org
  curl -H 'X-Api-Key:VALUE' https://example.org
  curl -HX-Api-Key:VALUE https://example.org
  wget --header=PRIVATE-TOKEN:VALUE https://example.org
  http https://example.org X-Auth-Token:VALUE
  curl -d '{"user":"me","password":"VALUE"}' https://example.org
  curl --json '{"password": "VALUE", "user": "me"}' https://example.org
  curl -d "{\\"api_key\\":\\"VALUE\\"}" https://example.org
  curl --oauth2-bearer VALUE https://example.org
  mosquitto_pub -h broker -u me -P VALUE -t home -m on
  mosquitto_sub -h broker -P VALUE -t home
  ncftpput -u me -p VALUE ftp.example.org / /srv/x.tar
  curl -s -d text=done https://api.telegram.org/bot12345:VALUEVALUEVALUE/sendMessage
  curl -X POST -d '{"text":"done"}' https://hooks.slack.com/services/TXX/BXX/VALUEVALUE
  curl -d content=done https://discord.com/api/webhooks/12345/VALUEVALUEVALUE
  app --jwt VALUE`);
const FREE = lines(`
  curl -H Accept:application/json -H X-Request-Id:abc123 https://example.org
  curl -H "Content-Type: application/json" -d '{"text":"backup done","token_type":"none"}' https://example.org
  curl -d '{"password":""}' https://example.org
  curl https://api.telegram.org/bot$TOKEN/sendMessage
  curl https://hooks.slack.com/services/$HOOK
  docker pull example/token:latest
  chown token:token /srv/x
  mosquitto_pub -h broker -p 1883 -t home -m on
  ncftpput -P 21 -f /etc/ncftp.cfg ftp.example.org / /srv/x.tar
  /usr/sbin/nginx -g "daemon off;"
  /usr/bin/ssh -p 2222 host
  mysqldump -p db
  mysqldump --defaults-extra-file=/etc/mysql/backup.cnf shop
  mysql -P3306 -uroot
  docker run -p 8080:80 nginx
  /usr/bin/redis-server /etc/redis/redis.conf --supervised systemd
  curl -u user https://example.org
  curl -fsS https://example.org/health
  /usr/bin/restic backup --password-file /etc/restic/pw /home
  /usr/bin/restic --password-command "cat /x" backup
  psql --no-password shop
  /opt/api/venv/bin/gunicorn --bind 127.0.0.1:8000 app:api
  /usr/local/bin/shop -listen :443 -cert %d/cert.pem -key %d/key.pem
  /usr/sbin/openvpn --config a.conf --auth-user-pass /etc/openvpn/login
  app --token-file=/run/secrets/token
  app --private-key key.pem
  app --password-file=%d/pw
  app --password ""
  sh -c "PGPASSWORD=$(cat /run/pw) pg_dump shop"
  sh -c 'PGPASSWORD="$PW" pg_dump'
  pg_dump postgres://app@localhost/shop
  git clone ssh://git@github.com/a/b
  /usr/bin/certbot -q renew --deploy-hook "systemctl reload nginx"
  app --max-tokens 4096
  app --tokenizer fast
  app --sort-key name
  ssh-keygen -t ed25519 -N ''
  /usr/bin/pass show mail
  app --bypass all
  app --passive yes
  tar -czpf /x.tgz /srv
  7z a -t7z x.7z /srv`);
const SETS = lines(`
  PGPASSWORD=VALUE
  SSHPASS=VALUE
  DB_PASSWORD=VALUE
  MYSQL_PWD=VALUE
  APP_KEY=base64:VALUE=
  REDIS_URL=redis://:VALUE@host
  DATABASE_URL=postgres://a:VALUE@h/d
  DB_PASS=/VALUE
  SECRET_KEY_BASE=VALUE0123456789
  JWT_SECRET=VALUE
  AWS_SECRET_ACCESS_KEY=VALUE
  RESTIC_PASSWORD=VALUE
  BORG_PASSPHRASE=VALUE
  JAVA_OPTS=-Dx.password=VALUE
  MYSQL_OPTS=-v --password=VALUE
  dbPassword=VALUE
  HUB=SHAPE
  JWT=VALUEVALUE
  SLACK_WEBHOOK_URL=https://hooks.slack.com/services/TXX/BXX/VALUEVALUE
  TELEGRAM_URL=https://api.telegram.org/bot12345:VALUEVALUEVALUE/sendMessage`);
const HARMLESS = lines(`
  PASSWORD_FILE=/run/x
  DB_PASSWORD=
  PASS=%d/pw
  DB_PASSWORD=/run/secrets/pw
  PATH=/usr/bin:/bin
  PWD=/srv
  TOKENIZERS_PARALLELISM=false
  MAX_TOKENS=4096
  GOOGLE_APPLICATION_CREDENTIALS=/etc/gcp.json
  AWS_ACCESS_KEY_ID=AKIAX
  NEXT_PUBLIC_API_KEY=x
  COMPASS=north
  KEYBOARD=se
  CACHE_KEY=x
  TOKEN_TTL=3600
  PASSWORD_MIN_LENGTH=12
  TOKEN_ISSUER=accounts.example.com
  PASSWORD_POLICY=letters-and-digits
  API_TOKEN_HEADER=X-Request-Source
  SECRET_BACKEND=filesystem-store
  SSH_ASKPASS=x
  PROXY_PASS=http://127.0.0.1:80
  DATABASE_URL=postgres://app@localhost/shop
  REDIS_URL=redis://localhost:6379/0
  USE_PASSWORD=yes
  URL=http://localhost:8000/a@b:c
  PASSENGER_APP_ENV=production
  LOG_LEVEL=info
  JWT_ALGORITHM=RS256
  JWT_LEEWAY=sixty-seconds
  USE_JWT=yes
  SLACK_CHANNEL_URL=https://hooks.slack.com/`);
const real = (line) => line.replaceAll('VALUE', VALUE).replaceAll('SHAPE', TOKEN);
const pair = (line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)];

test('commands and variables that hold a secret are found, and ordinary ones are not', () => {
  expect(HOLDS.filter((line) => !secretInWords(shellWords(real(line))))).toEqual([]);
  expect(FREE.filter((line) => secretInWords(shellWords(line)))).toEqual([]);
  expect(SETS.map(real).filter((line) => !secretInVariable(...pair(line)))).toEqual([]);
  expect(HARMLESS.filter((line) => secretInVariable(...pair(line)))).toEqual([]);
  // it gives back a name, never the secret
  for (const line of HOLDS) expect(secretInWords(shellWords(real(line))), line).not.toContain(VALUE);
  for (const line of SETS.map(real)) expect(secretInVariable(...pair(line)), line).not.toContain(VALUE);
  expect(['pw', 'db_password', 'tls.key', 'token'].every((id) => secretInCredential(id, VALUE))).toBe(true);
  expect(['motd', 'config', 'keymap'].some((id) => secretInCredential(id, 'hello there'))).toBe(false);
});

test('the checks of a unit warn about every place a secret can stand in, and never repeat it', () => {
  const codes = (service) => readDesk(`[Service]\n${service}\n`, { name: 'a.service' }).units[0].items.filter(({ code }) => code.startsWith('secret'));
  const quote = (line) => line.replaceAll('%', '%%');
  for (const [text, code, name] of [
    ...HOLDS.filter((line) => /^\//.test(line)).map((line) => [`ExecStart=${quote(real(line))}`, 'secretArgument', '']),
    [`ExecStart=/usr/bin/mysqldump -p${VALUE} db`, 'secretArgument', 'mysqldump -p'], [`ExecStart=/usr/bin/env PGPASSWORD=${VALUE} pg_dump`, 'secretArgument', 'PGPASSWORD'],
    [`ExecStart=/bin/sh -c 'PGPASSWORD=${VALUE} pg_dump | gzip'`, 'secretArgument', 'PGPASSWORD'], [`ExecStartPre=/usr/bin/curl -u me:${VALUE} https://example.org`, 'secretArgument', 'curl -u'],
    ...SETS.map((line) => [`ExecStart=/bin/a\nEnvironment="${real(line)}"`, 'secretEnvironment', pair(line)[0]]),
    [`ExecStart=/bin/a\nEnvironment=A=1 PGPASSWORD=${VALUE}`, 'secretEnvironment', 'PGPASSWORD'],
    [`ExecStart=/bin/a\nSetCredential=pw:${VALUE}`, 'secretCredential', 'pw'], [`ExecStart=/bin/a\nStandardInput=data\nStandardInputText=mysqldump -p${VALUE}`, 'secretInput', undefined],
  ]) {
    const found = codes(text);
    expect(found.map(({ code: one, state }) => `${one} ${state}`), text).toContain(`${code} warn`);
    if (name) expect(found.find((item) => item.code === code).args[0], text).toBe(name);
    expect(JSON.stringify(found.map(({ args }) => args)), text).not.toContain(VALUE);
  }
  for (const line of FREE.filter((text) => /^\//.test(text) && !/%d/.test(text))) expect(codes(`ExecStart=${line}`), line).toEqual([]);
  for (const line of HARMLESS) expect(codes(`ExecStart=/bin/a\nEnvironment="${line}"`), line).toEqual([]);
  // only the example that is about a password has one
  for (const [id, text] of Object.entries(EXAMPLES)) expect(readDesk(text).units.flatMap(({ items }) => items).some(({ code }) => code.startsWith('secret')), id).toBe(id === 'secret');
  for (const lang of [0, 1]) for (const code of ['secretArgument', 'secretEnvironment']) for (const word of ['EnvironmentFile=', 'LoadCredential=']) expect(FINDINGS[code][lang]).toContain(word);
});
