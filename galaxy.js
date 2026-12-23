"use strict";
/* 사실적인 나선 은하 (WebGL2, 외부 라이브러리 없음). 그림만 맡고, 자료·조작은 space.js.
   별: 반지름마다 조금씩 돌아간 타원 궤도(밀도파)에 놓고 흑체 온도로 색을 정함. 먼지: 푸른빛을 더 많이 가림.
   문서: 자기 주제의 태양빛을 받는 행성(구를 픽셀마다 계산: 낮밤, 광택, 대기, 고리와 그 그림자). */
const Galaxy = (canvas, small) => {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const kit = GLKit(gl), { program, target, full, QUAD, NOISE, TONE } = kit;
  const R = 1000, WIND = 3.27, arm = (r) => Math.log(Math.max(r, 60) / 90) * WIND;      // 나선팔의 각도 (감긴 각 17도)
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, bell = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.0;

  /* ---------- 별과 가스 놓기 ---------- */
  const STARS = small ? 30000 : 76000, GAS = small ? 600 : 1250, DUST = small ? 1000 : 2300, PINK = small ? 90 : 200;
  /* 별 하나: a(긴반지름) th(처음 각) y 짧은쪽비율 | r g b 밝기 | 크기 */
  const stars = new Float32Array(STARS * 9);
  const clumps = Array.from({ length: 300 }, () => { const r = 170 + 780 * Math.pow(rnd(), .8), side = rnd() < .5 ? 0 : Math.PI; return [r, arm(r) + side + bell() * .16, 4 + rnd() * 11]; });
  for (let i = 0; i < STARS; i++) {
    const kind = i / STARS;
    let a, th, y, flat = 1, k, light, size = 1;
    if (kind < .2) {                                           // 가운데 부푼 곳: 늙고 붉은 별
      a = -70 * Math.log(1 - rnd() * .97) * .85; const up = 2 * rnd() - 1; y = a * up * .62; a *= Math.sqrt(1 - up * up * .6); th = rnd() * 6.283; flat = .72; k = 3300 + rnd() * 1700; light = .35 + rnd() * .4;
    } else if (kind < .56) {                                   // 원반 전체의 늙은 별
      a = Math.min(R * 1.12, -270 * Math.log(1 - rnd() * .985) + 40); th = rnd() * 6.283; y = bell() * 15; flat = .84; k = 3900 + rnd() * 2600; light = .22 + rnd() * .3;
    } else if (kind < .9) {                                    // 나선팔의 젊은 별
      a = 120 + 900 * Math.pow(rnd(), .85); const spread = .13 + .3 * rnd() * rnd(); th = (rnd() < .5 ? 0 : Math.PI) + bell() * spread * 1.8 + (rnd() < .22 ? 1.35 + bell() * .3 : 0); y = bell() * 7; k = 5600 + rnd() * rnd() * 13000; light = .24 + .5 * Math.pow(rnd(), 5) * 3;
    } else {                                                   // 갓 태어난 별 무리
      const [r, w, wide] = clumps[Math.floor(rnd() * clumps.length)]; a = r + bell() * wide; th = w - arm(a) + bell() * wide / r; y = bell() * wide * .5; k = 9000 + rnd() * 14000; light = .3 + 1.6 * Math.pow(rnd(), 6);
    }
    if (rnd() < .004) { size = 1.7; light = 1.6 + rnd() * 2.2; }
    const c = starColor(k);
    stars.set([a, th, y, flat, c[0] * light, c[1] * light, c[2] * light, size, rnd()], i * 9);
  }
  const puffs = (n, make) => { const out = new Float32Array(n * 9); for (let i = 0; i < n; i++) out.set(make(i / n), i * 9); return out; };
  const at = (r, th, y) => [Math.cos(th) * r, y, Math.sin(th) * r];
  const gas = puffs(GAS, (n) => {
    if (n < .3) { const r = -95 * Math.log(1 - rnd() * .95), w = rnd() * 6.283, c = starColor(3900); return [...at(r, w, bell() * r * .28), 60 + rnd() * 90, ...c.map((v) => v * .030 * Math.exp(-r / 210)), rnd() * 6.283, Math.floor(rnd() * 4)]; }
    if (n < .52) { const r = Math.min(960, -230 * Math.log(1 - rnd() * .97) + 60), c = starColor(4600 + r * 2.2); return [...at(r, rnd() * 6.283, bell() * 12), 90 + rnd() * 90, ...c.map((v) => v * .017 * (1.1 - r / 1000)), rnd() * 6.283, 4]; }      // 원반 전체에 깔린 희미한 별빛
    const r = 110 + 880 * rnd(), minor = rnd() < .13, w = arm(r) + (rnd() < .5 ? 0 : Math.PI) + (minor ? 1.35 : 0) + bell() * .27, c = starColor(r < 330 ? 5600 : 8200 + rnd() * 3500);
    return [...at(r, w, bell() * 9), 38 + rnd() * 78, ...c.map((v) => v * .050 * (minor ? .35 : 1) * (1.15 - r / 1150)), rnd() * 6.283, Math.floor(rnd() * 4)];
  });
  const pink = puffs(PINK, () => { const [r, w] = clumps[Math.floor(rnd() * clumps.length)], l = .035 + .1 * rnd() * rnd(); return [...at(r + bell() * 10, w + .035 + bell() * .03, bell() * 5), 6 + 20 * rnd() * rnd(), l * 1.0, l * .34, l * .43, rnd() * 6.283, Math.floor(rnd() * 4)]; });
  const dust = puffs(DUST, (n) => {
    const r = 95 + 850 * Math.pow(rnd(), .9), spur = rnd() < .24, w = arm(r) - .19 + (rnd() < .5 ? 0 : Math.PI) + (spur ? rnd() * 1.5 : bell() * .085), d = (spur ? .15 : .32) * (.5 + rnd()) * (1.15 - r / 1200);
    return [...at(r, w, bell() * 4), (spur ? 9 : 13) + rnd() * 34, d * .5, d * .74, d, rnd() * 6.283, Math.floor(rnd() * 4)];
  });
  const sky = new Float32Array((small ? 1800 : 4200) * 7);
  for (let i = 0; i < sky.length / 7; i++) { const z = 2 * rnd() - 1, w = rnd() * 6.283, s = Math.sqrt(1 - z * z), l = .05 + 1.1 * Math.pow(rnd(), 9), c = starColor(3400 + rnd() * 9000); sky.set([s * Math.cos(w), z, s * Math.sin(w), c[0] * l, c[1] * l, c[2] * l, l > .6 ? 1.7 : 1.05], i * 7); }

  function buffer(data, sizes, usage = gl.STATIC_DRAW, each = 0) {
    const vao = gl.createVertexArray(), buf = gl.createBuffer(), stride = sizes.reduce((a, b) => a + b) * 4;
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    let from = 0;
    sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, from); gl.vertexAttribDivisor(i, each); from += n * 4; });
    return { vao, buf };
  }
  const starsB = buffer(stars, [4, 3, 1, 1]), gasB = buffer(gas, [4, 3, 1, 1]), pinkB = buffer(pink, [4, 3, 1, 1]), dustB = buffer(dust, [4, 3, 1, 1]), skyB = buffer(sky, [3, 3, 1]);
  const MOST = 700, bodies = new Float32Array(MOST * 16), bodyB = buffer(bodies.byteLength, [4, 4, 4, 4], gl.DYNAMIC_DRAW, 1), ties = new Float32Array(900 * 11), tieB = buffer(ties.byteLength, [3, 3, 3, 2], gl.DYNAMIC_DRAW, 1);

  /* ---------- 셰이더 ---------- */
  const PROJ = `uniform mat4 view; uniform vec2 half_, mid; uniform float focal, dpr;
    vec4 toEye(vec3 v) { float d = -v.z; return vec4(v.xy * focal / half_ + mid * d, (d * (F + N) - 2.0 * F * N) / (F - N), d); }`.replace("vec4 toEye", "const float N = .4, F = 16000.0;\n    vec4 toEye");
  const ICE = `vec3 ice(vec3 c) { float l = dot(c, vec3(.3, .5, .2)), warm = clamp((c.r - c.b) / max(l, 1e-4), 0.0, 1.0); vec3 cold = mix(vec3(.24, .50, .92), vec3(.80, .95, 1.06), smoothstep(.0, .8, l)) * l * 1.18; return mix(cold, mix(c, vec3(l), .35), .10 + .42 * warm * smoothstep(.12, .9, l)); }`;
  const starP = program(`layout(location=0) in vec4 path; layout(location=1) in vec3 tone; layout(location=2) in float size; layout(location=3) in float id; ${PROJ}
    uniform float time, fade; uniform sampler2D veil; uniform float up; out vec3 c; ${ICE}
    void main() {
      float th = path.y + (path.w < .99 ? time * 3.2 / max(path.x, 40.0) : 0.0), tilt = log(max(path.x, 60.0) / 90.0) * ${WIND};
      vec2 e = vec2(cos(th) * path.x, sin(th) * path.x * path.w);
      vec3 p = vec3(e.x * cos(tilt) - e.y * sin(tilt), path.z, e.x * sin(tilt) + e.y * cos(tilt));
      vec4 v = view * vec4(p, 1); gl_Position = toEye(v.xyz);
      float d = -v.z;
      vec2 at = gl_Position.xy / gl_Position.w * .5 + .5;
      float behind = smoothstep(5.0, -5.0, path.z * up);                            // 먼지층 너머의 별만 가려짐
      c = tone * mix(vec3(1), pow(vec3(textureLod(veil, at, 0.0).a), vec3(.75, 1.15, 1.6)), .25 + .75 * behind);
      c *= clamp(620.0 / d, .34, 1.5) * smoothstep(6.0, 60.0, d) * (.9 + .1 * sin(time * (1.0 + id * 3.0) + id * 50.0)) * fade; c = ice(c * 1.45);
      gl_PointSize = size * dpr * clamp(1.02 + 90.0 / d, 1.0, 1.9);
    }`, "in vec3 c; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.0; o = vec4(c * smoothstep(1.0, .15, d), 0); }");
  const skyP = program(`layout(location=0) in vec3 dir; layout(location=1) in vec3 tone; layout(location=2) in float size; ${PROJ} out vec3 c;
    void main() { gl_Position = toEye(mat3(view) * dir * 9000.0); gl_PointSize = size * dpr * 1.1; c = tone; }`, "in vec3 c; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.0; o = vec4(c * smoothstep(1.0, .1, d), 0); }");
  const puffP = program(`layout(location=0) in vec4 at; layout(location=1) in vec3 tone; layout(location=2) in float turn; layout(location=3) in float kind; ${PROJ}
    uniform float scale, near_, much; out vec3 c; flat out vec4 spin;
    void main() { vec4 v = view * vec4(at.xyz, 1); gl_Position = toEye(v.xyz); float px = at.w * focal * scale / max(-v.z, 1.0);
      gl_PointSize = clamp(px, 1.0, 420.0); c = tone * much * smoothstep(near_, near_ * 5.0, -v.z) * smoothstep(420.0, 230.0, px);
      if (dot(c, vec3(1)) < .0012 || px > 420.0) gl_Position = vec4(2, 2, 2, 1);      // 보이지 않을 조각은 아예 그리지 않음
      spin = vec4(cos(turn), sin(turn), mod(kind, 2.0) * .5, floor(kind / 2.0) * .5); }`,
    `uniform sampler2D cloud; uniform float veil; in vec3 c; flat in vec4 spin; out vec4 o;
    void main() { vec2 p = gl_PointCoord - .5; p = vec2(p.x * spin.x - p.y * spin.y, p.x * spin.y + p.y * spin.x); if (dot(p, p) > .25) discard;
      float a = spin.w > .9 ? exp(-dot(p, p) * 18.0) - .011 : texture(cloud, (p + .5) * .5 + spin.zw).r; o = vec4(c * a, veil * dot(c, vec3(.33)) * a * 1.2); }`);
  /* 구름 조각 네 가지: 가장자리로 갈수록 사라지는 갈래진 연기 */
  const cloudT = target(256, 256, { hdr: false, mips: true });
  const smoke = program(QUAD, `in vec2 uv; out vec4 o; ${NOISE} void main() { vec2 cell = floor(uv * 2.0), p = fract(uv * 2.0) - .5; vec3 q = vec3(p * 5.0, 3.7 + cell.x * 11.0 + cell.y * 23.0);
    float w = fbm(q + 2.2 * vec3(fbm(q + 5.1, 4), fbm(q + 9.7, 4), 0), 6); o = vec4(vec3(smoothstep(.5, .06, length(p)) * smoothstep(.28, .78, w) * 1.5), 1); }`);
  let baked = false;
  function bake() { baked = true; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); cloudT.use(); smoke(); full(); gl.bindTexture(gl.TEXTURE_2D, cloudT.tex); gl.generateMipmap(gl.TEXTURE_2D); }

  /* 태양과 행성. body = 자리·반지름 | 색·종류 | 빛이 오는 자리·씨앗 | 켜짐, 흐림, 고리, 최소 크기(px) */
  const bodyP = program(`layout(location=0) in vec4 at; layout(location=1) in vec4 tone; layout(location=2) in vec4 sun; layout(location=3) in vec4 how; ${PROJ}
    out vec2 q; flat out vec4 t, h; flat out vec3 L, middle; flat out float px, id, wide;
    void main() {
      vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; vec4 v = view * vec4(at.xyz, 1); float d = max(-v.z, .5);
      px = at.w * focal / d; float r = max(px, how.w) / px * at.w;
      wide = tone.w > 8.5 ? mix(9.0, 5.5, smoothstep(3.0, 40.0, px)) : how.z > .5 && px > 4.0 ? 2.3 : mix(3.4, 1.35, smoothstep(3.0, 9.0, px)); 
      q = corner * wide; middle = v.xyz; L = mat3(view) * normalize(sun.xyz - at.xyz + 1e-4); t = tone; h = how; id = sun.w;
      gl_Position = -v.z < .5 ? vec4(2, 2, 2, 1) : toEye(v.xyz + vec3(q * r, 0));
    }`, `in vec2 q; flat in vec4 t, h; flat in vec3 L, middle; flat in float px, id, wide; uniform mat4 view; uniform float time; out vec4 o; ${NOISE}
    const vec3 AXIS = normalize(vec3(.32, 1.0, .18)), COLD = vec3(.50, .80, 1.0);
    float line(float x, float w) { float f = abs(fract(x - .5) - .5), k = max(fwidth(x), 1e-4); k = k > .5 ? .5 : k; return smoothstep(k * w, k * (w - 1.0), f) * smoothstep(.5, .18, k); }      // 화면에서 늘 같은 굵기의 선
    /* 기울어진 고리 하나: 반지름 R, 도는 빈틈 gap */
    float hoop(vec2 p, vec3 N, float R, float gap, float v) { float nz = abs(N.z) < .06 ? .06 : N.z, z = -dot(p, N.xy) / nz; vec3 r = vec3(p, z); float l = length(r), k = fwidth(l) + 1e-4; if (z < 0.0 && dot(p, p) < 1.0) return 0.0;
      vec3 u = normalize(cross(N, vec3(.31, .2, .93))), w = cross(N, u); float a = atan(dot(r, w), dot(r, u)) / 6.2832 + .5; return smoothstep(k * 1.5, k * .4, abs(l - R)) * smoothstep(gap, gap + .01, fract(a * 2.0 + v)) * smoothstep(.55, .1, k); }
    void main() {
      float d = length(q), dim = h.y; mat3 eye = mat3(view);
      if (t.w > 8.5) {                                                                  // 주제: 에너지 핵과 둘레를 도는 고리
        float big = smoothstep(4.0, 22.0, px), edge = fwidth(d) + .002, halo = pow(max(0.0, 1.0 - d / wide), 3.4) / (1.0 + d * d * .8);
        vec3 c = t.rgb * halo * mix(1.25, .20, big); vec2 s = abs(q);
        c += t.rgb * (1.0 - big) * .55 * exp(-s.y * 11.0 - s.x * .7) * pow(max(0.0, 1.0 - d / wide), 1.5);      // 렌즈에 생기는 가로 빛줄기
        float a = 0.0;
        if (d < 1.0 + edge) { float z = sqrt(max(0.0, 1.0 - d * d)); vec3 n = transpose(eye) * vec3(q, z); float turn = time * .12 + id, lon = atan(n.z, n.x) + turn, g = noise(n * 5.0 + time * .25 + id) * .6 + noise(n * 13.0 - time * .3) * .4;
          float net = max(line(asin(clamp(n.y, -1.0, 1.0)) * 5.1, 1.3), line(lon * 2.546, 1.3) * smoothstep(.1, .3, 1.0 - abs(n.y)));
          vec3 face = t.rgb * (.10 + .55 * g * g + .62 * pow(z, 4.0)) + vec3(.7, .9, 1.0) * (net * .42 + pow(1.0 - z, 3.0) * .8); a = smoothstep(1.0 + edge, 1.0 - edge, d); c = mix(c, mix(t.rgb * 1.7, face, big), a); }
        if (big > .01) { vec3 N1 = normalize(eye * vec3(.25, 1.0, .1)), N2 = normalize(eye * vec3(sin(time * .11 + id) * .9, .55, cos(time * .11 + id) * .9)); c += (t.rgb * .5 + .35) * big * (hoop(q, N1, 1.55, .12, time * .05) * .75 + hoop(q, N1, 1.68, .62, -time * .09) * .55 + hoop(q, N2, 1.95, .34, time * .07) * .5); }
        o = vec4(c * (1.0 + h.x * .2), a * big) * dim; return;
      }
      float far = smoothstep(9.0, 3.0, px);
      vec4 dot_ = vec4(t.rgb * dim * (exp(-d * d * 2.4) * 1.5 + .16 * exp(-d * 1.4)) * (1.0 + h.x * 1.6), 0);       // 멀면 반짝이는 점
      if (far >= .999) { o = dot_; return; }
      vec4 c = vec4(0); float edge = fwidth(d) + .001; vec3 N = normalize(eye * AXIS);
      if (d < 1.0 + edge) {                                                              // 문서: 빛을 받는 유리 구에 자료의 종류를 새긴 무늬
        float z = sqrt(max(0.0, 1.0 - d * d)); vec3 n = vec3(q, z), w = transpose(eye) * n; float lat = asin(clamp(w.y, -1.0, 1.0)), lon = atan(w.z, w.x) + time * .06 + id, pole = smoothstep(.0, .25, 1.0 - abs(w.y)), mark = 0.0;
        if (t.w < .5) { vec2 cell = floor(vec2(lon * 3.8197, lat * 3.8197) + .5); mark = max(line(lat * 3.8197, 1.2), line(lon * 3.8197, 1.2) * pole) * .8 + .30 * step(.80, hash(vec3(mod(cell.x, 24.0), cell.y, id))) * pole; }      // PDF: 위선·경선과 켜진 칸
        else if (t.w < 1.5) { float y = lat * 6.0, row = floor(y), f = fract(y), on = hash(vec3(row, id, 3.0)); mark = smoothstep(.02, .06, f) * smoothstep(.15 + on * .7, .1 + on * .7, f) * (.35 + .5 * on) + .35 * step(.72, noise(vec3(lon * 3.0 + time * .2 * (on - .5), row, id))) * step(f, .15 + on * .7); }      // PPT: 층층이 쌓인 띠
        else if (t.w < 2.5) { float rows = 26.0, row = floor(lat * rows / 1.5708 + .5), la = row * 1.5708 / rows, many = max(4.0, floor(cos(la) * rows * 4.0)), x = lon / 6.2832 * many, lo = (floor(x) + .5) / many * 6.2832; vec3 at = vec3(cos(la) * cos(lo), sin(la), cos(la) * sin(lo)); vec2 off = vec2((x - floor(x) - .5) * 6.2832 / many * cos(la), lat - la) * rows; float land = smoothstep(.47, .55, noise(at * 2.3 + id * 7.0) * .7 + noise(at * 5.1 + id) * .3); mark = (.12 + land * 1.05) * smoothstep(.62, .42, length(off)); }      // 한글·워드: 점으로 찍은 대륙
        else if (t.w < 3.5) { float y = lat * 8.5, row = floor(y), f = fract(y), x = lon * 5.0 + row * 1.7, seg = floor(x); mark = step(.3, hash(vec3(mod(seg, 31.0), row, id))) * smoothstep(.22, .30, f) * smoothstep(.62, .54, f) * smoothstep(.04, .1, fract(x)) * smoothstep(1.0, .93, fract(x)) * .8 * pole; }      // 엑셀·글: 줄글처럼 이어진 칸
        else mark = max(line((lat + lon * .5) * 2.5465, 1.4), max(line((lat - lon * .5) * 2.5465, 1.4), line(lat * 2.5465, 1.4))) * .9 * pole;                                                                                                                     // 할 일 등: 마름모 그물
        float raw = dot(n, L), day = smoothstep(-.08, .35, raw) * (.2 + .8 * max(raw, 0.0)), rim = pow(1.0 - z, 2.6), scan = exp(-pow((fract(lat * .3183 + .5 - time * .06) - .5) * 16.0, 2.0));
        if (h.z > .5) { float k = dot(L, N), m = -dot(n, N) / (abs(k) < .02 ? .02 : k); if (m > 0.0) { float r = length(n + L * m); day *= 1.0 - .6 * smoothstep(1.4, 1.5, r) * smoothstep(2.1, 2.0, r); } }      // 고리의 그림자
        vec3 H = normalize(L + vec3(0, 0, 1)); float shine = pow(max(dot(n, H), 0.0), 90.0) * 1.1 + pow(max(dot(n, H), 0.0), 10.0) * .06;
        vec3 glass = vec3(.010, .017, .028) + t.rgb * (.010 + day * .085), face = glass + t.rgb * mark * (.10 + day * .95 + scan * .35 + h.x * .10) * smoothstep(5.0, 16.0, px);
        face += vec3(.92, .97, 1.0) * shine * step(0.0, raw) + mix(COLD, t.rgb, .35) * rim * (.14 + .62 * smoothstep(-.3, .7, raw) + h.x * .16);
        float a = smoothstep(1.0 + edge, 1.0 - edge, d); c = vec4(face * a, a);
      }
      c.rgb += mix(COLD, t.rgb, .35) * exp(-(d - 1.0) * 15.0) * step(1.0, d) * .12 * smoothstep(-.4, .7, dot(normalize(vec3(q, .15)), L)) * (1.0 - c.a);
      if (h.z > .5 && px > 4.0) c.rgb += vec3(1.0, .80, .46) * (hoop(q, N, 1.5, .0, 0.0) + hoop(q, N, 1.62, .5, time * .08) * .8 + hoop(q, N, 2.05, .06, -time * .05) * .7) * .85;      // 별표: 금빛 고리
      o = mix(c * dim, dot_, far); if (o.a + o.r + o.g + o.b < .002) discard;
    }`);
  /* 바닥의 항법 눈금: 동심원, 방위선, 훑고 지나가는 빛. 은하 전체와 고른 별자리에 같은 것을 크기만 달리 씀 */
  const gridP = program(`uniform vec3 at; uniform vec2 lean; uniform float reach; ${PROJ} out vec2 p; void main() { p = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * 1.12; vec4 v = view * vec4(at + vec3(p.x, dot(p, lean), p.y) * reach, 1); gl_Position = toEye(v.xyz); }`,
    `in vec2 p; uniform float time, power, rings_; out vec4 o; void main() { float r = length(p), a = atan(p.y, p.x) / 6.2832 + .5, kr = fwidth(r) + 1e-5, ka = kr / max(r, .02) / 6.2832;
      float f = abs(fract(r * rings_ - .5) - .5) / rings_, c = smoothstep(kr * 1.3, kr * .3, f) * smoothstep(.45, .1, kr * rings_) * .5 * step(r, 1.02), g = abs(fract(a * 12.0 - .5) - .5) / 12.0; c += smoothstep(ka * 1.3, ka * .3, g) * .28 * smoothstep(.16, .3, r) * step(r, 1.0);
      float t = abs(fract(a * 180.0 - .5) - .5) / 180.0, major = step(abs(fract(a * 36.0 - .5) - .5), .11); c += smoothstep(ka * 1.4, ka * .4, t) * step(1.0, r) * step(r, 1.022 + .02 * major) * (.5 + .6 * major);
      float sweep = fract(a - time * .022); c = c * (1.0 + 2.4 * exp(-sweep * 11.0)) + .045 * exp(-sweep * 13.0) * step(r, 1.0) * smoothstep(.05, .3, r); o = vec4(vec3(.42, .72, 1.0) * c * power * smoothstep(1.1, 1.04, r), 0); }`);
  /* 문서 사이를 잇는 가는 빛줄기 */
  const tieP = program(`layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in vec3 tone; layout(location=3) in vec2 how; ${PROJ} out vec3 c; out vec2 w; flat out float flow;
    vec3 way(float t) { vec3 m = mix(a, b, t); m.y += sin(t * 3.14159) * min(length(a - b) * .13, 60.0) * how.y; return m; }
    void main() { float t = float(gl_VertexID >> 1) / 24.0, side = float(gl_VertexID & 1) * 2.0 - 1.0; vec4 p = toEye((view * vec4(way(t), 1)).xyz), n = toEye((view * vec4(way(t + .02), 1)).xyz);
      vec2 dir = normalize((n.xy / n.w - p.xy / p.w) * half_ + 1e-5); p.xy += vec2(-dir.y, dir.x) * side * (how.x > .5 ? 1.7 : .9) * dpr / half_ * p.w; gl_Position = p.w < .5 ? vec4(2, 2, 2, 1) : p; c = tone; w = vec2(t, side); flow = how.x; }`,
    `in vec3 c; in vec2 w; flat in float flow; uniform float time; out vec4 o; void main() { float soft = exp(-w.y * w.y * 3.2), pulse = flow > .5 ? .42 + 2.6 * smoothstep(.90, .97, fract(w.x * 3.0 - time * .45)) * smoothstep(1.0, .985, fract(w.x * 3.0 - time * .45)) : .55 + .45 * step(.5, fract(w.x * 40.0)); o = vec4(c * soft * pulse * smoothstep(0.0, .05, w.x) * smoothstep(1.0, .95, w.x), 0); }`);
  const joinP = program(QUAD, `uniform sampler2D gas, star; in vec2 uv; out vec4 o; ${ICE} void main() { vec4 s = texture(star, uv); o = vec4(ice(texture(gas, uv).rgb) * (1.0 - s.a) + s.rgb, 1); }`);
  const lastP = program(QUAD, `uniform sampler2D tex, glow; uniform float light, seed; in vec2 uv; out vec4 o; ${TONE}
    void main() { vec3 c = texture(tex, uv).rgb + texture(glow, uv).rgb * .15; vec2 v = uv - .5; c *= light * (1.0 - dot(v, v) * .55); float l = dot(c, vec3(.3, .55, .15)); c = mix(vec3(l), c, .9); o = vec4(film(c + vec3(.0008, .001, .0017)) + grain(gl_FragCoord.xy + seed) / 170.0, 1); }`);

  /* ---------- 한 장 그리기 ---------- */
  let W = 0, H = 0, P = 1, quality = 1, half = null, star = null, whole = null, glow = null;
  function size(w, h, dpr) {
    if (w === W && h === H && dpr === P && half) return;
    W = w; H = h; P = dpr;
    canvas.width = Math.round(w * P * quality); canvas.height = Math.round(h * P * quality);
    for (const t of [half, star, whole, glow]) t && t.free();
    half = target(canvas.width / 3, canvas.height / 3); star = target(canvas.width, canvas.height, { depth: true }); whole = target(canvas.width, canvas.height); glow = kit.bloom(canvas.width, canvas.height, 5);
  }
  /* 한 장에 걸린 시간(ms)을 듣고 느리면 해상도를 낮춤 */
  function pace(ms) { if (ms < 20 || quality < .4) return false; quality *= .75; const [w, h, p] = [W, H, P]; W = 0; size(w, h, p); return true; }
  function draw(cam, count, links, time) {
    if (gl.isContextLost() || !half) return false;
    if (!baked) { if (!kit.ready()) return false; bake(); }
    const { view, focal, mid } = cam, k = P * quality, eye = { view, half_: [canvas.width / 2, canvas.height / 2], mid, focal: focal * k, dpr: Math.max(.8, k), time };
    const puff = (b, n, more, from = 0) => { puffP({ ...eye, cloud: cloudT.tex, scale: 1 / 3, near_: 14, much: cam.fade, ...more }); gl.bindVertexArray(b.vao); gl.drawArrays(gl.POINTS, from, n); };
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
    half.use(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); puff(gasB, GAS, { veil: 0, near_: 45 });
    gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); puff(dustB, DUST, { veil: 1 });
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); puff(pinkB, PINK, { veil: 0, near_: 110 });
    star.use(); gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    skyP(eye); gl.bindVertexArray(skyB.vao); gl.drawArrays(gl.POINTS, 0, sky.length / 7);
    starP({ ...eye, veil: half.tex, up: cam.up, fade: cam.fade }); gl.bindVertexArray(starsB.vao); gl.drawArrays(gl.POINTS, 0, STARS);
    for (const d of cam.discs) { gridP({ ...eye, ...d, time }); gl.bindVertexArray(kit.none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    if (links) { tieP(eye); gl.bindVertexArray(tieB.vao); gl.bindBuffer(gl.ARRAY_BUFFER, tieB.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ties.subarray(0, links * 11)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 50, links); }
    if (count) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); bodyP(eye); gl.bindVertexArray(bodyB.vao); gl.bindBuffer(gl.ARRAY_BUFFER, bodyB.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, bodies.subarray(0, count * 16)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); }      // 먼 것부터 넣어 주므로 겹쳐도 맞음
    gl.disable(gl.BLEND); whole.use(); joinP({ gas: half.tex, star: star.tex }); full();
    glow.run(whole, .55);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); lastP({ tex: whole.tex, glow: glow.tex, light: cam.light, seed: time % 7 }); full();
    return true;
  }
  return { gl, size, draw, pace, bodies, ties, MOST, arm, R, get quality() { return quality; } };
};
