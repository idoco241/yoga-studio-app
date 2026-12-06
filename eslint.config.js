// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'supabase/functions/*'],
  },
  {
    // New in the SDK 58 lint preset. The data hooks reset their loading flag at the
    // start of a fetch effect; keep that visible as a warning until they are reworked.
    rules: { 'react-hooks/set-state-in-effect': 'warn' },
  },
]);
