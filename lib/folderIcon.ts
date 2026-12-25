/** A folder's icon: a Feather line icon by its name. Pure, so scripts/verify-tasks.mjs can load it. */

/** A folder without an icon of its own, or with one this version doesn't know, shows this. */
export const DEFAULT_FOLDER_ICON = 'folder';
export const FOLDER_ICONS = [
  'home', 'briefcase', 'book-open', 'edit-3', 'code', 'monitor', 'target',
  'award', 'heart', 'activity', 'users', 'star', 'dollar-sign', 'shopping-bag', 'gift',
  'tool', 'coffee', 'music', 'headphones', 'camera', 'film', 'map-pin', 'globe',
] as const;
export type FolderIconName = typeof FOLDER_ICONS[number];

export const folderIconName = (icon: unknown): FolderIconName | typeof DEFAULT_FOLDER_ICON =>
  FOLDER_ICONS.find(name => name === icon) ?? DEFAULT_FOLDER_ICON;
