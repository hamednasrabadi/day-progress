/** Every row of the Tasks list that is not a task: headers, folders, buttons, empty states. */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import type { SharedMine } from '../../lib/circles/rules';
import { num, tr } from '../../lib/i18n';
import type { FeedRow } from '../../lib/taskFeed';
import { Text } from '../../lib/typography';
import type { CalendarSystem, UrgencyLevel } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { ReorderButton } from '../ReorderSheet';
import { FolderDone, FolderHead, folderChip } from './FolderMark';
import { SharedMineCard } from './SharedMineCard';
import type { SeparatorRequest } from './SeparatorModal';
import { formatDisplayDate, hexToRgba, rtlTextStyle, type Theme } from './shared';

export type FeedActions = {
  addTask: (projectId?: string, sectionId?: string) => void;
  /** Names a new separator, or edits `section`. */
  editSeparator: (request: SeparatorRequest) => void;
  /** Opens the drag list for Today, the Inbox, or a folder by its id. */
  reorder: (list: 'today' | 'inbox' | { projectId: string }) => void;
  pickForToday: () => void;
  sweep: () => void;
  toggleScheduled: () => void;
  toggleProject: (id: string) => void;
  /** Shows or hides a folder's finished tasks. */
  toggleDone: (projectId: string) => void;
  openProject: (id: string) => void;
  showInProject: (projectId: string, taskId: string) => void;
  archiveProject: (id: string) => void;
  reclaimProject: (id: string) => void;
  deleteProject: (id: string) => void;
  /** A task given to me in a circle: open the project it is in. */
  openShared: (mine: SharedMine) => void;
};

