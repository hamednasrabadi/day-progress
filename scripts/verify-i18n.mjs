/**
 * i18n check (npm run verify): every tr('…') in the code has a Persian entry,
 * placeholders match, no screen label skips tr(), and lib/i18n/fa.ts carries
 * nothing the code no longer uses.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { fa } from '../lib/i18n/fa.ts';

const root = new URL('..', import.meta.url).pathname;
const files = ['app', 'components', 'lib', 'store'].flatMap((dir) =>
  readdirSync(join(root, dir), { recursive: true })
    .map(String)
    .filter((f) => /\.tsx?$/.test(f) && !f.includes('i18n'))
    .map((f) => join(dir, f)));

// Stored English keys that screens translate with tr(variable).
const DYNAMIC = [
  'Low', 'Medium', 'High', 'low', 'medium',
  'none', 'daily', 'weekly', 'monthly', 'custom',
  'morning', 'afternoon', 'evening', 'anytime',
  'friday', 'sunday', 'completed', 'failed',
  'trash', 'archived', 'projects', 'capsules', 'weekly review',
];

// Proper names that stay as they are in Persian.
const NAMES = ['English', 'فارسی', 'Samaritans', 'Befrienders Worldwide', 'AASRA'];
const raw = [];

const used = new Map(DYNAMIC.map((k) => [k, 'stored key']));
for (const file of files) {
  const sf = ts.createSourceFile(file, readFileSync(join(root, file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const keys = (node) => {
    if (ts.isStringLiteralLike(node)) used.set(node.text, `${file}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
    else if (ts.isConditionalExpression(node)) { keys(node.whenTrue); keys(node.whenFalse); }
    else if (ts.isParenthesizedExpression(node)) keys(node.expression);
  };
  const visit = (node) => {
    if (ts.isCallExpression(node) && node.expression.getText(sf) === 'tr') keys(node.arguments[0]);
    // Screens only: a label or a line of JSX text written without tr().
    const text = ts.isJsxText(node) ? node.text.trim().replace(/&\w+;/g, '')
      : ts.isPropertyAssignment(node) && node.name.getText(sf) === 'label' && ts.isStringLiteralLike(node.initializer) ? node.initializer.text : '';
    if (/^(app|components)/.test(file) && /[A-Za-z]{2}/.test(text) && !NAMES.includes(text)) {
      raw.push(`not in tr()  ${JSON.stringify(text)}  (${file}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1})`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

const names = (s) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join(' ');
const problems = [...raw];
for (const [key, where] of used) {
  if (!(key in fa)) problems.push(`missing   ${JSON.stringify(key)}  (${where})`);
  else if (names(key) !== names(fa[key])) problems.push(`placeholders differ  ${JSON.stringify(key)}  (${where})`);
}
for (const key of Object.keys(fa)) if (!used.has(key)) problems.push(`unused    ${JSON.stringify(key)}`);

if (problems.length) {
  console.error(`i18n: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`PASS — i18n: ${used.size} strings, all with Persian text.`);
