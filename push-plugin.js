/**
 * Push on Android needs the Firebase file (google-services.json) in the build. It is not kept in the repo:
 * EAS gives it as the file variable GOOGLE_SERVICES_JSON, or it sits here as ./google-services.json.
 * Without either the build is as before, and the app shows notifications itself (lib/circles/push.ts).
 */
const fs = require('fs');

module.exports = function withPush(config) {
  const file = process.env.GOOGLE_SERVICES_JSON || (fs.existsSync('./google-services.json') ? './google-services.json' : null);
  if (file) config.android = { ...config.android, googleServicesFile: file };
  return config;
};
