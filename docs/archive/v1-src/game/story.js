// Radio script, objectives, letters, last words and endings.
import { G, GATE_Z, CHURCH_Z, isFired, rand, pick } from '../core/state.js';
import { Sfx } from '../core/audio.js';
import { HUD } from './hud.js';
import { Loader } from '../tank/loader.js';
import VOICES from './voicedata.js';

const PITCH = { HALE: 104, REYES: 138, KOWALSKI: 96, DOC: 118, PIKE: 170, DUNN: 122, '???': 82 };
// Writing for Kokoro: short complete sentences, plain words, no mid-word cut-offs or ellipses.
// It can't act, so the fear has to be in what's said. The radio does the cutting off.
// After changing any line, run: npm run voices
const GHOST = [
  ['???', 'Why did you pick that one first, Walt?'],
  ['???', 'It\'s quiet in here. It\'s okay. It\'s so quiet.'],
  ['???', 'Who\'s next?'],
  ['???', 'You can stop cranking now.'],
  ['???', 'Did you check the hatch?'],
];
const queue = [];
let current = null, currentT = 0;

export const LAST_WORDS = {
  HALE: 'The bearing is north, Walt. Just keep going north. That\'s an order.',
  REYES: 'Contact. No. No, wait. It\'s okay. It\'s quiet now. It\'s really quiet.',
  KOWALSKI: 'Easy on that winch, kid. You always crank too fast. I meant to tell you.',
  DOC: 'Hold still. This won\'t hurt. That\'s what I always tell them.',
  PIKE: 'Walt? Is it my turn? I\'m not scared. I just thought you should know that.',
  DUNN: 'Who\'s on this net? Say again. Who is on this net?',
  NOBODY: '...',
};

// force: speaks even with the set switched off, since it isn't really the set talking.
export function say(who, text, { force = false, front = false, valid = null } = {}) {
  const item = { who, text, force, valid };
  if (front) queue.unshift(item); else queue.push(item);
}

function canSpeak(it) {
  if (it.force) return true;
  if (isFired(it.who)) return false;
  return G.tank.radioOn && G.tank.batt > 0 && G.mode !== 'foot';
}

const atGate = (i, r) => Math.abs(G.tank.pos.z - GATE_Z[i]) < r;

const BEATS = [
  { id: 'r1a', when: () => G.t > 2.5, lines: [
    ['HALE', 'Walt, are you on the net? It\'s Hale. Mortars got the truck. We\'re close. We can hear you. We just can\'t see you.'],
    ['HALE', 'You have the tank now. The driver\'s seat is at the front, on your left. Start her up, and head north.'],
  ] },
  { id: 'knock', when: () => G.t > 25 && !G.tank.engineOn, once: () => { Sfx.knock(-0.6, 0.6); setTimeout(() => Sfx.knock(-0.6, 0.6), 300); setTimeout(() => Sfx.knock(-0.6, 0.6), 620); }, lines: [
    ['PIKE', 'Walt. Tell me that was you knocking.'],
  ] },
  { id: 'r1b', when: () => G.tank.engineOn, lines: [
    ['KOWALSKI', 'There she is. Everything out here can hear that now. When you need to hide, shut her down.'],
    ['REYES', 'Your fuel is low, Walt. There\'s an aid station up the road, on your right. You\'ll have to walk. Open the hatch, and climb out.'],
  ] },
  { id: 'tall1', when: () => G.tank.pos.z < -80, lines: [
    ['PIKE', 'Walt, there\'s something out past the trees. It\'s taller than the trees. Is anybody else looking at this?'],
    ['HALE', 'Eyes on the road, Private.'],
  ] },
  { id: 'r1c', when: () => G.tank.pos.z < -200 && G.tank.fuel > 25, lines: [
    ['HALE', 'Good. Now the bridge. It\'s blocked with everything they had. Only one thing out here can move it.'],
  ] },
  { id: 'roof', when: () => G.hullSlots.some(Boolean), lines: [
    ['HALE', 'Something is on the roof. Yellow handle, left wall. Pull it. Then latch that hatch.'],
  ] },
  { id: 'r1d', when: () => atGate(0, 140), lines: [
    ['HALE', 'That\'s the roadblock. Stop on level ground, with the gun pointed at it. Then get out of that seat.'],
    ['KOWALSKI', 'Five men load this gun in ten minutes. You have one man, and no ten minutes. Follow the chalk marks. I\'ll talk you through it.'],
    ['PIKE', 'Remember the chalk, Walt? One each, for Berlin. I did mine real neat.'],
  ] },
  { id: 'antenna', when: () => atGate(0, 90) && G.t > 80, lines: [
    ['KOWALSKI', 'Hey, Walt. Stupid question. I pulled the antenna off this radio on Tuesday. I needed it for the truck.'],
    ['KOWALSKI', 'So how are you hearing me?'],
    ['HALE', 'Keep moving, Corporal.'],
  ] },
  { id: 'r2a', when: () => G.reel >= 1, lines: [
    ['REYES', 'The bridge is open. Did anybody else notice that one of us stopped talking?'],
    ['DOC', 'Nobody say it.'],
  ] },
  { id: 'r2dog', when: () => G.reel >= 1 && G.tank.pos.z < -500, once: () => G.spawnDog?.(), lines: [
    ['HALE', 'That wreck behind you. Did you pass that one already? There\'s a periscope, hanging from the roof. It sees all the way around. You keep looking.'],
  ] },
  { id: 'r2b', when: () => G.reel >= 1 && G.tank.pos.z < -640, lines: [
    ['PIKE', 'There\'s a trench up ahead. Don\'t go in there, Walt. Please. I\'m asking you.'],
    ['DOC', 'He needs what\'s in it, kid. Fuel and tools. I\'m sorry.'],
  ] },
  { id: 'tall2', when: () => G.reel >= 1 && G.tank.pos.z < -760, lines: [
    ['REYES', 'That tall thing is still the same distance away. We\'ve been driving toward it all night.'],
    ['DOC', 'Then stop measuring.'],
  ] },
  { id: 'r2c', when: () => atGate(1, 200), lines: [
    ['HALE', 'Pillbox ahead. Stay inside the tank. You know what you have to do. And now you know what it costs.'],
  ] },
  { id: 'r3a', when: () => G.reel >= 2, lines: [
    ['DOC', 'How many rounds do you have left, Walt? Count them carefully.'],
    ['HALE', 'That church is Saint Barbara\'s. She\'s the patron saint of artillerymen. I used to think that was funny.'],
  ] },
  { id: 'r3b', when: () => G.reel >= 2 && G.tank.pos.z < -1000, lines: [
    ['REYES', 'That bell started ringing the day we got here. I don\'t think it\'s ringing for the Germans.'],
    ['KOWALSKI', 'It can\'t walk while it rings. That\'s your shot. You might get one load out of it.'],
    ['PIKE', 'Whoever is on the last round gets to stay. Or gets to go. I can\'t remember which.'],
  ] },
  { id: 'r3dog', when: () => G.reel >= 2 && G.tank.pos.z < -1020 && !G.dog?.alive, once: () => G.spawnDog?.(), lines: [] },
  { id: 'r3c', when: () => G.bell?.phase === 'near' && G.t - (G.bellNearT ||= G.t) > 25, lines: [
    ['???', 'One of those rounds has your name on it, too. You chalked it yourself. We watched you do it.'],
  ] },
];

