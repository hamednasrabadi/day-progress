/**
 * One list of the widgets for the days ahead, as text for the phone (Part in Day.kt). Two weeks repeat
 * nearly everything: an open task stands in every one of them. So each name, item and row is written
 * once, and a day only says which rows it has. Rows and days are short texts: the phone takes apart only
 * those of the day it draws. Pure, so scripts/verify-widget.mjs can load it.
 */
type Value = string | number | null;
/** The id, then what differs from day to day. */
export type PartRow = readonly [id: string, ...state: Value[]];
/** The name, null when names stay off the home screen, then the colour and so on. */
export type About = readonly [name: string | null, ...more: Value[]];

type Part = {
  /** Every name and every note. */
  texts: string[];
  /** The id, the place of its name in `texts` (-1 for none), then the rest about it. */
  items: Value[][];
  /** "item,state,…": the place of its item, then its state: a text as its place counted from 1, an empty one as 0, and no zeros at the end. */
  rows: string[];
  /** The places of its rows, "0,3,4". */
  days: Record<string, string>;
};

type Days = readonly (readonly [day: string, rows: readonly PartRow[]])[];

function pack(days: Days, about: (id: string) => About): string {
  const part: Part = { texts: [], items: [], rows: [], days: {} };
  const textAt = new Map<string, number>();
  const itemAt = new Map<string, number>();
  const rowAt = new Map<string, number>();
  const placeText = (text: string): number => {
    const at = textAt.get(text) ?? part.texts.push(text) - 1;
    textAt.set(text, at);
    return at;
  };
  const placeItem = (id: string): number => {
    let at = itemAt.get(id);
    if (at === undefined) {
      const [name, ...more] = about(id);
      itemAt.set(id, at = part.items.push([id, name === null ? -1 : placeText(name), ...more]) - 1);
    }
    return at;
  };
  for (const [day, rows] of days) {
    const places: number[] = [];
    for (const row of rows) {
      const key = row.join('\0');
      let at = rowAt.get(key);
      if (at === undefined) {
        const state: Value[] = [placeItem(row[0])];
        for (let i = 1; i < row.length; i++) { const value = row[i]; state.push(typeof value === 'string' ? (value ? placeText(value) + 1 : 0) : value ?? 0); }
        while (state.length > 1 && !state.at(-1)) state.pop();
        rowAt.set(key, at = part.rows.push(state.join()) - 1);
      }
      places.push(at);
    }
    part.days[day] = places.join();
  }
  return JSON.stringify(part);
}

const isSameRow = (a: PartRow, b: PartRow) => a === b || (a.length === b.length && a.every((value, i) => value === b[i]));
const isSameDays = (a: Days, b: Days) => a.length === b.length
  && a.every(([day, rows], i) => day === b[i][0] && rows.length === b[i][1].length && rows.every((row, j) => isSameRow(row, b[i][1][j])));

/**
 * Packs one list, and hands out the same text for as long as nothing in it changed: a tick on a habit
 * leaves the tasks and the plan alone. `madeOf` is what `about` reads, and is never changed in place.
 */
export function partPacker(): (days: Days, madeOf: readonly unknown[], about: () => (id: string) => About) => string {
  let last: { days: Days; madeOf: readonly unknown[]; text: string } | undefined;
  return (days, madeOf, about) => {
    if (!last || last.madeOf.some((part, i) => part !== madeOf[i]) || !isSameDays(last.days, days)) last = { days, madeOf, text: pack(days, about()) };
    return last.text;
  };
}
