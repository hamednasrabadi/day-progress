// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// The package's front door brings every other icon set into the app: 440 kB of code and 4 MB of fonts.
const ONLY_FEATHER = { name: '@expo/vector-icons', message: "Import Feather from '@expo/vector-icons/Feather'." };

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: { 'no-restricted-imports': ['error', { paths: [ONLY_FEATHER] }] },
  },
  {
    // The Persian UI font is applied by these two wrappers.
    files: ['app/**/*.tsx', 'components/**/*.tsx'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [ONLY_FEATHER, { name: 'react-native', importNames: ['Text', 'TextInput'], message: "Import it from lib/typography, which sets the Persian font." }],
      }],
    },
  },
]);
