// Records the animated GIFs of the extension's README (images/*.gif) in a real VS Code.
//
//   npm run demo -w packages/vscode          (needs Docker for ffmpeg)
//
// VS Code is started with the extension and a remote debugging port. This script types into it
// over the Chrome DevTools Protocol like a user would, captures the window with a screencast and
// turns each scene into a GIF with ffmpeg (in Docker, so nothing needs to be installed).
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTests } from '@vscode/test-electron';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const out = join(root, 'images');
const PORT = 9339;
const WIDTH = 1000;
const HEIGHT = 560;
const FFMPEG = 'jrottenberg/ffmpeg:7.1-alpine';
/** Height of the window title bar in CSS pixels, cropped from the GIFs. */
const TITLE_BAR = 28;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Scenes: what is typed, and pauses for the viewer.

const SCENES = [
  {
    name: 'autocomplete',
    file: 'autocomplete.md',
    steps: [
      ['goto', '12:1'],
      ['pause', 800],
      ['type', 'D5 = '],
      ['type', 'S'],
      ['pause', 1600], // grey inline suggestion: SUM()
      ['type', 'U'],
      ['pause', 2200], // the list with descriptions
      ['key', 'Enter'], // SUM() with parameter hints
      ['pause', 1200],
      ['type', 'D:D'],
      ['pause', 900],
      ['key', 'Escape'],
      ['key', 's', 'Meta'], // save: the table is recalculated
      ['pause', 2600],
    ],
  },
  {
    name: 'browse-functions',
    file: 'browse.md',
    steps: [
      ['goto', '10:5'],
      ['pause', 800],
      ['command', 'Browse Functions'],
      ['pause', 1500], // all functions by category
      ['type', 'round'],
      ['pause', 2000],
      ['key', 'Enter'], // inserted with parameter hints
      ['pause', 1200],
      ['type', 'B * C, '],
      ['pause', 1300], // second parameter highlighted
      ['type', '2'],
      ['pause', 600],
      ['key', 'Escape'],
      ['key', 's', 'Meta'],
      ['pause', 2600],
    ],
  },
  {
    name: 'formula-grid',
    file: 'grid.md',
    steps: [
      ['goto', '6:33'],
      ['pause', 2200], // row numbers and column letters
      ['key', 'k', 'Meta'],
      ['key', 'i', 'Meta'], // hover: the formula of D3
      ['pause', 2800],
      ['key', 'Escape'],
      ['goto', '8:33'],
      ['key', 'k', 'Meta'],
      ['key', 'i', 'Meta'], // hover: the total of the summary row
      ['pause', 2600],
      ['key', 'Escape'],
      ['pause', 600],
      ['command', 'Toggle Formula Grid'], // off
      ['pause', 1400],
      ['command', 'Toggle Formula Grid'], // and on again
      ['pause', 1800],
    ],
  },
];

// ---------------------------------------------------------------------------
// Chrome DevTools Protocol

class Cdp {
  static async connect() {
    for (let i = 0; i < 150; i++) {
      try {
        const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
        const page = targets.find((t) => t.type === 'page' && /workbench/.test(t.url));
        if (page) {
          const cdp = new Cdp(page.webSocketDebuggerUrl);
          await cdp.open;
          return cdp;
        }
      } catch {}
      await sleep(200);
    }
    throw new Error('VS Code did not open a debuggable window');
  }

  constructor(url) {
    this.id = 0;
    this.pending = new Map();
    /** Handler of Page.screencastFrame, the only event this script needs. */
    this.onScreencastFrame = undefined;
    this.ws = new WebSocket(url);
    this.open = new Promise((r) => this.ws.addEventListener('open', r, { once: true }));
    this.ws.addEventListener('message', (e) => {
      const msg = JSON.parse(e.data);
      if (msg.id && this.pending.has(msg.id)) {
        this.pending.get(msg.id)(msg);
        this.pending.delete(msg.id);
      } else if (msg.method === 'Page.screencastFrame' && typeof this.onScreencastFrame === 'function') {
        this.onScreencastFrame(msg.params);
      }
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) =>
      this.pending.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result))),
    );
  }
}

