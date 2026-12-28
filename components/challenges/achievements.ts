/** The achievements of the Challenges tab: their names, what the narrator says when one is earned, and which of several is said. */
import { tr } from '../../lib/i18n';
import type { Achievement, AchievementId, NarratorTone } from '../../store/useAppStore';

export type NarratorMoment = { lines: string[]; dismissLabel: string; achievementId?: AchievementId; tone: NarratorTone; firstTime?: boolean };

export const ACHIEVEMENT_DEFS: Omit<Achievement, 'unlockedAt'>[] = [
  { id: 'cleared', sym: '◈', name: tr('CLEARED') }, { id: 'first_blood', sym: '◆', name: tr('FIRST BLOOD') },
  { id: 'risen', sym: '†', name: tr('RISEN') }, { id: 'centurion', sym: 'C', name: tr('CENTURION') },
  { id: 'last_second', sym: '⚡', name: tr('LAST SECOND') }, { id: 'early_finish', sym: '◈', name: tr('EARLY FINISH') },
  { id: 'initiation', sym: '∅', name: tr('INITIATION') }, { id: 'second_chance', sym: '↩', name: tr('SECOND CHANCE') },
  { id: 'recidivist', sym: '✕', name: tr('RECIDIVIST') }, { id: 'graveyard_grows', sym: '☽', name: tr('THE GRAVEYARD GROWS') },
  { id: 'clean_record', sym: '□', name: tr('CLEAN RECORD') }, { id: 'insomniac', sym: '◉', name: tr('INSOMNIAC') },
  { id: 'midnight_owl', sym: '◑', name: tr('MIDNIGHT OWL') }, { id: 'obsessive', sym: '|', name: tr('OBSESSIVE') },
  { id: 'witness', sym: '◎', name: tr('WITNESS') }, { id: 'narrator_noticed', sym: '▶', name: tr('THE NARRATOR NOTICED') },
  { id: 'you_were_watched', sym: '◇', name: tr('YOU WERE WATCHED') }, { id: 'archaeologist', sym: '⟳', name: tr('ARCHAEOLOGIST') },
  { id: 'architect', sym: '△', name: tr('ARCHITECT') }, { id: 'momentum', sym: '»', name: tr('MOMENTUM') },
  { id: 'the_long_game', sym: '∞', name: tr('THE LONG GAME') }, { id: 'ghost', sym: '◌', name: tr('GHOST') },
];

