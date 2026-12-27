/**
 * The launch screen on Android: Dawn's own drawing in place of the picture expo-splash-screen makes.
 *
 * That plugin writes the style; this one points it at the resources in modules/dawn-launch. A plugin
 * listed earlier has the last word, so in app.json this stands before "expo-splash-screen".
 */
const { withAndroidStyles } = require('@expo/config-plugins');

const OURS = {
  windowSplashScreenBackground: '@color/dawn_launch',
  windowSplashScreenAnimatedIcon: '@drawable/dawn_launch',
  windowSplashScreenAnimationDuration: '1000',
  'android:windowLightStatusBar': '@bool/dawn_launch_light',
};

module.exports = function withLaunchScreen(config) {
  return withAndroidStyles(config, (config) => {
    const style = config.modResults.resources.style?.find(({ $ }) => $.name === 'Theme.App.SplashScreen');
    if (!style) throw new Error('launch-plugin: no Theme.App.SplashScreen; it has to stand before "expo-splash-screen" in app.json');
    style.item = (style.item ?? []).filter(({ $ }) => !($.name in OURS));
    for (const [name, value] of Object.entries(OURS)) style.item.push({ $: { name }, _: value });
    return config;
  });
};
