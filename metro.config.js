const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Dawn's own files run the first time something in them is used, not when the app starts: most of the
// app is sheets, editors and tabs nobody has opened yet, and the libraries only they need wait with them.
// `import './file'` without a name still runs at once; index.js and app/_layout.tsx rely on that.
// Libraries keep Expo's default: react-native-worklets sets itself up in the order of its imports.
// Metro asks `path in blockList` for every file.
const libraries = new Proxy({}, { has: (_, path) => String(path).includes('/node_modules/') });
config.transformer.getTransformOptions = async () => ({
  transform: { experimentalImportSupport: true, inlineRequires: { blockList: libraries } },
});

module.exports = config;
