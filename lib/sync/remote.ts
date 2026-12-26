/** The tables of supabase/migrations as the engine sees them. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { RefusedRow, type Remote } from './engine';
import type { SyncedRow } from './tables';

export const supabaseRemote = (client: SupabaseClient): Remote => ({
  async pull(table, seq, limit) {
    const { data, error } = await client.from(table).select('*').gt('seq', seq).order('seq').limit(limit);
    if (error) throw error;
    return data as SyncedRow[];
  },
  async push(table, owner, rows) {
    // An older row is skipped by the server and missing from the answer.
    const { data, error } = await client.from(table).upsert(rows.map((row) => ({ ...row, user_id: owner })), { onConflict: 'user_id,id' }).select('id, changed_at');
    // Class 22 and 23: the value itself is the problem, not the connection or the session.
    if (error && /^2[23]/.test(error.code ?? '')) throw new RefusedRow(error.message);
    if (error) throw error;
    return data;
  },
});
