/**
 * Weekly review window.
 *
 * The review prompt shows up IN the Habits tab content for a 30-hour window:
 * from 6pm on the user's chosen end-of-week day until the end of the NEXT day
 * (6pm + 30h = midnight after the following day). Inside that window the user
 * gets one chance to write a review; the submitted text is saved into the Notes
 * tab. This module only answers "is the window open right now, and which week
 * does it close?" — the keying matches the old weeklyReflections anchor (the
 * end-of-week DATE) so a reflection logged here lines up with prior entries.
 */

import type { DayRating, WeeklyReflection } from '../store/useAppStore';
import { addDays, diffInDays } from './days';
import { DOT, LIST_SEPARATOR, ratio, tr } from './i18n';

export type EndOfWeekDay = 'friday' | 'sunday';

export type WeeklyReviewWindow = {
  open: boolean;     // is now inside the 30h window?
  anchor: string;    // YYYY-MM-DD of the most recent end-of-week day (the key)
  opensAt: number;   // ms — anchor day at 18:00 local
  closesAt: number;  // ms — opensAt + 30h
};

const THIRTY_HOURS = 30 * 60 * 60 * 1000;

function fmt(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Window for the most-recent end-of-week day relative to `now`.
 *
 * The window opens at 18:00 on that day and lasts 30h, so:
 *   - on the end-of-week day itself it's open from 6pm onward,
 *   - the day after it stays open until that day ends (midnight),
 *   - two+ days later it's closed.
 * Before 6pm on the end-of-week day the anchor points at today but `open` is
 * false (it hasn't opened yet) — the previous week's window closed days ago.
 */
export function getWeeklyReviewWindow(endOfWeekDay: EndOfWeekDay, now: Date = new Date()): WeeklyReviewWindow {
  const eowDow = endOfWeekDay === 'friday' ? 5 : 0; // JS getDay: Sun=0, Fri=5
  const daysSinceEnd = (now.getDay() - eowDow + 7) % 7; // 0 if today closes the week
  const anchorDate = new Date(now);
  anchorDate.setDate(now.getDate() - daysSinceEnd);
  anchorDate.setHours(18, 0, 0, 0); // opens at 6pm on the end-of-week day
  const opensAt = anchorDate.getTime();
  const closesAt = opensAt + THIRTY_HOURS;
  const t = now.getTime();
  return { open: t >= opensAt && t < closesAt, anchor: fmt(anchorDate), opensAt, closesAt };
}

// ─── What a review holds ───
// Ids are stored, the text is only shown: an id must never change its meaning.

export type ReviewOption = { id: string; label: string };

export const FEELINGS: ReviewOption[] = [
  { id: 'proud', label: tr('week|Proud') },
  { id: 'grateful', label: tr('week|Grateful') },
  { id: 'hopeful', label: tr('week|Hopeful') },
  { id: 'focused', label: tr('week|Focused') },
  { id: 'tired', label: tr('week|Tired') },
  { id: 'stressed', label: tr('week|Stressed') },
  { id: 'lonely', label: tr('week|Lonely') },
  { id: 'stuck', label: tr('week|Stuck') },
];
export const TOPICS: ReviewOption[] = [
  { id: 'work', label: tr('week|Work') },
  { id: 'study', label: tr('week|Study') },
  { id: 'family', label: tr('week|Family') },
  { id: 'friends', label: tr('week|Friends') },
  { id: 'health', label: tr('week|Health') },
  { id: 'rest', label: tr('week|Rest') },
  { id: 'money', label: tr('week|Money') },
  { id: 'myself', label: tr('week|Myself') },
];
export const RATINGS: ReviewOption[] = [
  { id: 'energy', label: tr('week|Energy') },
  { id: 'peace', label: tr('week|Peace of mind') },
  { id: 'people', label: tr('week|Time with people') },
];
export const MAX_RATING = 5;
/** More than these on one page and none of them says anything. */
export const MAX_STICKERS = 5;

/** The seven days a review closes, oldest first. */
export const reviewDays = (anchor: string) => Array.from({ length: 7 }, (_, i) => addDays(anchor, i - 6));

export function countRatings(anchor: string, dayLog: Record<string, DayRating>) {
  const counts = { strong: 0, ok: 0, rough: 0 };
  for (const day of reviewDays(anchor)) if (dayLog[day] in counts) counts[dayLog[day]]++;
  return counts;
}

export type ReviewDraft = Required<Pick<WeeklyReflection, 'text' | 'ratings' | 'labels' | 'stickers'>> & { mood: string | null };

export const draftOf = (r?: WeeklyReflection): ReviewDraft =>
  ({ text: r?.text ?? '', mood: r?.mood ?? null, ratings: r?.ratings ?? {}, labels: r?.labels ?? [], stickers: r?.stickers ?? [] });

/**
 * The review as a note: what was written, then all the rest in words, so an export has it too. The
 * stickers are drawn above it (components/habits/ReviewHeader).
 */
export function reviewText(draft: ReviewDraft, anchor: string, dayLog: Record<string, DayRating>, moodLabel?: string): string {
  const { strong, ok, rough } = countRatings(anchor, dayLog);
  const named = (options: ReviewOption[]) => options.filter(o => draft.labels.includes(o.id)).map(o => o.label).join(LIST_SEPARATOR);
  const ratings = RATINGS.filter(r => draft.ratings[r.id]).map(r => `${r.label} ${ratio(draft.ratings[r.id], MAX_RATING)}`).join(DOT);
  const feelings = [moodLabel, named(FEELINGS)].filter(Boolean).join(LIST_SEPARATOR);
  const topics = named(TOPICS);
  const facts = [
    strong + ok + rough ? tr('{strong} Strong · {ok} Steady · {rough} Off', { strong, ok, rough }) : '',
    feelings && tr('It felt: {list}', { list: feelings }),
    topics && tr('It was about: {list}', { list: topics }),
    ratings,
  ].filter(Boolean).join('\n');
  return [draft.text.trim(), facts].filter(Boolean).join('\n\n');
}

export const reviewTitle = (date: string) => tr('Weekly review — week ending {date}', { date });
export const reviewNoteId = (anchor: string) => `wr_${anchor}`;
export const REVIEW_GROUP = 'weekly review';
/**
 * A weekly review among the notes. It has a filter of its own in the Notes tab and stays out of "All".
 * Told by its id, so every review saved so far counts, also one that was moved to another category.
 */
export const isReviewNote = (note: { id: string; group?: string }) => note.id.startsWith('wr_') || note.group === REVIEW_GROUP;

// ─── The question over the page ───
// Easy to answer in one line: something that happened, a person, a day. By mood first, then for any week.

const LOVELIEST = tr('What, more than anything, made this week lovelier?');
const BY_MOOD: Record<string, string[]> = {
  sun: [LOVELIEST, tr('What do you want more of next week?'), tr('Which day would you live again?')],
  heart: [tr('Who made this week warm?'), LOVELIEST, tr('What do you want to thank someone for?')],
  cloud: [tr('What kept you calm this week?'), tr('What was quietly good?'), LOVELIEST],
  'cloud-rain': [tr('What was hard about this week?'), tr('What would you tell a friend who had this week?'), tr('What helped, even a little?')],
  moon: [tr('What are you still carrying from this week?'), tr('What can you put down before the next one?'), tr('What took the most out of you?')],
  none: [tr("A few sentences. What landed, what didn't."), LOVELIEST],
};
const ANY_WEEK = [
  tr('What do you remember from this week?'),
  tr('If you were to write about one person, who would it be?'),
  tr("What don't you want to repeat next week?"),
  tr('One thing you want to take into next week'),
  tr('What made you laugh this week?'),
  tr('If this week had a name, what would it be?'),
  tr('What surprised you?'),
  tr('Which small thing went well?'),
  tr('Is there something you left unsaid?'),
  tr('If this week were a song, which one?'),
];

/** The questions for a mood in the order they are asked. Each week starts at another one. */
export function reviewQuestions(mood: string | null, anchor: string): string[] {
  const week = Math.floor(diffInDays('2026-01-01', anchor) / 7) || 0;
  const from = (list: string[]) => list.map((_, i) => list[(((week + i) % list.length) + list.length) % list.length]);
  return [...from(BY_MOOD[mood ?? 'none'] ?? BY_MOOD.none), ...from(ANY_WEEK)];
}
