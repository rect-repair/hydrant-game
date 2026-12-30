// Hydrant consensus game. Plain JavaScript, classic script, runs from file://.
// The far player picks a side with the hose, the near player confirms with the valve.
"use strict";

// ---------------------------------------------------------------------------
// Numbers to tune after playtesting
// ---------------------------------------------------------------------------
const CONFIG = {
  lang: "zh",
  questionSeconds: 20,     // countdown for the first question
  timeoutPenalty: 5,       // seconds taken off the countdown after each failed round
  minSeconds: 5,           // the countdown never gets shorter than this
  maxFails: 3,             // this many failed rounds ends the game
  deadZone: 0.15,          // binary: middle band that counts as no choice
  spectrumDrift: 0.1,      // spectrum: how far the hose may wander while confirming
  drainPerSecond: 1,       // turns lost per second while the two disagree
  smoothingSeconds: 0.15,  // smoothing on the hose position
  simTurnsPerSecond: 1,    // simulator: holding the button or Space turns this fast
  lockedPause: 1.5,        // seconds to show "agreed" before the next question
  failPause: 2.2,          // seconds to show "no consensus"
  holdToStartTurns: 1,     // turns needed to start or restart
  endScreenLockout: 2,     // ignore input this long after game over / result
  idleResetSeconds: 30,    // back to the start screen after this long without input
};

const STRINGS = {
  zh: {
    title: "消火栓",
    holdToStart: "转动阀门",
    noConsensus: "没有共识",
    gameOver: "失败",
    result: "你们的共识",
    seconds: "秒",
    middle: "中间",
  },
  en: {
    title: "Hydrant",
    holdToStart: "Turn the valve",
    noConsensus: "No consensus",
    gameOver: "Failed",
    result: "What you agreed on",
    seconds: "s",
    middle: "middle",
  },
};

const S = STRINGS[CONFIG.lang] || STRINGS.zh;
const t = (obj) => (obj && (obj[CONFIG.lang] || obj.zh)) || "";
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------------------------------------------------------------------------
// Input: what the game reads every frame (see docs/design.md § Input).
// The simulator below fills it from mouse/keyboard; the Arduino will later.
// ---------------------------------------------------------------------------
const input = {
  select: 0,        // -1 = far left, 0 = centre, 1 = far right
  turns: 0,         // running total of valve turns, clockwise positive
  connected: true,
};

const sim = { raw: 0, pointer: false, cw: false, ccw: false, left: false, right: false };

function rawFromX(x) {
  const margin = innerWidth * 0.1;
  sim.raw = clamp(((x - margin) / (innerWidth - 2 * margin)) * 2 - 1, -1, 1);
}

addEventListener("pointermove", (e) => rawFromX(e.clientX));
addEventListener("pointerdown", (e) => { rawFromX(e.clientX); sim.pointer = true; audio.unlock(); });
addEventListener("pointerup", () => { sim.pointer = false; });
addEventListener("pointercancel", () => { sim.pointer = false; });
addEventListener("blur", () => { Object.assign(sim, { pointer: false, cw: false, ccw: false, left: false, right: false }); });
addEventListener("contextmenu", (e) => e.preventDefault());

const KEYS = { Space: "cw", ArrowUp: "cw", ArrowDown: "ccw", Backspace: "ccw", ArrowLeft: "left", ArrowRight: "right" };
addEventListener("keydown", (e) => {
  const k = KEYS[e.code];
  if (!k) return;
  e.preventDefault();
  sim[k] = true;
  audio.unlock();
});
addEventListener("keyup", (e) => {
  const k = KEYS[e.code];
  if (k) sim[k] = false;
});

function updateSimInput(dt) {
  sim.raw = clamp(sim.raw + ((sim.right ? 1 : 0) - (sim.left ? 1 : 0)) * 1.5 * dt, -1, 1);
  input.select += (sim.raw - input.select) * (1 - Math.exp(-dt / CONFIG.smoothingSeconds));
  const dir = (sim.pointer || sim.cw ? 1 : 0) - (sim.ccw ? 1 : 0);
  input.turns += dir * CONFIG.simTurnsPerSecond * dt;
}

