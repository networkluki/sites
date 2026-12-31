// Goals that take several steps, and things that happen without anybody asking.
// Both only make a list of ordinary orders. Those go through the same check as everything else.
const say = (sv, en) => ({ sv, en });

/** The orders that reach a goal, worked out from how things are right now. */
export function planFor(goal, w, lang) {
  const steps = {
    holiday: () => [say("släck överallt", "turn off everything"), say("sätt värmen på 16", "set the heating to 16"), say("lås dörren", "lock the door"), say("slå på larmet", "turn on the alarm")],
    guests: () => [say("tänd i köket", "turn on the light in the kitchen"), say("dimma vardagsrummet till 70 %", "dim the living room to 70%"), say("sätt värmen på 21", "set the heating to 21"), say("skriv upp snacks", "write down snacks"), ...(w.home.alarm ? [say("stäng av larmet", "turn off the alarm")] : [])],
    study: () => [say("tänd på kontoret", "turn on the light in the office"), say("påminn mig att ta paus om 25 minuter", "remind me to take a break in 25 minutes"), say("påminn mig att plugga igen om 30 minuter", "remind me to study again in 30 minutes")],
    servers: () => {
      const { web, database, backup } = w.servers;
      return [
        ...(web.state === "ok" ? [] : [say("visa loggen för webbservern", "show the log for the web server"), say("starta om webbservern", "restart the web server")]),
        ...(database.state === "ok" ? [] : [say("visa loggen för databasen", "show the log for the database"), say("rensa disken på databasen", "clean the disk on the database")]),
        // The backup needs room on the same disk, so it comes last.
        ...(backup.state === "ok" ? [] : [say("visa loggen för backupen", "show the log for the backup"), say("starta om backupen", "restart the backup")]),
      ];
    },
  }[goal]();
  return steps.map((s) => s[lang]);
}

export const EVENTS = ["bell", "smoke", "motion", "server", "leaving"];
/** What happens in the world, which text tells about it, and which orders the assistant suggests. */
export function happen(event, w, lang) {
  const orders = (...list) => list.map((s) => s[lang]);
  const unlock = say("lås upp dörren", "unlock the door");
  const lights = say("tänd överallt", "turn on the lights everywhere");
  if (event === "bell") return { text: "event-bell", orders: w.home.locked ? orders(unlock) : [] };
  if (event === "smoke") return { text: "event-smoke", orders: w.home.locked ? orders(lights, unlock) : orders(lights) };
  if (event === "motion") return w.home.alarm ? { text: "event-motion", orders: orders(lights) } : { text: "event-motion-off", orders: [] };
  if (event === "server") {
    w.servers.web.state = "down";
    return { text: "event-server", orders: orders(say("visa loggen för webbservern", "show the log for the web server"), say("starta om webbservern", "restart the web server")) };
  }
  const open = [...(w.home.locked ? [] : [say("lås dörren", "lock the door")]), ...(Object.values(w.home.lights).some(Boolean) ? [say("släck överallt", "turn off everything")] : [])];
  return { text: open.length ? "event-leaving" : "event-leaving-ok", orders: orders(...open) };
}
