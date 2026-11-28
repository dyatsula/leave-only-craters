// Renders every line in src/game/script.json with Kokoro into src/game/voicedata.js.
// Unchanged lines come from tools/voice-cache, so only edits are re-rendered. Run: npm run voices
import { startWorker, buildVoiceData } from './voices-lib.mjs';

const worker = startWorker();
try {
  await buildVoiceData(worker);
} finally {
  worker.stop();
}
