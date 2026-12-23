"use strict";
/* 홈의 풍경: 궤도에서 내려다본 홀로그램 행성. 대륙은 빛나는 점, 도시 사이로 신호가 오감. 해의 자리는 지금 시각, 구름의 양은 지금 날씨를 따름.
   오늘 화면의 카드는 이 풍경을 실제로 굴절시키는 유리로 그림 (셰이더가 카드 자리를 받아 빛을 휘게 함).
   조작: 빈 곳을 끌면 행성이 돌고, 누르면 물결이 퍼지고, 카드는 마우스를 따라 기울고 제목을 끌면 자리가 바뀜. */
const Orbit = (() => {
  const canvas = $("world"), calm = matchMedia("(prefers-reduced-motion: reduce)"), still = matchMedia("(max-width: 720px)").matches || !!window.Remote;      // 폰: 카드 유리는 CSS 로, 풍경은 가끔만 그림
  const MOST = 24, CLOUD = { clear: .3, cloudy: .72, fog: .8, rain: .85, snow: .85, storm: .95 };
  let gl = null, kit, art, W = 0, H = 0, P = 1, scene, lit, glow, raf = 0, last = 0, touched = 0, from = performance.now(), cost = 0, scale = 1, cover = .45, coverAim = .45, shade = 1, dirty = true;
  let front = [2.2, .35], turn = 0, turnV = 0, tip = 0, tipV = 0, hold = null, light = [.7, .85], lightAim = [.7, .85], ripples = [];
  const rects = new Float32Array(MOST * 4), rads = new Float32Array(MOST), waves = new Float32Array(16);

  async function build() {
    gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
    if (!gl) return false;
    kit = GLKit(gl);
    const { program, target, full, QUAD, NOISE, TONE } = kit, wide = 1024;
    /* 행성 표면은 한 번만 만들어 둠: 높이, 메마름, 구름, 도시 */
    const map = target(wide, wide / 2, { hdr: false, mips: true, wrap: true });
    const paintMap = program(QUAD, `in vec2 uv; out vec4 o; ${NOISE} void main() { float a = uv.x * 6.2831853, b = (uv.y - .5) * 3.14159265; vec3 p = vec3(cos(a) * cos(b), sin(b), sin(a) * cos(b));
      vec3 q = p * 1.75 + 3.1; vec3 w = vec3(fbm(q + 7.0, 5), fbm(q + 19.0, 5), fbm(q + 31.0, 5)); float h = fbm(q + w * 1.5, 9);
      vec3 c = p * vec3(2.3, 4.4, 2.3) + 60.0; vec3 cw = vec3(fbm(c, 3), fbm(c + 9.0, 3), fbm(c + 23.0, 3)); o = vec4(h, fbm(c + cw * 2.6, 7), 0, 1); }`), copy = program(QUAD, "uniform sampler2D map; in vec2 uv; out vec4 o; void main() { o = texture(map, uv); }");
    const CAMERA = `uniform float aspect, turn, tip, narrow; uniform vec2 lean; vec3 middle() { return mix(vec3(.34, -.80, -1.36), vec3(.05, -1.05, -1.75), narrow) + vec3(-lean * .015, 0); }`;
    const world = program(QUAD, `uniform sampler2D map; uniform float time, cover; uniform vec3 sun; ${CAMERA} in vec2 uv; out vec4 o; ${NOISE}
      const float PI = 3.14159265; const vec3 ICE = vec3(.40, .74, 1.0), AMBER = vec3(1.0, .66, .34);
      vec2 flat_(vec3 n) { return vec2(atan(n.z, n.x) / (2.0 * PI) + .5, asin(clamp(n.y, -1.0, 1.0)) / PI + .5); }
      vec3 spin(vec3 n) { float a = turn, b = tip; n = vec3(n.x, n.y * cos(b) - n.z * sin(b), n.y * sin(b) + n.z * cos(b)); return vec3(n.x * cos(a) + n.z * sin(a), n.y, n.z * cos(a) - n.x * sin(a)); }
      float line(float x, float k, float w) { float f = abs(fract(x - .5) - .5); return smoothstep(k * w, k * (w - 1.0), f) * smoothstep(.5, .12, k); }
      vec3 stars(vec3 d) { vec3 c = vec3(0); for (int k = 0; k < 2; k++) { float s = 110.0 + 130.0 * float(k), thin = .5 / pow(.00062 * s, 2.0); vec3 g = d * s, i = floor(g); float h = hash(i + float(k) * 31.0);
          if (h > .94) { vec3 off = vec3(hash(i + 1.7), hash(i + 5.1), hash(i + 9.3)) - .5; float r = length(fract(g) - .5 - off * .5); c += mix(vec3(.62, .82, 1.0), vec3(1.0, .95, .88), hash(i + 7.7)) * (pow(hash(i + 3.3), 11.0) * .8 + .04) * exp(-r * r * thin); } } return c; }
      void main() {
        vec2 s = (uv - .5) * vec2(aspect, 1.0) * 2.0; vec3 d = normalize(vec3(s * .47 + lean * .012, -1.0)), C = middle();
        float b = dot(d, C), disc = b * b - dot(C, C) + 1.0; vec3 near = d * b - C; float miss = length(near), toward = dot(near / miss, sun), space_ = 1.0; vec3 col;
        if (disc > 0.0 && b > 0.0) {
          space_ = 0.0; vec3 n = normalize(d * (b - sqrt(disc)) - C), w = spin(n); float mu = dot(n, sun), view = max(dot(n, -d), 0.0), day = smoothstep(-.12, .30, mu), lat = asin(clamp(w.y, -1.0, 1.0)), lon = atan(w.z, w.x), px = fwidth(w.x) + fwidth(w.y) + fwidth(w.z), dusk = exp(-pow((mu - .03) * 9.0, 2.0));
          vec2 q = flat_(w); float h = textureLod(map, q, 0.0).r, land = smoothstep(.488, .500, h);
          /* 점 대륙: 위도마다 간격이 같은 점. 점 한가운데의 높이로 켜고 꺼 가장자리가 또렷함 */
          float rows = 440.0, row = floor(lat / PI * rows + .5), la = row * PI / rows, many = max(6.0, floor(cos(la) * rows * 2.0)), x = lon / (2.0 * PI) * many, lo = (floor(x) + .5) / many * 2.0 * PI; vec3 at = vec3(cos(la) * cos(lo), sin(la), cos(la) * sin(lo)); float ht = textureLod(map, flat_(at), 0.0).r;
          float r = length(vec2((lon - lo) * cos(la), lat - la)) * rows / PI, soft = px * rows / PI * .5, on = smoothstep(.491, .495, ht), tall = smoothstep(.52, .68, ht), spot = smoothstep(.22 + tall * .14 + soft, .22 + tall * .14 - soft, r) * on;
          float wink = hash(vec3(row, floor(x), 2.0)), town = step(.955, wink) * on * (.6 + .4 * sin(time * 1.3 + wink * 900.0));
          vec3 sea = mix(vec3(.0025, .0075, .0170), vec3(.005, .026, .056), day * (.35 + .65 * max(mu, 0.0))), ground_ = mix(vec3(.004, .011, .020), vec3(.012, .046, .074), day * (.4 + .6 * max(mu, 0.0)));
          vec3 face = mix(sea, ground_, land); face += ICE * spot * (.11 + .17 * day * (.40 + .60 * max(mu, 0.0))) * (.50 + .80 * tall) + mix(ICE, AMBER, .75) * spot * town * (.85 - .45 * day);
          face += ICE * smoothstep(.010, .0, abs(h - .494)) * (.045 + .16 * day);                                                  // 해안선
          float k1 = px * 12.0 / PI * .55, k2 = px * 12.0 / PI * .55 / max(cos(lat), .15); face += ICE * max(line(lat * 12.0 / PI, k1, 1.5), line(lon * 12.0 / PI, k2, 1.5) * smoothstep(1.35, 1.1, abs(lat))) * (.028 + .07 * day);
          float cl = textureLod(map, vec2(q.x + time * .0005, q.y), 0.0).g, edge = mix(.70, .46, cover), cloud = smoothstep(edge, edge + .2, cl); face = mix(face, vec3(.30, .42, .52) * (.02 + day * (.25 + .75 * max(mu, 0.0))), cloud * .26);
          float scan = fract(lat / PI + .5 - time * .022); face += ICE * (exp(-scan * 60.0) * .16 + exp(-pow((scan - .5) * 400.0, 2.0)) * .0) * (.4 + spot * 2.0);                                   // 훑고 지나가는 빛
          vec3 H_ = normalize(sun - d); face += vec3(.80, .92, 1.0) * (pow(max(dot(n, H_), 0.0), 140.0) * .35 + pow(max(dot(n, H_), 0.0), 18.0) * .008) * (1.0 - land * .7) * day; face += AMBER * dusk * .035;
          float haze = pow(1.0 - view, 3.0); col = face + mix(ICE, AMBER, dusk * .6) * haze * (.02 + .10 * smoothstep(-.2, .4, mu));
        } else col = stars(d) + vec3(.004, .008, .016) * pow(max(0.0, 1.0 - abs(dot(d, normalize(vec3(.5, .8, .35)))) * 2.6), 2.0);
        float hgt = max(miss - 1.0, 0.0); if (space_ > .5 && b > 0.0) { float lit = smoothstep(-.25, .35, toward); vec3 air = mix(mix(AMBER, ICE, .25), ICE, smoothstep(-.05, .3, toward)); col += air * (exp(-hgt * 130.0) * .62 + exp(-hgt * 14.0) * .014) * (lit + .10);
          float shell = abs(hgt - .032), kk = fwidth(hgt) + 1e-5, a = atan(near.y, near.x) * 28.6479; col += ICE * smoothstep(kk * 1.3, kk * .3, shell) * step(.22, fract(a * .1 + time * .01)) * .16; col += ICE * smoothstep(kk, 0.0, abs(hgt - .040) - .005 * step(fract(a * .2), .06) - .0022) * smoothstep(.10, .03, abs(fract(a) - .5)) * .22; }      // 대기 바깥의 눈금띠
        float sd = dot(d, sun); if (space_ > .5) col += vec3(.90, .96, 1.0) * (smoothstep(.99965, .9998, sd) * 22.0 + pow(max(sd, 0.0), 1400.0) * 2.4) + mix(ICE, vec3(1), .3) * pow(max(sd, 0.0), 220.0) * .05;
        o = vec4(col, 1);
      }`);
    /* 도시를 잇는 길과 위성: 행성 뒤로 넘어가면 가려짐 */
    const link = program(`layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in vec2 how; ${CAMERA} uniform vec2 size_; uniform float time; out vec2 w; flat out float kind, id; out float seen;
      vec3 back(vec3 n) { float s = turn, t = tip; n = vec3(n.x * cos(s) - n.z * sin(s), n.y, n.z * cos(s) + n.x * sin(s)); return vec3(n.x, n.y * cos(t) + n.z * sin(t), n.z * cos(t) - n.y * sin(t)); }
      vec3 way(float t) { if (how.y > .5) { float v = t * 6.2832; vec3 c = vec3(cos(v), 0, sin(v)) * a.y; return vec3(c.x, c.y * cos(a.x) - c.z * sin(a.x), c.y * sin(a.x) + c.z * cos(a.x)); }
        float g = acos(clamp(dot(a, b), -1.0, 1.0)); return back((a * sin((1.0 - t) * g) + b * sin(t * g)) / sin(g)) * (1.0 + sin(t * 3.14159) * g * .16); }
      vec4 put(vec3 p) { p += middle(); return vec4((p.xy / -p.z - lean * .012) / .47 / vec2(aspect, 1.0), 0, 1) * step(p.z, -.05); }
      void main() { float n = 64.0, t = float(gl_VertexID >> 1) / n, side = float(gl_VertexID & 1) * 2.0 - 1.0; vec3 p = way(t); vec4 A = put(p), B = put(way(t + .004)); vec2 dir = normalize((B.xy - A.xy) * size_ + 1e-6);
        vec3 e = p + middle(), v = normalize(e); float k = dot(v, middle()), m = k * k - dot(middle(), middle()) + 1.0; seen = m > 0.0 && k - sqrt(max(m, 0.0)) < length(e) - .012 ? 0.0 : 1.0;
        gl_Position = A.w < .5 ? vec4(2, 2, 2, 1) : A + vec4(vec2(-dir.y, dir.x) * side * 2.2 / size_, 0, 0); w = vec2(t, side); kind = how.y; id = how.x; }`,
      `in vec2 w; flat in float kind, id; in float seen; uniform float time; out vec4 o; void main() { float soft = exp(-w.y * w.y * 4.0), run = fract(w.x - time * (kind > .5 ? .012 : .16) - id), dot_ = kind > .5 ? smoothstep(.994, .999, run) * 5.0 + .8 * smoothstep(.90, 1.0, run) * .5 : smoothstep(.86, 1.0, run) * 1.5;
        vec3 c = mix(vec3(.40, .74, 1.0), vec3(1.0, .80, .52), dot_ > .02 && kind < .5 ? .55 * dot_ : 0.0); o = vec4(c * soft * ((kind > .5 ? .07 : .13) + dot_ * .6) * smoothstep(.0, 1.0, seen) * (kind > .5 ? 1.0 : smoothstep(0.0, .03, w.x) * smoothstep(1.0, .97, w.x)), 0); }`);
    const last_ = program(QUAD, `uniform sampler2D tex, soft; uniform vec2 px; uniform vec4 box[${MOST}]; uniform float rad[${MOST}]; uniform int count; uniform vec2 light; uniform vec4 wave[4]; uniform float unit, shade, seed, time; in vec2 uv; out vec4 o; ${TONE}
      float sd(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r; }
      vec3 look(vec2 p, float lod) { return textureLod(tex, p, lod).rgb; }
      vec3 mist(vec2 p) { vec3 c = vec3(0); for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472 + .4; c += textureLod(tex, p + vec2(cos(a), sin(a)) * px * 24.0 * unit, 5.2).rgb; } return c / 6.0; }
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
          vec3 fog = mist(uv + off * 2.0 * px); fog = fog / (1.0 + fog * 14.0) * .30 + vec3(.0034, .0048, .0076);
          col = mix(fog, clear_ / (1.0 + clear_ * 1.1) * .8 + .008, smoothstep(.0, 1.0, k * k) * .82);
          vec2 to = light - p; float dist = length(to) / (260.0 * unit); to = normalize(to + .01); float face = dot(n, to);
          float line = smoothstep(-1.9 * unit, -.5 * unit, d) , inner = exp(-pow((d + 3.4 * unit) / (2.3 * unit), 2.0));
          col += vec3(1.0, .97, .92) * line * (.045 + .42 * pow(max(face, 0.0), 2.5) * exp(-dist * .55) + .13 * pow(max(-face, 0.0), 3.0));                      // 빛 쪽 테두리와 맞은편 테두리의 반짝임
          col += vec3(1.0, .96, .9) * inner * pow(max(face, 0.0), 3.0) * .055 * exp(-dist * .4);
          col += vec3(1.0, .95, .88) * (.019 * exp(-dot(p - light, p - light) / pow(210.0 * unit, 2.0)) + .005 * smoothstep(.2, 1.0, c.y / h.y));                      // 표면에 번지는 광택
          col *= 1.0 - .22 * exp(-pow((d + 9.0 * unit) / (8.0 * unit), 2.0)) * max(-face, 0.0); col += glint * .05;
          col = mix(col, look(uv, 0.0), smoothstep(-1.0, 0.0, d));
        } else { vec2 a = uv + off * px; vec3 m = look(a, 0.0), n4 = (look(a + vec2(px.x, 0), 0.0) + look(a - vec2(px.x, 0), 0.0) + look(a + vec2(0, px.y), 0.0) + look(a - vec2(0, px.y), 0.0)) * .25; col = max(m + (m - n4) * .8, 0.0) * (1.0 - cast_ * .75); col += glint * .06; }
        col += textureLod(soft, uv, 0.0).rgb * .03 * (d < 0.0 ? .25 : 1.0);
        vec2 v = uv - .5; col *= shade * (1.0 - dot(v, v) * .5);
        o = vec4(film(col * 1.05) + grain(p + seed) / 170.0, 1);
      }`);
    while (!kit.ready()) await new Promise((r) => setTimeout(r, 25));
    if (gl.isContextLost()) return false;
    map.use(); paintMap(); full();
    /* 도시: 땅 위의 자리를 작은 지도에서 골라 잇는 길로 씀 */
    const tiny = target(96, 48, { hdr: false }), px = new Uint8Array(96 * 48 * 4);
    tiny.use(); copy({ map: map.tex }); full();
    gl.readPixels(0, 0, 96, 48, gl.RGBA, gl.UNSIGNED_BYTE, px); tiny.free();
    const towns = [];
    for (let i = 0; i < 96 * 48 && towns.length < 26; i++) { const k = i * 1597 % (96 * 48), x = k % 96, y = Math.floor(k / 96), lat = ((y + .5) / 48 - .5) * Math.PI, lon = ((x + .5) / 96 - .5) * 2 * Math.PI, at = [Math.cos(lon) * Math.cos(lat), Math.sin(lat), Math.sin(lon) * Math.cos(lat)]; if (px[k * 4] > 128 && px[k * 4] < 165 && Math.abs(lat) < 1.1 && towns.every((t) => t[0] * at[0] + t[1] * at[1] + t[2] * at[2] < .965)) towns.push(at); }
    const ways = [];
    towns.forEach((a, i) => towns.map((b, j) => [a[0] * b[0] + a[1] * b[1] + a[2] * b[2], j, b]).filter((r) => r[1] > i && r[0] > -.1 && r[0] < .93).sort((p, q) => q[0] - p[0]).slice(0, 2).forEach((r) => ways.push([...a, ...r[2], (i * 37 % 100) / 100, 0])));
    for (const [tilt, big, at] of [[.5, 1.34, 0], [.5, 1.36, .5], [-.9, 1.52, .3]]) ways.push([tilt, big, 0, 0, 0, 0, at, 1]);      // 위성 궤도
    /* 도시가 지평선 가까이에 가장 많이 보이는 쪽을 앞으로 */
    const seen = (s, t) => towns.reduce((n, [x, y, z]) => { const a = x * Math.cos(s) - z * Math.sin(s), c = z * Math.cos(s) + x * Math.sin(s), v = y * Math.cos(t) + c * Math.sin(t), w = c * Math.cos(t) - y * Math.sin(t); return n + (v > .72 && w > .1 ? -.6 : v > .1 && w > .1 ? 1 : 0) - Math.abs(a) * .1; }, 0);
    let best = -99; for (let s = 0; s < 6.28; s += .2) for (const t of [.1, .35, .6]) if (seen(s, t) > best) { best = seen(s, t); front = [s, t]; }
    const lines = new Float32Array(ways.flat()), linesV = gl.createVertexArray(), linesB = gl.createBuffer();
    gl.bindVertexArray(linesV); gl.bindBuffer(gl.ARRAY_BUFFER, linesB); gl.bufferData(gl.ARRAY_BUFFER, lines, gl.STATIC_DRAW);
    [[3, 0], [3, 12], [2, 24]].forEach(([n, from], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, from); gl.vertexAttribDivisor(i, 1); });
    gl.bindTexture(gl.TEXTURE_2D, map.tex); gl.generateMipmap(gl.TEXTURE_2D);
    art = { world, last_, link, linesV, ways: ways.length, map };
    size();
    return true;
  }
  function size() {
    W = innerWidth; H = innerHeight; P = Math.min(Pace.battery ? 1.5 : 2, devicePixelRatio || 1); dirty = true;
    if (!art) return;
    canvas.width = Math.round(W * P); canvas.height = Math.round(H * P);
    scene && (scene.free(), glow.free());
    scene = kit.target(canvas.width * scale, canvas.height * scale, { mips: true }); glow = kit.bloom(scene.w, scene.h, 4);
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
    s.tx = ((mouse[0] - r.left) / r.width - .5) * (big ? 3 : 2); s.ty = ((mouse[1] - r.top) / r.height - .5) * (big ? 3 : 2); s.tk = big ? 1.002 : 1.006;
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
      if (screen !== "today") return;                       // 다른 화면에서는 뒤에 가려져 있으니 다시 그리지 않음
      mouse = [e.clientX, e.clientY]; touched = performance.now(); lightAim = [.7 + (e.clientX / W - .7) * .4, .85 + (.15 - e.clientY / H) * .4];
      if (carry) {
        const s = spring(carry.card); carry.far += Math.abs(e.movementX) + Math.abs(e.movementY);
        if (carry.far > 8) { s.held = true; document.body.classList.add("carrying"); s.tx = e.clientX - carry.x + carry.dx; s.ty = e.clientY - carry.y + carry.dy; s.tk = 1.02;
          const list = cards(), me = list.indexOf(carry.card), at = list.findIndex((c, i) => { if (i === me || c.hidden) return false; const r = c.getBoundingClientRect(), z = spring(c); return mouse[0] > r.left - z.x && mouse[0] < r.right - z.x && mouse[1] > r.top - z.y && mouse[1] < r.bottom - z.y; });
          if (at >= 0 && performance.now() - carry.t > 350) { carry.t = performance.now(); swap(me, at); s.tx = e.clientX - carry.x + carry.dx; s.ty = e.clientY - carry.y + carry.dy; } }
      } else if (hold) { const dt = Math.max(8, performance.now() - hold.t) / 1000, dx = e.clientX - hold.x, dy = e.clientY - hold.y; hold.far += Math.abs(dx) + Math.abs(dy); turn -= dx * .0010; tip += dy * .0008; turnV = turnV * .5 - dx * .0010 / dt * .3; tipV = tipV * .5 + dy * .0008 / dt * .3; Object.assign(hold, { x: e.clientX, y: e.clientY, t: performance.now() }); }
      else leanTo(e.target);
      run();
    }, { passive: true });
    addEventListener("pointerdown", (e) => {
      if (screen !== "today" || e.button) return;
      touched = performance.now();
      const card = e.target.closest("#today .today-grid > .card"), press = e.target.closest("button, input, a, select");
      ripples = [...ripples, { x: e.clientX, y: e.clientY, t: performance.now(), k: card || press ? .18 : .5 }].slice(-4); run();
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
    const look = { aspect: W / H, time, turn: turn + front[0] + time * .0022, tip: tip + front[1], lean: [(light[0] - .5) * 2, (light[1] - .5) * 2], narrow: W < 720 ? 1 : 0 };
    scene.use(); art.world({ ...look, map: art.map.tex, cover, sun: sun(hour) }); kit.full();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); art.link({ ...look, size_: [scene.w / 2, scene.h / 2] }); gl.bindVertexArray(art.linesV); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 130, art.ways); gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, scene.tex); gl.generateMipmap(gl.TEXTURE_2D); glow.run(scene, .8);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    art.last_({ tex: scene.tex, soft: glow.tex, px: [1 / canvas.width, 1 / canvas.height], box: rects, rad: rads, count: list.length, light: [light[0] * canvas.width, light[1] * canvas.height], wave: waves, unit: u, shade, seed: time % 5, time }); kit.full();
    dirty = false;
  }
  /* 손대면 60장, 놓아 두면 천천히: 움직임이 없을 때 노트북이 뜨거워지지 않게 */
  function frame(now) {
    raf = 0;
    if (last && now - last < Pace.busy) return run();
    if (document.hidden || !art || gl.isContextLost()) return;
    const dt = Math.min(.05, (now - last) / 1000 || .016), aim = screen === "today" ? 1 : screen === "voice" || screen === "war" ? .03 : .2;
    const moving = move(dt), fade = Math.abs(aim - shade) > .004, near = now - touched, lit_ = Math.abs(lightAim[0] - light[0]) + Math.abs(lightAim[1] - light[1]) > .001;
    const active = moving || fade || lit_ || carry || hold || ripples.length || Math.abs(turnV) + Math.abs(tipV) > .0006 || Math.abs(coverAim - cover) > .003;
    shade += (aim - shade) * Math.min(1, dt * 6); if (!fade) shade = aim;
    const k = 1 - Math.exp(-dt * 7); light = light.map((v, i) => v + (lightAim[i] - v) * k); cover += (coverAim - cover) * Math.min(1, dt * 1.2);
    if (!hold) { turn += turnV * dt; tip += tipV * dt; const slow = Math.exp(-dt * 1.7); turnV *= slow; tipV *= slow; } tip = Math.max(-.7, Math.min(.7, tip));
    last = now; draw(now); drawn++;
    if (active) raf = requestAnimationFrame(frame);
    else { clearTimeout(idle); idle = setTimeout(run, still || calm.matches || screen !== "today" ? 60000 : !document.hasFocus() ? 2000 : near < 45000 ? (Pace.battery ? 125 : 66) : 1000); }
  }
  let idle = 0, drawn = 0, gone = false;
  function run() { clearTimeout(idle); if (!raf && art && !document.hidden) raf = requestAnimationFrame(frame); }
  function quit() { art = null; document.body.classList.remove("world", "flat-glass"); const lose = gl.getExtension("WEBGL_lose_context"); gone = true; lose && lose.loseContext(); }      // 그래픽 장치가 없어 너무 느린 곳: 가벼운 옛 배경으로
  /* 다음에 켤 때 그림이 준비되기 전까지 보여 줄 마지막 풍경 (이 기기에만 저장) */
  function keep() {
    if (!art || screen !== "today" || document.hidden) return;
    try { draw(performance.now()); const c = document.createElement("canvas"); c.width = 1280; c.height = Math.round(1280 * H / W); c.getContext("2d").drawImage(canvas, 0, 0, c.width, c.height); localStorage.setItem("world-shot", c.toDataURL("image/jpeg", .72)); } catch (e) { /* 저장 칸이 없으면 다음에도 옛 배경부터 */ }
  }
  try { const shot = localStorage.getItem("world-shot"); if (shot && shot.startsWith("data:image/jpeg")) { const l = document.querySelector(".light"); l.style.background = `url("${shot}") center / 100% 100%`; l.classList.add("shot"); } } catch (e) { /* 옛 배경 */ }
  async function start() {
    if (gone) return;
    try { if (await build()) { document.body.classList.add("world"); if (still) document.body.classList.add("flat-glass"); if (bench(1) > 400 && bench(1) > 400 && bench(1) > 400) return quit(); for (let i = 0; i < 4 && (cost = Math.min(bench(1), bench(2))) > 16; i++) { scale *= .8; size(); } arrange(); run(); setTimeout(keep, 3500); } } catch (e) { document.body.classList.remove("world"); art = null; Report.send(e.message, e.stack); }
  }
  addEventListener("resize", () => { if (art && (innerWidth !== W || innerHeight !== H)) size(); arrange(); run(); });
  addEventListener("pace", () => { size(); run(); });
  document.addEventListener("visibilitychange", () => { last = 0; run(); });
  document.addEventListener("scroll", () => { if (screen === "today") { touched = performance.now(); run(); } }, { capture: true, passive: true });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); art = null; document.body.classList.remove("world"); });
  canvas.addEventListener("webglcontextrestored", start);
  new ResizeObserver(() => run()).observe($("today"));
  start();
  /* 한 장을 그리는 데 GPU 가 쓰는 시간(ms). 마지막 점을 읽어 와 다 그릴 때까지 기다림 */
  function bench(n = 20) { if (!art) return 0; const px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < n; i++) { draw(performance.now()); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / n).toFixed(1); }
  function pulse(x, y, k) { if (still || !art) return; touched = performance.now(); ripples = [...ripples, { x, y, t: touched, k }].slice(-4); run(); }      // 목소리가 커질 때 풍경에 퍼지는 물결
  function drift(by) { if (still || !art) return; turn += by; touched = performance.now(); run(); }
  return { run, pulse, drift, bench, weather(w) { coverAim = CLOUD[w && w.sky] ?? .45; arrange(); run(); }, get stats() { return { on: !!art, drawn, scale, cost, order: order.join() }; } };
})();