export const LETTERS = {
  'note-1': { title: 'Field medical tag', text: 'NAME: DUNN, W.  RANK: CPL.\nDIAGNOSIS: ____\nTIME OF DEATH: ____\n\nThe tag is filled out in pencil and in your handwriting. The ink beneath it is forty years older than the paper.' },
  'note-2': { title: 'Air crew log', text: 'Nov 13. Navigator keeps saying the forest is bigger from up here than it was on the way in. Ringing in the headset all the way from the coast. Not engine.\nWe never heard of any church on the map.' },
  'note-3': { title: 'Five sets of dog tags', text: 'HALE, R.\nREYES, M.\nKOWALSKI, S.\nLUND, E.\nPIKE, T.\n\nThere\'s a sixth chain with nothing on it, and it\'s still warm.' },
  'note-4': { title: 'Five open graves', text: 'Five stones, five names, already cut. A sixth stone was started and left.\nThe letters are D, U, and the beginning of what could be an N.\nThe chisel is still here. There\'s fresh chalk dust on it.' },
  'phone-1': { title: 'The field phone is ringing', text: 'You lift the handset.\n\nA man is reading grid coordinates, very calm. It takes you a moment to place the voice. It\'s yours.\n"...one round, one name. Adjust fire. One round, one name..."\n\nThe coordinates are where you are standing.' },
};

