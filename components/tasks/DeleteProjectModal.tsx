/** Deleting a project asks what happens to its tasks. Mount it only while it asks. */
import React, { useState } from 'react';
import { Modal, Switch, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { tr } from '../../lib/i18n';
import { removeProject } from '../../lib/taskActions';
import { Text } from '../../lib/typography';
import { useAppStore, type Project } from '../../store/useAppStore';
import { hexToRgba, rtlTextStyle, type Theme } from './shared';

export function DeleteProjectModal({ project, theme, onClose }: { project: Project; theme: Theme; onClose: () => void }) {
  // Off by default: the tasks go to the Inbox unless told otherwise.
  const [withTasks, setWithTasks] = useState(false);
  const taskCount = useAppStore(s => s.tasks.filter(t => t.projectId === project.id && t.status !== 'trash' && t.status !== 'archived').length);
  const confirm = () => {
    removeProject(project.id, withTasks);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onClose();
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <View style={{ backgroundColor: theme.surface, width: '100%', maxWidth: 360, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: hexToRgba(theme.danger, 0.15), justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}>
            <Feather name="alert-triangle" size={24} color={theme.danger} />
          </View>
          <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', marginBottom: 6 }}>
            {tr('Delete project?')}
          </Text>
          <Text style={[{ color: theme.textMain, fontSize: 15, fontWeight: '700', marginBottom: 12 }, rtlTextStyle(project.name)]} numberOfLines={2}>
            {project.name}
          </Text>
          <Text style={{ color: theme.textSub, fontSize: 13, lineHeight: 20, marginBottom: 18 }}>
            {withTasks
              ? (taskCount > 0
                  ? tr(taskCount === 1 ? '{taskCount} task inside will be moved to trash. Recoverable from the storage until you empty it.' : '{taskCount} tasks inside will be moved to trash. Recoverable from the storage until you empty it.', { taskCount })
                  : tr('No tasks inside — the project record alone will be removed.'))
              : (taskCount > 0
                  ? tr(taskCount === 1 ? "{taskCount} task inside will move to your Inbox so nothing's lost." : "{taskCount} tasks inside will move to your Inbox so nothing's lost.", { taskCount })
                  : tr('No tasks inside — only the project record will be removed.'))}
          </Text>
          {taskCount > 0 ? (
            <TouchableOpacity
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setWithTasks(v => !v); }}
              activeOpacity={0.85}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: theme.bg, borderRadius: 12, borderWidth: 1, borderColor: withTasks ? theme.danger : theme.border, marginBottom: 18 }}
            >
              <Feather name="trash-2" size={15} color={withTasks ? theme.danger : theme.textSub} />
              <Text style={{ flex: 1, color: withTasks ? theme.textMain : theme.textSub, fontSize: 13, fontWeight: '800' }}>
                {tr('Also delete the tasks inside')}
              </Text>
              <Switch
                value={withTasks}
                onValueChange={(v) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setWithTasks(v); }}
                trackColor={{ true: theme.danger }}
                thumbColor="#FFF"
              />
            </TouchableOpacity>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <TouchableOpacity onPress={() => onClose()} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}>
              <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14 }}>{tr('Cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={confirm} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.danger }}>
              <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>{tr('Delete')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
