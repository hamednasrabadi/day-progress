/**
 * Which videos fit into a zip. Backups and exports are built in memory, so a few long
 * videos would crash the app and there would be no backup at all: up to LIMIT bytes go
 * in, video notes before gallery videos and small ones before big ones, and the caller
 * says how many were left out. Pure, so scripts/verify-notes.mjs can load it.
 */
export type VideoFile = { uri: string; size: number; round: boolean };

const LIMIT = 80 * 1024 * 1024;

export function videosThatFit(files: VideoFile[], limit = LIMIT): Set<string> {
  const fit = new Set<string>();
  let used = 0;
  for (const file of [...files].sort((a, b) => Number(b.round) - Number(a.round) || a.size - b.size)) {
    if (used + file.size > limit) continue;
    used += file.size;
    fit.add(file.uri);
  }
  return fit;
}
