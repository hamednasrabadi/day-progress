// The app's entry. Android can start this code without any screen, to report a tap or an
// alarm; expo-router only loads app/_layout.tsx once a screen is drawn, too late to listen.
import './lib/notificationBackground';
import 'expo-router/entry';