// ---------------------------------------------------------------------------
// Sound: everything is synthesised, no audio files
// ---------------------------------------------------------------------------
const audio = (() => {
  let ctx = null, hissGain = null, hissFilter = null;

  function unlock() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    // Looping white noise through a band-pass filter = running water
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    hissFilter = ctx.createBiquadFilter();
    hissFilter.type = "bandpass";
    hissFilter.Q.value = 0.8;
    hissGain = ctx.createGain();
    hissGain.gain.value = 0;
    src.connect(hissFilter).connect(hissGain).connect(ctx.destination);
    src.start();
  }

  function hiss(level, freq) {
    if (!ctx) return;
    const now = ctx.currentTime;
    hissGain.gain.setTargetAtTime(level, now, 0.05);
    hissFilter.frequency.setTargetAtTime(freq, now, 0.05);
  }

  function tone(freq, dur, type = "sine", vol = 0.2, delay = 0) {
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur);
  }

  return {
    unlock,
    hiss,
    tick: () => { tone(960, 0.12, "square", 0.07); tone(760, 0.12, "square", 0.07, 0.14); },
    chime: () => { tone(660, 0.3); tone(990, 0.6, "sine", 0.2, 0.12); },
    buzz: () => { tone(110, 0.7, "sawtooth", 0.15); tone(104, 0.7, "sawtooth", 0.15); },
  };
})();

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
const game = {
  screen: "start",   // start | question | locked | failed | gameover | result
  qIndex: 0,
  fails: 0,
  timeLimit: CONFIG.questionSeconds,
  timeLeft: 0,
  fill: 0,           // valve turns towards confirming the current answer
  anchor: null,      // binary: -1/1 side being confirmed; spectrum: position
  agree: false,
  draining: false,
  answers: [],
  pause: 0,
  holdFill: 0,
  idle: 0,
  lastTick: 0,
  penalty: 0,        // seconds the last failed round took off the timer
};

const currentQ = () => QUESTIONS[game.qIndex];
const sideOf = (v) => (v < -CONFIG.deadZone ? -1 : v > CONFIG.deadZone ? 1 : 0);

function startGame() {
  game.qIndex = 0;
  game.fails = 0;
  game.timeLimit = CONFIG.questionSeconds;
  game.answers = [];
  beginQuestion();
}

function beginQuestion() {
  game.screen = "question";
  game.timeLeft = game.timeLimit;
  game.fill = 0;
  game.anchor = null;
  game.lastTick = Math.ceil(game.timeLeft);
}

function lockAnswer() {
  const q = currentQ();
  game.answers.push({ q, ok: true, value: game.anchor, seconds: game.timeLimit - game.timeLeft });
  game.screen = "locked";
  game.pause = CONFIG.lockedPause;
  audio.chime();
}

function failRound() {
  game.answers.push({ q: currentQ(), ok: false });
  game.fails += 1;
  const shorter = Math.max(CONFIG.minSeconds, game.timeLimit - CONFIG.timeoutPenalty);
  game.penalty = game.timeLimit - shorter;
  game.timeLimit = shorter;
  game.screen = "failed";
  game.pause = CONFIG.failPause;
  audio.buzz();
}

function nextQuestion() {
  game.qIndex += 1;
  if (game.fails >= CONFIG.maxFails) endScreen("gameover");
  else if (game.qIndex >= QUESTIONS.length) endScreen("result");
  else beginQuestion();
}

function endScreen(name) {
  game.screen = name;
  game.pause = CONFIG.endScreenLockout;
  game.holdFill = 0;
  game.idle = 0;
}

