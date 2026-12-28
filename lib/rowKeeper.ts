/** Rows of a list that stay the same objects for as long as they say the same. */

const sameFields = (a: any, b: any, same: (key: string) => boolean): boolean => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(same);
};
const isSameRow = (a: any, b: any): boolean => sameFields(a, b, key => a[key] === b[key]
  || ((key === 'chain' || key === 'folder') && !!a[key] && !!b[key] && sameFields(a[key], b[key], field => a[key][field] === b[key][field])));

/**
 * Remembers the rows it gave out and hands the old object back for every row that says the same:
 * the list draws a row again only when its object is another one. When all of them are the same,
 * so is the list. Tasks, projects and habits are never changed in place, so for them the same object is enough.
 */
export function rowKeeper<R extends { id: string }>(): (rows: R[]) => R[] {
  let kept: R[] = [];
  return (rows) => {
    const old = new Map(kept.map(row => [row.id, row]));
    const next = rows.map((row) => { const was = old.get(row.id); return was && isSameRow(was, row) ? was : row; });
    if (next.length !== kept.length || next.some((row, i) => row !== kept[i])) kept = next;
    return kept;
  };
}
