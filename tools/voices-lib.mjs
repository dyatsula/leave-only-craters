// Shared by the voice renderer and the studio: where Kokoro lives, and a render cache
// keyed by voice, speed and text, so an unchanged line is never rendered twice.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(here, '..');
export const SCRIPT_PATH = join(ROOT, 'src/game/script.json');
export const CACHE = join(here, 'voice-cache');

// Kokoro's Python and model files. Defaults to the permanent install in AppData\Local\kokoro-tts.
const KOKORO_HOME = process.env.KOKORO_HOME || join(process.env.LOCALAPPDATA || join(homedir(), '.local'), 'kokoro-tts');
export const KOKORO_PY = process.env.KOKORO_PY || join(KOKORO_HOME, 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
export const KOKORO_DIR = process.env.KOKORO_DIR || join(KOKORO_HOME, 'models');

export const readScript = () => JSON.parse(readFileSync(SCRIPT_PATH, 'utf8'));
export const writeScript = (s) => writeFileSync(SCRIPT_PATH, JSON.stringify(s, null, 2) + '\n');

export const clipHash = (voice, speed, text) => createHash('sha1').update(`${voice}|${speed}|${text}`).digest('hex').slice(0, 16);
const indexPath = join(CACHE, 'index.json');
export function readIndex() {
  mkdirSync(CACHE, { recursive: true });
  return existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : {};
}
export const writeIndex = (idx) => writeFileSync(indexPath, JSON.stringify(idx));

// One long-lived Python process with the model loaded once. Requests are answered in order.
export function startWorker() {
  const proc = spawn(KOKORO_PY, [join(here, 'kokoro_worker.py'), KOKORO_DIR], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  const waiting = [];
  let buf = '', ready;
  const readyP = new Promise((r) => { ready = r; });
  proc.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const lineText = buf.slice(0, i); buf = buf.slice(i + 1);
      const msg = JSON.parse(lineText);
      if (msg.ready) { ready(msg); continue; }
      waiting.shift()?.(msg);
    }
  });
  const index = readIndex();
  return {
    ready: readyP,
    proc,
    // Renders (or reuses) one clip. Resolves to { hash, file, d }.
    async render(voice, speed, text) {
      const hash = clipHash(voice, speed, text);
      const file = join(CACHE, `${hash}.ogg`);
      if (index[hash] && existsSync(file)) return { hash, file, d: index[hash] };
      await readyP;
      const msg = await new Promise((resolve) => {
        waiting.push(resolve);
        proc.stdin.write(JSON.stringify({ voice, speed, text, out: file }) + '\n');
      });
      if (msg.error) throw new Error(msg.error);
      index[hash] = msg.d; writeIndex(index);
      return { hash, file, d: msg.d };
    },
    stop() { proc.stdin.end(); },
  };
}

// Writes src/game/voicedata.js from the script, rendering whatever isn't cached yet.
export async function buildVoiceData(worker, log = console.log) {
  const script = readScript(), out = {};
  let rendered = 0, total = 0;
  for (const scene of script.scenes) for (const l of scene.lines) {
    const cast = script.cast[l.who];
    const before = readIndex()[clipHash(cast.voice, cast.speed, l.text)];
    const clip = await worker.render(cast.voice, cast.speed, l.text);
    if (!before) rendered++;
    total++;
    out[l.id] = { d: clip.d, text: l.text, b: readFileSync(clip.file).toString('base64') };
  }
  writeFileSync(join(ROOT, 'src/game/voicedata.js'), `// Generated from script.json by tools/gen-voices.mjs. Do not edit.\nexport default ${JSON.stringify(out)};\n`);
  log(`${total} lines, ${rendered} newly rendered`);
}