// The heart of it: the ring fills only while the valve turns AND the hose
// stays on the side (or spot) where filling began. Otherwise it drains.
function stepConsensus(dt, dTurns) {
  const q = currentQ();
  if (game.fill <= 0) {
    game.fill = 0;
    game.anchor = q.type === "spectrum" ? input.select : sideOf(input.select);
  }
  if (q.type === "spectrum") game.agree = Math.abs(input.select - game.anchor) <= CONFIG.spectrumDrift;
  else game.agree = game.anchor !== 0 && sideOf(input.select) === game.anchor;

  game.draining = game.fill > 0 && (!game.agree || dTurns < 0);
  if (game.agree) game.fill += dTurns;
  else game.fill -= CONFIG.drainPerSecond * dt + Math.max(0, -dTurns);
  game.fill = clamp(game.fill, 0, q.turns);

  if (game.fill >= q.turns) lockAnswer();
}

// Hold-to-start ring on the start, game over and result screens
function stepHold(dt, dTurns) {
  if (game.pause > 0) { game.holdFill = 0; return false; }
  game.holdFill = dTurns > 0 ? game.holdFill + dTurns : Math.max(0, game.holdFill - dt);
  return game.holdFill >= CONFIG.holdToStartTurns;
}

function step(dt, dTurns) {
  game.pause = Math.max(0, game.pause - dt);
  const active = dTurns !== 0 || Math.abs(sim.raw - input.select) > 0.01;
  game.idle = active ? 0 : game.idle + dt;

  switch (game.screen) {
    case "start":
      if (stepHold(dt, dTurns)) startGame();
      break;
    case "question":
      game.timeLeft -= dt;
      stepConsensus(dt, dTurns);
      if (game.screen === "question") {
        const whole = Math.ceil(game.timeLeft);
        if (whole < game.lastTick && whole <= 5 && whole > 0) audio.tick();
        game.lastTick = whole;
        if (game.timeLeft <= 0) { game.timeLeft = 0; failRound(); }
      }
      break;
    case "locked":
    case "failed":
      if (game.pause <= 0) nextQuestion();
      break;
    case "gameover":
    case "result":
      if (stepHold(dt, dTurns)) startGame();
      else if (game.idle > CONFIG.idleResetSeconds) { game.screen = "start"; game.holdFill = 0; }
      break;
  }

  // Water sound follows the ring
  const q = currentQ();
  if (game.screen === "question" && game.draining) audio.hiss(0.12, 260);
  else if (game.screen === "question" && game.agree && dTurns > 0) audio.hiss(0.22, 500 + 2500 * (game.fill / q.turns));
  else if (game.screen !== "question" && game.holdFill > 0) audio.hiss(0.15, 400 + 1200 * game.holdFill);
  else audio.hiss(0, 400);
}

// ---------------------------------------------------------------------------
// Drawing (plain DOM)
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const el = {
  progress: $("progress"), timer: $("timer"), strikes: $("strikes"), question: $("question"),
  leftHalf: document.querySelector(".half.left"), rightHalf: document.querySelector(".half.right"),
  leftLabel: $("leftLabel"), rightLabel: $("rightLabel"), specLeft: $("specLeft"), specRight: $("specRight"),
  marker: $("marker"), ringFill: $("ringFill"), turnsNeeded: $("turnsNeeded"), flash: $("flash"),
  overlayTitle: $("overlayTitle"), overlaySub: $("overlaySub"), overlayList: $("overlayList"),
  overlayHint: $("overlayHint"), holdFill: $("holdFill"),
};
const RING = 263.9; // circumference of r=42