const KEYS = {
  Enter: [13, 'Enter', '\r'],
  Escape: [27, 'Escape'],
  Tab: [9, 'Tab'],
  ArrowDown: [40, 'ArrowDown'],
};

async function key(cdp, name, mods = '') {
  const modifiers =
    (mods.includes('Alt') ? 1 : 0) |
    (mods.includes('Ctrl') ? 2 : 0) |
    (mods.includes('Meta') ? 4 : 0) |
    (mods.includes('Shift') ? 8 : 0);
  const [vk, code, text] = KEYS[name] ?? [
    name.toUpperCase().charCodeAt(0),
    `Key${name.toUpperCase()}`,
    modifiers ? undefined : name,
  ];
  const base = { key: name, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers };
  await cdp.send('Input.dispatchKeyEvent', {
    type: text ? 'keyDown' : 'rawKeyDown',
    ...base,
    ...(text ? { text } : {}),
  });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  await sleep(120);
}

/** Types like a person; `fast` for text the viewer need not read (command palette, line numbers). */
async function type(cdp, text, fast = false) {
  for (const ch of text) {
    await cdp.send('Input.insertText', { text: ch });
    await sleep(fast ? 25 : ch === ' ' ? 60 : 110);
  }
}

async function goto(cdp, where) {
  await key(cdp, 'g', 'Ctrl');
  await sleep(250);
  await type(cdp, where, true);
  await key(cdp, 'Enter');
  await sleep(200);
}

/** Runs a markdown-calc command from the command palette. */
async function command(cdp, title) {
  await key(cdp, 'p', 'Meta+Shift');
  await sleep(400);
  await type(cdp, `markdown-calc ${title}`, true);
  await sleep(600);
  await key(cdp, 'Enter');
}

async function openFile(cdp, name) {
  await key(cdp, 'p', 'Meta');
  await sleep(400);
  await type(cdp, name, true);
  await sleep(400);
  await key(cdp, 'Enter');
  await sleep(1200);
}

// ---------------------------------------------------------------------------

const workspace = mkdtempSync(join(tmpdir(), 'markdown-calc-demo-'));
const userData = mkdtempSync(join(tmpdir(), 'mdd-'));
const frames = mkdtempSync(join(tmpdir(), 'markdown-calc-frames-'));
// An empty extensions folder instead of --disable-extensions, which shows a notification.
const extensions = mkdtempSync(join(tmpdir(), 'mde-'));
const ready = join(workspace, '.ready');
const done = join(workspace, '.done');
cpSync(join(root, 'scripts/demo/fixtures'), workspace, { recursive: true });
mkdirSync(join(userData, 'User'), { recursive: true });
writeFileSync(
  join(userData, 'User/settings.json'),
  JSON.stringify(
    {
      'workbench.colorTheme': 'Default Dark Modern',
      'workbench.startupEditor': 'none',
      'workbench.tips.enabled': false,
      'workbench.activityBar.location': 'hidden',
      'workbench.layoutControl.enabled': false,
      'workbench.secondarySideBar.defaultVisibility': 'hidden',
      'window.commandCenter': false,
      'chat.commandCenter.enabled': false,
      'chat.disableAIFeatures': true,
      'editor.minimap.enabled': false,
      'editor.stickyScroll.enabled': false,
      'editor.fontSize': 15,
      'editor.lineHeight': 23,
      'editor.cursorBlinking': 'solid',
      'editor.guides.indentation': false,
      'breadcrumbs.enabled': false,
      'files.autoSave': 'off',
      'update.mode': 'none',
      'telemetry.telemetryLevel': 'off',
      'extensions.ignoreRecommendations': true,
      'security.workspace.trust.enabled': false,
    },
    null,
    2,
  ),
);

