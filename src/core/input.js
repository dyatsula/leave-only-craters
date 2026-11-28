// Keyboard, mouse look, and the mouse-circle crank gesture.
export const Input = {
  keys: new Set(),
  pressed: new Set(),
  dx: 0, dy: 0,
  lmb: false, lmbPressed: false, wheel: 0,
  crankTurns: 0,
  lastAngle: null,
  locked: false,
  capture: false,
  blocked: false,
  retries: 0,
  canvas: null,
  onUnlock: null,

  init(canvas) {
    this.canvas = canvas;
    addEventListener('keydown', (e) => {
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
      // Esc is the only way out. If capture never took, the browser won't fire an unlock for us.
      if (e.code === 'Escape' && this.capture && !this.locked) { this.capture = false; this.onUnlock?.(); }
      else if (this.capture && !this.locked) this.lock();
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    // Pointer lock can be refused (embedded panes, Esc cooldown), so aiming must not depend on it.
    addEventListener('mousemove', (e) => {
      this.cx = e.clientX / innerWidth; this.cy = e.clientY / innerHeight;
      this.dx += e.movementX; this.dy += e.movementY;
      this.trackCrank(e.movementX, e.movementY);
    });
    addEventListener('mousedown', (e) => { if (e.button === 0) { this.lmb = true; this.lmbPressed = true; } });
    addEventListener('mousedown', () => { if (this.capture && !this.locked) { this.retries = 0; this.lock(); } });
    document.addEventListener('pointerlockerror', () => this.retryLock());
    addEventListener('mouseup', (e) => { if (e.button === 0) this.lmb = false; });
    addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      if (this.locked) { this.retries = 0; this.blocked = false; }
      if (was && !this.locked && this.capture) { this.capture = false; this.onUnlock?.(); }
    });
  },

  // Asks to capture the mouse, and keeps asking until it's granted or Esc ends the capture.
  lock() {
    this.capture = true;
    document.body.style.cursor = 'none';
    if (this.locked) return;
    const p = this.canvas.requestPointerLock?.();
    if (p?.catch) p.catch((e) => { if (e?.name === 'WrongDocumentError') this.blocked = true; this.retryLock(); });
  },
  // Chrome refuses a re-lock for about a second after Esc, so a quick resume click needs a retry.
  retryLock() {
    if (!this.capture || this.locked || this.blocked) return;
    // Out of retries with no lock means this window won't grant it. A later click tries again.
    if (this.retries >= 10) { this.blocked = true; return; }
    this.retries++;
    setTimeout(() => { if (this.capture && !this.locked) this.lock(); }, 250);
  },
  unlock() {
    this.capture = false;
    document.body.style.cursor = '';
    if (document.exitPointerLock) document.exitPointerLock();
  },

  // Sums the signed turning of the mouse path, so any circle in either direction counts as cranking.
  trackCrank(mx, my) {
    if (Math.hypot(mx, my) < 2) return;
    const a = Math.atan2(my, mx);
    if (this.lastAngle !== null) {
      let d = a - this.lastAngle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      if (Math.abs(d) < 1.3) this.crankTurns += Math.abs(d) / (Math.PI * 2);
    }
    this.lastAngle = a;
  },

  // Without capture the cursor hits the window edge, so holding it near an edge keeps turning.
  edgeTurn(dt) {
    if (!this.capture || this.locked || this.cx === undefined) return;
    const push = (v) => (v < 0.08 ? v - 0.08 : v > 0.92 ? v - 0.92 : 0) / 0.08;
    this.dx += push(this.cx) * 700 * dt;
    this.dy += push(this.cy) * 350 * dt;
  },

  down(c) { return this.keys.has(c); },
  hit(c) { return this.pressed.has(c); },
  endFrame() { this.pressed.clear(); this.dx = 0; this.dy = 0; this.lmbPressed = false; this.wheel = 0; },
};
