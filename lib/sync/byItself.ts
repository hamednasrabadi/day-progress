/**
 * For changes the app makes by itself: the start of a day, a deadline that passed. With an account
 * they give way to what the person did on another phone (`automatic` in ./engine.ts). A file of its
 * own, so the rules that use it load without the store or Supabase.
 */
let run = (change: () => void) => change();
export const byItself = (change: () => void): void => run(change);
export const setByItself = (runner: typeof run): void => { run = runner; };
