// Every spoken line lives in script.json, edited with the voice studio (npm run studio).
import SCRIPT from './script.json';

const byId = new Map();
for (const scene of SCRIPT.scenes) for (const l of scene.lines) byId.set(l.id, l);

export const CAST = SCRIPT.cast;
export const line = (id) => byId.get(id);
// All lines in a group, in script order: lines('wake') gives wake.1, wake.2, ...
export const lines = (group) => [...byId.keys()].filter((k) => k.startsWith(`${group}.`));
