/**
 * Android 15 and up: labels lost their last word («یادم بنداز» showed as «یادم»).
 *
 * There a TextView breaks its lines by how wide the letters are DRAWN, while React Native
 * 0.81 measures by how far they ADVANCE. In heavy and Persian type the ink reaches a hair
 * past the advance, so a label measured to fit exactly wraps when drawn, and its last word
 * lands on a second line outside the view. This sets the drawing back to advances, as it
 * was before Android 15 and as React Native itself does since PR #58280. Remove it once
 * the app is on a version that has that change.
 */
const { AndroidConfig, withAndroidStyles } = require('@expo/config-plugins');

module.exports = function withTextWidth(config) {
  return withAndroidStyles(config, (config) => {
    config.modResults = AndroidConfig.Styles.assignStylesValue(config.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'android:useBoundsForWidth',
      value: 'false',
      targetApi: '35',
    });
    return config;
  });
};
