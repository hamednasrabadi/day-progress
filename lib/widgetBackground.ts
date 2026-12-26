/**
 * A tick on a widget while no screen is open. Android starts this code for it (TickJob.kt), so
 * the tick is saved and a reminder it answers stays quiet. Imported by index.js: the task must
 * be known before anything is drawn.
 */
import { AppRegistry } from 'react-native';
import { WIDGETS, updateWidgets } from './dayWidget';
import { syncReminders } from './reminders';

if (WIDGETS) {
  AppRegistry.registerHeadlessTask('DawnWidget', () => async () => {
    await updateWidgets();
    await syncReminders();
  });
}
