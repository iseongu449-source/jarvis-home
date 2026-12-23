"use strict";
/* 홈의 풍경: 궤도에서 내려다본 행성. 해의 자리는 지금 시각, 구름의 양은 지금 날씨를 따름.
   오늘 화면의 카드는 이 풍경을 실제로 굴절시키는 유리로 그림 (셰이더가 카드 자리를 받아 빛을 휘게 함).
   조작: 빈 곳을 끌면 행성이 돌고, 누르면 물결이 퍼지고, 카드는 마우스를 따라 기울고 제목을 끌면 자리가 바뀜. */
const Orbit = (() => {
  const canvas = $("world"), calm = matchMedia("(prefers-reduced-motion: reduce)"), still = matchMedia("(max-width: 720px)").matches || !!window.Remote;      // 폰: 카드 유리는 CSS 로, 풍경은 가끔만 그림
  const MOST = 24, CLOUD = { clear: .3, cloudy: .72, fog: .8, rain: .85, snow: .85, storm: .95 };
  let gl = null, kit, art, W = 0, H = 0, P = 1, scene, lit, glow, raf = 0, last = 0, touched = 0, from = performance.now(), cost = 0, scale = 1, cover = .45, coverAim = .45, shade = 1, dirty = true;
  let turn = 0, turnV = 0, tip = 0, tipV = 0, hold = null, light = [.7, .85], lightAim = [.7, .85], ripples = [];
  const rects = new Float32Array(MOST * 4), rads = new Float32Array(MOST), waves = new Float32Array(16);

  function build() {
    gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
    if (!gl) return false;
    kit = GLKit(gl);
    const { program, target, full, QUAD, NOISE, TONE } = kit, wide = still ? 1024 : 2048;
    /* 행성 표면은 한 번만 만들어 둠: 높이, 메마름, 구름, 도시 */
    const map = target(wide, wide / 2, { hdr: false, mips: true, wrap: true });
    map.use();
    program(QUAD, `in vec2 uv; out vec4 o; ${NOISE} void main() { float a = uv.x * 6.2831853, b = (uv.y - .5) * 3.14159265; vec3 p = vec3(cos(a) * cos(b), sin(b), sin(a) * cos(b));
      vec3 q = p * 1.75 + 3.1; vec3 w = vec3(fbm(q + 7.0, 5), fbm(q + 19.0, 5), fbm(q + 31.0, 5)); float h = fbm(q + w * 1.5, 9);
      float dry = fbm(p * 3.0 + w * 2.0 + 40.0, 5); vec3 c = p * vec3(2.3, 4.4, 2.3) + 60.0; vec3 cw = vec3(fbm(c, 4), fbm(c + 9.0, 4), fbm(c + 23.0, 4)); float cloud = fbm(c + cw * 2.6, 9);
      float town = smoothstep(.50, .53, h) * smoothstep(.64, .55, h) * smoothstep(.55, .78, fbm(p * 7.0 + 80.0, 4) + .12) * pow(noise(p * 330.0), 7.0) * 3.2 + pow(noise(p * 210.0 + 5.0), 12.0) * smoothstep(.5, .53, h) * .7;
      o = vec4(h, dry, cloud, town); }`)(); full();
    gl.bindTexture(gl.TEXTURE_2D, map.tex); gl.generateMipmap(gl.TEXTURE_2D);
    const world = program(QUAD, `uniform sampler2D map; uniform float aspect, time, turn, tip, cover, narrow; uniform vec3 sun; uniform vec2 lean; in vec2 uv; out vec4 o; ${NOISE}
      const float PI = 3.14159265;
      vec4 at(vec3 n, float more) { vec2 q = vec2(atan(n.z, n.x) / (2.0 * PI) + .5, asin(clamp(n.y, -1.0, 1.0)) / PI + .5); q.x += more;
        vec2 dx = dFdx(q), dy = dFdy(q); dx.x -= round(dx.x); dy.x -= round(dy.x); return textureGrad(map, q, dx, dy); }
      vec3 spin(vec3 n) { float a = turn, b = tip; n = vec3(n.x, n.y * cos(b) - n.z * sin(b), n.y * sin(b) + n.z * cos(b)); return vec3(n.x * cos(a) + n.z * sin(a), n.y, n.z * cos(a) - n.x * sin(a)); }
      vec3 stars(vec3 d) { vec3 c = vec3(0); for (int k = 0; k < 3; k++) { float s = 90.0 + 95.0 * float(k), thin = .5 / pow(.00062 * s, 2.0); vec3 g = d * s, i = floor(g), f = fract(g) - .5; float h = hash(i + float(k) * 31.0);
          if (h > .935) { vec3 off = vec3(hash(i + 1.7), hash(i + 5.1), hash(i + 9.3)) - .5; float r = length(f - off * .5); float b = pow(hash(i + 3.3), 11.0) * .85 + .045; c += mix(vec3(1., .78, .56), vec3(.68, .8, 1.), hash(i + 7.7)) * b * exp(-r * r * thin); } } return c; }
      void main() {
        vec2 s = (uv - .5) * vec2(aspect, 1.0) * 2.0; vec3 d = normalize(vec3(s * .47 + lean * .012, -1.0));
        vec3 C = mix(vec3(.34, -.80, -1.36), vec3(.05, -1.05, -1.75), narrow) + vec3(-lean * .015, 0); float R = 1.0;
        float b = dot(d, C), c2 = dot(C, C) - R * R, disc = b * b - c2; vec3 col = vec3(0), near = d * b - C; float miss = length(near), night = 1.0;
        vec3 N = near / miss; float toward = dot(N, sun);
        if (disc > 0.0 && b > 0.0) {
          vec3 p = d * (b - sqrt(disc)), n = normalize(p - C), w = spin(n); float mu = dot(n, sun), view = max(dot(n, -d), 0.0);
          vec4 m = at(w, 0.0); float fine = fbm(w * 90.0, 4) - .47; float h = m.r + fine * .035, land = smoothstep(.505, .512, h);
          vec3 T = normalize(sun - n * mu + 1e-4), wT = spin(T); float slope = (m.r - at(normalize(w + wT * .012), 0.0).r) * 9.0 + fine * .25;       // 해 쪽 비탈은 밝고 반대쪽은 그늘
          vec3 low = mix(vec3(.052, .078, .036), vec3(.30, .225, .125), smoothstep(.42, .62, m.g + fine * .2)), rock = vec3(.21, .17, .135), ground_ = mix(low, rock, smoothstep(.58, .68, h)); ground_ = mix(ground_, vec3(.74, .77, .8), smoothstep(.69, .74, h + abs(w.y) * .12 - .05));
          ground_ = mix(ground_, vec3(.82, .86, .9), smoothstep(.86, .93, abs(w.y) + fine * .1));
          vec3 sea = mix(vec3(.004, .016, .042), vec3(.012, .075, .095), smoothstep(.44, .508, h));
          float day = smoothstep(-.06, .22, mu) * (.08 + .92 * max(mu, 0.0)), dayL = clamp(day * (1.0 + slope * land), 0.0, 1.5);
          vec3 H_ = normalize(sun - d); float glint = pow(max(dot(n + fine * .02, H_), 0.0), 110.0) * 2.6 + pow(max(dot(n, H_), 0.0), 14.0) * .07;
          vec3 warm = mix(vec3(1.0, .42, .16), vec3(1.0, .96, .9), smoothstep(-.03, .32, mu));                                                             // 낮과 밤의 경계는 노을빛
          float drift = time * .0006; float cl = at(w, drift).b + fine * .10, edge = mix(.70, .43, cover), cloud = smoothstep(edge, edge + .17, cl);
          float above = at(normalize(w + wT * .02), drift).b + fine * .1, dark = smoothstep(edge, edge + .2, above) * .55 * step(.02, mu);               // 구름이 땅에 드리운 그림자
          vec3 face = (mix(sea, ground_, land) * dayL * (1.0 - dark) * 2.1 + glint * (1.0 - land) * day * (1.0 - cloud)) * warm;
          float puff = clamp(.72 + (cl - above) * 4.6, .3, 1.25); face = mix(face, vec3(.86, .88, .92) * day * warm * puff, cloud * .93);
          float gone = smoothstep(.04, -.14, mu); face += vec3(1.0, .60, .25) * m.a * m.a * gone * (1.0 - cloud * .85) * 1.6; face += vec3(.012, .018, .03) * gone * (.3 + cloud);
          float haze = pow(1.0 - view, 2.6); vec3 air = mix(vec3(.95, .36, .12), vec3(.16, .40, .88), smoothstep(-.05, .3, mu)); face = mix(face, air * (.72 * smoothstep(-.16, .35, mu) + .008), clamp(haze * .82 + .04, 0.0, 1.0));
          col = face; night = 0.0;
        } else col = stars(d) + vec3(.05, .045, .055) * pow(max(0.0, 1.0 - abs(dot(d, normalize(vec3(.5, .8, .35)))) * 2.6), 2.0) * fbm(d * 7.0, 5);
        float hgt = max(miss - R, 0.0), rim = b > 0.0 ? (disc > 0.0 ? 0.0 : exp(-hgt * 34.0) * .9 + exp(-hgt * 9.0) * .16) : 0.0;
        vec3 airOut = mix(vec3(1.0, .34, .10), vec3(.17, .43, .95), smoothstep(-.06, .32, toward)); airOut = mix(airOut, vec3(.55, .75, 1.0), smoothstep(.0, 1.0, exp(-hgt * 90.0)) * smoothstep(0.0, .4, toward) * .6);
        col = col * (1.0 - rim * .6 * smoothstep(-.2, .2, toward)) + airOut * rim * (smoothstep(-.22, .35, toward) * 1.15 + .02) + vec3(.10, .17, .22) * rim * .32 * smoothstep(.1, -.3, toward);
        float sd = dot(d, sun); if (night > .5) { col += vec3(1.0, .93, .82) * (smoothstep(.99965, .9998, sd) * 30.0 + pow(max(sd, 0.0), 1400.0) * 3.0 + pow(max(sd, 0.0), 90.0) * .22) ; }
        col += vec3(1.0, .72, .45) * pow(max(sd, 0.0), 14.0) * .05;
        o = vec4(col, 1);
      }`);
    const last_ = program(QUAD, `uniform sampler2D tex, soft; uniform vec2 px; uniform vec4 box[${MOST}]; uniform float rad[${MOST}]; uniform int count; uniform vec2 light; uniform vec4 wave[4]; uniform float unit, shade, seed, time; in vec2 uv; out vec4 o; ${TONE}
      float sd(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r; }
      vec3 look(vec2 p, float lod) { return textureLod(tex, p, lod).rgb; }
      vec3 mist(vec2 p) { vec3 c = vec3(0); for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472 + .4; c += textureLod(tex, p + vec2(cos(a), sin(a)) * px * 17.0 * unit, 4.2).rgb; } return c / 6.0; }
      void main() {
        vec2 p = gl_FragCoord.xy, off = vec2(0); float glint = 0.0;
        for (int i = 0; i < 4; i++) { if (wave[i].z <= 0.0) continue; vec2 v = p - wave[i].xy; float l = length(v) + .01, w = (l - wave[i].z) / (34.0 * unit), k = exp(-w * w) * wave[i].w; off += v / l * sin(w * 3.4) * k * 9.0 * unit; glint += max(0.0, sin(w * 3.4 + .8)) * k * dot(v / l, normalize(light - p + .01)); }
        float d = 1e5, r = 0.0; vec2 h = vec2(1), c = vec2(0); float cast_ = 0.0; vec2 fall = normalize(p - light + .01) * 16.0 * unit;
        for (int i = 0; i < count; i++) { vec2 q = p - box[i].xy; float e = sd(q, box[i].zw, rad[i]); if (e < d) { d = e; h = box[i].zw; c = q; r = rad[i]; } if (e < 90.0 * unit) cast_ = max(cast_, .5 * exp(-max(sd(q - fall, box[i].zw, rad[i]) + 8.0 * unit, 0.0) / (22.0 * unit))); }
        vec3 col;
        if (d < 0.0) {
          vec2 e = vec2(1, 0); vec2 n = normalize(vec2(sd(c + e, h, r) - sd(c - e, h, r), sd(c + e.yx, h, r) - sd(c - e.yx, h, r)) + 1e-5);
          float bevel = min(24.0 * unit, min(h.x, h.y) * .7), t = clamp(-d / bevel, 0.0, 1.0), k = 1.0 - t, curve = k * k * (1.35 - sqrt(max(0.0, 1.0 - k * k)) * .35);
          vec2 bend = -n * curve * 58.0 * unit + off * 1.8;                                                                                            // 가장자리일수록 크게 휨
          vec2 a = uv + bend * px; vec3 clear_ = vec3(look(a, 1.6).r, look(uv + bend * 1.07 * px, 1.6).g, look(uv + bend * 1.15 * px, 1.6).b);                // 색마다 조금씩 다르게 휘어 무지갯빛 테
          vec3 fog = mist(uv + off * 2.0 * px); fog = fog / (1.0 + fog * 6.5) * .62 + vec3(.0065, .0066, .0088);
          col = mix(fog, clear_ / (1.0 + clear_ * 1.1) * .8 + .008, smoothstep(.0, 1.0, k * k) * .82);
          vec2 to = light - p; float dist = length(to) / (260.0 * unit); to = normalize(to + .01); float face = dot(n, to);
          float line = smoothstep(-1.9 * unit, -.5 * unit, d) , inner = exp(-pow((d + 3.4 * unit) / (2.3 * unit), 2.0));
          col += vec3(1.0, .97, .92) * line * (.045 + .42 * pow(max(face, 0.0), 2.5) * exp(-dist * .55) + .13 * pow(max(-face, 0.0), 3.0));                      // 빛 쪽 테두리와 맞은편 테두리의 반짝임
          col += vec3(1.0, .96, .9) * inner * pow(max(face, 0.0), 3.0) * .055 * exp(-dist * .4);
          col += vec3(1.0, .95, .88) * (.019 * exp(-dot(p - light, p - light) / pow(210.0 * unit, 2.0)) + .012 * smoothstep(.2, 1.0, c.y / h.y));                      // 표면에 번지는 광택
          col *= 1.0 - .22 * exp(-pow((d + 9.0 * unit) / (8.0 * unit), 2.0)) * max(-face, 0.0); col += glint * .05;
          col = mix(col, look(uv, 0.0), smoothstep(-1.0, 0.0, d));
        } else { col = look(uv + off * px, 0.0) * (1.0 - cast_ * .75); col += glint * .06; }
        col += textureLod(soft, uv, 0.0).rgb * .10 * (d < 0.0 ? .25 : 1.0);
        vec2 v = uv - .5; col *= shade * (1.0 - dot(v, v) * .5);
        o = vec4(film(col * 1.05) + grain(p + seed) / 170.0, 1);
      }`);
    art = { world, last_, map };
    size();
    return true;
  }
  function size() {
    W = innerWidth; H = innerHeight; P = Math.min(1.5, devicePixelRatio || 1); dirty = true;
    if (!art) return;
    canvas.width = Math.round(W * P); canvas.height = Math.round(H * P);
    scene && (scene.free(), glow.free());
    scene = kit.target(canvas.width * scale, canvas.height * scale, { mips: true }); glow = kit.bloom(scene.w, scene.h, 5);
  }
  /* 시각 → 해의 방향. 아침엔 왼쪽 지평선, 낮엔 위, 저녁엔 오른쪽 지평선, 밤엔 행성 뒤 */
  const DAY = [[0, -.1, -.55, -.8], [5.5, -.6, -.22, -.77], [7.2, -.58, .02, -.8], [8.6, -.72, .42, -.2], [10.5, -.6, .66, .4], [12.7, -.12, .74, .62], [15, .52, .66, .5], [16.6, .74, .4, -.12], [17.7, .56, .03, -.82], [19.2, .5, -.22, -.8], [21.5, .25, -.5, -.8], [24, -.1, -.55, -.8]];
  function sun(hour) {
    const i = Math.max(1, DAY.findIndex((d) => d[0] >= hour)), [a, b] = [DAY[i - 1], DAY[i]], k = (hour - a[0]) / (b[0] - a[0]), v = [1, 2, 3].map((n) => a[n] + (b[n] - a[n]) * k), l = Math.hypot(...v);
    return v.map((x) => x / l);
  }

  /* ---------- 유리 카드: 스프링으로 기울고, 끌면 자리가 바뀜 ---------- */
  const glasses = () => [document.querySelector(".rail"), ...(screen === "today" ? document.querySelectorAll("#today .glass") : [])].filter((e) => e && e.offsetParent !== null || e && e.classList.contains("rail"));
  const springs = new Map(), spring = (e) => { let s = springs.get(e); if (!s) springs.set(e, s = { x: 0, y: 0, vx: 0, vy: 0, k: 1, vk: 0, tx: 0, ty: 0, tk: 1 }); return s; };
  let mouse = null, carry = null;
  function move(dt) {
    let busy = false;
    for (const [e, s] of springs) {
      if (!e.isConnected) { springs.delete(e); continue; }
      const stiff = s.held ? 420 : 190, soft = s.held ? 34 : 17;
      for (const [p, v, t] of [["x", "vx", "tx"], ["y", "vy", "ty"], ["k", "vk", "tk"]]) { const unit = p === "k" ? 1 : 1; s[v] += ((s[t] - s[p]) * stiff - s[v] * soft) * dt * unit; s[p] += s[v] * dt; }
      const rest = Math.abs(s.x - s.tx) + Math.abs(s.y - s.ty) < .05 && Math.abs(s.k - s.tk) < .0004 && Math.abs(s.vx) + Math.abs(s.vy) < .5;
      if (rest) { Object.assign(s, { x: s.tx, y: s.ty, k: s.tk, vx: 0, vy: 0, vk: 0 }); } else busy = true;
      const text = s.x || s.y || s.k !== 1 ? `translate3d(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px, 0) scale(${s.k.toFixed(4)})` : "";
      if (s.text !== text) { e.style.transform = s.text = text; dirty = true; }
    }
    return busy;
  }
  function leanTo(target) {                                    // 마우스 아래 카드만 살짝 다가옴
    const card = !still && !calm.matches && screen === "today" && target && target.closest ? target.closest("#today .glass") : null;
    for (const [e, s] of springs) if (e !== card && !s.held) Object.assign(s, { tx: 0, ty: 0, tk: 1 });
    if (!card || carry) return;
    const s = spring(card), r = card.getBoundingClientRect(), big = r.height > 120;
    s.tx = ((mouse[0] - r.left) / r.width - .5) * (big ? 7 : 5); s.ty = ((mouse[1] - r.top) / r.height - .5) * (big ? 7 : 4); s.tk = big ? 1.006 : 1.018;
  }
  const slots = ["1 / 1 / span 2 / 2", "1 / 2 / 2 / 3", "2 / 2 / 3 / 3"], cards = () => [".focus", ".sky", ".recent"].map((q) => document.querySelector("#today " + q));
  let order = [0, 1, 2];
  try { const o = JSON.parse(localStorage.getItem("today-order")); if (Array.isArray(o) && [...o].sort().join() === "0,1,2") order = o; } catch (e) { /* 처음 순서 */ }
  function arrange() { const list = cards(), whole = !list[1].hidden && innerWidth > 1000; list.forEach((c, i) => { c.style.gridArea = whole && order.join() !== "0,1,2" ? slots[order[i]] : ""; }); }
  function swap(a, b) {
    const list = cards(), was = list.map((c) => c.getBoundingClientRect());
    [order[a], order[b]] = [order[b], order[a]]; arrange(); dispatchEvent(new Event("resize")); memo.today = memo["today-log"] = ""; render();
    list.forEach((c, i) => { const now = c.getBoundingClientRect(), s = spring(c), dx = was[i].left - now.left, dy = was[i].top - now.top; s.x += dx; s.y += dy; if (i === a && carry) { carry.dx += dx; carry.dy += dy; } });
    try { localStorage.setItem("today-order", JSON.stringify(order)); } catch (e) { /* 이번만 */ }
  }
  if (!still) {
    addEventListener("pointermove", (e) => {
      mouse = [e.clientX, e.clientY]; touched = performance.now(); lightAim = [e.clientX / W, 1 - e.clientY / H];
      if (carry) {
        const s = spring(carry.card); carry.far += Math.abs(e.movementX) + Math.abs(e.movementY);
        if (carry.far > 8) { s.held = true; document.body.classList.add("carrying"); s.tx = e.clientX - carry.x + carry.dx; s.ty = e.clientY - carry.y + carry.dy; s.tk = 1.02;
          const list = cards(), me = list.indexOf(carry.card), at = list.findIndex((c, i) => { if (i === me || c.hidden) return false; const r = c.getBoundingClientRect(), z = spring(c); return mouse[0] > r.left - z.x && mouse[0] < r.right - z.x && mouse[1] > r.top - z.y && mouse[1] < r.bottom - z.y; });
          if (at >= 0 && performance.now() - carry.t > 350) { carry.t = performance.now(); swap(me, at); s.tx = e.clientX - carry.x + carry.dx; s.ty = e.clientY - carry.y + carry.dy; } }
      } else if (hold) { const dt = Math.max(8, performance.now() - hold.t) / 1000, dx = e.clientX - hold.x, dy = e.clientY - hold.y; hold.far += Math.abs(dx) + Math.abs(dy); turn -= dx * .0016; tip += dy * .0012; turnV = turnV * .5 - dx * .0016 / dt * .5; tipV = tipV * .5 + dy * .0012 / dt * .5; Object.assign(hold, { x: e.clientX, y: e.clientY, t: performance.now() }); }
      else leanTo(e.target);
      run();
    }, { passive: true });
    addEventListener("pointerdown", (e) => {
      if (screen !== "today" || e.button) return;
      touched = performance.now();
      const card = e.target.closest("#today .today-grid > .card"), press = e.target.closest("button, input, a, select");
      ripples = [...ripples, { x: e.clientX, y: e.clientY, t: performance.now(), k: card || press ? .45 : 1 }].slice(-4); run();
      if (card && !press && e.target.closest(".title, .sky-now")) { const s = spring(card); carry = { card, x: e.clientX, y: e.clientY, dx: s.x, dy: s.y, far: 0, t: 0 }; }
      else if (!e.target.closest(".glass, button, input, a, dialog, .dday")) { hold = { x: e.clientX, y: e.clientY, t: performance.now(), far: 0 }; turnV = tipV = 0; document.body.classList.add("turning"); }
    });
    const drop = () => { if (carry) { const s = spring(carry.card); s.held = false; Object.assign(s, { tx: 0, ty: 0, tk: 1 }); } if (hold && performance.now() - hold.t > 90) turnV = tipV = 0; carry = hold = null; document.body.classList.remove("carrying", "turning"); };
    addEventListener("pointerup", drop); addEventListener("pointercancel", drop); addEventListener("blur", drop);
    document.addEventListener("pointerleave", () => { leanTo(null); run(); });
  }

  /* ---------- 한 장 ---------- */
  function draw(now) {
    const list = still ? [] : glasses().slice(0, MOST), u = canvas.width / W;
    list.forEach((e, i) => { const r = e.getBoundingClientRect(); rects.set([(r.left + r.width / 2) * u, (H - r.top - r.height / 2) * u, r.width / 2 * u, r.height / 2 * u], i * 4); if (e.radius === undefined || e.radiusAt !== r.height) { e.radius = parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0; e.radiusAt = r.height; } rads[i] = Math.min(e.radius, r.height / 2, r.width / 2) * u; });
    waves.fill(0);
    ripples = ripples.filter((w) => now - w.t < 1500);
    ripples.forEach((w, i) => { const a = (now - w.t) / 1500; waves.set([w.x * u, (H - w.y) * u, (12 + (1 - (1 - a) ** 2) * 620) * u, (1 - a) ** 2 * w.k], i * 4); });
    const t = new Date(), time = (now - from) / 1000, hour = window.orbitHour ?? t.getHours() + t.getMinutes() / 60;
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    scene.use(); art.world({ map: art.map.tex, aspect: W / H, time, turn: turn + 2.2 + time * .0018, tip: tip + .35, cover, sun: sun(hour), lean: [(light[0] - .5) * 2, (light[1] - .5) * 2], narrow: W < 720 ? 1 : 0 }); kit.full();
    gl.bindTexture(gl.TEXTURE_2D, scene.tex); gl.generateMipmap(gl.TEXTURE_2D); glow.run(scene, .8);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    art.last_({ tex: scene.tex, soft: glow.tex, px: [1 / canvas.width, 1 / canvas.height], box: rects, rad: rads, count: list.length, light: [light[0] * canvas.width, light[1] * canvas.height], wave: waves, unit: u, shade, seed: time % 5, time }); kit.full();
    dirty = false;
  }
  /* 손대면 60장, 놓아 두면 천천히: 움직임이 없을 때 노트북이 뜨거워지지 않게 */
  function frame(now) {
    raf = 0;
    if (document.hidden || !art || gl.isContextLost()) return;
    const dt = Math.min(.05, (now - last) / 1000 || .016), aim = screen === "today" ? 1 : screen === "voice" || screen === "war" ? .05 : .2;
    const moving = move(dt), fade = Math.abs(aim - shade) > .004, near = now - touched, lit_ = Math.abs(lightAim[0] - light[0]) + Math.abs(lightAim[1] - light[1]) > .001;
    const active = moving || fade || lit_ || carry || hold || ripples.length || Math.abs(turnV) + Math.abs(tipV) > .0006 || Math.abs(coverAim - cover) > .003;
    shade += (aim - shade) * Math.min(1, dt * 6); if (!fade) shade = aim;
    const k = 1 - Math.exp(-dt * 7); light = light.map((v, i) => v + (lightAim[i] - v) * k); cover += (coverAim - cover) * Math.min(1, dt * 1.2);
    if (!hold) { turn += turnV * dt; tip += tipV * dt; const slow = Math.exp(-dt * 1.7); turnV *= slow; tipV *= slow; } tip = Math.max(-.7, Math.min(.7, tip));
    last = now; draw(now);
    if (active) raf = requestAnimationFrame(frame);
    else { clearTimeout(idle); idle = setTimeout(run, still || calm.matches || screen !== "today" ? 60000 : near < 20000 && document.hasFocus() ? 50 : 1000); }
  }
  let idle = 0, gone = false;
  function run() { clearTimeout(idle); if (!raf && art && !document.hidden) raf = requestAnimationFrame(frame); }
  function quit() { art = null; document.body.classList.remove("world", "flat-glass"); const lose = gl.getExtension("WEBGL_lose_context"); gone = true; lose && lose.loseContext(); }      // 그래픽 장치가 없어 너무 느린 곳: 가벼운 옛 배경으로
  function start() {
    if (gone) return;
    try { if (build()) { document.body.classList.add("world"); if (still) document.body.classList.add("flat-glass"); bench(1); cost = bench(1); if (cost > 250) return quit(); for (let i = 0; i < 4 && (cost = bench(3)) > 20; i++) { scale *= .75; size(); } arrange(); run(); } } catch (e) { document.body.classList.remove("world"); art = null; Report.send(e.message, e.stack); }
  }
  addEventListener("resize", () => { if (art && (innerWidth !== W || innerHeight !== H)) size(); arrange(); run(); });
  document.addEventListener("visibilitychange", () => { last = 0; run(); });
  document.addEventListener("scroll", () => { if (screen === "today") { touched = performance.now(); run(); } }, { capture: true, passive: true });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); art = null; document.body.classList.remove("world"); });
  canvas.addEventListener("webglcontextrestored", start);
  new ResizeObserver(() => run()).observe($("today"));
  start();
  /* 한 장을 그리는 데 GPU 가 쓰는 시간(ms). 마지막 점을 읽어 와 다 그릴 때까지 기다림 */
  function bench(n = 20) { if (!art) return 0; const px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < n; i++) { draw(performance.now()); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / n).toFixed(1); }
  return { run, bench, weather(w) { coverAim = CLOUD[w && w.sky] ?? .45; arrange(); run(); }, get stats() { return { on: !!art, scale, cost, order: order.join() }; } };
})();
