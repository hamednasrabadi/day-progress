/**
 * Checks for the Overlock vault (lib/vaultGate.ts): the clicks come closer together, every
 * frame of a full hold, a release and the opening is finite and well formed, the plates
 * start closed and leave, the eye lights as the hold goes on, and the wave leaves the screen.
 *
 * Run: node scripts/verify-vault.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { CLICKS, DONE, HOLD, OPEN, TK, gear, vaultFrame } from '../lib/vaultGate.ts';

let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log('  ✗ ' + what); } };
const W = 412, H = 892;

// 1. twelve clicks, each closer than the last, the first at 388 ms and the last gap about 158 ms
check(TK.length === CLICKS && Math.abs(TK[0] - 388) < 3 && Math.abs(TK[CLICKS - 1] - HOLD) < 1e-6, 'the clicks run from about 388 ms to the full hold');
const gaps = TK.map((t, i) => t - (i ? TK[i - 1] : 0));
check(gaps.every((g, i) => i === 0 || g < gaps[i - 1]), 'every gap between clicks is shorter than the one before');
check(Math.abs(gaps[CLICKS - 1] - 158) < 4, 'the last gap is about 158 ms');
check(gear(0).k === 0 && gear(HOLD).k === CLICKS, 'the ring is on tooth 0 at rest and tooth 12 at the end');

// 2. every frame of a whole hold, a release at 60% and the opening is finite
const finite = (f) => {
  const s = JSON.stringify(f);
  return !/NaN|Infinity|undefined|null/.test(s);
};
let frames = 0;
for (let tau = 0; tau <= HOLD; tau += 16) { frames++; check(finite(vaultFrame(tau, -1, W, H, false)), 'hold frame at ' + tau + ' ms is finite'); }
for (let tau = HOLD * 0.6; tau >= 0; tau -= 16) { frames++; check(finite(vaultFrame(tau, -1, W, H, true)), 'release frame at ' + Math.round(tau) + ' ms is finite'); }
for (let u = 0; u <= DONE; u += 16) { frames++; check(finite(vaultFrame(HOLD, u, W, H, u % 32 === 0)), 'opening frame at ' + u + ' ms is finite'); }

// 3. closed it covers the page; it opens; it is gone at the end
const rest = vaultFrame(0, -1, W, H, false);
check(rest.platesOp === 1 && rest.quads.length === 6 && rest.pieces.length > 100, 'at rest six plates and the disc are drawn');
check(rest.seamVOp.every((x) => x === 0) && rest.seamRestOp > 0, 'at rest the seams are faint, not violet');
check(rest.hintOp === 1, 'the word shows at rest');
const mid = vaultFrame(HOLD * 0.8, -1, W, H, false);
check(mid.seamVOp.some((x) => x > 0.3) && mid.hintOp === 0, 'under load the seams turn violet and the word is gone');
const snap = vaultFrame(HOLD, 0, W, H, false);
check(snap.eyeFill === 'rgb(233,213,255)' && snap.eyeOp === 1, 'at the snap the eye is lit');
const end = vaultFrame(HOLD, OPEN + 300, W, H, false);
check(end.platesOp === 0 && end.ringOp === 0 && end.boltOp === 0 && end.eyeOp === 0, 'after the opening nothing is left on screen');
const wave = vaultFrame(HOLD, 300, W, H, false);
check(wave.waveOn === 1 && wave.waveR > 70 && wave.waveR < 900, 'the wave runs out across the screen');

console.log(bad ? `FAIL — vault: ${bad} problem(s)` : `PASS — vault: clicks, ${frames} frames, closed, open and gone.`);
process.exit(bad ? 1 : 0);
