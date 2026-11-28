// Voice studio: edit the script, recast the ghosts, hear any line, rebuild the game. Run: npm run studio
// Then open http://localhost:8790
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startWorker, buildVoiceData, readScript, writeScript, ROOT } from './voices-lib.mjs';

const PORT = Number(process.env.STUDIO_PORT || 8790);
const page = join(dirname(fileURLToPath(import.meta.url)), 'studio', 'index.html');
const worker = startWorker();
let building = false;

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const readBody = (req) => new Promise((resolve, reject) => {
  let b = '';
  req.on('data', (d) => { b += d; if (b.length > 2e6) reject(new Error('too large')); });
  req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch (e) { reject(e); } });
});

// The script is only accepted if every line still has an id, a known speaker and some text.
function validScript(s) {
  if (!s || typeof s.cast !== 'object' || !Array.isArray(s.scenes)) return 'missing cast or scenes';
  const ids = new Set();
  for (const sc of s.scenes) for (const l of sc.lines || []) {
    if (!l.id || ids.has(l.id)) return `bad or duplicate id ${l.id}`;
    ids.add(l.id);
    if (!s.cast[l.who]) return `unknown speaker ${l.who} on ${l.id}`;
    if (!String(l.text || '').trim()) return `empty line ${l.id}`;
  }
  for (const [who, c] of Object.entries(s.cast)) if (!c.voice || !(c.speed > 0.3 && c.speed < 2)) return `bad cast entry ${who}`;
  return null;
}

const run = (cmd, args) => new Promise((resolve) => {
  const p = spawn(cmd, args, { cwd: ROOT });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  p.on('close', (code) => resolve({ code, out }));
});

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/') return send(res, 200, readFileSync(page), 'text/html; charset=utf-8');
    if (req.method === 'GET' && url.pathname === '/api/script') {
      const { voices } = await worker.ready;
      return send(res, 200, { script: readScript(), voices });
    }
    if (req.method === 'POST' && url.pathname === '/api/say') {
      const { voice, speed, text } = await readBody(req);
      if (!voice || !String(text || '').trim()) return send(res, 400, { error: 'voice and text are required' });
      const clip = await worker.render(voice, Number(speed) || 1, String(text));
      res.writeHead(200, { 'Content-Type': 'audio/ogg', 'X-Duration': String(clip.d), 'Cache-Control': 'no-store' });
      return res.end(readFileSync(clip.file));
    }
    if (req.method === 'POST' && url.pathname === '/api/save') {
      const { script } = await readBody(req);
      const problem = validScript(script);
      if (problem) return send(res, 400, { error: problem });
      writeScript(script);
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && url.pathname === '/api/build') {
      if (building) return send(res, 409, { error: 'A build is already running.' });
      building = true;
      try {
        const log = [];
        await buildVoiceData(worker, (m) => log.push(m));
        const b = await run(process.execPath, ['build.mjs']);
        log.push(b.out.trim());
        return send(res, b.code === 0 ? 200 : 500, { ok: b.code === 0, log: log.join('\n') });
      } finally { building = false; }
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
  }
}).listen(PORT, () => console.log(`Voice studio: http://localhost:${PORT}`));

process.on('SIGINT', () => { worker.stop(); process.exit(0); });
