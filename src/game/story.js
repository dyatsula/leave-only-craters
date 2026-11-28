// The ghosts' voices: one line at a time, each played once with subtitles.
// The script itself lives with each level (see level1.js).
//
// Beats wait their turn: a beat only starts once the previous conversation has finished, so
// lines never pile up behind each other and arrive late. Each beat can say when its lines stop
// making sense (valid); anything stale is dropped unheard. Urgent beats (a mine in the road)
// cut in, and idle chatter gives way to anything that matters.
import { G } from '../core/state.js';
import { Sfx } from '../core/audio.js';
import { HUD } from './hud.js';
import VOICES from './voicedata.js';
import { line } from './script.js';

const PITCH = { HALE: 100, FINCH: 140, PIKE: 160 };
const GAP = 1.1; // a breath between lines
const queue = [];
let current = null, currentT = 0, beats = [];

// id: a line in script.json. valid: dropped unheard if it no longer applies by its turn.
// chatter: banter that any other line may replace.
export function say(id, { front = false, valid = null, chatter = false } = {}) {
  const l = line(id);
  if (!l) { console.warn(`No script line ${id}`); return; }
  const item = { id, who: l.who, text: l.text, valid, chatter };
  if (!chatter) dropChatter();
  if (front) queue.unshift(item); else queue.push(item);
}

// Banter steps aside for anything that matters: queued banter goes, and a banter line that's
// already playing is cut short.
function dropChatter() {
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].chatter) queue.splice(i, 1);
  if (current?.chatter) stop();
}

function stop() { current = null; currentT = 0; HUD.subtitle(''); Sfx.stopVoice(); }

export const Story = {
  queue,
  say,
  setBeats(list) { beats = list; },
  reset() { queue.length = 0; stop(); },
  busy() { return !!current || queue.length > 0; },

  update(dt) {
    for (const b of beats) {
      if (G.storyDone[b.id] || !b.when()) continue;
      if (b.urgent) {
        // Stop whatever's being said and say this now.
        queue.length = 0; if (current) stop();
      } else if (this.busy()) continue; // wait for the current conversation to finish
      G.storyDone[b.id] = true;
      b.once?.();
      for (const id of b.lines) say(id, { valid: b.valid, chatter: !!b.chatter });
    }
    if (current) {
      currentT -= dt;
      if (current.valid && !current.valid()) stop();
      else if (currentT <= 0) { current = null; HUD.subtitle(''); }
      return;
    }
    while (queue.length) {
      const it = queue.shift();
      if (it.valid && !it.valid()) continue;
      current = it;
      // A recording only counts if it was rendered from the line as it reads now.
      const rec = VOICES[it.id], voice = rec && rec.text === it.text ? rec : null, key = it.id;
      const dur = voice ? voice.d : Math.max(2.6, it.text.length * 0.058);
      currentT = dur + GAP;
      if (voice) Sfx.voice(key, voice.b, dur, PITCH[it.who]);
      else Sfx.babble(Math.min(dur, 6), PITCH[it.who] || 120);
      HUD.subtitle(`${it.who}: ${it.text}`);
      break;
    }
  },
};
