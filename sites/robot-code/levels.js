// The courses. best is the size of the solution, ok is what still gives two stars. A course with several maps must be solved on all of them.
import { makeMaze } from "./model.js?v=f435897973";

const walk = ["forward", "left", "right", "pick"];
export const LEVELS = Object.freeze([
  { id: "first", blocks: ["forward"], maps: [["######", "#>..G#", "######"]], solution: "fff", ok: 5 },
  { id: "corner", blocks: ["forward", "left", "right"], maps: [["######", "#>..##", "###.##", "###..G", "######"]], solution: "ffrfflff", ok: 9 },
  { id: "gem", blocks: walk, maps: [["######", "#>.*##", "###.##", "###*.G", "######"]], solution: "ffprffplff", ok: 11 },
  { id: "detour", blocks: walk, maps: [["#######", "#>.#..G", "##.#.##", "##*..##", "#######"]], solution: "frffplfflffrff", ok: 16 },
  { id: "long", blocks: [...walk, "repeat"], maps: [["###########", "#>........G", "###########"]], solution: "9[f]", ok: 4 },
  { id: "stairs", blocks: [...walk, "repeat"], maps: [["#######", "#>.####", "##..###", "###..##", "####..#", "#####G#", "#######"]], solution: "4[frfl]", ok: 8 },
  { id: "row", blocks: [...walk, "repeat"], maps: [["##########", "#>.*.*.*.*", "##########"]], solution: "4[ffp]", ok: 6 },
  { id: "yard", blocks: [...walk, "repeat"], maps: [["#######", "#>...*#", "#.###.#", "#.###.#", "#.###.#", "#*...*#", "#######"]], solution: "3[4[f]pr]", ok: 7 },
  { id: "teeth", blocks: [...walk, "repeat", "a"], maps: [["##########", "###*##*#*#", "#>.......G", "##########"]], solution: "ffa3[f]affaf;lfprrfl", ok: 21 },
  { id: "two", blocks: [...walk, "repeat", "a", "b"], maps: [["#########", "#>.*.*.*#", "#######.#", "#*.*.*..#", "#.#######", "#..*.*.*#", "#######.#", "#*.*.*..#", "#########"]], solution: "bb;3[ffp];arffralffl", ok: 20 },
  { id: "unknown", blocks: [...walk, "repeat", "while"], maps: [["##########", "#>..G#####", "##########"], ["##########", "#>......G#", "##########"], ["##########", "#>....G###", "##########"]], solution: "w:goal[f]", ok: 3 },
  { id: "maybe", blocks: [...walk, "repeat", "while", "if"], maps: [["##########", "#>*..*.*G#", "##########"], ["##########", "#>.**...G#", "##########"], ["##########", "#>***.**G#", "##########"]], solution: "w:goal[fi:gem[p]]", ok: 6 },
  { id: "spiral", blocks: [...walk, "repeat", "while", "if", "ifelse"], maps: [["########", "#>.....#", "######.#", "#....#.#", "#.##G#.#", "#.####.#", "#......#", "########"], ["#######", "#>....#", "#####.#", "#..G#.#", "#.###.#", "#.....#", "#######"]], solution: "w:goal[i:clear[f|r]]", ok: 6 },
  { id: "winding", blocks: [...walk, "repeat", "while", "if", "ifelse"], maps: [["########", "#>..####", "###.####", "###...##", "#####.##", "###...##", "###.####", "###...G#", "########"], ["########", "##G..###", "####.###", "##...###", "##.#####", "##....##", "#####.##", "#>....##", "########"]], solution: "w:goal[i:clear[f|i:right[r|l]]]", ok: 9 },
  { id: "return", blocks: [...walk, "repeat", "if", "ifelse", "a"], maps: [["###########", "#S....*####", "###########"], ["###########", "#S..*######", "###########"], ["###########", "#S.......*#", "###########"]], solution: "a;i:clear[faf|prr]", ok: 12 },
  { id: "maze", blocks: [...walk, "repeat", "while", "if", "ifelse", "a", "b"], maze: true, maps: [1, 2, 3, 4, 5].map((s) => makeMaze(s)), solution: "w:goal[i:right[rf|i:clear[f|l]]]", ok: 10 },
]);
