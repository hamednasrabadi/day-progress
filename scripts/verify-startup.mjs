/**
 * Checks what keeps the start of the app short, and what that relies on: Dawn's own files run when they are
 * first used (metro.config.js), so the few that must run at once are imported without a name, and the first
 * screen does not reach the Supabase client.
 *
 * Run: node scripts/verify-startup.mjs
 * Exits 0 on PASS, 1 on FAIL.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => fs.readFileSync(root + file, 'utf8');
const failures = [];
const check = (label, ok) => { if (!ok) { failures.push(label); console.log(`  ✗ ${label}`); } };

const { transform } = await createRequire(import.meta.url)('../metro.config.js').transformer.getTransformOptions();
const isLazy = (path) => !(path in transform.inlineRequires.blockList);
check('own files wait until they are used', isLazy(`${root}lib/backup.ts`) && isLazy(`${root}app/(tabs)/notes.tsx`));
check('libraries set themselves up in their own order', !isLazy(`${root}node_modules/react-native-worklets/lib/module/index.js`));

const runsAtOnce = (file, name) => new RegExp(`^import '${name}';$`, 'm').test(read(file));
check('taps and alarms while no screen is open', runsAtOnce('index.js', './lib/notificationBackground'));
check('ticks on a widget while no screen is open', runsAtOnce('index.js', './lib/widgetBackground'));
check('changes the app makes by itself are marked from the start (lib/sync/byItself.ts)', runsAtOnce('app/_layout.tsx', '../lib/sync'));

// Whoever wants to know if there are accounts asks lib/cloud.ts.
const files = ['app', 'components', 'lib', 'store'].flatMap((dir) => fs.readdirSync(root + dir, { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${dir}/${f}`));
const importers = files.filter((f) => /from '[./]+(?:lib\/)?supabase'/.test(read(f))).sort();
check(`only these use the client: ${importers.join(', ')}`, importers.join() === 'components/Account.tsx,lib/circles/index.ts,lib/googleSignIn.ts,lib/sync/index.ts');
check('no one takes the client apart as the file loads', !/supabase!\s*[,;)]/.test(read('lib/sync/index.ts').replace(/\(\) => supabase!/g, '')) && !/supabase!\s*[,;)]/.test(read('lib/circles/index.ts').replace(/\(\) => supabase!/g, '')));
check('one icon set, not all of them', !files.some((f) => /from ['"]@expo\/vector-icons['"]/.test(read(f))));

console.log(failures.length ? `FAIL — startup (${failures.length})` : 'PASS — startup.');
process.exit(failures.length ? 1 : 0);
