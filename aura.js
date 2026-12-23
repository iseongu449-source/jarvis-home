"use strict";
/* 보고 있던 화면 위의 음성 효과 (자비스 화면과 워룸은 제 것이 있음): 자비스가 듣고 생각하고 말하는 동안 화면 아래에 작은 코텍스와 신경 물결이 뜨고, 테두리와 행성이 목소리에 맞춰 움직임.
   평소에는 아무것도 그리지 않음. app.js 의 data, screen, voiceNow, LABEL 을 씀. */
const Aura = (() => {
  const box = $("aura"), canvas = $("aura-wave"), say = $("aura-say"), g = canvas.getContext("2d"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  const TONE = ["#ff5a4e", "#ffb04a", "#48e07c", "#33d6ff", "#7d6bff", "#d65cff"], MOOD = { idle: [0, .5], listen: [.34, 1], think: [.24, 2.6], speak: [.42, 1.5] };      // 물결 높이, 빠르기
  const here = () => !["voice", "war"].includes(screen);
  let raf = 0, last = 0, time = 0, on = 0, amp = 0, pace = 1, loud = 0, was = 0, beat = 0, until = 0, state = "idle", W = 0, H = 0, P = 1;
  const wave = (x, k) => Math.sin(Math.PI * x) ** 1.4 * (Math.sin(x * (9 + k * 1.7) + time * (1.1 + k * .23) + k) + .55 * Math.sin(x * (21 - k * 2) - time * (1.7 + k * .1) + k * 2.1) + .3 * Math.sin(x * 47 + time * 3.1 + k * 4) * loud * 2);
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < Pace.busy) return;
    const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; time += dt * pace;
    const v = voiceNow(), live = here() && (v.state !== "idle" || Date.now() < until); if (v.state !== "idle") { state = v.state; until = Date.now() + 6000; } else state = "idle";
    const k = 1 - Math.exp(-dt * 5), sound = Math.min(1, v.bands[0] * .5 + v.bands[1] * .35 + v.bands[2] * .15), m = MOOD[state];
    loud += (sound - loud) * (1 - Math.exp(-dt * (sound > loud ? 22 : 6))); on += ((live ? 1 : 0) - on) * k; amp += (m[0] + loud * 1.5 - amp) * k; pace += (m[1] + loud * 2 - pace) * k; beat *= Math.exp(-dt * 3);
    if (sound - was > .10 && beat < .4 && live) { beat = 1; Orbit.pulse(innerWidth / 2, innerHeight - 90, .35 + sound * .5); } was += (sound - was) * .3; if (state === "think") Orbit.drift(dt * .05);
    box.style.opacity = on.toFixed(3); box.style.setProperty("--loud", Math.min(1, (state === "idle" ? .1 : .4) + loud * .8 + beat * .3).toFixed(3));
    if (!live && on < .01) return stop();
    draw();
  }
  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight, p = Math.min(2, devicePixelRatio || 1); if (w !== W || h !== H || p !== P) { W = w; H = h; P = p; canvas.width = w * p; canvas.height = h * p; }
    g.setTransform(P, 0, 0, P, 0, 0); g.clearRect(0, 0, W, H); const x0 = W / 2, y0 = H - 92, R = 34 + loud * 9 + beat * 4, tall = H * .30, step = Math.max(6, W / 220); g.lineCap = "round";
    TONE.forEach((c, i) => {                                     // 신경 다발: 색마다 실 셋, 그 위를 달리는 흰 신호
      const at = (x, j) => y0 + wave(x / W, i + j * .13) * Math.min(1.25, amp) * tall * (.42 + i * .07) * Math.min(1, Math.max(0, Math.abs(x - x0) - R) / 90 + .04);
      g.strokeStyle = c; for (let j = 0; j < 3; j++) { g.globalAlpha = [.95, .42, .22][j]; g.lineWidth = j ? .8 : 1.3; g.beginPath(); for (let x = 0; x <= W + step; x += step) x ? g.lineTo(x, at(x, j)) : g.moveTo(x, at(x, j)); g.stroke(); }
      g.fillStyle = "#f2fbff"; for (let n = 0; n < 5; n++) { const u = (time * (.05 + i * .006) + n / 5 + i * .137) % 1, side = (n + i) % 2 ? 1 : -1, x = x0 + side * (R + u * (W / 2 - R)); g.globalAlpha = Math.sin(Math.PI * u) ** .5; g.beginPath(); g.arc(x, at(x, 0), 1.5 + loud * 2, 0, 7); g.fill(); }
    });
    /* 가운데 작은 코텍스 */
    g.globalAlpha = 1; g.fillStyle = "#04070e"; g.beginPath(); g.arc(x0, y0, R, 0, 7); g.fill(); g.strokeStyle = "#57c8ff"; g.lineWidth = 1.6; g.stroke(); g.save(); g.clip();
    const bolt = (x, a, b, c, wide, alpha) => { g.strokeStyle = c; g.lineWidth = wide; g.globalAlpha = alpha; g.beginPath(); for (let i = 0; i <= 14; i++) { const s = i / 14, q = Math.sin(s * 9 + time * 5 + x) * 4 + Math.sin(s * 23 - time * 8 + x * 3) * 2.6; i ? g.lineTo(x0 + x + (a - x) * s + q, y0 - R + b * s) : g.moveTo(x0 + x + q, y0 - R); } g.stroke(); };
    for (let i = 0; i < 4; i++) bolt((i - 1.5) * R * .5, (i - 1.5) * R * .7, R * 2, TONE[(i * 2 + 1) % 6], .8, .55); bolt(0, 0, R * 2, "#57c8ff", 5, .35 + loud * .4); bolt(0, 0, R * 2, "#fff", 1.6 + loud * 2.4, 1); g.restore();
    g.strokeStyle = "#57c8ff"; g.lineWidth = 1; for (let i = 0; i < 3; i++) { const a = time * (.5 + i * .3) * (i % 2 ? -1 : 1) + i * 2; g.globalAlpha = .7 - i * .15; g.beginPath(); g.arc(x0, y0, R + 7 + i * 6 + beat * 8, a, a + 1.5 + loud * 2); g.stroke(); }
    g.globalAlpha = 1;
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; box.hidden = true; on = 0; }
  /* 상태를 새로 받을 때마다 */
  function poll() {
    const v = data && data.voice_state, live = v && v.state !== "idle" && here(); if (live) { until = Date.now() + 6000; if (box.hidden) { box.hidden = false; box.style.opacity = calm.matches ? 1 : 0; last = 0; } if (!raf && !calm.matches) raf = requestAnimationFrame(frame); }
    if (box.hidden) return; if (!live && calm.matches && Date.now() > until || !here()) return stop();
    const talk = data.status && data.status.talk || [], line = talk.filter((x) => x.who === (v.state === "think" ? "me" : "jarvis")).pop(); $("aura-state").textContent = v.state === "idle" ? "자비스" : LABEL[v.state]; $("aura-text").textContent = v.state === "listen" ? v.me || "말씀하세요" : line ? line.text : "";
  }
  say.addEventListener("click", () => go("voice"));
  /* 말로 화면을 바꿨을 때 훑고 지나가는 빛 */
  function sweep() { if (calm.matches) return; const s = $("sweep"); s.hidden = false; s.style.animation = "none"; void s.offsetWidth; s.style.animation = ""; }
  $("sweep").addEventListener("animationend", () => { $("sweep").hidden = true; });
  return { poll, sweep, get on() { return !!raf; } };
})();
/* 기능끼리 잇는 신경: 오늘 화면의 카드 사이, 기능 목록의 관련 기능 사이로 신호가 흐르고, 다른 기능으로 옮겨 갈 때 신호가 날아감.
   기능 화면마다 위쪽에 '이어진 기능' 을 놓음. 어떤 기능이 이어지는지는 Lab.KIN 에. */
