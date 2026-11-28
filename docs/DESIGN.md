# LEAVE ONLY CRATERS — Game Design & Implementation Plan

> *A tape recovered from the estate of W. Dunn, Zanesville, Ohio, 1994.*
> *The date stamp reads NOV 13 1944. Camcorders did not exist in 1944.*

**Genre:** first-person survival horror · **Session:** 30–50 min (3 reels, 4 endings) · **Platform:** browser (Three.js, no install)
**Elevator pitch:** You are the last man in a five-man tank. Your gun can erase anything on the battlefield, but loading it takes a full minute of loud, hand-cranked labor, and every round has a squadmate's name on it.

---

## 1. Vision

Most tank games make you feel powerful and fast. This one makes you feel like a **mouse inside a cathedral bell**. The Sturmtiger was a real, absurd machine: a 38 cm rocket mortar on a Tiger chassis with a crew of five and a hand-operated shell crane. Crew it alone and you get a natural horror premise, because the most powerful weapon on the field is also the thing that leaves you helpless.

### Design pillars

| Pillar | What it means | Test for every feature |
|---|---|---|
| **The Ritual** | Reloading is physical, multi-step, and interruptible. It *is* the game. | Does this make the reload more tense or more tactile? |
| **Every shot costs someone** | Ammo isn't a number; it's people you're talking to. | Does firing feel like a decision instead of a reflex? |
| **Sound is the enemy** | All your strengths are loud. Silence is safety and blindness. | Does this make the player weigh noise? |
| **Steel is thin** | The hull is safe until it isn't. You listen, you imagine. | Is the scariest version of this offscreen? |
| **It's a tape** | VHS isn't a filter; it's the fiction. Pause, death and wear are all diegetic. | Could this UI exist on a camcorder? |

### Audience & comparables
Fans of slow, machine-operating horror ("cockpit horror"), low-poly PS1 revival horror, and analog-horror found footage. The differentiator is the **ammo-as-companion economy**, which we haven't seen elsewhere and which is the thing people will retell.

---

## 2. The big idea: chalked rounds

Soldiers really did chalk messages on shells. Before the barrage, your recovery team chalked their own names on six rounds as a joke: *"one from each of us, for Berlin."*

Now you're alone. The radio still carries their voices, even though Kowalski pulled its antenna on Tuesday.

**Every shell you fire silences the person whose name is on it, permanently.** The rounds grant no abilities or perks. The cost is purely emotional, which keeps the choice about people and not about optimizing a build.

| Round | Voice | Last words when fired |
|---|---|---|
| HALE | Sergeant | "The bearing is north, Walt. Just keep going north. That's an order." |
| REYES | Radioman | "Contact. No. No, wait. It's okay. It's quiet now. It's really quiet." |
| KOWALSKI | Mechanic | "Easy on that winch, kid. You always crank too fast. I meant to tell you." |
| DOC | Medic | "Hold still. This won't hurt. That's what I always tell them." |
| PIKE | The kid (plays harmonica over the radio) | "Walt? Is it my turn? I'm not scared. I just thought you should know that." |
| DUNN | **You** | Your own voice: "Who's on this net?" |

The map needs **three** rounds (two road gates and the final target). You have six. So the player decides:

- Whose voice do I give up first?
- Do I spend a *fourth* name to kill the thing stalking me, or tough it out?
- Who is left in the breech for the last shot? **That decides the ending.**

No soft-lock: if the rack runs dry with work left, a seventh round appears, chalked **NOBODY**.

---

## 3. Core loop

```
        ┌────────────► LISTEN  engine off, lamp off, count the knocks
        │                 │
        │                 ▼
        │              DRIVE   loud, blind, a slit of world. Burns fuel.
        │                 │
        │                 ▼
   SURVIVE            SCAVENGE  leave the hull on foot. Fuel, charges, letters.
   AFTERMATH              │     Hatch open behind you...
   the blast calls        ▼
   everyone           LOAD     the Ritual. 60–90 s of noise with your back turned.
        ▲                 │
        │                 ▼
        └───────────── AIM & FIRE  gun won't traverse past ±10°. Choose a name. Erase a hill.
```

**Macro loop:** three reels, each ending at something only a 38 cm round can remove. Destroying it saves the checkpoint and advances the story.

**Failure loop:** death is **◀◀ REW**. The tape rewinds to the start of the reel, and each rewind adds permanent *tape wear* (visible degradation for that save). Dying has a cost you can see, but never costs progress beyond the reel.

**The two-minute tension curve:** quiet → a noise you chose to make → first knock on the hull → you're halfway through a hoist → do you stop and deal with it, or finish?

---

## 4. The Ritual (reload)

Seven steps. Each has its own input verb so it stays physical and never becomes "hold E."

