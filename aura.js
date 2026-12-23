"use strict";
/* 메인(오늘) 화면의 음성 효과: 자비스가 듣고 생각하고 말하는 동안 화면 아래에 작은 코텍스와 신경 물결이 뜨고, 테두리와 행성이 목소리에 맞춰 움직임.
   평소에는 아무것도 그리지 않음. app.js 의 data, screen, voiceNow, LABEL 을 씀. */
const Aura = (() => {
  const box = $("aura"), canvas = $("aura-wave"), say = $("aura-say"), g = canvas.getContext("2d"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  const TONE = ["#ff5a4e", "#ffb04a", "#48e07c", "#33d6ff", "#7d6bff", "#d65cff"], MOOD = { idle: [0, .5], listen: [.34, 1], think: [.24, 2.6], speak: [.42, 1.5] };      // 물결 높이, 빠르기
  let raf = 0, last = 0, time = 0, on = 0, amp = 0, pace = 1, loud = 0, was = 0, beat = 0, until = 0, state = "idle", W = 0, H = 0, P = 1;
  const wave = (x, k) => Math.sin(Math.PI * x) ** 1.4 * (Math.sin(x * (9 + k * 1.7) + time * (1.1 + k * .23) + k) + .55 * Math.sin(x * (21 - k * 2) - time * (1.7 + k * .1) + k * 2.1) + .3 * Math.sin(x * 47 + time * 3.1 + k * 4) * loud * 2);
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < Pace.busy) return;
    const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; time += dt * pace;
    const v = voiceNow(), live = screen === "today" && (v.state !== "idle" || Date.now() < until); if (v.state !== "idle") { state = v.state; until = Date.now() + 6000; } else state = "idle";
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
    const v = data && data.voice_state, live = v && v.state !== "idle" && screen === "today"; if (live) { until = Date.now() + 6000; if (box.hidden) { box.hidden = false; box.style.opacity = calm.matches ? 1 : 0; last = 0; } if (!raf && !calm.matches) raf = requestAnimationFrame(frame); }
    if (box.hidden) return; if (!live && calm.matches && Date.now() > until || screen !== "today") return stop();
    const talk = data.status && data.status.talk || [], line = talk.filter((x) => x.who === (v.state === "think" ? "me" : "jarvis")).pop(); $("aura-state").textContent = v.state === "idle" ? "자비스" : LABEL[v.state]; $("aura-text").textContent = v.state === "listen" ? "말씀하세요" : line ? line.text : "";
  }
  say.addEventListener("click", () => go("voice"));
  /* 말로 화면을 바꿨을 때 훑고 지나가는 빛 */
  function sweep() { if (calm.matches) return; const s = $("sweep"); s.hidden = false; s.style.animation = "none"; void s.offsetWidth; s.style.animation = ""; }
  $("sweep").addEventListener("animationend", () => { $("sweep").hidden = true; });
  return { poll, sweep, get on() { return !!raf; } };
})();