const shown = new Map();
function setText(node, text) {
  if (shown.get(node) !== text) { node.textContent = text; shown.set(node, text); }
}
function setHTML(node, html) {
  if (shown.get(node) !== html) { node.innerHTML = html; shown.set(node, html); }
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function answerText(a) {
  if (!a.ok) return `<span class="no">${esc(S.noConsensus)}</span>`;
  let pick;
  if (a.q.type === "spectrum") {
    const pct = Math.round(((a.value + 1) / 2) * 100);
    pick = a.value < -0.33 ? t(a.q.left) : a.value > 0.33 ? t(a.q.right) : S.middle;
    pick = `${esc(pick)} <span class="meta">(${pct}%)</span>`;
  } else {
    pick = esc(a.value < 0 ? t(a.q.left) : t(a.q.right));
  }
  return `${pick} <span class="meta">· ${a.seconds.toFixed(1)}${esc(S.seconds)}</span>`;
}

function renderOverlay() {
  const end = game.screen === "gameover" || game.screen === "result";
  let title = S.title, sub = "", hint = S.holdToStart, list = "";
  if (game.screen === "gameover") title = S.gameOver;
  else if (game.screen === "result") title = S.result;
  if (end) list = game.answers.map((a) => `<li>${esc(t(a.q.text))} → ${answerText(a)}</li>`).join("");
  setText(el.overlayTitle, title);
  el.overlayTitle.classList.toggle("fail", game.screen === "gameover");
  setText(el.overlaySub, sub);
  setHTML(el.overlayList, list);
  setText(el.overlayHint, game.pause > 0 ? "" : hint);
  el.holdFill.style.strokeDashoffset = RING * (1 - clamp(game.holdFill / CONFIG.holdToStartTurns, 0, 1));
}

function render() {
  const overlay = game.screen === "start" || game.screen === "gameover" || game.screen === "result";
  document.body.classList.toggle("overlay", overlay);
  if (overlay) return renderOverlay();

  const q = currentQ();
  const spectrum = q.type === "spectrum";
  document.body.classList.toggle("spectrum", spectrum);

  setText(el.progress, `${game.qIndex + 1} / ${QUESTIONS.length}`);
  setHTML(el.strikes, Array.from({ length: CONFIG.maxFails }, (_, i) => (i < game.fails ? '<span class="x">✕</span>' : "○")).join(""));
  const failed = game.screen === "failed";
  const low = game.screen === "question" && game.timeLeft <= 5;
  setText(el.timer, failed ? `−${game.penalty}` : game.timeLeft.toFixed(1));
  el.timer.classList.toggle("low", low);
  el.timer.classList.toggle("penalty", failed);
  document.body.classList.toggle("alarm", low);
  setText(el.question, t(q.text));

  setText(el.leftLabel, t(q.left));
  setText(el.rightLabel, t(q.right));
  setText(el.specLeft, t(q.left));
  setText(el.specRight, t(q.right));

  // Which half is lit: the side being confirmed, or else where the hose points
  const side = sideOf(input.select);
  const locked = game.screen === "locked";
  const litSide = game.fill > 0 ? game.anchor : side;
  el.leftHalf.classList.toggle("active", litSide === -1);
  el.rightHalf.classList.toggle("active", litSide === 1);
  el.leftHalf.classList.toggle("locked", locked && game.anchor === -1);
  el.rightHalf.classList.toggle("locked", locked && game.anchor === 1);
  el.leftHalf.classList.toggle("draining", game.draining && game.anchor === -1);
  el.rightHalf.classList.toggle("draining", game.draining && game.anchor === 1);

  el.marker.style.left = `${8 + ((input.select + 1) / 2) * 84}%`;
  el.marker.classList.toggle("draining", game.draining);
  el.ringFill.style.strokeDashoffset = RING * (1 - game.fill / q.turns);
  setText(el.turnsNeeded, q.turns > 1 ? `×${q.turns}` : "");

  // Agreeing just lights the chosen side; failing puts a big cross over the field
  setText(el.flash, failed ? "✕" : "");
  el.flash.className = failed ? "show fail" : "";
  if (spectrum) el.marker.classList.toggle("locked", locked);
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
let lastTime = performance.now();
let lastTurns = input.turns;

function frame(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  updateSimInput(dt);
  const dTurns = input.turns - lastTurns;  // only the change matters, never the total
  lastTurns = input.turns;
  step(dt, dTurns);
  render();
  requestAnimationFrame(frame);
}

document.documentElement.lang = CONFIG.lang;
requestAnimationFrame(frame);