| # | Step | Input | Risk |
|---|---|---|---|
| 1 | Open breech | use | After firing, vents smoke into the cabin |
| 2 | Hook a round | use on a named shell | **The moral choice happens here** |
| 3 | Hoist | **circle the mouse** (or alternate A/D) | Crank too fast → pawl slips, shell drops, huge CLANG |
| 4 | Traverse | A/D on a rail, shell swings as a real pendulum | Swing hits things. **Hull tilt shifts the balance point**, so park level |
| 5 | Ram | **push the mouse forward** (or hold W) | Loud thuds; you face the wall |
| 6 | Close breech | use | — |
| 7 | Arm fuse | pull the pin | Forget it and the firing lever just clicks |

**Teaching it:** the game points instead of explaining. A chalk ring pulses on the next part to touch, an arrow leads there when it's off screen, the loading card marks the current step, and Kowalski says what each step does the first time you reach it. Rings and arrows retire after three loads; the card stays.

Driving with a hoisted shell swings it and can drop it. Every crank click is a noise event. A slow, careful reload is quieter *and* longer, so the player sets their own fear dial.

---

## 5. Systems

**Noise & heat.** Everything emits noise with a radius: engine idle/drive, crank, pistol, MG, blasts (the mortar is heard across the map). Enemies investigate; accumulated heat raises spawn rate. Engine off with hatch latched is the only real hiding.

**Engine, fuel, battery.** The engine charges the battery but announces you. The battery runs lamp, radio, and vent fan. Lights off + radio off = silent, dark, and alone — which raises Dread.

**Dread.** Rises in the dark, near enemies, at the bell, and after firing a name. Lowers with light and cigarettes. High Dread worsens VHS tracking, adds phantom knocks and heartbeat, shakes your aim, and shrinks the fog distance. There is no meter on screen; the *tape* is the meter.

**Every weapon has a long reload.** No weapon in this game lets you panic-fire your way out, and there is no machine gun.

| Weapon | Effect | Reload |
|---|---|---|
| 38 cm mortar | Erases everything in 34 m | The Ritual, 60–90 s |
| Roof mortar (close-defense, real Tiger feature) | Clears the hull | 14 s standing under it, holding E; loud |
| FP-45 Liberator (real WW2 single-shot .45) | One kill per shot. **Starts empty**; rounds are only found by scavenging | 6.5 s to clear the case and thumb in a round |

**Hull defense.** Occupants climb on and bang. One pries the hatch (~25 s). Tools: the roof mortar, driving hard to shake them off, and the pistol for anything that gets inside.

**The hatch.** You latch it by hand. Forget when you climb back in, and something will join you.

**On foot.** No radio out there. Flashlight with a draining battery, pistol, stamina. The tank's engine idling behind you is a beacon you left on.

**Comedy of scale.** Blasts within 45 m hurt you too. Close-range panic firing can kill you.

### Enemy roster

**Current build:** the Drowned are switched off (`SPAWN_DROWNED` in `src/game/director.js`), leaving the Still Dog, the pillbox and the Bellringer. Hull defense and hatch prying below only apply when they're on.

| Enemy | Behavior | Answer |
|---|---|---|
| **The Drowned** | Gas-masked dead rising from the mud. Hunt by sound, climb the hull, pry hatches, press their faces to your vision slit. | Crush, pistol, roof mortar, blast |
| **The Still Dog** | A wreck that **only moves when nothing is looking at it**, and only fires unobserved. The reload — when you can't look — is when it comes. | Only a 38 cm round. Costs a name. Or keep checking the 360° periscope, which steals reload time. |
| **Pillbox gun** | One heavy shot every ~10 s at anything in range. Lethal on foot. | It's Gate 2. |
| **The Bellringer** | A stilt-legged, 45 m silhouette with a bell for a chest, visible from the very first minute through fog. It rings; the dead rise. Stands still while ringing. | The final shot. Whoever's name is on it. |

---

## 6. Story

**Setting:** Hürtgen Forest, Germany, November 1944, or a place that remembers being it.

**You:** Cpl. Walter Dunn, one of a six-man Army ordnance recovery team, sent to retrieve a captured Sturmtiger. Someone hand-painted a white star over the cross.

**Reel 1 — "The Kessel Road."** Mortars hit the truck. You wake inside the tank alone. The squad's on the radio, somewhere close, always just ahead. Fuel run to the aid station; the road north is blocked at the Kessel Bridge. First name goes into the breech. **Beat:** Kowalski admits he pulled the antenna on Tuesday. Nobody says anything for a while.

**Reel 2 — "The Line."** The wreck you passed earlier is closer than it was. The farmhouse has a field phone that's ringing; on the line, you're reading coordinates. The trench holds five bodies, and one of them is wearing your tags. **Beat:** The men on the radio realize what the chalk means before you do.

**Reel 3 — "St. Barbara's."** (Patron saint of artillerymen.) The graveyard has five open graves. The bell has been ringing since 1944 and it's looking for the rest of its congregation.

### Endings (decided by the last round fired)