export const Story = {
  queue,
  say,
  reset() { queue.length = 0; current = null; currentT = 0; HUD.clearCaption(); Sfx.stopVoice(); },

  objective() {
    const t = G.tank;
    let txt;
    if (G.reel === 0) {
      if (!t.engineOn && t.fuel > 0 && t.pos.z > -40) txt = 'START THE ENGINE. GET NORTH.';
      else if (t.fuel < 25 && !G.pickups.find((p) => p.id === 'a-fuel')?.taken) txt = 'FIND FUEL AT THE AID STATION';
      else txt = 'BREACH THE ROADBLOCK AT KESSEL BRIDGE';
    } else if (G.reel === 1) txt = 'BREAK THE PILLBOX ON THE LINE';
    else txt = 'SILENCE THE BELL AT ST. BARBARA\'S';
    const gz = G.reel < 2 ? GATE_Z[G.reel] : CHURCH_Z;
    return `${txt}\n${Math.max(0, Math.round(t.pos.z - gz))} M NORTH`;
  },

  update(dt) {
    for (const b of BEATS) {
      if (G.storyDone[b.id]) continue;
      if (b.when()) {
        G.storyDone[b.id] = true;
        b.once?.();
        for (const [w, l] of b.lines) say(w, l);
      }
    }
    if (current) {
      currentT -= dt;
      if (currentT <= 0) { current = null; HUD.clearCaption(); }
      return;
    }
    while (queue.length) {
      const it = queue[0];
      if (it.valid && !it.valid()) { queue.shift(); continue; }
      if (!canSpeak(it)) {
        // Keep the line until the radio is back, unless the speaker's gone for good.
        if (!it.force && isFired(it.who)) { queue.shift(); continue; }
        return;
      }
      queue.shift();
      current = it;
      const key = `${it.who}|${it.text}`, voice = VOICES[key];
      const dur = voice ? voice.d : Math.max(2.6, it.text.length * 0.058);
      currentT = dur + 0.5;
      if (voice) Sfx.voice(key, voice.b, dur, PITCH[it.who]);
      else Sfx.babble(Math.min(dur, 6), PITCH[it.who] || 120);
      HUD.caption(`${it.who}: ${it.text}`, dur + 0.5);
      break;
    }
    // Atmosphere only. Pike plays until his round is fired, and then nobody does.
    this.pikeT = (this.pikeT || 90) - dt;
    if (this.pikeT <= 0) {
      this.pikeT = rand(70, 130);
      if (!isFired('PIKE') && G.tank.radioOn && G.tank.batt > 0 && G.mode !== 'foot') Sfx.harmonica();
    }
    // Static where the dead used to be. Every so often someone else answers.
    if (G.fired.length) {
      this.ghostT = (this.ghostT ?? 30) - dt;
      if (this.ghostT <= 0) {
        this.ghostT = rand(45, 80);
        if (G.tank.radioOn && G.mode !== 'foot') {
          say(...pick(GHOST), { force: true });
        }
      }
    }
  },
};
export function lastWords(id) {
  Story.reset();
  // Let the blast roll first, so the last thing they say isn't lost under it.
  setTimeout(() => { if (G.mode !== 'dead') say(id, LAST_WORDS[id], { force: true, front: true }); }, 2200);
  Loader.shellName = id;
}

export const ENDINGS = {
  RELIEVED: (alive) => ({
    title: 'ENDING: RELIEVED',
    text: alive.length
      ? `The bell comes down. It's quiet for the first time since Tuesday.\n\nAt dawn on Nov 14, 1944, an aid post near Vossenack logged ${alive.length} men walking out of the forest, unwounded and unable to account for four days: ${alive.join(', ')}.\n\nThey asked after their corporal. They said he'd carried them out. None of them could say how. No Cpl. Dunn appears on the roster.\n\nThey each kept a piece of chalk for the rest of their lives.`
      : 'The bell comes down. It\'s quiet for the first time since Tuesday.\n\nYou put your own name in the breech, and no one was left to walk out.\n\nThe rack is empty. The radio is off. It\'s the first time the two have agreed.\n\nThere was no one to tell it. That\'s why there\'s a tape.',
  }),
  REWIND: () => ({
    title: 'ENDING: REWIND',
    text: 'The bell comes down.\n\nThe sun doesn\'t come up.\n\nYou climb back down to the rack, and it\'s full. Six rounds. You read the chalk by flashlight, one at a time, and every name is in your handwriting.\n\nOn the radio, a voice: "Walt. Walt, you on the net?"\n\nThe tape counter runs backward.',
  }),
  NO_ONE: () => ({
    title: 'ENDING: NO ONE HOME',
    text: 'The bell comes down, and nothing in the forest looks up. You spent yourself somewhere back on the road, and the rest was the machine.\n\nTAPE RESUMES. COLOR. JULY 1994.\nA family at a military museum. A kid films the big tank in the yard, then lowers the camcorder.\n\n"Dad. There\'s someone knocking in there."\n"That\'s the wind, buddy."\n\nThe knock is slow, and very patient. It\'s coming from the inside.',
  }),
  BLANK: () => ({
    title: 'ENDING: BLANK TAPE',
    text: 'You spent every one of them. Then you spent the round with nothing on it.\n\nThe bell comes down. No one on the radio remarks on it.\n\nThe estate lists one VHS cassette, unlabeled. The technician transferring it reports forty minutes of blank tape, except for one faint sound on the audio track, repeating until the end.\n\nIt\'s someone turning a crank.',
  }),
};

export function resolveEnding() {
  const last = G.lastFired;
  const alive = ['HALE', 'REYES', 'KOWALSKI', 'DOC', 'PIKE'].filter((n) => !isFired(n));
  if (last === 'NOBODY') return ENDINGS.BLANK();
  if (last === 'DUNN') return ENDINGS.RELIEVED(alive);
  if (isFired('DUNN')) return ENDINGS.NO_ONE();
  return ENDINGS.REWIND();
}
