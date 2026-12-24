// Ready-made situations for the order and failure part. Times in milliseconds; see unitDefaults() in engine.js.
const daemon = (more = {}) => ({ type: 'notify', ready: 1500, stopTime: 500, restart: 'on-failure', restartSec: 2000, ...more });
export const SCENARIOS = {
  three: {
    until: 20000,
    units: {
      'db.service': daemon({ ready: 2000, stopTime: 1000 }),
      'report.service': daemon({ type: 'simple', Wants: ['db.service'], After: ['db.service'] }),
      'api.service': daemon({ Requires: ['db.service'], After: ['db.service'] }),
      'proxy.service': daemon({ BindsTo: ['db.service'], After: ['db.service'] }),
      'shop.target': { kind: 'target', Wants: ['report.service', 'api.service', 'proxy.service'] },
    },
    events: [{ at: 0, do: 'start', unit: 'shop.target' }, { at: 8000, do: 'crash', unit: 'api.service' }],
  },
  loop: {
    until: 20000,
    units: { 'worker.service': daemon({ type: 'simple', fails: 4, failAfter: 700, restartSec: 1000, burst: 5, interval: 10000 }), 'alert.service': { type: 'oneshot', ready: 500 } },
    events: [{ at: 0, do: 'start', unit: 'worker.service' }],
  },
  watchdog: {
    until: 25000,
    units: { 'camera.service': daemon({ watchdog: 3000, restart: 'on-watchdog', timeoutStop: 2000 }), 'viewer.service': daemon({ Requires: ['camera.service'], After: ['camera.service'] }) },
    events: [{ at: 0, do: 'start', unit: 'viewer.service' }, { at: 7000, do: 'hang', unit: 'camera.service' }],
  },
  stop: {
    until: 20000,
    units: {
      'db.service': daemon({ stopTime: 2000, PartOf: ['shop.target'] }), 'cache.service': daemon({ ready: 700, PartOf: ['shop.target'] }),
      'api.service': daemon({ stopTime: 1000, Requires: ['db.service'], Wants: ['cache.service'], After: ['db.service', 'cache.service'], PartOf: ['shop.target'] }),
      'web.service': daemon({ Requires: ['api.service'], After: ['api.service'], PartOf: ['shop.target'] }), 'shop.target': { kind: 'target', Wants: ['web.service'], After: ['web.service'] },
    },
    events: [{ at: 0, do: 'start', unit: 'shop.target' }, { at: 9000, do: 'stop', unit: 'shop.target' }],
  },
  circle: {
    until: 12000,
    units: {
      'a.service': daemon({ Wants: ['b.service'], After: ['b.service'] }), 'b.service': daemon({ Wants: ['c.service'], After: ['c.service'] }),
      'c.service': daemon({ After: ['a.service'] }),
    },
    events: [{ at: 0, do: 'start', unit: 'a.service' }],
  },
  backoff: {
    until: 60000,
    units: { 'sync.service': daemon({ type: 'simple', fails: 20, failAfter: 500, restartSec: 1000, steps: 4, maxDelay: 16000, burst: 20, interval: 10000 }) },
    events: [{ at: 0, do: 'start', unit: 'sync.service' }],
  },
  boot: {
    until: 20000,
    units: {
      'local-fs.target': { kind: 'target', Wants: ['fsck.service'] }, 'fsck.service': { type: 'oneshot', ready: 1200, remain: true },
      'sysinit.target': { kind: 'target', Wants: ['local-fs.target', 'udev.service', 'journald.service'] }, 'udev.service': daemon({ ready: 400 }), 'journald.service': daemon({ ready: 300 }),
      'sockets.target': { kind: 'target', After: ['sysinit.target'] }, 'basic.target': { kind: 'target', Wants: ['sysinit.target', 'sockets.target'] },
      'network.service': daemon({ ready: 900, After: ['basic.target'], Wants: ['basic.target'] }), 'wait-online.service': { type: 'oneshot', ready: 2500, remain: true, Requires: ['network.service'], After: ['network.service'] },
      'network-online.target': { kind: 'target', Wants: ['wait-online.service'] }, 'ssh.service': daemon({ ready: 400, After: ['network.service', 'basic.target'] }),
      'db.service': daemon({ ready: 1800, After: ['basic.target'] }), 'api.service': daemon({ ready: 1000, Requires: ['db.service'], Wants: ['network-online.target'], After: ['db.service', 'network-online.target'] }),
      'nginx.service': daemon({ ready: 300, Wants: ['network-online.target'], After: ['network-online.target'] }), 'cron.service': daemon({ type: 'simple', After: ['basic.target'] }),
      'multi-user.target': { kind: 'target', Wants: ['network.service', 'ssh.service', 'api.service', 'nginx.service', 'cron.service'], Requires: ['basic.target'] },
    },
    events: [{ at: 0, do: 'start', unit: 'multi-user.target' }],
  },
};
export const SCENARIO_IDS = Object.keys(SCENARIOS);
export const clonePlan = ({ units, events, until }) => ({ until, events: events.map((event) => ({ ...event })), units: Object.fromEntries(Object.entries(units).map(([name, unit]) => [name, Object.fromEntries(Object.entries(unit).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value]))])) });
