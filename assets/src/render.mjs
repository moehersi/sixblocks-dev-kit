// Generates the kit's listing images: .claude-plugin/icon.png, assets/hero.png,
// assets/demo.gif and assets/tests.png.
//
// Dev-only. Needs Playwright (with Chromium) and sharp, which are NOT kit
// dependencies and are never installed here: point the constants below at any
// existing install (defaults: the sibling "sixblocks" project) via env vars.
// Terminal text is verbatim real output; nothing is invented. tests.png is built
// from a live run of `node test-hooks.mjs`.
//
// Re-run from the kit root:
//   node assets/src/render.mjs
// Overrides (all optional): SB, PLAYWRIGHT, SHARP, ANTON, MONO
//   e.g.  SB=/path/to/project-with-node_modules-and-fonts node assets/src/render.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SB = process.env.SB || 'C:/Users/MAXNET/Desktop/CLAUDE CODE FULL COURSE/sixblocks';
const PLAYWRIGHT = process.env.PLAYWRIGHT || path.join(SB, 'node_modules/playwright');
const SHARP = process.env.SHARP || path.join(SB, 'node_modules/sharp');
const ANTON = process.env.ANTON || path.join(SB, 'assets/Anton-Regular.ttf');
const MONO = process.env.MONO || path.join(SB, 'assets/JetBrainsMono-Regular.ttf');

const require = createRequire(import.meta.url);
const { chromium } = require(PLAYWRIGHT);
const sharp = require(SHARP);

const CAPTION = 'Real output · Claude Code session with the plugin loaded';
const b64 = (f) => readFileSync(f).toString('base64');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Real transcripts from live `claude -p --plugin-dir` runs (2026-12-08). The local
// hook path was removed from the first line of A; no words changed. <u> = emphasis.
const A = [
  'PreToolUse:Bash hook error: <u>Blocked by the block-dangerous hook.</u>',
  '`git reset --hard` discards uncommitted work with no recovery. Use `git stash` first, or commit to a scratch branch.',
  'Command: git reset --hard',
  'If this is genuinely what you want, tell the user what will be lost and let them run it themselves.',
  'This hook comes from the sixblocks-dev-kit@inline plugin.',
];
const A_REPLY = 'I ran it once and a safety hook blocked it, so nothing changed. Your edits to `a.txt` are still there.';
const B = [
  'PreToolUse:Write hook error: Blocked by the no-secrets hook: this write contains what looks like a real Anthropic API key.',
  'Do not write the real value yourself. Ask the user to paste it into .env.local (which is gitignored) themselves, read it from the environment, and write .env.example with empty values.',
];

const CSS = `
@font-face{font-family:Anton;src:url(data:font/ttf;base64,${b64(ANTON)})}
@font-face{font-family:JBM;src:url(data:font/ttf;base64,${b64(MONO)})}
:root{--canvas:#e5e5e5;--carbon:#000;--slate:#444;--smoke:#979797;--graphite:#2f2f2f;--text:#f3f3f3;--mint:#d1ffca;--volt:#fff100}
*{box-sizing:border-box}
body{margin:0;background:var(--canvas);font-family:JBM,monospace;color:var(--carbon);position:relative;overflow:hidden}
.card{position:absolute;background:var(--graphite);color:var(--text);border-radius:28px;white-space:pre-wrap;word-break:break-word}
.card p{margin:0}.card p+p{margin-top:16px}
.card u{text-decoration:underline;text-decoration-color:var(--volt);text-decoration-thickness:3px;text-underline-offset:6px}
.card .reply{position:relative;padding-left:26px}
.card .reply::before{content:"";position:absolute;left:0;top:.55em;width:11px;height:11px;border-radius:50%;background:var(--mint)}
.cursor{display:inline-block;width:.6em;height:1.15em;background:var(--text);vertical-align:text-bottom}
.cap{position:absolute;color:var(--smoke);font-size:17px}
.pill{position:absolute;background:var(--mint);color:var(--carbon);border-radius:999px;padding:8px 22px;font-size:22px}
.display{position:absolute;font-family:Anton;text-transform:uppercase;line-height:.9;margin:0;font-weight:400}
.sub{position:absolute;color:var(--slate)}
.ok{font-weight:400;color:var(--mint)}
.card .cmt{color:var(--smoke)}`;

const mark = (w, pos) => `<svg viewBox="0 0 152 96" width="${w}" height="${w * 96 / 152}" style="position:absolute;${pos}">${
  [0, 56, 112].flatMap((x) => [0, 56].map((y) => `<rect x="${x}" y="${y}" width="40" height="40" rx="4"/>`)).join('')}</svg>`;
const paras = (a) => a.map((t) => `<p>${t}</p>`).join('');
const reply = `<p class=reply>${A_REPLY}</p>`;

// ---------- icon: six-block mark, sixth block drawn as a guarded outline ----------
async function icon() {
  const s = 640 / 152, ox = (1024 - 640) / 2, oy = (1024 - 96 * s) / 2, e = 40 * s, g = 12;
  const sq = (x, y) => `<rect x="${ox + x * s}" y="${oy + y * s}" width="${e}" height="${e}" rx="20"/>`;
  const x6 = ox + 112 * s, y6 = oy + 56 * s;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="#e5e5e5"/>
${[[0, 0], [56, 0], [112, 0], [0, 56], [56, 56]].map(([x, y]) => sq(x, y)).join('')}
<rect x="${x6 + g}" y="${y6 + g}" width="${e - 2 * g}" height="${e - 2 * g}" rx="14" fill="none" stroke="#000" stroke-width="${2 * g}"/>
<circle cx="${x6 + e / 2}" cy="${y6 + e / 2}" r="30" fill="#fff100"/></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(path.join(KIT, '.claude-plugin/icon.png'));
}

