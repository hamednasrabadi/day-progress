/**
 * What a circle is and what its screens say about it. Pure: scripts/verify-circles.mjs loads it
 * from plain Node. Days are YYYY-MM-DD in each person's own time zone.
 */
import { diffInDays, getFormatDateStr } from '../days';

export type Member = { id: string; name: string; joinedOn: string; joinedAt: number; /** Day, and when it was ticked. */ checks: Record<string, number> };
export type Message = { id: string; userId: string; body: string; at: number; /** Not sent yet. */ waiting?: boolean };
export type Circle = { id: string; title: string; days: number; startsOn: string; code: string; ownerId: string; members: Member[]; messages: Message[] };

/** Something done here that the server does not know yet. */
export type Pending =
  | { kind: 'check'; circleId: string; day: string; on: boolean; at: number }
  | { kind: 'message'; circleId: string; id: string; body: string; at: number };

export const TITLE_LENGTH = 60;
export const MESSAGE_LENGTH = 280;
export const CIRCLE_DAYS = [7, 14, 30, 60, 100];

/** Adds to the queue. Of one day's ticks only the last matters. */
export const enqueue = (queue: Pending[], op: Pending): Pending[] =>
  [...queue.filter((o) => !(op.kind === 'check' && o.kind === 'check' && o.circleId === op.circleId && o.day === op.day)), op];

/** The circles with what is still in the queue already done. */
export function withPending(circles: Circle[], queue: Pending[], me: string | null): Circle[] {
  if (!queue.length) return circles;
  return circles.map((circle) => {
    const mine = queue.filter((op) => op.circleId === circle.id);
    if (!mine.length) return circle;
    let { messages } = circle;
    const checks = { ...circle.members.find((m) => m.id === me)?.checks };
    for (const op of mine) {
      if (op.kind === 'check') { if (op.on) checks[op.day] ??= op.at; else delete checks[op.day]; }
      else if (!messages.some((m) => m.id === op.id)) messages = [...messages, { id: op.id, userId: me!, body: op.body, at: op.at, waiting: true }];
    }
    return { ...circle, messages, members: circle.members.map((m) => (m.id === me ? { ...m, checks } : m)) };
  });
}

/** The same for one the server has taken: it is part of the circles from now on, also if the next answer never comes. */
export const settle = (circles: Circle[], op: Pending, me: string): Circle[] =>
  withPending(circles, [op], me).map((c) => (op.kind === 'message' && c.id === op.circleId ? { ...c, messages: c.messages.map(({ waiting, ...m }) => m) } : c));

/** Which day of the circle it is. Before the first one for someone whose date is behind the creator's. */
export function dayOf(circle: Circle, today: string): { n: number; state: 'soon' | 'running' | 'over' } {
  const n = diffInDays(circle.startsOn, today) + 1;
  return { n, state: n < 1 ? 'soon' : n > circle.days ? 'over' : 'running' };
}

/** Days done by everyone, of all there are. Whoever joined later owes only the days from then on. */
export const progressOf = (circle: Circle) => ({
  done: circle.members.reduce((sum, m) => sum + Object.keys(m.checks).length, 0),
  total: circle.members.reduce((sum, m) => sum + Math.max(0, circle.days - diffInDays(circle.startsOn, m.joinedOn)), 0),
});

export type LogEntry = { key: string; kind: 'check' | 'message' | 'joined' | 'started'; member: Member; /** With `check`: others who ticked right before, so ten ticks in a row are one line. */ also: Member[]; at: number; /** The day it stands under. */ day: string; body?: string; waiting?: boolean };

/** Who did what, newest first. */
export function logOf(circle: Circle, limit = 80): LogEntry[] {
  const entries: Omit<LogEntry, 'day' | 'also'>[] = [];
  for (const member of circle.members) {
    entries.push({ key: `join ${member.id}`, kind: member.id === circle.ownerId ? 'started' : 'joined', member, at: member.joinedAt });
    for (const [day, at] of Object.entries(member.checks)) entries.push({ key: `check ${member.id} ${day}`, kind: 'check', member, at });
  }
  for (const { id, userId, body, at, waiting } of circle.messages) {
    const member = circle.members.find((m) => m.id === userId);
    if (member) entries.push({ key: id, kind: 'message', member, at, body, waiting });
  }
  const log: LogEntry[] = [];
  for (const entry of entries.sort((a, b) => b.at - a.at || (a.key < b.key ? -1 : 1))) {
    const day = getFormatDateStr(new Date(entry.at));
    const last = log[log.length - 1];
    if (entry.kind === 'check' && last?.kind === 'check' && last.day === day) {
      if (![last.member, ...last.also].includes(entry.member)) last.also.push(entry.member);
    } else if (log.length === limit) break;
    else log.push({ ...entry, also: [], day });
  }
  return log;
}

const CODE_LENGTH = 8;
const LINK = 'dayprogress://join?code=';
export const linkFor = (code: string) => `${LINK}${code}`;
/** "ABCD-EFGH": easier to read out and to type. */
export const spellCode = (code: string) => (code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code);
/** The code in what was typed or pasted: with a dash, in small letters, or as the whole link. */
export function readCode(text: string): string {
  const fromLink = text.match(/[?&]code=([^&\s]+)/i)?.[1];
  return (fromLink ?? text).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}
export const isWholeCode = (code: string) => code.length === CODE_LENGTH;
