"use strict";
/* 뉴런 은하: 자비스의 기억·기록·지식을 하나의 거대한 데이터베이스 지도로 봄.
   가운데 코어에서 축삭이 뻗어 갈래(원통=데이터베이스)로, 갈래에서 가지돌기가 뻗어 항목(점)으로 이어지고 빛의 신호가 오감.
   자료는 은하와 같은 /api/space 와 지금 상태(data)에서 읽음. 그림은 WebGL2 하나로 그려 윈도우·macOS·폰의 브라우저에서 똑같이 돎. */
const Brain = (() => {
  const canvas = $("brain-gl"), top = $("brain-top"), g = top.getContext("2d"), small = matchMedia("(max-width: 720px)").matches, calm = matchMedia("(prefers-reduced-motion: reduce)");
  const FONT = '"Noto Sans KR", "Segoe UI Variable Display", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', FULL = small ? 2950 : 2500;
  let art = null, broken = false, data_ = null, nodes = [], hubs = [], links = [], mesh = [], byId = new Map(), picked = null, over = null, hits = null, echo = null, raf = 0, nap = 0, last = 0, clock = 0, flow = 0, fire = 0, W = 0, H = 0, mid = [0, 0], midAim = [0, 0], focal = 900, V = null, touched = 0, timer = 0, drawn = 0, fresh = true, asking = null, heardAt = "", flown = null, trail = [];
  const cam = { yaw: .7, pitch: 1.05, far: 5200, x: 0, y: 0, z: 0 }, aim = { yaw: .5, pitch: .50, far: FULL, x: 0, y: 0, z: 0 }, vel = { yaw: 0, pitch: 0, far: 0, x: 0, y: 0, z: 0, m0: 0, m1: 0 }, fling = [0, 0], now = { spin: .02, rate: .16, dens: .22, glow: 1, low: 0, mid: 0, high: 0 }, points = new Map();
  let drag = null, pinch = null;
  /* 상태마다: 도는 빠르기, 신호 빠르기, 신호 빈도, 밝기 */
  const MOOD = { idle: [.018, .15, .20, .92], listen: [.045, .26, .40, 1.10], think: [.13, .62, .85, 1.22], speak: [.06, .38, .58, 1.18] };
  const HUE = { memory: [1.0, .72, .32], record: [.40, .66, 1.0], todo: [.46, .92, .74], dday: [1.0, .55, .46], study: [.95, .62, .86], mission: [1.0, .64, .40], project: [.62, .80, .96], radar: [.52, .86, .92], app: [.70, .74, .84] };
  const VIVID = [[1, .24, .20], [.52, .36, 1], [.20, .95, .42], [1, .52, .16], [.12, .84, .95], [.86, .28, 1], [.26, .52, 1], [1, .76, .22], [1, .30, .58]];      // 코텍스처럼 갈래마다 또렷한 빛깔
  const button = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; }, said = (e) => toast(e.detail || "하지 못했어요");
  const css = (c) => `rgb(${c.map((v) => Math.round(255 * (.16 + .84 * Math.min(1, v) ** .7)))})`, wake = () => { touched = performance.now(); if (raf === -1) next(0); };
  const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(977), ball = (r) => { const z = rnd() * 2 - 1, a = rnd() * 6.2832, q = Math.sqrt(1 - z * z), k = r * (.55 + .45 * Math.cbrt(rnd())); return [q * Math.cos(a) * k, z * k * .8, q * Math.sin(a) * k]; };
  const tokens = (t) => new Set((String(t).toLowerCase().match(/[가-힣]{2,}|[a-z]{3,}/g) || []).map((w) => w.length > 2 ? w.replace(/(에서|으로|에게|이랑|하고|이|가|을|를|은|는|의|에|도|와|과|로)$/, "") : w).filter((w) => w.length > 1));

  /* ---------- 자료를 신경망으로 ---------- */
  function weave() {
    const old = picked && picked.key, sets = [], mem = (data && data.status && data.status.memory) || [];
    if (mem.length) sets.push({ id: "memory", name: "기억", about: "자비스가 나에 대해 기억하는 것", color: HUE.memory, items: mem.map((m) => ({ key: "m" + m.id, name: m.text, info: m.date ? `${m.date} 에 기억함` : "", go: "memory" })) });
    const days = {}; for (const r of data_.records || []) (days[r.day] = days[r.day] || []).push(r);
    Object.keys(days).sort().reverse().forEach((d, i) => sets.push({ id: "record" + i, name: `기록 · ${["오늘", "어제"][i] && days[d][0].ago < 2 ? ["오늘", "어제"][days[d][0].ago] : `${+d.slice(5, 7)}월 ${+d.slice(8)}일`}`, about: "이날 한 일, 나눈 말, 본 창", color: HUE.record, items: days[d].map((r, k) => ({ key: "r" + d + k, name: r.text, info: `${r.kind} · ${r.at}`, go: "log" })) }));
    for (const m of data_.more) if (m.id !== "memory") sets.push({ id: m.id, name: m.name, about: m.about, color: HUE[m.id] || HUE.app, items: m.items.map((x, k) => ({ key: m.id + k + x.name, name: x.name, info: x.info, go: x.go })) });
    const inner = sets.length;
    data_.topics.forEach((t, i) => { const h = (190 + i * 47) % 360 / 60, f = (k) => { const v = (k + h) % 6; return (.34 + .66 * Math.max(0, Math.min(1, Math.min(v, 4 - v)))) ** 1.6; }; sets.push({ id: "t" + i, name: t.name, about: t.about, color: [f(3) * .8 + .1, f(5) * .8 + .14, f(1) * .8 + .2], items: data_.docs.filter((d) => d.topic === i).map((d) => ({ key: "d" + d.id, doc: d, name: d.name, info: `${d.kind} · ${d.chars.toLocaleString()}자`, words: d.keys })) }); });
    nodes = []; hubs = []; links = []; byId = new Map();
    const core = { key: "core", name: "자비스", core: true, x: 0, y: 0, z: 0, size: 58, color: [.30, .70, 1], links: [], about: "모든 기억과 기록이 모이는 곳" }; nodes.push(core);
    const tie = (a, b, w, kind) => { const l = { a, b, w, kind, hot: 0 }; links.push(l); a.links.push(l); b.links.push(l); };
    sets.filter((s) => s.items.length).forEach((s, i, all) => { s.color = VIVID[i % VIVID.length];
      const out = i >= inner ? 1 : 0, k = out ? i - inner : i, n = out ? all.length - inner : inner, r = out ? 520 + 520 * (k + .5) / n : 235 + 215 * (k + .5) / n, w = (out ? Math.log(r / 90) * 3.0 + (k % 2) * Math.PI : k * 2.399963 + .4), lift = Math.sin(i * 2.3) * (out ? 150 : 105);
      const hub = { key: "h" + s.id, id: s.id, name: s.name, about: s.about, hub: true, color: s.color, x: Math.cos(w) * r, y: lift, z: Math.sin(w) * r, size: 11 + Math.cbrt(s.items.length) * 2.4, links: [], items: [] }; nodes.push(hub); hubs.push(hub); tie(core, hub, 1, 0);
      const wide = 36 + Math.cbrt(s.items.length) * 21;
      hub.items = s.items.slice(0, 130).map((it) => { const p = ball(wide), n_ = { ...it, hubOf: hub, color: s.color, x: hub.x + p[0], y: hub.y + p[1], z: hub.z + p[2], size: it.doc ? 2.3 + Math.min(2.2, Math.log10(1 + it.doc.chars / 700)) : 3.6, links: [], words: new Set([...(it.words || []), ...tokens(it.name)]) }; nodes.push(n_); if (it.doc) byId.set(it.doc.id, n_); tie(hub, n_, .5, 1); return n_; });
    });
    for (const [a, b, w] of data_.links) { const x = byId.get((data_.docs[a] || {}).id), y = byId.get((data_.docs[b] || {}).id); if (x && y) tie(x, y, w, 2); }
    /* 기억·기록과 문서가 같은 낱말을 쓰면 시냅스로 이음 */
    const index = new Map(); for (const n of byId.values()) for (const w of n.words) index.set(w, [...(index.get(w) || []), n]);
    for (const n of nodes) if (n.words && !n.doc) { const score = new Map(); for (const w of n.words) { const l = index.get(w); if (l && l.length < 40) for (const m of l) score.set(m, (score.get(m) || 0) + 1 / Math.sqrt(l.length)); } [...score].sort((a, b) => b[1] - a[1]).slice(0, 2).forEach(([m, s]) => tie(n, m, Math.min(.9, .3 + s * .4), 3)); }
    links = links.slice(0, 2400); picked = old ? nodes.find((n) => n.key === old) || null : null; hits = null; echo = null;
    $("brain-sum").textContent = `기억과 기록, 지식 ${nodes.length - hubs.length - 1}개가 시냅스 ${links.length}개로 이어져 있어요`;
    /* 코텍스 형식: 한 갈래의 항목끼리 가까운 것 넷을 가는 선으로 잇고, 코어에서 신경 가지가 뻗음. 자리는 바뀌지 않으므로 한 번만 만듦 */
    mesh = []; for (const h of hubs) h.items.forEach((a, i) => h.items.map((b, j) => [(a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2, j]).sort((p, q) => p[0] - q[0]).slice(1, 5).forEach(([, j]) => { const b = h.items[j]; if (j > i || (i + j) % 3 === 0) mesh.push(a.x, a.y, a.z, b.x, b.y, b.z, ...h.color, 0, 0, i % 7, 0); }));
    for (let i = 0; i < (small ? 34 : 70); i++) { const p = [i * 2.399963, 420 + (i * 137 % 100) * 7.5, ((i * 61 % 100) / 100 - .5) * 1.5, i * 1.7, ((i * 83 % 100) / 100 - .5) * 620]; for (let j = 0; j < 30; j++) mesh.push(...p, 0, .34, .70, 1, j / 30, (j + 1) / 30, i, 1); for (let j = 0; j < 3; j++) mesh.push(...p, j / 3 + (i * 29 % 100) / 500, .88, .97, 1, 0, 0, i, 2); }
    art && art.wire();
  }

  /* ---------- 그림 ---------- */
  function Paint() {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" }); if (!gl) return null;
    const kit = GLKit(gl), { program, target, full, QUAD, NOISE, TONE } = kit, DOTS = small ? 26000 : 82000, MIST = small ? 260 : 620;
    const PROJ = `uniform mat4 view; uniform vec2 half_, mid; uniform float focal, dpr, time, flow; vec4 eye(vec3 v) { float d = -v.z; return vec4(v.xy * focal / half_ + mid * d, (d * 12000.5 - 2.0 * 12000.0 * .5) / 11999.5, d); }`;
    /* 은하 입자: 두 팔 + 헤일로 + 가운데. 자리와 색만 두고 움직임은 셰이더에서 */
    const dots = new Float32Array(DOTS * 8), bell = () => rnd() + rnd() + rnd() - 1.5;
    for (let i = 0; i < DOTS; i++) { const k = rnd(); let r, w, y, c, l; if (k < .20) { r = 26 + 210 * rnd() ** 1.6; w = rnd() * 6.283; y = bell() * 60 * Math.exp(-r / 190); c = [1, .70 + rnd() * .2, .42 + rnd() * .3]; l = .55; } else if (k < .86) { r = 130 + 1080 * rnd() ** .82; w = Math.log(r / 90) * 3.0 + (rnd() < .5 ? 0 : Math.PI) + bell() * (.30 + .10 * rnd()) + (rnd() < .2 ? 1.5 : 0); y = bell() * (26 + r * .055); const q = rnd(); c = q < .5 ? [.42, .62, 1] : q < .8 ? [.66, .48, 1] : q < .93 ? [.95, .50, .74] : [.55, .92, .95]; l = .42 + .6 * rnd() ** 4; } else { r = 300 + 1500 * rnd(); w = rnd() * 6.283; y = bell() * 520; c = [.62, .72, .92]; l = .20; } dots.set([r, w, y, l * (.5 + rnd()), ...c, rnd()], i * 8); }
    const mist = new Float32Array(MIST * 8); for (let i = 0; i < MIST; i++) { const mid_ = i < MIST * .22, r = mid_ ? 30 + 190 * rnd() : 170 + 980 * rnd() ** .85, w = mid_ ? rnd() * 6.283 : Math.log(r / 90) * 3.0 + (rnd() < .5 ? 0 : Math.PI) + bell() * .28, q = rnd(), c = mid_ ? [1, .62, .34] : q < .5 ? [.22, .42, 1] : q < .82 ? [.52, .26, .95] : [.90, .28, .58]; mist.set([r, w, bell() * (mid_ ? 40 : 55), mid_ ? 80 + rnd() * 80 : 90 + rnd() * 130, ...c.map((v) => v * (mid_ ? .030 : .021)), rnd()], i * 8); }
    const buf = (d, sizes, dyn, each) => { const vao = gl.createVertexArray(), b = gl.createBuffer(), stride = sizes.reduce((a, x) => a + x) * 4; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); let o = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, o); gl.vertexAttribDivisor(i, each || 0); o += n * 4; }); return { vao, b }; };
    const dotB = buf(dots, [4, 4]), mistB = buf(mist, [4, 4]), NODES = 1500, LINKS = 2400, nodeD = new Float32Array(NODES * 12), nodeB = buf(nodeD, [4, 4, 4], true, 1), linkD = new Float32Array(LINKS * 11), linkB = buf(linkD, [3, 3, 4, 1], true, 1);
    const SWIRL = `vec3 place(vec4 a, float id) { float w = a.y + flow * 26.0 / (a.x * .35 + 60.0); vec3 p = vec3(cos(w) * a.x, a.z, sin(w) * a.x); return p + vec3(sin(p.z * .011 + time * .23 + id * 6.0), sin(p.x * .013 + time * .31 + id * 9.0) * .8, cos(p.y * .017 + time * .27 + id * 4.0)) * (5.0 + a.x * .012); }`;
    const dotP = program(`layout(location=0) in vec4 a; layout(location=1) in vec4 b; ${PROJ} ${SWIRL} uniform float glow, high; out vec3 c; void main() { vec4 v = view * vec4(place(a, b.w), 1); gl_Position = eye(v.xyz); float d = -v.z; c = b.rgb * a.w * glow * clamp(900.0 / d, .30, 1.6) * smoothstep(8.0, 90.0, d) * (.80 + .20 * sin(time * (1.0 + b.w * 4.0) + b.w * 60.0) + high * step(.92, b.w) * 3.0); gl_PointSize = dpr * clamp(.95 + 130.0 / d, 1.0, 2.4); }`, "in vec3 c; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.0; o = vec4(c * smoothstep(1.0, .1, d), 1); }");
    const mistP = program(`layout(location=0) in vec4 a; layout(location=1) in vec4 b; ${PROJ} ${SWIRL} uniform float glow; out vec3 c; flat out vec4 s; void main() { vec4 v = view * vec4(place(vec4(a.xyz, 0), b.w), 1); gl_Position = eye(v.xyz); float px = a.w * focal / 3.0 / max(-v.z, 1.0); gl_PointSize = clamp(px, 1.0, 300.0); c = b.rgb * glow * smoothstep(40.0, 260.0, -v.z) * smoothstep(300.0, 150.0, px); float w = b.w * 6.283 + flow * .1, k = floor(b.w * 3.99); s = vec4(cos(w), sin(w), mod(k, 2.0) * .5, floor(k / 2.0) * .5); if (px > 300.0) gl_Position = vec4(2, 2, 2, 1); }`, "uniform sampler2D cloud; in vec3 c; flat in vec4 s; out vec4 o; void main() { vec2 p = gl_PointCoord - .5; if (dot(p, p) > .25) discard; p = vec2(p.x * s.x - p.y * s.y, p.x * s.y + p.y * s.x); o = vec4(c * texture(cloud, (p + .5) * .5 + s.zw).r, 1); }");
    const smoke = target(256, 256, { hdr: false }), smokeP = program(QUAD, `in vec2 uv; out vec4 o; ${NOISE} void main() { vec2 cell = floor(uv * 2.0), p = fract(uv * 2.0) - .5; vec3 q = vec3(p * 5.0, 1.3 + cell.x * 11.0 + cell.y * 23.0); float w = fbm(q + 2.2 * vec3(fbm(q + 5.1, 4), fbm(q + 9.7, 4), 0), 6); o = vec4(vec3(smoothstep(.5, .06, length(p)) * smoothstep(.28, .78, w) * 1.5), 1); }`);
    /* 신경 섬유: 곧은 선이 아니라 구불거리는 가지, 그 위를 달리는 신호 */
    const linkP = program(`layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in vec4 tone; layout(location=3) in float kind; ${PROJ} uniform float hotAll; out vec3 c; out vec2 w; flat out float id, k, hot; out float dist;
      vec3 way(float t) { vec3 d = b - a; float l = length(d), s = fract(tone.w * 7.31); vec3 n = normalize(cross(d, vec3(s - .4, 1.0, fract(s * 5.7) - .5))), m = cross(d / l, n); float env = sin(t * 3.14159); return a + d * t + (n * (sin(t * 5.0 + s * 20.0) * .055 + sin(t * 13.0 + s * 47.0 + time * .25) * .020) + m * (cos(t * 6.0 + s * 33.0) * .050 + sin(t * 17.0 + s * 9.0) * .014)) * l * env + vec3(0, (kind < .5 ? .10 : .03) * l * env * sign(s - .5), 0); }
      void main() { float t = float(gl_VertexID >> 1) / 44.0, side = float(gl_VertexID & 1) * 2.0 - 1.0; hot = floor(tone.w) / 100.0; vec4 v = view * vec4(way(t), 1), p = eye(v.xyz), q = eye((view * vec4(way(t + .02), 1)).xyz); vec2 dir = normalize((q.xy / q.w - p.xy / p.w) * half_ + 1e-5); float wide = (kind < .5 ? 1.9 : 1.15) + hot * 1.2; p.xy += vec2(-dir.y, dir.x) * side * wide * dpr / half_ * p.w; gl_Position = p.w < .6 || q.w < .6 ? vec4(2, 2, 2, 1) : p; c = tone.rgb; w = vec2(t, side); id = fract(tone.w * 13.17); k = kind; dist = -v.z; }`,
      `in vec3 c; in vec2 w; flat in float id, k, hot; in float dist; uniform float fire, dens, glow, focus; out vec4 o; float h(float n) { return fract(sin(n * 91.345 + id * 47.12) * 4375.85); }
      void main() { float soft = exp(-w.y * w.y * 3.4), base = (k < .5 ? .16 : k < 1.5 ? .075 : k < 2.5 ? .045 : .085) * mix(1.0, .22, focus) + hot * .34, near = clamp(1100.0 / dist, .45, 1.30), run = fire * (.55 + id * .8) + id * 9.0, n = floor(run), t = fract(run), dirn = h(n + 5.0) < .5 ? w.x : 1.0 - w.x, d = t * 1.25 - dirn, on = step(h(n), dens + hot * .8 + (k < .5 ? .25 : 0.0));
        float pulse = on * (exp(-d * d * 1600.0) * 2.6 + step(0.0, d) * exp(-d * 13.0) * .55) * mix(1.0, .30, focus * (1.0 - hot)); vec3 light = mix(c, vec3(1.0, .96, .90), .55); o = vec4((c * base + light * pulse) * soft * near * glow * smoothstep(0.0, k < .5 ? .16 : .03, w.x) * smoothstep(1.0, .97, w.x), 1); }`);
    /* 항목(점), 갈래(원통), 코어 */
    const nodeP = program(`layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 s; ${PROJ} out vec2 q; flat out vec4 t, h; flat out float px; void main() { q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * (b.w > 1.5 ? 2.6 : b.w > .5 ? 2.4 : 3.4); vec4 v = view * vec4(a.xyz, 1); float d = max(-v.z, .6); px = a.w * focal / d; float r = a.w * max(px, s.w * dpr) / px; gl_Position = -v.z < .6 ? vec4(2, 2, 2, 1) : eye(v.xyz + vec3(q * r, 0)); px = max(px, s.w * dpr); t = b; h = s; }`,
      `in vec2 q; flat in vec4 t, h; flat in float px; uniform float time, glow, low, high, think; out vec4 o; ${NOISE} float ring(vec2 p, float y, float w) { vec2 e = vec2(p.x / .86, (p.y - y) / .26); return smoothstep(w, w * .3, abs(length(e) - 1.0)); }
      void main() { float d = length(q); vec3 c = vec3(0); if (t.w > 1.5) { float a = atan(q.y, q.x), fine = smoothstep(14.0, 60.0, px); if (d < 1.0) { float z = sqrt(1.0 - d * d), s = time * (.15 + think * .5); vec3 n = vec3(q, z); n.xz = vec2(n.x * cos(s) - n.z * sin(s), n.x * sin(s) + n.z * cos(s)); vec3 p = n * 2.3; float w = fbm(p + time * .10, 4), f = pow(1.0 - abs(2.0 * fbm(p * 1.4 + w * 2.6 - time * .07, 5) - 1.0), 7.0 - 3.0 * low), g = pow(1.0 - abs(2.0 * fbm(p * 3.1 + 7.0 + w, 4) - 1.0), 9.0); c = t.rgb * vec3(1.0, .78, .62) * (.04 + .55 * f) + vec3(.45, .64, 1.0) * g * (.55 + high) + t.rgb * pow(1.0 - z, 2.5) * .55; c *= .30; float seam = (fbm(vec3(q.y * 3.2, time * .5, 1.0), 4) - .47) * .62, w_ = abs(q.x - seam); c += (vec3(.88, .97, 1.0) * .030 / (w_ + .012) * smoothstep(.30, .0, w_) + t.rgb * .035 / (w_ + .05) * smoothstep(.5, .0, w_)) * smoothstep(1.0, .55, abs(q.y)) * (.55 + think * 1.1 + low * 1.8); }
            c += t.rgb * (smoothstep(.05, .0, abs(d - 1.0)) * .9 + exp(-max(d - 1.0, 0.0) * 9.0) * step(1.0, d) * .22 * (1.0 + low * 1.8)) + vec3(0); c *= smoothstep(2.6, 1.7, d); }
        else if (t.w > .5) { float big = smoothstep(4.0, 13.0, px), w = 2.6 / px + .03, y = 1.0; vec2 p = q; float body = step(abs(p.x), .86) * smoothstep(1.02, .96, abs(p.y) - .22 * sqrt(max(0.0, 1.0 - p.x * p.x / .74)) * step(0.0, -p.y) * 0.0); float lines = ring(p, .72, w * 1.6); for (int i = 0; i < 3; i++) { float yy = .72 - float(i + 1) * .48; lines = max(lines, ring(p, yy, w * 1.6) * step(p.y, yy + .02)); } lines = max(lines, smoothstep(w, w * .3, abs(abs(p.x) - .86)) * step(abs(p.y), .72)); float row = floor((.72 - p.y) / .48), cell = floor((p.x + .86) * 9.0), bit = step(.62, hash(vec3(cell, row, floor(time * 1.6 + hash(vec3(cell, row, h.z)) * 9.0) + h.z))) * step(abs(p.x), .74) * step(abs(p.y), .66) * smoothstep(.10, .06, abs(fract((.72 - p.y) / .48) - .62));      // 원통 안에서 깜박이는 자료
            vec3 db = t.rgb * (lines * .95 + bit * .60 + body * step(abs(p.y), .72) * .09) + vec3(1) * lines * .18; c = mix(t.rgb * (exp(-d * d * 2.4) * 1.5), db, big) + t.rgb * exp(-d * 4.0) * .16; c *= 1.0 + h.x * 1.1; }
        else { float big = smoothstep(5.0, 14.0, px); c = t.rgb * exp(-d * d * 5.5) * 1.25 + vec3(1) * exp(-d * d * 15.0) * .75; float r = smoothstep(.10, .03, abs(d - 1.45)) * step(.25, fract(atan(q.y, q.x) * .4774 + time * .05 + h.z)); c += t.rgb * r * big * .55 + t.rgb * smoothstep(.09, .02, abs(d - 1.9)) * h.x * .9; c *= smoothstep(3.4, 2.2, d) * (1.0 + h.x * 1.5); }
        o = vec4(c * h.y * glow, 1); }`);
    const deepP = program(QUAD, `uniform mat3 face; uniform vec2 half_, mid; uniform float focal; in vec2 uv; out vec4 o; ${NOISE} void main() { vec3 d = normalize(face * vec3((uv * 2.0 - 1.0 - mid) * half_ / focal, -1.0)), p = d * 1.9 + 12.0; float w = fbm(p, 4), a = fbm(p * 1.6 + w * 2.4, 5), b = fbm(p * 2.0 - w * 2.0 + 5.0, 4); o = vec4(vec3(.006, .014, .036) * smoothstep(.36, .8, a) + vec3(.020, .008, .034) * smoothstep(.46, .86, b) * .4 + vec3(.0006, .0010, .0022), 1); }`), copyP = program(QUAD, "uniform sampler2D tex; in vec2 uv; out vec4 o; void main() { o = vec4(texture(tex, uv).rgb, 1); }");
    const lastP = program(QUAD, `uniform sampler2D tex, soft, glow_; uniform float seed; in vec2 uv; out vec4 o; ${TONE} void main() { vec3 c = texture(tex, uv).rgb + texture(soft, uv).rgb + texture(glow_, uv).rgb * .07; vec2 v = uv - .5; c *= 1.0 - dot(v, v) * .75; o = vec4(film(c * 1.08) + grain(gl_FragCoord.xy + seed) / 170.0, 1); }`);
    let half = null, whole = null, deep = null, glow = null, P = 1, scale = 1, baked = false, w_ = 0, h_ = 0;
    function size(w, h, p) { if (w === w_ && h === h_ && p === P && whole) return; w_ = w; h_ = h; P = p; canvas.width = Math.round(w * p * scale); canvas.height = Math.round(h * p * scale); for (const t of [half, whole, deep, glow]) t && t.free(); whole = target(canvas.width, canvas.height); half = target(canvas.width / 3, canvas.height / 3); deep = target(canvas.width / 9, canvas.height / 9); glow = kit.bloom(canvas.width, canvas.height, 5); }
    /* 가는 그물, 신경 가지, 그 위를 달리는 둥근 신호: 화면 점 하나 굵기 */
    const meshB = buf(new Float32Array(13), [3, 3, 3, 4], false, 1); let meshes = 0;
    const meshP = program(`layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in vec3 tint; layout(location=3) in vec4 m; ${PROJ} uniform float glow, focus, fire, low, think, talk; out vec2 at; flat out float len, wid; out vec3 c;
      vec3 curve(float t) { float an = a.x + a.z * t * t + .10 * sin(t * 7.0 + b.x), r = 46.0 + (a.y * (1.0 + low * .10 + talk * .08) - 46.0) * t; return vec3(cos(an) * r, b.y * t * t + sin(t * 6.0 + b.x + time * .6) * 24.0 * t * (1.0 + low), sin(an) * r); }
      vec3 live(vec3 p) { return p + 1.6 * sin(p.yzx * .09 + time * .8) * (1.0 + low * 3.0); }
      void main() { float s = fract(b.z + fire * .34 + m.z * .0); vec3 p = m.w < .5 ? live(a) : curve(m.w < 1.5 ? m.x : s), q = m.w < .5 ? live(b) : curve(m.w < 1.5 ? m.y : s); vec4 A = eye((view * vec4(p, 1)).xyz), B = eye((view * vec4(q, 1)).xyz); if (A.w < 4.0 || B.w < 4.0) { gl_Position = vec4(2, 2, 2, 1); return; }
        vec2 u = A.xy / A.w * half_, v = B.xy / B.w * half_, d = v - u; len = length(d); d = len > .01 ? d / len : vec2(1, 0); vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1); float far = clamp(1500.0 / A.w, .35, 1.0), t = m.w < 1.5 ? mix(m.x, m.y, k.x) : s; wid = dpr * (m.w < .5 ? .55 : m.w < 1.5 ? .80 - .30 * t : (1.5 + 1.5 * fract(m.z * .37)) * clamp(1700.0 / A.w, .6, 1.5) * (1.0 + low));
        float flash = exp(-pow((fract(m.z * .143 + a.x * .0017 + time * (.08 + .3 * think)) - .5) * 9.0, 2.0)); c = tint * glow * far * mix(1.0, .18, focus) * (m.w < .5 ? .52 + flash * (.8 + think) + low : m.w < 1.5 ? .62 * (1.0 - .6 * t) : 1.5 * sin(3.14159 * s)); float pad = wid + 1.5 * dpr; vec2 e = (k.x < .5 ? u : v) + d * (k.x * 2.0 - 1.0) * pad + vec2(-d.y, d.x) * (k.y * 2.0 - 1.0) * pad; at = vec2(k.x * len + (k.x * 2.0 - 1.0) * pad, (k.y * 2.0 - 1.0) * pad); gl_Position = vec4(e / half_, 0, 1); }`,
      "uniform float dpr; in vec2 at; flat in float len, wid; in vec3 c; out vec4 o; void main() { float d = length(vec2(at.x - clamp(at.x, 0.0, len), at.y)); o = vec4(c * (1.0 - smoothstep(max(wid - .7 * dpr, 0.0), wid + .7 * dpr, d)), 1); }");
    function wire() { gl.bindBuffer(gl.ARRAY_BUFFER, meshB.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW); meshes = mesh.length / 13; fill(); }
    function fill() {
      const focus = picked || hits || echo ? 1 : 0; let n = 0, m = 0;
      for (const a of nodes) { if (n >= NODES) break; const lit = a === picked || a === over ? 1 : hits ? (hits.has(a) ? 1 : 0) : echo && echo.has(a) ? .7 : 0, on = a.core || !focus || lit || (picked && !hits && (near.has(a))) || (echo && !hits && !picked); a.lit = (a.lit || 0) + (lit - (a.lit || 0)) * .16; a.show = (a.show ?? 1) + ((on ? 1 : hits || picked ? .16 : 1) - (a.show ?? 1)) * .14; nodeD.set([a.x, a.y, a.z, a.size * (1 + a.lit * (hits ? 1.1 : .35)) * (a.core ? 1 + now.low * .18 : 1), ...a.color, a.core ? 2 : a.hub ? 1 : 0, a.lit, a.show, (n * .37) % 1, a.core ? 10 : a.hub ? 3.4 : small ? 1.2 : 1.6], n++ * 12); }
      for (const l of links) { if (m >= LINKS) break; const want = picked && (l.a === picked || l.b === picked) ? 1 : hits && hits.has(l.a) && hits.has(l.b) ? .7 : echo && !picked && !hits && (echo.has(l.a) || echo.has(l.b)) && l.kind < 2 ? .5 : over && (l.a === over || l.b === over) ? .55 : 0; l.hot += (want - l.hot) * .13; const k = l.a.color, q = l.b.color, i = m * 11; linkD[i] = l.a.x; linkD[i + 1] = l.a.y; linkD[i + 2] = l.a.z; linkD[i + 3] = l.b.x; linkD[i + 4] = l.b.y; linkD[i + 5] = l.b.z; for (let c = 0; c < 3; c++) linkD[i + 6 + c] = (k[c] + q[c]) / 2; linkD[i + 9] = Math.round(l.hot * 100) + ((m * .6180339) % 1) * .98 + .01; linkD[i + 10] = l.kind; m++; }
      return [n, m];
    }
    function draw(cam_) {
      if (gl.isContextLost() || !whole) return false; if (!baked) { if (!kit.ready()) return false; baked = true; gl.disable(gl.BLEND); smoke.use(); smokeP(); full(); }
      const k = P * scale, m = cam_.view, u = { view: m, half_: [canvas.width / 2, canvas.height / 2], mid: cam_.mid, focal: cam_.focal * k, dpr: Math.max(.8, k), time: clock, flow, fire, glow: now.glow * (1 + now.low * .35), dens: now.dens + now.mid * .5, low: now.low, high: now.high, think: now.think || 0, focus: cam_.focus }, [n, l] = fill();
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); deep.use(); deepP({ ...u, face: [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]] }); full(); half.use(); copyP({ tex: deep.tex }); full();
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); mistP({ ...u, cloud: smoke.tex, glow: u.glow * .38 * (1 - .45 * cam_.focus) }); gl.bindVertexArray(mistB.vao); gl.drawArrays(gl.POINTS, 0, MIST);
      whole.use(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); dotP({ ...u, glow: u.glow * (1 - .5 * cam_.focus) }); gl.bindVertexArray(dotB.vao); gl.drawArrays(gl.POINTS, 0, DOTS);
      linkP(u); gl.bindVertexArray(linkB.vao); gl.bindBuffer(gl.ARRAY_BUFFER, linkB.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, linkD.subarray(0, l * 11)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 90, l);
      if (meshes) { meshP({ ...u, talk: now.talk || 0 }); gl.bindVertexArray(meshB.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, meshes); }
      nodeP(u); gl.bindVertexArray(nodeB.vao); gl.bindBuffer(gl.ARRAY_BUFFER, nodeB.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, nodeD.subarray(0, n * 12)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      gl.disable(gl.BLEND); glow.run(whole, .42); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); lastP({ tex: whole.tex, soft: half.tex, glow_: glow.tex, seed: clock % 7 }); full(); return true;
    }
    return { gl, size, draw, wire, lighter() { if (scale < .45) return false; scale *= .8; const a = [w_, h_, P]; w_ = 0; size(...a); return true; }, get scale() { return scale; } };
  }
  let near = new Set();

  /* ---------- 카메라: 스프링 ---------- */
  function look() { const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), r = [cy, 0, -sy], u = [-sp * sy, cp, -sp * cy], b = [cp * sy, sp, cp * cy], e = [cam.x + b[0] * cam.far, cam.y + b[1] * cam.far, cam.z + b[2] * cam.far], d = (a) => a[0] * e[0] + a[1] * e[1] + a[2] * e[2]; V = { r, u, b, e, m: new Float32Array([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -d(r), -d(u), -d(b), 1]) }; }
  function project(s) { const x = s.x - V.e[0], y = s.y - V.e[1], z = s.z - V.e[2], d = -(x * V.b[0] + y * V.b[1] + z * V.b[2]); return d < 1 ? null : [W / 2 * (1 + mid[0]) + (x * V.r[0] + y * V.r[1] + z * V.r[2]) * focal / d, H / 2 * (1 - mid[1]) - (x * V.u[0] + y * V.u[1] + z * V.u[2]) * focal / d, focal / d, d]; }
  function mood(dt) {                                          // 듣기·생각·말하기와 목소리의 세기
    const v = (data && data.voice_state) || { state: "idle" }; let s = MOOD[v.state] ? v.state : "idle", band = [0, 0, 0];
    if (s === "speak" && v.bands) { const i = Math.floor((Date.now() / 1000 + offset - v.t) / .05); band = v.bands[i] || band; if (i >= v.bands.length) s = "idle"; }
    if (asking) s = "think";
    const k = 1 - Math.exp(-dt * 2.4), [a, b, c, d] = MOOD[s]; now.spin += (a - now.spin) * k; now.rate += (b - now.rate) * k; now.dens += (c - now.dens) * k; now.glow += (d - now.glow) * k; now.talk = (now.talk || 0) + ((s === "speak" ? 1 : 0) - (now.talk || 0)) * k; now.think = (now.think || 0) + ((s === "think" ? 1 : 0) - (now.think || 0)) * k;
    ["low", "mid", "high"].forEach((n, i) => { now[n] += (band[i] - now[n]) * (1 - Math.exp(-dt * (band[i] > now[n] ? 20 : 4))); });
    const label = { idle: "", listen: "듣는 중", think: "생각하는 중", speak: "말하는 중" }[s]; if ($("brain-state").textContent !== label) { $("brain-state").textContent = label; $("brain-state").hidden = !label; }
    return s;
  }
  function next(ms) { clearTimeout(nap); if (ms < 20) raf = requestAnimationFrame(frame); else { raf = -1; nap = setTimeout(() => { raf = requestAnimationFrame(frame); }, ms - 8); } }
  function rest() { clearTimeout(nap); raf > 0 && cancelAnimationFrame(raf); raf = 0; }
  function frame(t) {
    const busy = points.size || t - touched < 3000 || (data && data.voice_state && data.voice_state.state !== "idle") || asking, wait = busy ? Pace.busy : !document.hasFocus() ? 180 : t - touched > 60000 ? 110 : Pace.battery ? 62 : 33; next(wait); if (t - last < (wait < 20 ? wait : wait - 9)) return;
    const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; clock += dt; mood(dt); const move = calm.matches ? 0 : 1; flow += dt * now.spin * 30 * move; fire += dt * now.rate * move;
    if (!points.size) { aim.yaw += fling[0] * dt; aim.pitch = Math.max(-1.4, Math.min(1.4, aim.pitch + fling[1] * dt)); const s = Math.exp(-dt * 2.2); fling[0] *= s; fling[1] *= s; aim.yaw += dt * now.spin * move * (picked ? .35 : 1); }
    /* 스프링: 살짝 늦게 출발해 부드럽게 멈춤 */
    const K = points.size ? 150 : 21, D = points.size ? 24 : 8.7, n = 3, h = dt / n; for (let i = 0; i < n; i++) { for (const k of ["yaw", "pitch", "x", "y", "z"]) { vel[k] += ((aim[k] - cam[k]) * K - vel[k] * D) * h; cam[k] += vel[k] * h; } vel.far += (Math.log(aim.far / cam.far) * K - vel.far * D) * h; cam.far *= Math.exp(vel.far * h); for (const i_ of [0, 1]) { vel["m" + i_] += ((midAim[i_] - mid[i_]) * 21 - vel["m" + i_] * 8.7) * h; mid[i_] += vel["m" + i_] * h; } }
    look(); let ok = false; if (art) try { ok = art.draw({ view: V.m, mid, focal, focus: (focusNow += ((picked || hits ? 1 : 0) - focusNow) * (1 - Math.exp(-dt * 5))) }); if (ok) drawn++; } catch (e) { broken = true; art = null; Report.send(e.message, e.stack); }
    if (art && fresh && drawn > 5) { fresh = false; if ([1, 1, 1].every((x) => bench(x) > 400)) { broken = true; art = null; canvas.hidden = true; toast("이 기기에서는 그림이 무거워 이름과 목록만 보여 드려요"); } else for (let i = 0; i < 4 && Math.min(bench(1), bench(2), bench(2)) > 13 && art.lighter(); i++); }
    labels();
  }
  let focusNow = 0;
  function bench(n = 10) { if (!art) return 0; const px = new Uint8Array(4), gl = art.gl, t = performance.now(); for (let i = 0; i < n; i++) { art.draw({ view: V.m, mid, focal, focus: focusNow }); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / n).toFixed(1); }

  /* ---------- 이름표 ---------- */
  const plates = new Map();
  function plate(text, size_, bold, color) { const p = top.width / W, key = `${text}|${size_}|${bold}|${color}|${p}`; let c = plates.get(key); if (c) return c; if (plates.size > 400) plates.clear(); c = document.createElement("canvas"); const x = c.getContext("2d"), f = `${bold} ${size_}px ${FONT}`; x.font = f; c.width = Math.ceil((x.measureText(text).width + 14) * p); c.height = Math.ceil((size_ + 16) * p); x.scale(p, p); x.font = f; x.shadowColor = "rgba(0, 3, 10, .95)"; x.shadowBlur = 7 * p; x.fillStyle = color; x.fillText(text, 7, size_ + 5); x.fillText(text, 7, size_ + 5); plates.set(key, c); return c; }
  function labels() {
    const p = top.width / W, used = [], floor = small && midAim[1] > .1 ? H * (1 - midAim[1]) - 90 : H; g.setTransform(p, 0, 0, p, 0, 0); g.clearRect(0, 0, W, H);
    for (const n of nodes) n.at = project(n);
    const put = (n, size_, alpha, strong) => { if (!n.at) return; const text = n.name.length > 26 ? n.name.slice(0, 25) + "…" : n.name, pic = plate(text, size_, strong ? 600 : 500, strong ? "#fff" : n.hub || n.core ? css(n.color) : "#cfd6e4"), w = pic.width / p, x = n.at[0], y = n.at[1] + Math.max(6, n.size * n.at[2] * (n.core ? 1.1 : 1.2)) + size_ + 2, box = [x - w / 2, y - size_, x + w / 2, y + 5]; if (x < -60 || x > W + 60 || y < 0 || y > floor + 12 || (!strong && used.some((u) => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1]))) return; used.push(box); g.globalAlpha = alpha; g.drawImage(pic, Math.round((x - w / 2) * p) / p, Math.round((y - size_ - 5) * p) / p, w, pic.height / p); };
    for (const n of new Set([picked, over])) if (n) { put(n, 15, 1, true); }
    for (const n of hubs) if (n !== picked && n !== over && (n.show ?? 1) > .3) put(n, 13, Math.max(.45, Math.min(1, 1900 / (n.at ? n.at[3] : 1e9))), false);
    const close = nodes.filter((n) => n.at && !n.hub && !n.core && n !== picked && n !== over && (hits ? hits.has(n) : picked ? near.has(n) : n.at[2] > 1.9)).sort((a, b) => a.at[3] - b.at[3]).slice(0, hits || picked ? 26 : 30); for (const n of close) put(n, 12, hits || picked ? .92 : Math.min(.9, (n.at[2] - 1.5) / 1.4), false);
    g.globalAlpha = 1;
  }

  /* ---------- 날아가기와 고르기 ---------- */
  function go_(o) { wake(); fling[0] = fling[1] = 0; Object.assign(aim, o); }
  function overview() { picked = null; hits = null; echo = null; go_({ x: 0, y: 0, z: 0, far: FULL, pitch: .50 }); panel(); }
  function fit(list) { const c = [0, 1, 2].map((i) => { const v = list.map((n) => [n.x, n.y, n.z][i]); return [(Math.min(...v) + Math.max(...v)) / 2, Math.max(...v) - Math.min(...v)]; }); go_({ x: c[0][0], y: c[1][0], z: c[2][0], far: Math.min(small ? 3000 : 1750, Math.max(260, Math.max(...c.map((v) => v[1])) * (small ? 2.6 : 1.5) + 160)) }); }
  function select(n) {
    if (!n) return overview(); if (hits && !hits.has(n)) hits = null; echo = null; picked = n; near = new Set(n.links.flatMap((l) => [l.a, l.b])); trail = [...trail.filter((x) => x !== n), n].slice(-12);
    go_({ x: n.x, y: n.y, z: n.z, far: n.core ? 620 : n.hub ? 250 + n.items.length * 1.6 : 150, pitch: Math.max(.16, Math.min(.62, aim.pitch)) }); panel(); if (n.doc && !n.peek) peek(n);
  }
  async function peek(n) { try { n.peek = (await api("/api/space", { op: "peek", id: n.doc.id })).text || "읽어 둔 글이 없어요"; } catch (e) { n.peek = "내용을 가져오지 못했어요"; } if (picked === n) panel(); }
  /* 말이나 글로 시키기: "전체 맵", "은하 보기", "기억", 주제 이름, 아무 낱말 */
  const plain = (t) => t.toLowerCase().replace(/\s/g, "");
  function command(text) {
    const t = text.trim().replace(/(좀|을|를)?\s*(보여|찾아|띄워|열어|날아가|이동해|가)\s*(줘|주세요|봐|자)?\s*[.!?]*$/, "").replace(/(쪽)?(으로|로)$/, "").trim() || text.trim(), q = plain(t);
    if (!nodes.length) { flown = text; return false; }
    if (/^(전체|처음|전부|모두)?(전체)?(맵|지도|화면|보기)?$/.test(q) && q) { overview(); return true; }
    if (/^(은하|갤럭시|우주)(보기|전체)?$/.test(q)) { overview(); go_({ far: FULL * .74, pitch: .20, yaw: aim.yaw + .9 }); return true; }
    if (/^(코어|자비스|중심|가운데)$/.test(q)) { select(nodes[0]); return true; }
    const hub = hubs.find((h) => plain(h.name) === q) || (q.length > 1 && hubs.find((h) => plain(h.name).includes(q) || (q.includes(plain(h.name)) && h.name.length > 1))); if (hub) { select(hub); return true; }
    const words = [...tokens(t)], score = (n) => (plain(n.name).includes(q) ? 3 : 0) + words.reduce((s, w) => s + (plain(n.name).includes(w) ? 1 : 0) + (n.words && n.words.has && n.words.has(w) ? .8 : 0), 0) + (n.info && plain(n.info).includes(q) ? .5 : 0), found = nodes.filter((n) => !n.core).map((n) => [score(n), n]).filter((x) => x[0] > .7).sort((a, b) => b[0] - a[0]).slice(0, 40).map((x) => x[1]);
    if (!found.length) { toast(`‘${t}’ 와 이어진 것을 찾지 못했어요`); return false; }
    if (found.length === 1) { select(found[0]); return true; } picked = null; echo = null; hits = new Set(found); fit(found.slice(0, 14)); panel(t); return true;
  }
  /* 자비스에게 한 말과 관련된 곳이 은은하게 켜짐 */
  function listen_() { const talk = (data && data.status && data.status.talk) || [], mine = [...talk].reverse().find((x) => x.who === "me" || x.who === "나" || x.me); const text = mine && (mine.text || mine.ko || ""); if (!text || text === heardAt) return; const first = !heardAt; heardAt = text; if (first || picked || hits) return; const w = tokens(text), m = nodes.filter((n) => n.words && [...w].some((x) => n.words.has(x) || n.name.toLowerCase().includes(x))).slice(0, 60); echo = m.length ? new Set(m) : null; wake(); if (echo) setTimeout(() => { echo = null; wake(); }, 14000); }

  const rows = (list, side) => { const box = el("div", "constellations"); box.append(...list.map((n) => { const b = button("", "", () => select(n)), dot = el("i"); dot.style.background = css(n.color); b.append(dot, el("span", "", n.name)); const s = side(n); if (s) b.append(el("small", "", s)); return b; })); return box; }, acts = (...x) => { const r = el("div", "row2 acts"); r.append(...x.filter(Boolean)); return r; };
  let listed = !small;
  function panel(word) {
    const box = $("brain-info"), n = picked, out = [], back = button("link", "← 전체 맵", overview); box.hidden = false;
    if (n && n.core) out.push(back, el("h2", "", "자비스 코어"), el("p", "", `${n.about}. 축삭 ${n.links.length}개가 갈래마다 이어져 있어요.`), acts(button("talk", "자비스와 이야기", () => go("voice")), button("chip", "말하기", () => act("voice"))), rows(hubs, (h) => h.items.length));
    else if (n && n.hub) out.push(back, el("h2", "", n.name), el("p", "", n.about || ""), el("p", "fine", `항목 ${n.items.length}개 · 시냅스 ${new Set(n.items.flatMap((x) => x.links)).size}개`), rows(n.items.slice(0, 60), (x) => (x.info || "").split(" · ").pop()));
    else if (n) {
      const others = n.links.map((l) => [l.a === n ? l.b : l.a, l]).filter(([x]) => x !== n.hubOf).sort((a, b) => b[1].w - a[1].w).slice(0, 8);
      out.push(back, el("p", "fine", n.hubOf.name), el("h2", "", n.name), el("p", "fine", n.info || ""));
      if (n.doc) out.push(el("p", "peek", n.peek || "내용을 불러오는 중이에요…"), acts(button("talk", "열기", () => api("/api/space", { op: "open", id: n.doc.id }).then(() => toast(window.Remote ? "노트북 화면에 열었어요" : "열었어요"), said)), button("chip", "요약해 줘", () => ask("이 문서의 핵심을 다섯 줄로 정리해 줘", [n.doc.id]))));
      else out.push(acts(button("talk", "열어 보기", () => go(n.go)), button("chip", "관련 문서에 묻기", () => ask(`‘${n.name.slice(0, 120)}’ 와 관련된 내용을 내 문서에서 찾아 줘`))));
      if (others.length) out.push(el("h3", "", "이어진 뉴런"), rows(others.map((x) => x[0]), (x) => x.hubOf ? x.hubOf.name : ""));
    } else if (asking || answer) { out.push(back, el("h2", "", (asking || answer).text)); if (asking) out.push(el("p", "wait", "신경망을 따라가며 답을 찾는 중이에요")); else { out.push(el("p", "answer", answer.answer || answer.note)); const from = [...new Set(answer.sources.map((s) => byId.get(s.id)).filter(Boolean))]; if (from.length) out.push(el("h3", "", "불이 켜진 근거"), rows(from, () => "")); } }
    else if (hits) out.push(back, el("h2", "", `${word ? `‘${word}’ · ` : ""}${hits.size}개`), acts(button("chip", "이 내용 묻기", () => ask(word || $("brain-text").value))), rows([...hits], (x) => x.hubOf ? x.hubOf.name : "갈래"));
    else out.push(el("h2", "", "뉴런 은하"), el("p", "fine", small ? "끌면 돌고, 두 손가락으로 다가가요. 점을 누르면 내용과 이어진 뉴런이 보여요." : "끌면 돌고, 굴리면 다가가요. 점을 누르면 내용이 뜨고 이어진 뉴런이 밝아져요. “은하 보기”, “전체 맵”, 주제 이름처럼 적거나 말해도 돼요."), acts(small && button("chip", listed ? "목록 접기" : "갈래 목록", () => { listed = !listed; panel(); }), button("chip", "자비스 코어", () => select(nodes[0]))), ...(listed ? [rows(hubs, (h) => h.items.length)] : []));
    box.replaceChildren(...out); box.scrollTop = 0; size();
  }
  let answer = null;
  async function ask(text, ids) { try { await api("/api/space", { op: "ask", text, ...(ids ? { ids } : {}) }); } catch (e) { return said(e); } answer = null; asking = { text }; picked = null; hits = null; if (ids) { const n = byId.get(ids[0]); n && fit([n, n.hubOf]); } else overview(); panel(); poll(); }

  /* ---------- 손 ---------- */
  const spot = (e) => { const r = top.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function at(x, y, touch) { let best = null, how = touch ? 26 : 13; for (const n of nodes) { if (!n.at || (n.show ?? 1) < .3) continue; const r = Math.max(2, n.size * n.at[2]), d = Math.hypot(n.at[0] - x, n.at[1] - y) - Math.min(r, 160) - (n.hub ? 5 : 0), s = d < 0 && r > 6 ? -1e4 + n.at[3] : d; if (s < how) { how = s; best = n; } } return best; }
  top.addEventListener("contextmenu", (e) => e.preventDefault());
  top.addEventListener("pointerdown", (e) => { if (!V) return; top.setPointerCapture(e.pointerId); wake(); fling[0] = fling[1] = 0; const p = spot(e); points.set(e.pointerId, p); drag = points.size > 1 ? null : { far: 0, pan: e.button === 2 || e.shiftKey, t: performance.now() }; pinch = null; });
  top.addEventListener("pointermove", (e) => {
    if (!V) return; const [x, y] = spot(e), was = points.get(e.pointerId); if (!was) { const n = at(x, y); if (n !== over) { over = n; wake(); } top.style.cursor = over ? "pointer" : "grab"; return; } wake(); points.set(e.pointerId, [x, y]); const dx = x - was[0], dy = y - was[1];
    if (points.size === 2) { const [a, b] = [...points.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; } if (!drag) return; drag.far += Math.abs(dx) + Math.abs(dy);
    if (drag.pan) { if (picked) { picked = null; panel(); } const k = cam.far / focal; for (const [i, a] of [[0, "x"], [1, "y"], [2, "z"]]) aim[a] = Math.max(-1500, Math.min(1500, aim[a] - (V.r[i] * dx - V.u[i] * dy) * k)); return; }
    const k = Math.min(.0034, 2 / Math.min(W, H)), dt = Math.max(8, performance.now() - drag.t) / 1000; drag.t = performance.now(); aim.yaw -= dx * k; aim.pitch = Math.max(-1.4, Math.min(1.4, aim.pitch + dy * k)); fling[0] = fling[0] * .6 - dx * k / dt * .22; fling[1] = fling[1] * .6 + dy * k / dt * .22;
  });
  const up = (e) => { if (!points.delete(e.pointerId)) return; const d = drag; drag = null; pinch = null; if (!d) return; if (performance.now() - d.t > 90 || d.pan) fling[0] = fling[1] = 0; if (d.far < 8 && e.type === "pointerup") { const n = at(...spot(e), e.pointerType === "touch"); if (n) select(n); else if (picked) { picked = null; panel(); } } };
  top.addEventListener("pointerup", up); top.addEventListener("pointercancel", up); top.addEventListener("pointerleave", () => { over = null; });
  function zoom(f) { aim.far = Math.max(46, Math.min(7000, aim.far * f)); if (picked && aim.far > 900 && !picked.core) { picked = null; panel(); } wake(); }
  top.addEventListener("wheel", (e) => { e.preventDefault(); V && zoom(Math.exp(Math.max(-90, Math.min(90, e.deltaY * (e.deltaMode ? 30 : 1))) * .0014)); }, { passive: false });
  top.addEventListener("dblclick", (e) => { if (!at(...spot(e))) overview(); });
  top.addEventListener("keydown", (e) => { const s = { ArrowLeft: ["yaw", -.22], ArrowRight: ["yaw", .22], ArrowUp: ["pitch", .15], ArrowDown: ["pitch", -.15] }[e.key]; if (s) aim[s[0]] = s[0] === "pitch" ? Math.max(-1.4, Math.min(1.4, aim.pitch + s[1])) : aim.yaw + s[1]; else if (e.key === "+" || e.key === "=") zoom(.8); else if (e.key === "-") zoom(1.25); else if (e.key === "Escape" && (picked || hits)) overview(); else return; e.preventDefault(); e.stopPropagation(); wake(); });
  $("brain-form").addEventListener("submit", (e) => { e.preventDefault(); const t = $("brain-text").value.trim(); if (t) { answer = null; command(t); } });
  $("brain-ask").addEventListener("click", () => { const t = $("brain-text").value.trim(); t ? ask(t) : toast("궁금한 것을 적어 주세요"); });
  $("brain-quick").addEventListener("click", (e) => { const b = e.target.closest("[data-say]"); if (b) { answer = null; command(b.dataset.say); } });

  function size() { const r = top.getBoundingClientRect(); if (!r.width) return; const p = Math.min(1.5, devicePixelRatio || 1); if (r.width !== W || r.height !== H) { W = r.width; H = r.height; top.width = Math.round(W * p); top.height = Math.round(H * p); } focal = Math.min(W, H) * 1.05 + 110; if (art) art.size(W, H, Math.min(p, Pace.battery ? 1 : 1.25)); const i = $("brain-info"), b = i.hidden ? null : i.getBoundingClientRect(), slim = W < 720; midAim = [b && !slim ? (b.left - r.left) / W - 1 : 0, b && slim ? 1 - (b.top - r.top + 96) / H : -.02]; }
  addEventListener("resize", () => screen === "brain" && size()); addEventListener("pace", () => screen === "brain" && size());
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); art = null; }); canvas.addEventListener("webglcontextrestored", () => { broken = false; });
  async function poll() {
    clearTimeout(timer); if (screen !== "brain" || document.hidden) return rest();
    if (!art && !broken) try { art = Paint(); fresh = true; drawn = 0; W = 0; } catch (e) { broken = true; Report.send(e.message, e.stack); }
    size(); if (!raf) { last = 0; wake(); next(0); } if (window.Remote && !Remote.base) return; let soon = false;
    try {
      const got = await api("/api/space"); if (!got.records) { if (!data_ || !data_.records) { try { got.records = (await api("/api/space", { op: "records" })).rows; } catch (e) { got.records = []; } } else got.records = data_.records; }
      if (changed("brain", [got.at, got.more, (data && data.status && data.status.memory) || []])) { data_ = got; weave(); panel(); if (flown) { const t = flown; flown = null; command(t); } }
      listen_(); const a = got.asked; if (asking && a && a.text === asking.text && a.state !== "run") { answer = a; asking = null; const from = a.sources.map((s) => byId.get(s.id)).filter(Boolean); if (from.length) { hits = new Set(from); fit(from); } panel_(); } soon = !!asking;
    } catch (e) { if (e instanceof TypeError && !/fetch/i.test(e.message)) Report.send(e.message, e.stack); }
    clearTimeout(timer); timer = setTimeout(poll, soon ? 1500 : 12000);
  }
  function panel_() { const h = hits; hits = null; panel(); hits = h; }
  document.addEventListener("visibilitychange", poll);
  return { poll, command, bench, at: (name) => { const n = nodes.find((x) => x.name.includes(name)); return n && n.at && n.at.map(Math.round); }, get stats() { return { nodes: nodes.length, hubs: hubs.length, links: links.length, drawn, art: !!art, scale: art && art.scale, picked: picked && picked.name, hits: hits && hits.size, far: Math.round(cam.far) }; } };
})();