| Last round | Ending | Outcome |
|---|---|---|
| **DUNN** | **RELIEVED** | Dawn. Everyone still unfired walks out of the forest. They can't say who carried them. |
| Someone else (DUNN still in the rack) | **REWIND** | The sun doesn't come up. The rack is full again. Every name's in your handwriting. Tape loops. |
| Any, with DUNN already fired earlier | **NO ONE HOME** | The tank's in a museum in 1994. A kid films it. Something knocks from inside. |
| **NOBODY** | **BLANK TAPE** | You spent them all. The cassette is empty. It always was. |

The true ending isn't hidden behind skill. It's hidden behind being willing to put your own name in the breech *and* having saved people to walk out. Best outcome = RELIEVED with 3 voices alive (the three mandatory shots are two friends + you).

---

## 7. Art & audio direction

- **Rendering:** 640×480 internal resolution, subtle vertex snap, flat shading, per-face color jitter, no textures except chalk.
- **VHS stack:** restrained. The picture is clean and readable by default, with light grain and chroma. Tracking errors appear only when Dread, tape wear or a blast cause them.
- **OSD as UI:** `PLAY ▶`, `PM 11:47 NOV.13 1944`, closed-caption subtitles for radio.
- **Audio:** procedural WebAudio for all effects: engine, knocks with stereo position, inharmonic bell, tinnitus + master low-pass after firing. Audio carries more threat information than the screen does.
- **Voices:** every line is pre-rendered with Kokoro (free, runs locally), one voice per character, bundled into the game and played through a radio filter. Lines play at Kokoro's normal pacing, except the ghost voice at 80% speed. Real actors or a more expressive TTS service are still the biggest possible upgrade (M5).
- **Writing for Kokoro:** it can't act, stop mid-word, or handle ellipses, so lines are short complete sentences in plain words. Fear comes from what is said, not how: Pike's "I'm not scared" and Kowalski's "I meant to tell you" work when read flat. The radio dropping out does the cutting off. Avoid unusual jargon and contractions like 'em.
- **Respectful content:** no Nazi insignia anywhere; the enemy is the place itself, not a nation.

---

## 8. Implementation plan

### Architecture
No framework, one shared state object `G`, plain modules, bundled by esbuild into a **single self-contained HTML file** so it runs by double-click.

```
src/
  core/    state.js input.js audio.js
  gfx/     lowpoly.js (mesh builder, PS1 wobble)  post.js (VHS)  fx.js (particles, lights)
  world/   terrain.js (deformable heightfield)  world.js (props, POIs, gates, pickups)
  tank/    tank.js (sim + exterior)  interior.js (cabin + stations)  loader.js (the Ritual)
  actors/  drowned.js  bosses.js (Still Dog, Bellringer)
  game/    combat.js player.js director.js story.js hud.js
  main.js
```

### Milestones

| M | Deliverable | Validates | Status |
|---|---|---|---|
| **M1** | Vertical slice: cabin, drive, Ritual, fire, crater | Is loading fun on its own? | ✅ this build |
| **M2** | Drowned, noise, hull defense, on-foot scavenging | Does the loop create tension? | ✅ this build |
| **M3** | Names, radio, Still Dog, Bellringer, 4 endings, checkpoints | Do players hesitate before hooking a round? | ✅ this build |
| **M4** | Tuning pass with real playtesters | Metrics below | Next |
| **M5** | Authored voice acting, gamepad, accessibility options, Steam-deck-friendly desktop wrap | Ship-readiness | Later |

### What to measure in playtests

| Question | Signal | Target |
|---|---|---|
| Is the choice real? | Time looking at rack before first hook | > 5 s on first shot |
| Is the Ritual fun or a chore? | Reloads started vs. abandoned; sentiment at reload #3 | Still tense at #3 |
| Is it fair? | Deaths per reel | 1–3 |
| Does the twist land? | Unprompted mention of names in exit interview | > 70 % |
| Endings variety | Distribution across first-run endings | No ending > 60 % |

### Key risks

| Risk | Mitigation |
|---|---|
| Reload becomes tedious | Keep it under 90 s; never more than 4–6 full reloads per run; skill shortens it |
| Mouse-circle crank fails on trackpads | A/D alternating fallback for every physical input |
| Players don't understand the name mechanic | Radio foreshadowing; prompt reads the name; last words are unmissable |
| Fog hides targets | Sight optics extend draw distance; gates have fires as landmarks |
| Stuck without fuel | Director spawns a can by the tank when none remain |

### Backlog: ideas worth prototyping next

1. **Chalk it yourself:** let the player re-chalk names, and rewrite who's on what. (Horror: the radio voices notice.)
2. **Tape-over mode:** a New Game+ where another recording bleeds through at high wear, with new lore.
3. **Mic input:** a real microphone adds to the noise radius. Hold your breath, literally.
4. **Co-op "crew" mode:** 2–5 players, each person is a station. Loading becomes a team shout-fest.
5. **The Still Dog learns:** it starts hiding among real wrecks across runs.
6. **Weather reels:** a blizzard reel with no slit visibility, driving by ear with Reyes's voice alone.
7. **Tank-on-tank duel reel:** the Dog gets a named commander, and it's chalked too.
8. **Museum epilogue level:** walk the 1994 museum, climb inside the tank.