export const FeedRowView = React.memo(function FeedRowView({ item, theme, calSystem, actions }: {
  item: Exclude<FeedRow, { type: 'task' }> & { /** "3d late", for the task a closed folder shows. */ late?: string | null }; theme: Theme; calSystem: CalendarSystem; actions: FeedActions;
}) {
  if (item.type === 'empty_art') return (
    <EmptyState
      scene="list" theme={theme} title={tr('All caught up.')}
      body={tr('Add anything you want to track. Deadlines, recurring stuff, half-thoughts — capture it here.')}
      action={{ label: tr('Capture a task'), onPress: () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); actions.addTask(); } }}
    />
  );
  if (item.type === 'promise_tally') {
    // Reflective, not punitive — neutral palette, no exclamation marks,
    // no "you broke X promises" framing. The stat is a quiet record;
    // the user reads it and makes their own meaning.
    const { kept, broken, pending } = item;
    return (
      // One fixed-height row — never wraps. The stats size to their own
      // content (no flex:1) and "THIS MONTH" is pinned right with
      // marginLeft:'auto', so the PENDING stat slots in horizontally instead
      // of bumping the row onto a second line. The vertical dividers were
      // dropped — they ate the horizontal room that forced the wrap; the
      // number+label grouping plus the gap between stats carry the
      // separation on their own.
      <View style={{ marginTop: 4, marginBottom: 14, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Feather name="shield" size={14} color={theme.textSub} />
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
            <Text style={{ color: theme.success, fontSize: 14, fontWeight: '900' }}>{num(kept)}</Text>
            <Text numberOfLines={1} style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 }}>{tr('KEPT')}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
            <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '900' }}>{num(broken)}</Text>
            <Text numberOfLines={1} style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 }}>{tr('BROKEN')}</Text>
          </View>
          {pending > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
              <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '900' }}>{num(pending)}</Text>
              <Text numberOfLines={1} style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 }}>{tr('PENDING')}</Text>
            </View>
          ) : null}
        </View>
        <Text numberOfLines={1} style={{ color: theme.textSub, fontSize: 9, fontWeight: '700', letterSpacing: 0.5, opacity: 0.7, marginLeft: 'auto' }}>{tr('THIS MONTH')}</Text>
      </View>
    );
  }
  if (item.type === 'shared_task') return <SharedMineCard mine={item.item} onOpen={actions.openShared} theme={theme} />;
  if (item.type === 'projects_header') return (
    <View style={{ marginTop: 10, marginBottom: 10 }}>
      <Text style={{ color: theme.textMain, fontSize: 11, fontWeight: '900', letterSpacing: 1.8, marginLeft: 4, marginBottom: 5 }}>{tr('PROJECTS · {count}', { count: item.count })}</Text>
      <View style={{ height: 2, backgroundColor: theme.textMain, width: 22, borderRadius: 1, marginLeft: 4 }} />
    </View>
  );
  if (item.type === 'today_header') return (
    <View style={{ marginBottom: 12, marginTop: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 26, marginBottom: 5 }}>
        <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '900', letterSpacing: 1.5 }}>{tr('TODAY')}</Text>
        {item.count > 0 ? <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{num(item.count)}</Text> : null}
        <View style={{ flex: 1 }} />
        {item.ownCount > 1 ? <ReorderButton theme={theme} onPress={() => actions.reorder('today')} /> : null}
        {item.canPick && item.count > 0 ? (
          <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); actions.pickForToday(); }} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Add to today')} style={{ padding: 4 }}>
            <Feather name="plus" size={18} color={theme.textSub} />
          </TouchableOpacity>
        ) : null}
      </View>
      {/* Accent underline — marks Today as the primary section */}
      <View style={{ height: 2, backgroundColor: theme.textMain, width: 28, borderRadius: 1 }} />
    </View>
  );
  if (item.type === 'today_empty') return (
    <View style={{ paddingVertical: 18, paddingHorizontal: 14, marginBottom: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed', alignItems: 'center', gap: 12 }}>
      <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700', opacity: 0.7, textAlign: 'center' }}>
        {item.canPick ? tr("Nothing on today's plate. Swipe a task right, or pick one here.") : tr('Nothing scheduled for today.')}
      </Text>
      {item.canPick ? (
        <TouchableOpacity
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); actions.pickForToday(); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: theme.textMain }}
        >
          <Feather name="sun" size={13} color={theme.bg} />
          <Text style={{ color: theme.bg, fontSize: 12, fontWeight: '900', letterSpacing: 0.3 }}>{tr('Add to today')}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
  if (item.type === 'scheduled_header') return (
    <View style={{ marginTop: 10, marginBottom: 10 }}>
      <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); actions.toggleScheduled(); }} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ color: theme.textMain, fontSize: 11, fontWeight: '900', letterSpacing: 1.8 }}>{tr('SCHEDULED · {count}', { count: item.count })}</Text>
          {item.firstDate ? <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '600', opacity: 0.6 }}>{tr('· first {date}', { date: formatDisplayDate(item.firstDate, calSystem) })}</Text> : null}
        </View>
        <Feather name={item.isOpen ? "chevron-up" : "chevron-down"} size={16} color={theme.textSub} />
      </TouchableOpacity>
      <View style={{ height: 2, backgroundColor: theme.textMain, width: 22, borderRadius: 1, marginTop: 6, marginLeft: 4 }} />
    </View>
  );
  if (item.type === 'inbox_header') return (
    <View style={{ marginTop: 10, marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginLeft: 4, marginBottom: 5 }}>
        <Text style={{ color: theme.textMain, fontSize: 11, fontWeight: '900', letterSpacing: 1.8 }}>{tr('INBOX · {count}', { count: item.count })}</Text>
        {item.canReorder ? <ReorderButton theme={theme} onPress={() => actions.reorder('inbox')} /> : null}
      </View>
      <View style={{ height: 2, backgroundColor: theme.textMain, width: 22, borderRadius: 1, marginLeft: 4 }} />
    </View>
  );
  if (item.type === 'inbox_comp_header') return (
    <View style={{ marginTop: 18, marginBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View>
        <Text style={{ color: theme.textMain, fontSize: 11, fontWeight: '900', letterSpacing: 1.8, marginLeft: 4, marginBottom: 6 }}>{tr('COMPLETED · {count}', { count: item.count })}</Text>
        <View style={{ height: 2, backgroundColor: theme.textMain, width: 22, borderRadius: 1, marginLeft: 4 }} />
      </View>
      <TouchableOpacity onPress={actions.sweep} hitSlop={8} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
        <Feather name="wind" size={13} color={theme.textMain} />
        <Text style={{ color: theme.textMain, fontSize: 12, fontWeight: '800' }}>{tr('Sweep')}</Text>
      </TouchableOpacity>
    </View>
  );
  if (item.type === 'project_section') return (
    <TouchableOpacity
      onPress={() => actions.editSeparator({ projectId: item.projectId, section: item.section })}
      activeOpacity={0.7}
      accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 4, marginTop: 8, marginBottom: 12, minHeight: 28 }}
    >
      <Text numberOfLines={1} style={[{ flexShrink: 1, color: theme.textMain, fontSize: 13, fontWeight: '800' }, rtlTextStyle(item.section.name)]}>{item.section.name}</Text>
      {item.count > 0 ? <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700' }}>{num(item.count)}</Text> : null}
      <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
      <TouchableOpacity onPress={() => actions.addTask(item.projectId, item.section.id)} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Add Task to {name}', { name: item.section.name })}>
        <Feather name="plus" size={16} color={theme.textSub} />
      </TouchableOpacity>
    </TouchableOpacity>
  );
  if (item.type === 'project_arc_btn') return (
    <TouchableOpacity onPress={() => actions.archiveProject(item.projectId)} style={{ backgroundColor: hexToRgba(theme.success, 0.15), borderWidth: 1, borderColor: theme.success, borderRadius: 12, padding: 12, alignItems: 'center', marginBottom: 12, flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
      <Feather name="archive" size={16} color={theme.success} /><Text style={{ color: theme.success, fontWeight: '900', fontSize: 13 }}>{tr('Archive Completed Project')}</Text>
    </TouchableOpacity>
  );
  if (item.type === 'project_empty') return <EmptyState compact scene="folder" title={tr('Project is empty.')} theme={theme} />;
  if (item.type === 'project_seed_ctas') return (
    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
      <TouchableOpacity onPress={() => actions.reclaimProject(item.project.id)} style={{ flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: '#10B981', alignItems: 'center' }}>
        <Text style={{ color: '#10B981', fontSize: 13, fontWeight: '900' }}>{tr('Take Action')}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => actions.deleteProject(item.project.id)} style={{ flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}>
        <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '700' }}>{tr('Dissolve')}</Text>
      </TouchableOpacity>
    </View>
  );
  if (item.type === 'project_comp_header') return <FolderDone count={item.count} isOpen={item.isOpen} onPress={() => actions.toggleDone(item.projectId)} theme={theme} />;
  if (item.type === 'project_header') return (
    <FolderHead
      key={item.id} project={item.project} done={item.done} total={item.total} isOpen={item.isExp} sprout={item.isSeed} theme={theme}
      onPress={() => actions.toggleProject(item.project.id)} onLongPress={() => actions.openProject(item.project.id)}
      note={item.isSeed ? (
        <Text style={[{ color: '#10B981', fontSize: 11, fontWeight: '700', marginTop: 2 }, rtlTextStyle(item.project.name)]}>
          {tr('Dormant {daysDormant}d · take action or dissolve', { daysDormant: item.daysDormant })}
        </Text>
      ) : undefined}
      buttons={item.isSeed ? null : <>
        {item.canOrder ? <ReorderButton theme={theme} onPress={() => actions.reorder({ projectId: item.project.id })} /> : null}
        <TouchableOpacity
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); actions.addTask(item.project.id); }}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={tr('Add Task to {name}', { name: item.project.name })}
          style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: folderChip(theme, item.project.color, true) }}
        >
          <Feather name="plus" size={18} color={theme.textMain} />
        </TouchableOpacity>
      </>}
    />
  );
  if (item.type === 'project_urgent_preview') {
    // Visually nested under its project header: negative marginTop pulls it
    // up into the header's 16px bottom margin, left indent + project-colored
    // left border signal "this belongs to the project above". Tap routes
    // straight to the urgent task: open the project AND expand the task.
    const urg = item.urgency as UrgencyLevel;
    const urgColor = urg === 'overdue' || urg === 'critical' || urg === 'high' ? theme.danger : theme.warning;
    const urgLabel = urg === 'overdue' ? item.late : urg === 'critical' ? tr('CRITICAL') : urg === 'high' ? tr('< 24H') : tr(urg).toUpperCase();
    return (
      <TouchableOpacity
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          actions.showInProject(item.projectId, item.task.id);
        }}
        activeOpacity={0.85}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: -8, marginBottom: 14, marginLeft: 16, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, backgroundColor: theme.bg, borderLeftWidth: 3, borderLeftColor: item.projectColor }}
      >
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: urgColor }} />
        <Text style={[{ flex: 1, color: theme.textMain, fontSize: 12, fontWeight: '700' }, rtlTextStyle(item.task.text)]} numberOfLines={1}>{item.task.text}</Text>
        <Text style={{ color: urgColor, fontSize: 9, fontWeight: '900', letterSpacing: 0.5 }}>{urgLabel}</Text>
      </TouchableOpacity>
    );
  }
  return null;
});
