// Examples for the dependency explorer. Times are made up. systemd ignores keys that start with X-.
const T = (en, sv) => Object.freeze({ en, sv });
const P = (id, goal, name, text, units) => Object.freeze({ id, goal, name, text, units });

export const PRESETS = Object.freeze([
  P("web", "multi-user.target", T("A small web server", "En liten webbserver"),
    T("The app needs the database and waits for it. Everything else starts side by side.", "Appen behöver databasen och väntar på den. Allt annat startar sida vid sida."),
    `# basic.target
[Unit]
Description=Basic System

# network.service
[Unit]
Description=Network Configuration
[Service]
Type=notify
X-StartTime=600ms

# db.service
[Unit]
Description=Database
[Service]
Type=notify
X-StartTime=2s

# app.service
[Unit]
Description=Web application
Requires=db.service
After=db.service network.service
[Service]
Type=notify
X-StartTime=900ms
[Install]
WantedBy=multi-user.target

# ssh.service
[Unit]
Description=SSH server
After=network.service
[Service]
Type=notify
X-StartTime=200ms

# multi-user.target
[Unit]
Description=Multi-User System
Requires=basic.target
After=basic.target
Wants=network.service ssh.service
`),
  P("noafter", "multi-user.target", T("Requires= without After=", "Requires= utan After="),
    T("The app requires the database but has no order. Both start at the same time, and the app is up long before the database is ready.", "Appen kräver databasen men saknar ordning. Båda startar samtidigt, och appen är igång långt innan databasen är klar."),
    `# db.service
[Unit]
Description=Database
[Service]
Type=notify
X-StartTime=2s

# app.service
[Unit]
Description=Web application
Requires=db.service
[Service]
Type=notify
X-StartTime=500ms

# multi-user.target
[Unit]
Wants=app.service
`),
  P("onlyafter", "multi-user.target", T("After= without Requires=", "After= utan Requires="),
    T("The app waits for the database if it starts, but nobody asks for the database. It is not started at all.", "Appen väntar på databasen om den startar, men ingen ber om databasen. Den startas inte alls."),
    `# db.service
[Unit]
Description=Database
[Service]
Type=notify
X-StartTime=2s

# app.service
[Unit]
Description=Web application
After=db.service
[Service]
Type=notify
X-StartTime=500ms

# multi-user.target
[Unit]
Wants=app.service
`),
  P("cycle", "multi-user.target", T("An ordering cycle", "En cykel i ordningen"),
    T("The service from the fault \"dependency cycle\". It wants to run before local-fs.target, but its automatic dependencies place it after basic.target.", "Tjänsten från felet \"cykel i beroenden\". Den vill köra före local-fs.target, men dess automatiska beroenden placerar den efter basic.target."),
    `# local-fs.target
[Unit]
Description=Local File Systems

# sysinit.target
[Unit]
Description=System Initialization
Wants=local-fs.target
After=local-fs.target

# basic.target
[Unit]
Description=Basic System
Requires=sysinit.target
After=sysinit.target

# prepare-data.service
[Unit]
Description=Prepare the data disk
Before=local-fs.target
[Service]
Type=oneshot
X-StartTime=400ms
[Install]
WantedBy=local-fs.target

# app.service
[Unit]
Description=Web application
[Service]
Type=notify
X-StartTime=900ms

# multi-user.target
[Unit]
Requires=basic.target
After=basic.target
Wants=app.service
`),
  P("failure", "multi-user.target", T("A service fails", "En tjänst misslyckas"),
    T("The database fails. The app requires it and is never started. The report only wants it and starts anyway.", "Databasen misslyckas. Appen kräver den och startas aldrig. Rapporten önskar den bara och startar ändå."),
    `# db.service
[Unit]
Description=Database
[Service]
Type=notify
X-StartTime=1500ms
X-Fails=yes

# app.service
[Unit]
Description=Web application
Requires=db.service
After=db.service
[Service]
Type=notify
X-StartTime=900ms

# report.service
[Unit]
Description=Nightly report
Wants=db.service
After=db.service
[Service]
Type=oneshot
X-StartTime=400ms

# multi-user.target
[Unit]
Wants=app.service report.service
`),
  P("simple", "multi-user.target", T("Type=simple is ready too early", "Type=simple är klar för tidigt"),
    T("The database is Type=simple, so systemd counts it as started at once. The app has the right order and still comes too early.", "Databasen är Type=simple, så systemd räknar den som startad direkt. Appen har rätt ordning och kommer ändå för tidigt."),
    `# db.service
[Unit]
Description=Database
[Service]
Type=simple
X-StartTime=2s

# app.service
[Unit]
Description=Web application
Requires=db.service
After=db.service
[Service]
Type=notify
X-StartTime=500ms

# multi-user.target
[Unit]
Wants=app.service
`),
]);
export const PRESET_IDS = Object.freeze(PRESETS.map((p) => p.id));
export const getPreset = (id) => PRESETS.find((p) => p.id === id) ?? null;