execFileSync(process.execPath, [join(root, 'build.mjs'), '--demo'], { cwd: root, stdio: 'inherit' });

const vscode = runTests({
  version: process.env.VSCODE_VERSION || 'stable',
  extensionDevelopmentPath: root,
  extensionTestsPath: join(root, 'dist-test/demo.cjs'),
  extensionTestsEnv: { DEMO_READY: ready, DEMO_DONE: done },
  launchArgs: [
    workspace,
    `--user-data-dir=${userData}`,
    `--extensions-dir=${extensions}`,
    '--skip-welcome',
    `--remote-debugging-port=${PORT}`,
  ],
});

try {
  while (!existsSync(ready)) await sleep(200);
  const cdp = await Cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(1500);

  mkdirSync(out, { recursive: true });
  for (const scene of SCENES) {
    console.log(`scene ${scene.name}`);
    await openFile(cdp, scene.file);
    const dir = join(frames, scene.name);
    mkdirSync(dir);
    const shots = [];
    cdp.onScreencastFrame = ({ data, metadata, sessionId }) => {
      const file = join(dir, `f${String(shots.length).padStart(5, '0')}.png`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      shots.push({ file, t: metadata.timestamp });
      void cdp.send('Page.screencastFrameAck', { sessionId });
    };
    await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
    await sleep(300);
    for (const [action, arg, mods] of scene.steps) {
      if (action === 'pause') await sleep(arg);
      else if (action === 'type') await type(cdp, arg);
      else if (action === 'key') await key(cdp, arg, mods);
      else if (action === 'goto') await goto(cdp, arg);
      else if (action === 'command') await command(cdp, arg);
    }
    const end = Date.now() / 1000;
    await cdp.send('Page.stopScreencast');
    await sleep(300);
    // Revert the file so that the next run starts from the fixture again.
    await key(cdp, 'w', 'Meta');
    await sleep(500);
    gif(scene.name, dir, shots, end);
  }
} finally {
  writeFileSync(done, 'done');
  await vscode.catch(() => undefined);
  rmSync(workspace, { recursive: true, force: true });
  rmSync(userData, { recursive: true, force: true });
  rmSync(frames, { recursive: true, force: true });
  rmSync(extensions, { recursive: true, force: true });
}

/** Builds images/<name>.gif from timestamped frames (ffmpeg concat with a generated palette). */
function gif(name, dir, shots, end) {
  if (!shots.length) throw new Error(`no frames for ${name}`);
  const lines = [];
  shots.forEach((s, i) => {
    const next = i + 1 < shots.length ? shots[i + 1].t : end;
    lines.push(`file '${s.file.slice(dir.length + 1)}'`, `duration ${Math.max(0.04, next - s.t).toFixed(3)}`);
  });
  lines.push(`file '${shots.at(-1).file.slice(dir.length + 1)}'`); // the last duration needs a trailing entry
  writeFileSync(join(dir, 'list.txt'), `${lines.join('\n')}\n`);
  // Crop the title bar (it names the test host) and scale to the README width.
  const filter = `crop=iw:ih-${TITLE_BAR}*iw/${WIDTH}:0:${TITLE_BAR}*iw/${WIDTH},scale=${WIDTH}:-1:flags=lanczos,fps=12,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`;
  execFileSync(
    'docker',
    [
      'run',
      '--rm',
      '--platform',
      'linux/amd64',
      '-v',
      `${dir}:/frames`,
      '-w',
      '/frames',
      FFMPEG,
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      'list.txt',
      '-filter_complex',
      filter,
      '-loop',
      '0',
      '-y',
      'out.gif',
    ],
    { stdio: 'inherit' },
  );
  cpSync(join(dir, 'out.gif'), join(out, `${name}.gif`));
  console.log(`  images/${name}.gif`);
}