const Nerve = (() => {
  const canvas = $("nerve"), g = canvas.getContext("2d"), calm = matchMedia("(prefers-reduced-motion: reduce)"), HUE = ["#33d6ff", "#ffb04a", "#48e07c", "#7d6bff", "#ff5a7a", "#d65cff"];
  const TODAY = [["#t-news > :nth-child(1)", "#deck"], ["#t-news > :nth-child(2)", "#ddays > :first-child"], ["#deck", ".focus"], ["#ddays > :first-child", ".focus"], ["#ddays > :nth-child(2)", ".sky"], [".focus", ".sky"], [".focus", ".recent"], [".sky", ".recent"]];
  let raf = 0, last = 0, time = 0, touched = 0, beam = null, pressed = [0, 0, 0], held = "", cur = "", turned = 0, W = 0, H = 0, P = 1, lit = [];
  const mid = (a, b, c, d) => (Math.max(a, c) + Math.min(b, d)) / 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /* 두 상자에서 서로 가장 가까운 테두리 자리 */
  function ends(a, b) {
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 24) { const x = mid(a.left, a.right, b.left, b.right), down = a.top < b.top; return [[x, down ? a.bottom : a.top], [x, down ? b.top : b.bottom], 1]; }
    if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 16) { const y = mid(a.top, a.bottom, b.top, b.bottom), right = a.left < b.left; return [[right ? a.right : a.left, y], [right ? b.left : b.right, y], 0]; }
    const right = a.left < b.left, down = a.top < b.top; return [[right ? a.right - 30 : a.left + 30, down ? a.bottom : a.top], [right ? b.left + 30 : b.right - 30, down ? b.top : b.bottom], 1];
  }
  const curve = (p, q, tall) => { const d = (tall ? q[1] - p[1] : q[0] - p[0]) * .5; return tall ? [p, [p[0], p[1] + d], [q[0], q[1] - d], q] : [p, [p[0] + d, p[1]], [q[0] - d, q[1]], q]; };
  const at = ([a, b, c, d], t) => { const u = 1 - t; return [0, 1].map((i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]); };
  /* 둥근 상자의 둘레를 따라 걷기: 시작 자리에서 s 만큼 */
  function round(r, from, s) {
    const k = Math.min(26, r.height / 2, r.width / 2), w = r.width - 2 * k, h = r.height - 2 * k, q = Math.PI * k / 2, all = 2 * (w + h) + 4 * q;
    const start = Math.abs(from[1] - r.top) < 2 ? from[0] - r.left - k : Math.abs(from[0] - r.right) < 2 ? w + q + from[1] - r.top - k : Math.abs(from[1] - r.bottom) < 2 ? w + h + 2 * q + r.right - k - from[0] : 2 * w + h + 3 * q + r.bottom - k - from[1]; let d = ((start + s) % all + all) % all;
    const arc = (x, y, a) => [x + Math.cos(a) * k, y + Math.sin(a) * k];
    if (d < w) return [r.left + k + d, r.top]; d -= w; if (d < q) return arc(r.right - k, r.top + k, -Math.PI / 2 + d / k); d -= q; if (d < h) return [r.right, r.top + k + d]; d -= h; if (d < q) return arc(r.right - k, r.bottom - k, d / k); d -= q;
    if (d < w) return [r.right - k - d, r.bottom]; d -= w; if (d < q) return arc(r.left + k, r.bottom - k, Math.PI / 2 + d / k); d -= q; if (d < h) return [r.left, r.bottom - k - d]; d -= h; return arc(r.left + k, r.top + k, Math.PI + d / k);
  }
  const spot = (p, r, c, a = 1) => { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); };
  function path(c, color, wide, a) { g.globalAlpha = a; g.strokeStyle = color; g.lineWidth = wide; g.beginPath(); g.moveTo(...c[0]); g.bezierCurveTo(...c[1], ...c[2], ...c[3]); g.stroke(); }
  function trail(where, color, a) { for (let i = 0; i < 16; i++) { const p = where(i); p && spot(p, i ? 1.5 * (1 - i / 18) : 2.3, i ? color : "#f4fcff", a * (1 - i / 16)); } }
  function today() {
    TODAY.forEach(([a, b], i) => {
      const x = document.querySelector("#today " + a), y = document.querySelector("#today " + b); if (!x || !y || !x.offsetParent || !y.offsetParent) return;
      const r = x.getBoundingClientRect(), q = y.getBoundingClientRect(), [p, e, tall] = ends(r, q), c = curve(p, e, tall), color = HUE[i % 6], t = (time / 4.6 + i * .377) % 1; if (Math.hypot(p[0] - e[0], p[1] - e[1]) > 260) return;
      path(c, color, 1.4, .85); spot(p, 2.6, color); spot(e, 2.6, color);
      if (!calm.matches) trail((n) => { const u = t - n * .006; if (u < 0 || u > 1) return null; return u < .42 ? round(r, p, (u - .42) * 620) : u < .56 ? at(c, (u - .42) / .14) : round(q, e, (u - .56) * 620); }, color, Math.min(1, t * 8, (1 - t) * 8));
    });
  }
  function lab(t) {
    const tiles = [...document.querySelectorAll("#hub [data-kin]")]; if (!tiles.length) return;
    if (!held && (!cur || t - turned > 3200)) { const seen = tiles.filter((e) => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < H; }); cur = (seen[Math.floor(time * 7.3) % Math.max(1, seen.length)] || tiles[0]).dataset.kin; turned = t; }
    const from = tiles.find((e) => e.dataset.kin === (held || cur)); if (!from) return; const near = Lab.kin(from.dataset.kin).map((i) => tiles.find((e) => e.dataset.kin === i.id)).filter(Boolean), now = [from, ...near]; if (now.some((e, i) => e !== lit[i]) || now.length !== lit.length) { lit.forEach((e) => e.classList.remove("lit")); now.forEach((e) => e.classList.add("lit")); lit = now; }
    const r = from.getBoundingClientRect(), grow = held || calm.matches ? 1 : clamp((t - turned) / 500, 0, 1);
    if (W > 720) near.forEach((e, i) => { const [p, q, tall] = ends(r, e.getBoundingClientRect()), c = curve(p, q, tall), color = HUE[i % 6]; path(c, color, 1.5, .9 * grow); spot(p, 3, color, grow); spot(q, 3, color, grow); if (!calm.matches) for (const k of [0, .5]) { const u = (time * .55 + k + i * .2) % 1; trail((n) => u - n * .012 > 0 ? at(c, u - n * .012) : null, color, grow * Math.sin(Math.PI * u) ** .5); } });
  }
  function fly(t) {                                            // 누른 곳에서 새 화면의 제목으로 날아가는 신호
    const u = (t - beam.t) / 520; if (u > 1.5) { beam = null; return; } const c = curve(beam.from, beam.to, Math.abs(beam.to[1] - beam.from[1]) > Math.abs(beam.to[0] - beam.from[0])), e = 1 - (1 - Math.min(1, u)) ** 3;
    path(c, "#33d6ff", 1.3, .5 * Math.max(0, 1 - u / 1.5)); if (u < 1) trail((n) => at(c, Math.max(0, e - n * .022)), "#33d6ff", 1); else { g.globalAlpha = (1.5 - u) * 2; g.strokeStyle = "#8fe6ff"; g.lineWidth = 1.4; g.beginPath(); g.arc(beam.to[0], beam.to[1], 6 + (u - 1) * 90, 0, 7); g.stroke(); }
  }
  function frame(t) {
    raf = requestAnimationFrame(frame); const live = screen === "today" || screen === "lab"; if (!live && !beam || document.hidden) return stop();
    if (t - last < (beam || t - touched < 4000 ? Pace.busy : Pace.battery ? 62 : 32)) return; const dt = Math.min(.08, (t - last) / 1000); last = t; time += dt;
    const w = innerWidth, h = innerHeight, p = Math.min(2, devicePixelRatio || 1); if (w !== W || h !== H || p !== P) { W = w; H = h; P = p; canvas.width = w * p; canvas.height = h * p; }
    g.setTransform(P, 0, 0, P, 0, 0); g.clearRect(0, 0, W, H); if (screen === "today") today(); else if (screen === "lab") lab(t); if (beam) fly(t);
    if (calm.matches && !beam || t - touched > 45000 && !beam) { cancelAnimationFrame(raf); raf = 0; }      // 오래 두면 선만 남기고 쉼
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); lit.forEach((e) => e.classList.remove("lit")); lit = []; cur = ""; }
  function run() { touched = performance.now(); if (!raf && !document.hidden) raf = requestAnimationFrame(frame); }
  addEventListener("pointerdown", (e) => { pressed = [e.clientX, e.clientY, performance.now()]; run(); }, { capture: true, passive: true });
  for (const n of ["pointermove", "resize"]) addEventListener(n, () => (screen === "today" || screen === "lab") && run(), { passive: true });
  document.addEventListener("scroll", () => (screen === "today" || screen === "lab") && run(), { capture: true, passive: true });
  document.addEventListener("visibilitychange", run);
  $("hub").addEventListener("pointerover", (e) => { const b = e.target.closest("[data-kin]"); held = b ? b.dataset.kin : ""; }); $("hub").addEventListener("pointerleave", () => { held = ""; turned = performance.now(); });
  $("hub").addEventListener("focusin", (e) => { held = e.target.dataset.kin || ""; }); $("hub").addEventListener("focusout", () => { held = ""; });
  /* 화면을 옮길 때마다 */
  const chips = el("nav", "kin"); chips.setAttribute("aria-label", "이어진 기능");
  function move(name, was) {
    const head = $(name).querySelector(":scope > header"), kin = ["today", "voice", "lab", "brain", "war"].includes(name) || !head ? [] : Lab.kin(name); chips.remove();
    if (kin.length) { chips.replaceChildren(el("small", "", "이어진 기능"), ...kin.map((i) => { const b = el("button", "", ""); b.type = "button"; b.append(icon(i.ic), i.name); b.addEventListener("click", i.run); return b; })); head.after(chips); }
    if (was && was !== name && !calm.matches) { const title = ($(name).querySelector("h1") || $(name)).getBoundingClientRect(), side = document.querySelector('.rail [aria-current="page"]').getBoundingClientRect(), fresh = performance.now() - pressed[2] < 700; beam = { t: performance.now(), from: fresh ? pressed.slice(0, 2) : [side.left + side.width / 2, side.top + side.height / 2], to: [title.left + Math.min(title.width, 260) / 2, title.top + Math.min(title.height, 60) / 2] }; }
    run();
  }
  /* 자비스가 스스로 누를 때: 화면 아래 코어에서 그 단추로 신호가 날아감 */
  function reach(x, y) { if (calm.matches) return; beam = { t: performance.now(), from: [innerWidth / 2, innerHeight - 92], to: [x, y] }; run(); }
  return { move, run, reach, get on() { return !!raf; } };
})();
