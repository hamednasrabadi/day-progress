/**
 * Rules for the day's intents. Pure, so scripts/verify-habits.mjs can load it from
 * plain Node.
 */
import type { Intent } from '../store/useAppStore';

/** An intent is ticked on its day or later, never before it. */
export const canTickIntent = (intent: Intent, today: string) => intent.completed || intent.date <= today;
