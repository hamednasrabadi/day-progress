// The app's entry. Android can start this code without any screen, to report a tap, an alarm
// or a tick on a widget; expo-router only loads app/_layout.tsx once a screen is drawn, too late to listen.
import './lib/notificationBackground';
import './lib/widgetBackground';
import 'expo-router/entry';