export const ACHIEVEMENT_NARRATION: Record<AchievementId, { lines: string[]; dismiss: string; tone: NarratorTone; hint: string }> = {
  cleared: { lines: [tr('You earned this.'), tr("Most people don't.")], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Unlock tab') },
  first_blood: { lines: [tr('The first one is always the hardest.'), tr('You will remember this one.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Complete first challenge') },
  risen: { lines: [tr('You came back.'), tr("risen|Most people don't."), tr('That is being noted.')], dismiss: tr('NOTED'), tone: 'cold', hint: tr('Complete resurrected') },
  centurion: { lines: [tr('One hundred.'), tr('Not a coincidence you chose that number.'), tr('We both know what it means.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Target 100') },
  last_second: { lines: [tr('Some people need the wall to move.'), tr('The deadline was real.'), tr('So were you.')], dismiss: tr('CONTINUE'), tone: 'cold', hint: tr('Under 24h') },
  early_finish: { lines: [tr('That is not discipline.'), tr('That is hunger.'), tr('There is a difference.')], dismiss: tr('CONTINUE'), tone: 'clinical', hint: tr('7+ days before') },
  initiation: { lines: [tr('Your first failure is recorded.'), tr('Everyone who has ever built anything'), tr('has a file that looks like this.')], dismiss: tr('I UNDERSTAND'), tone: 'existential', hint: tr('First death') },
  second_chance: { lines: [tr('You chose to try again.'), tr('The system noted it.'), tr("Don't waste it.")], dismiss: tr("I WON'T"), tone: 'cold', hint: tr('Resurrect') },
  recidivist: { lines: [tr('The second death is worse than the first.'), tr('You knew what this was.'), tr('You chose it anyway.')], dismiss: tr('I KNOW'), tone: 'existential', hint: tr('Die again') },
  graveyard_grows: { lines: [tr('Three now.'), tr('The pattern is yours to interpret.')], dismiss: tr('NOTED'), tone: 'clinical', hint: tr('Third burial') },
  clean_record: { lines: [tr('narrator|The graveyard is empty.'), tr('You are in rare company.'), tr("Don't look away now.")], dismiss: tr("I WON'T"), tone: 'existential', hint: tr('Empty 30 days') },
  insomniac: { lines: [tr('The work you do when no one is watching'), tr('is the only work that counts.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Log midnight–4am') },
  midnight_owl: { lines: [tr('Three times now.'), tr('The night knows you better than the day does.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Log after midnight 3x') },
  obsessive: { lines: [tr('Seven consecutive days.'), tr('That is not habit.'), tr('That is identity.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('7 days in a row') },
  witness: { lines: [tr('Five.'), tr("Look at what you've built.")], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('5+ completions') },
  narrator_noticed: { lines: [tr('You felt it too.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Trigger fourth-wall') },
  you_were_watched: { lines: [tr("You've been here long enough"), tr('to stop being a visitor.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('5 achievements') },
  archaeologist: { lines: [tr('You changed your mind.'), tr('That takes more honesty than it sounds.')], dismiss: tr('CONTINUE'), tone: 'clinical', hint: tr('Restore trash') },
  architect: { lines: [tr('Five directives issued.'), tr('You are building something.'), tr('Whether it stands is still unknown.')], dismiss: tr('CONTINUE'), tone: 'cold', hint: tr('5th challenge') },
  momentum: { lines: [tr('Two in seven days.'), tr('You are not stopping.'), tr('Good.')], dismiss: tr('CONTINUE'), tone: 'cold', hint: tr('2 completed in 7 days') },
  the_long_game: { lines: [tr('Ninety days.'), tr('You held onto something most people drop in the first week.'), tr('That is rare. That is real.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('90+ day challenge') },
  ghost: { lines: [tr('You remember all of them.'), tr('That matters more than you think.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Open graveyard 5+ buried') },
};

// Achievement importance — used by queueNarrator to pick a single
// narration when multiple unlock from the same event (e.g., a first-
// completion that's also a centurion). Higher = more important.
// The existential / structurally-rare ones win; meta-achievements
// like 'narrator_noticed' rank lowest so they never beat a real
// progression milestone.
export const ACHIEVEMENT_IMPORTANCE: Record<AchievementId, number> = {
  cleared:           100, // tab unlocked, lifetime moment
  first_blood:        95, // first completion ever
  the_long_game:      90, // 90+ days kept
  centurion:          85, // target = 100
  risen:              80, // resurrected → completed
  last_second:        70, // under 24h
  early_finish:       65, // 7+ days early
  obsessive:          60, // 7-day streak
  witness:            55, // 5 completions
  ghost:              50, // graveyard 5+ buried
  clean_record:       50, // 30 empty days
  architect:          45, // 5 challenges
  momentum:           45, // 2 in 7 days
  insomniac:          35, // log midnight–4am
  midnight_owl:       35, // 3× midnight log
  recidivist:         30, // second death
  graveyard_grows:    30, // 3 buried
  initiation:         25, // first death
  second_chance:      25, // resurrect
  archaeologist:      20, // restore trash
  you_were_watched:   15, // 5 achievements (meta)
  narrator_noticed:   10, // fourth-wall trigger (meta)
};

export const isUnlocked = (id: AchievementId, achievements: Achievement[]) => achievements.some(a => a.id === id && a.unlockedAt);

/** An achievement as the narrator tells it. */
export const momentOf = (id: AchievementId, firstTime: boolean): NarratorMoment => {
  const { lines, dismiss, tone } = ACHIEVEMENT_NARRATION[id];
  return { lines, dismissLabel: dismiss, achievementId: id, tone, firstTime };
};
