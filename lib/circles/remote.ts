/** The tables and functions of supabase/migrations/…_circles.sql as the engine sees them. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { Refused, type Remote } from './engine';
import type { Circle } from './rules';

/** Values that don't fit, and rows the rules turn down: not in this circle any more, or a day outside it. */
const check = (error: any) => {
  if (!error) return;
  throw /^2[23]/.test(error.code ?? '') || (error.code === '42501' && /row-level/.test(error.message)) ? new Refused(error.message) : error;
};
const answer = <T,>({ data, error }: { data: T; error: any }): T => { if (error) throw error; return data; };

/** `client` is asked for with every request, so the client isn't made before the first one. */
export const circlesRemote = (client: () => SupabaseClient): Remote => ({
  feed: async () => answer(await client().rpc('circle_feed')) as Circle[],
  async check(me, circle_id, day, on, at) {
    const table = client().from('circle_checkins');
    const { error } = on
      ? await table.upsert({ circle_id, user_id: me, day, at }, { onConflict: 'circle_id,user_id,day', ignoreDuplicates: true })
      : await table.delete().match({ circle_id, user_id: me, day });
    check(error);
  },
  async say(me, { id, circleId, body, at }) {
    check((await client().from('circle_messages').upsert({ id, circle_id: circleId, user_id: me, body, at }, { onConflict: 'id', ignoreDuplicates: true })).error);
  },
  async work(op) {
    const projects = client().from('circle_projects');
    const tasks = client().from('circle_tasks');
    const sections = client().from('circle_sections');
    const comments = client().from('circle_task_comments');
    const once = { onConflict: 'id', ignoreDuplicates: true };
    const send = () => {
      switch (op.kind) {
        case 'project': return projects.upsert({ id: op.id, circle_id: op.circleId, name: op.name, icon: op.icon, color: op.color, at: op.at }, once);
        case 'projectEdit': return projects.update(op.patch).eq('id', op.id);
        case 'projectGone': return projects.delete().eq('id', op.id);
        case 'task': return tasks.upsert({ id: op.id, circle_id: op.circleId, project_id: op.projectId, body: op.body, assignee_id: op.assigneeId, at: op.at, ...(op.sectionId ? { section_id: op.sectionId } : {}) }, once);
        case 'edit': {
          const p = op.patch;
          // What is not in the patch is not sent. A null is: it clears the field.
          return tasks.update(Object.fromEntries(Object.entries({
            body: p.body, assignee_id: p.assigneeId, project_id: p.projectId, status: p.status, blocked_note: p.blockedNote, due_on: p.dueOn, priority: p.priority, notes: p.notes, steps: p.steps, section_id: p.sectionId, pos: p.pos,
          }).filter(([, value]) => value !== undefined))).eq('id', op.id);
        }
        case 'section': return sections.upsert({ id: op.id, circle_id: op.circleId, project_id: op.projectId, name: op.name, at: op.at }, once);
        case 'sectionEdit': return sections.update(Object.fromEntries(Object.entries({ name: op.name, pos: op.pos }).filter(([, value]) => value !== undefined))).eq('id', op.id);
        case 'comment': return comments.upsert({ id: op.id, circle_id: op.circleId, task_id: op.taskId, body: op.body, at: op.at }, once);
        case 'commentGone': return comments.delete().eq('id', op.id);
        case 'sectionGone': return sections.delete().eq('id', op.id);
        // Not over a newer change. Who ticked it is written by the server.
        case 'turn': return tasks.update({ done_at: op.done ? op.at : null, turned_at: op.at }).eq('id', op.id).lte('turned_at', op.at);
        case 'taskGone': return tasks.delete().eq('id', op.id);
      }
    };
    check((await send()).error);
  },
  async setRole(circleId, userId, role) { answer(await client().rpc('set_member_role', { p_circle: circleId, p_user: userId, p_role: role })); },
  async rename(me, name) { answer(await client().from('circle_members').update({ name }).eq('user_id', me)); },
  create: async (title, days, today, name, mode, kind) => answer(await client().rpc('create_circle', { p_title: title, p_days: days, p_today: today, p_name: name, p_mode: mode, p_kind: kind })),
  join: async (code, today, name) => answer(await client().rpc('join_circle', { p_code: code, p_today: today, p_name: name })),
  async leave(me, id) { answer(await client().from('circle_members').delete().match({ circle_id: id, user_id: me })); },
  async remove(id) { answer(await client().from('circles').delete().eq('id', id)); },
});
