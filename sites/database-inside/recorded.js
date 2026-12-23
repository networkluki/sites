// Numbers that real databases gave, as shown on the page. tests/recorded.spec.mjs compares them
// with the recordings in tests/*.json, which say how each was made.
export const VERSIONS = Object.freeze({ pg: "PostgreSQL 16.15", my: "MySQL 8.0.46", lite: "SQLite 3.53.1" });
/** 200 000 keys put one by one into an index of PostgreSQL: leaf pages, how full (%), log written (bytes). */
export const PG_KEYS = Object.freeze([
  { keys: "sequence", bytes: 8, leaves: 547, full: 90, wal: 26_093_800 },
  { keys: "uuid7", bytes: 16, leaves: 767, full: 90, wal: 29_536_880 },
  { keys: "uuid4", bytes: 16, leaves: 1045, full: 66.1, wal: 32_706_952 },
]);
/** 100 000 rows with a 16-byte primary key in InnoDB: leaf pages of 16 KiB. */
export const INNODB_KEYS = Object.freeze({ rows: 100_000, sequence: 764, random: 1068 });
/** Leaf pages of a PostgreSQL index with 200 000 keys before and after deleting nine of ten rows, and rebuilt. */
export const PG_DELETED = Object.freeze({ before: 547, after: 547, rebuilt: 55 });
/** Bytes of log for 1000 new rows in the index lab's table with 0 … 8 indexes (PostgreSQL). */
export const PG_WRITES = Object.freeze([258_280, 422_232, 798_456, 879_928, 1_037_856, 1_504_928, 1_785_136, 2_043_392, 2_107_200]);
/**
 * Real crashes of PostgreSQL (tests/record/crash.py), 40 for each row: what happened, the setting
 * that was off, checksums or not, and how many runs ended all right, with confirmed payments gone
 * (`payments` of `confirmed` in all), with wrong or unreadable data, or did not start at all.
 */
const crashes = (happens, off, checksums, perfect, lost, wrong, broken, payments, confirmed) => Object.freeze({ happens, off, checksums, trials: 40, perfect, lost, wrong, broken, payments, confirmed });
export const CRASHES = Object.freeze([
  crashes("cut", null, true, 40, 0, 0, 0, 0, 13_769),
  crashes("cut", "fsync", true, 0, 0, 20, 20, 0, 99_526),
  crashes("cut", "synchronous_commit", true, 5, 35, 0, 0, 264, 76_106),
  crashes("cut", "full_page_writes", true, 0, 0, 0, 40, 0, 16_035),
  crashes("cut", "full_page_writes", false, 0, 0, 40, 0, 0, 15_936),
  crashes("kill", null, true, 40, 0, 0, 0, 0, 15_669),
  crashes("kill", "fsync", true, 40, 0, 0, 0, 0, 110_527),
  crashes("kill", "synchronous_commit", true, 7, 33, 0, 0, 135, 85_180),
  crashes("kill", "full_page_writes", true, 40, 0, 0, 0, 0, 19_391),
]);