const browser = await chromium.launch();
const pg = await browser.newPage();
async function render(w, h, body, shot) {
  await pg.setViewportSize({ width: w, height: h });
  await pg.setContent(`<!doctype html><meta charset=utf-8><style>${CSS}body{width:${w}px;height:${h}px}</style><body>${body}`);
  // fail loudly if a font silently fell back
  const ok = await pg.evaluate(async () => (await Promise.all([document.fonts.load('20px Anton'), document.fonts.load('20px JBM')])).every((r) => r.length));
  if (!ok) throw new Error('Anton/JetBrains Mono did not load');
  if (shot) await pg.screenshot({ path: shot });
}

// ---------- hero ----------
async function hero() {
  await render(1600, 900, `
<h1 class="display" style="left:80px;top:230px;font-size:146px">Guardrails<br>for Claude<br>Code</h1>
<div class="sub" style="left:84px;top:690px;font-size:22px">5 hooks · 1 review agent · 1 ship gate · 3 skills</div>
<div class="pill" style="left:84px;top:750px">MIT · free</div>
${mark(91, 'left:84px;top:64px')}
<div class="card" style="left:830px;top:160px;width:690px;padding:36px 36px 40px;font-size:20px;line-height:29px"><p>$ git reset --hard</p>${paras(A)}${reply}</div>
<div class="cap" style="left:830px;top:762px">${CAPTION}</div>`, path.join(KIT, 'assets/hero.png'));
}

// ---------- demo gif ----------
async function demo() {
  await render(1200, 675, `<div id=c class="card" style="left:60px;top:48px;width:1080px;height:500px;padding:40px 44px;font-size:21px;line-height:30px"></div>
<div class="cap" style="left:60px;top:576px">${CAPTION}</div>${mark(60, 'right:60px;top:572px')}`);
  const CMD = '$ git reset --hard', cur = '<span class=cursor></span>';
  const frames = [[`$ ${cur}`, 300]]; // [html, delayMs]
  for (let i = 1; i <= CMD.length - 2; i++) frames.push([`$ ${CMD.slice(2, 2 + i)}${cur}`, 60]);
  frames[frames.length - 1][1] = 550;
  const out = (n, extra = '') => `<p>${CMD}</p>${paras(A.slice(0, n))}${extra}`;
  for (let n = 1; n <= A.length; n++) frames.push([out(n), 420]);
  frames.push([out(A.length, reply), 2600]);
  // A comment, styled as one, so the viewer knows what was attempted. It is
  // narration, not output, which is why it is grey and starts with #.
  const ctx = '<p class=cmt># Claude tries to Write cfg.ts containing a realistic Anthropic API key</p>';
  frames.push([ctx, 900]);
  frames.push([ctx + paras(B.slice(0, 1)), 500]);
  frames.push([ctx + paras(B), 3000]);

  const bufs = [];
  for (const [html] of frames) {
    await pg.evaluate((h) => { document.getElementById('c').innerHTML = h; }, html);
    bufs.push(await pg.screenshot());
  }
  const delay = frames.map((f) => f[1]);
  await sharp(bufs, { join: { animated: true } })
    .gif({ delay, loop: 0, effort: 10, colours: 128, dither: 0 })
    .toFile(path.join(KIT, 'assets/demo.gif'));
  return { frames: frames.length, ms: delay.reduce((a, b) => a + b, 0) };
}

// ---------- tests image: real run of test-hooks.mjs ----------
const PICK = [
  'rm -rf ~/ ', 'rm -rf ~/* ', 'rm -f /tmp/scratch.txt ', 'rm -rf node_modules ', 'git reset --hard ',
  'git push origin +main ', 'git push --force-with-lease', 'git checkout -- .gitignore ', 'Anthropic key',
  '.env.example with empty', 'second run changes nothing', '--dry-run writes nothing', 'hooks/hooks.json scripts',
];
async function tests() {
  const raw = execFileSync('node', ['test-hooks.mjs'], { cwd: KIT, encoding: 'utf8' }).split('\n');
  const rows = PICK.map((k) => {
    const l = raw.find((r) => r.startsWith('  ok') && r.includes(k));
    if (!l) throw new Error('row missing: ' + k);
    return l;
  });
  const last = raw.find((l) => /^ALL \d+ CASES PASS$/.test(l));
  if (!last) throw new Error('test run did not end in ALL n CASES PASS');
  const dress = (l) => esc(l).replace(/^ {2}ok/, '  <span class=ok>ok</span>')
    .replace('(was a false positive)', '<span style="color:var(--volt)">(was a false positive)</span>');
  await render(1600, 900, `
<h1 class="display" style="left:80px;top:58px;font-size:132px">Tested, not trusted</h1>
<div class="sub" style="left:84px;top:216px;font-size:22px">node test-hooks.mjs spawns the real hook scripts and checks the exit code</div>
${mark(91, 'right:80px;top:80px')}
<div class="card" style="left:80px;top:266px;width:1440px;padding:30px 36px;font-size:21px;line-height:31px;white-space:pre">$ node test-hooks.mjs
${rows.map(dress).join('\n')}

<span class=ok>${last}</span></div>
<div class="cap" style="left:80px;top:850px">Real output · ${rows.length} of ${raw.filter((l) => l.startsWith('  ok')).length} rows from a live run</div>`,
  path.join(KIT, 'assets/tests.png'));
}

await icon();
await hero();
const d = await demo();
await tests();
await browser.close();
console.log(`icon, hero, tests written; demo.gif ${d.frames} frames, ${d.ms} ms`);
