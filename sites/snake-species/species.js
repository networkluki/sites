// The catalogue: every species plus the lists of allowed values. Pure data.
import { HARMLESS } from "./species-harmless.js?v=79f08a5021";
import { VENOMOUS } from "./species-venomous.js?v=79f08a5021";

export const UPDATED = "2026-12-21";

/** Venom status, from most to least dangerous to people. */
export const STATUSES = Object.freeze(["dangerous", "venomous", "mild", "none"]);
export const REGIONS = Object.freeze(["europe", "africa", "asia", "oceania", "namerica", "samerica", "sea"]);
export const FAMILIES = Object.freeze(["Acrochordidae", "Boidae", "Colubridae", "Elapidae", "Leptotyphlopidae", "Psammophiidae", "Pythonidae", "Typhlopidae", "Viperidae"]);
export const REPRO = Object.freeze(["eggs", "live"]);
export const ACTIVITY = Object.freeze(["day", "night", "varies"]);
export const IUCN = Object.freeze(["LC", "NT", "VU", "EN", "CR"]);

export const SPECIES = Object.freeze([...VENOMOUS, ...HARMLESS]);
export const IDS = Object.freeze(SPECIES.map((x) => x.id));
const BY_ID = new Map(SPECIES.map((x) => [x.id, x]));
export const getSpecies = (id) => BY_ID.get(id) ?? null;

/** The three snakes that live wild in Sweden, in the order of the section about them. */
export const SWEDISH_IDS = Object.freeze(["vipera-berus", "natrix-natrix", "coronella-austriaca"]);

/** The name in a language: the established common name, or the scientific name when there is none. */
export const nameOf = (species, lang) => species[lang === "sv" ? "sv" : "en"].name ?? species.sci;
