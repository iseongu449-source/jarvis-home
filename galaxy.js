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
  const STARS = small ? 42000 : 130000, GAS = small ? 900 : 2100, DUST = small ? 1700 : 4200, PINK = small ? 160 : 420;
  /* 별 하나: a(긴반지름) th(처음 각) y 짧은쪽비율 | r g b 밝기 | 크기 */
  const stars = new Float32Array(STARS * 9);
  const clumps = Array.from({ length: 300 }, () => { const r = 170 + 780 * Math.pow(rnd(), .8), side = rnd() < .5 ? 0 : Math.PI; return [r, arm(r) + side + bell() * .16, 4 + rnd() * 11]; });
  for (let i = 0; i < STARS; i++) {
    const kind = i / STARS;
    let a, th, y, flat = 1, k, light, size = 1;
    if (kind < .2) {                                           // 가운데 부푼 곳: 늙고 붉은 별
      a = -70 * Math.log(1 - rnd() * .97) * .85; const up = 2 * rnd() - 1; y = a * up * .62; a *= Math.sqrt(1 - up * up * .6); th = rnd() * 6.283; flat = .72; k = 3300 + rnd() * 1700; light = .35 + rnd() * .4;
    } else if (kind < .56) {                                   // 원반 전체의 늙은 별
      a = Math.min(R * 1.12, -270 * Math.log(1 - rnd() * .985) + 40); th = rnd() * 6.283; y = bell() * 15; flat = .84; k = 3900 + rnd() * 2600; light = .16 + rnd() * .24;
    } else if (kind < .9) {                                    // 나선팔의 젊은 별
      a = 120 + 900 * Math.pow(rnd(), .85); const spread = .13 + .3 * rnd() * rnd(); th = (rnd() < .5 ? 0 : Math.PI) + bell() * spread * 1.8 + (rnd() < .22 ? 1.35 + bell() * .3 : 0); y = bell() * 7; k = 5600 + rnd() * rnd() * 13000; light = .16 + .5 * Math.pow(rnd(), 5) * 3;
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
    if (n < .3) { const r = -95 * Math.log(1 - rnd() * .95), w = rnd() * 6.283, c = starColor(3900); return [...at(r, w, bell() * r * .28), 60 + rnd() * 90, ...c.map((v) => v * .034 * Math.exp(-r / 210)), rnd() * 6.283, Math.floor(rnd() * 4)]; }
    if (n < .52) { const r = Math.min(960, -230 * Math.log(1 - rnd() * .97) + 60), c = starColor(4600 + r * 2.2); return [...at(r, rnd() * 6.283, bell() * 12), 90 + rnd() * 90, ...c.map((v) => v * .0105 * (1.1 - r / 1000)), rnd() * 6.283, 4]; }      // 원반 전체에 깔린 희미한 별빛
    const r = 110 + 880 * rnd(), minor = rnd() < .13, w = arm(r) + (rnd() < .5 ? 0 : Math.PI) + (minor ? 1.35 : 0) + bell() * .27, c = starColor(r < 330 ? 5600 : 8200 + rnd() * 3500);
    return [...at(r, w, bell() * 9), 38 + rnd() * 78, ...c.map((v) => v * .032 * (minor ? .35 : 1) * (1.15 - r / 1150)), rnd() * 6.283, Math.floor(rnd() * 4)];
  });
  const pink = puffs(PINK, () => { const [r, w] = clumps[Math.floor(rnd() * clumps.length)], l = .035 + .1 * rnd() * rnd(); return [...at(r + bell() * 10, w + .035 + bell() * .03, bell() * 5), 6 + 20 * rnd() * rnd(), l * 1.0, l * .34, l * .43, rnd() * 6.283, Math.floor(rnd() * 4)]; });
  const dust = puffs(DUST, (n) => {
    const r = 95 + 850 * Math.pow(rnd(), .9), spur = rnd() < .24, w = arm(r) - .19 + (rnd() < .5 ? 0 : Math.PI) + (spur ? rnd() * 1.5 : bell() * .085), d = (spur ? .12 : .24) * (.5 + rnd()) * (1.15 - r / 1200);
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
  const starP = program(`layout(location=0) in vec4 path; layout(location=1) in vec3 tone; layout(location=2) in float size; layout(location=3) in float id; ${PROJ}
    uniform float time, fade; uniform sampler2D veil; uniform float up; out vec3 c;
    void main() {
      float th = path.y + (path.w < .99 ? time * 3.2 / max(path.x, 40.0) : 0.0), tilt = log(max(path.x, 60.0) / 90.0) * ${WIND};
      vec2 e = vec2(cos(th) * path.x, sin(th) * path.x * path.w);
      vec3 p = vec3(e.x * cos(tilt) - e.y * sin(tilt), path.z, e.x * sin(tilt) + e.y * cos(tilt));
      vec4 v = view * vec4(p, 1); gl_Position = toEye(v.xyz);
      float d = -v.z;
      vec2 at = gl_Position.xy / gl_Position.w * .5 + .5;
      float behind = smoothstep(5.0, -5.0, path.z * up);                            // 먼지층 너머의 별만 가려짐
      c = tone * mix(vec3(1), pow(vec3(textureLod(veil, at, 0.0).a), vec3(.75, 1.15, 1.6)), .25 + .75 * behind);
      c *= clamp(620.0 / d, .34, 1.5) * smoothstep(6.0, 60.0, d) * (.9 + .1 * sin(time * (1.0 + id * 3.0) + id * 50.0)) * fade;
      gl_PointSize = size * dpr * clamp(1.02 + 90.0 / d, 1.0, 1.9);
    }`, "in vec3 c; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.0; o = vec4(c * smoothstep(1.0, .15, d), 0); }");
  const skyP = program(`layout(location=0) in vec3 dir; layout(location=1) in vec3 tone; layout(location=2) in float size; ${PROJ} out vec3 c;
    void main() { gl_Position = toEye(mat3(view) * dir * 9000.0); gl_PointSize = size * dpr * 1.1; c = tone; }`, "in vec3 c; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.0; o = vec4(c * smoothstep(1.0, .1, d), 0); }");
  const puffP = program(`layout(location=0) in vec4 at; layout(location=1) in vec3 tone; layout(location=2) in float turn; layout(location=3) in float kind; ${PROJ}
    uniform float scale, near_, much; out vec3 c; flat out vec4 spin;
    void main() { vec4 v = view * vec4(at.xyz, 1); gl_Position = toEye(v.xyz); float px = at.w * focal * scale / max(-v.z, 1.0);
      gl_PointSize = clamp(px, 1.0, 420.0); c = tone * much * smoothstep(near_, near_ * 5.0, -v.z) * smoothstep(420.0, 230.0, px);
      spin = vec4(cos(turn), sin(turn), mod(kind, 2.0) * .5, floor(kind / 2.0) * .5); }`,
    `uniform sampler2D cloud; uniform float veil; in vec3 c; flat in vec4 spin; out vec4 o;
    void main() { vec2 p = gl_PointCoord - .5; p = vec2(p.x * spin.x - p.y * spin.y, p.x * spin.y + p.y * spin.x); if (dot(p, p) > .25) discard;
      float a = spin.w > .9 ? exp(-dot(p, p) * 18.0) - .011 : texture(cloud, (p + .5) * .5 + spin.zw).r; o = vec4(c * a, veil * dot(c, vec3(.33)) * a * 1.2); }`);
  /* 구름 조각 네 가지: 가장자리로 갈수록 사라지는 갈래진 연기 */
  const cloudT = target(256, 256, { hdr: false, mips: true });
  cloudT.use();
  program(QUAD, `in vec2 uv; out vec4 o; ${NOISE} void main() { vec2 cell = floor(uv * 2.0), p = fract(uv * 2.0) - .5; vec3 q = vec3(p * 5.0, 3.7 + cell.x * 11.0 + cell.y * 23.0);
    float w = fbm(q + 2.2 * vec3(fbm(q + 5.1, 4), fbm(q + 9.7, 4), 0), 6); o = vec4(vec3(smoothstep(.5, .06, length(p)) * smoothstep(.28, .78, w) * 1.5), 1); }`)();
  full();
  gl.bindTexture(gl.TEXTURE_2D, cloudT.tex); gl.generateMipmap(gl.TEXTURE_2D);

  /* 태양과 행성. body = 자리·반지름 | 색·종류 | 빛이 오는 자리·씨앗 | 켜짐, 흐림, 고리, 최소 크기(px) */
  const bodyP = program(`layout(location=0) in vec4 at; layout(location=1) in vec4 tone; layout(location=2) in vec4 sun; layout(location=3) in vec4 how; ${PROJ}
    out vec2 q; flat out vec4 t, h; flat out vec3 L, middle; flat out float px, id, wide;
    void main() {
      vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; vec4 v = view * vec4(at.xyz, 1); float d = max(-v.z, .5);
      px = at.w * focal / d; float r = max(px, how.w) / px * at.w;
      wide = tone.w > 8.5 ? mix(9.0, 5.5, smoothstep(3.0, 40.0, px)) : how.z > .5 && px > 4.0 ? 2.5 : mix(3.4, 1.35, smoothstep(3.0, 9.0, px)); 
      q = corner * wide; middle = v.xyz; L = mat3(view) * normalize(sun.xyz - at.xyz + 1e-4); t = tone; h = how; id = sun.w;
      gl_Position = -v.z < .5 ? vec4(2, 2, 2, 1) : toEye(v.xyz + vec3(q * r, 0));
    }`, `in vec2 q; flat in vec4 t, h; flat in vec3 L, middle; flat in float px, id, wide; uniform mat4 view; uniform float time; out vec4 o; ${NOISE}
    const vec3 AXIS = normalize(vec3(.32, 1.0, .18));
    float rings(float r) { return smoothstep(1.35, 1.42, r) * smoothstep(2.3, 2.22, r) * (.35 + .65 * noise(vec3(r * 34.0, id, 1.0))) * (1.0 - .85 * smoothstep(.035, .0, abs(r - 1.93))); }
    void main() {
      float d = length(q), dim = h.y;
      if (t.w > 8.5) {                                                                  // 태양
        float big = smoothstep(4.0, 22.0, px), edge = fwidth(d) + .002;
        float ray = atan(q.y, q.x), halo = pow(max(0.0, 1.0 - d / wide), 3.2) / (1.0 + d * d * .7);
        vec3 hue = pow(t.rgb / max(t.r, max(t.g, t.b)), vec3(1.5)); float flame = big * .34 * exp(-max(d - 1.0, 0.0) * 3.6) * (.55 + .9 * fbm(vec3(cos(ray) * 2.6, sin(ray) * 2.6, d * 1.4 - time * .09 + id), 4));
        vec3 c = hue * (halo * mix(1.3, .13, big) + flame);
        vec2 s = abs(q); c += t.rgb * (1.0 - big) * .5 * (exp(-s.y * 9.0 - s.x * .75) + exp(-s.x * 9.0 - s.y * .75)) * pow(max(0.0, 1.0 - d / wide), 1.5);      // 망원경에 생기는 십자빛
        float a = 0.0;
        if (d < 1.0 + edge) {
          float z = sqrt(max(0.0, 1.0 - d * d)); vec3 n = transpose(mat3(view)) * vec3(q, z);
          float g = big > .01 ? fbm(n * 9.0 + time * .05 + id, 5) : .5, spot = big > .01 ? smoothstep(.63, .72, fbm(n * 2.3 + id * 3.0 + time * .008, 4)) : 0.0;
          vec3 face = mix(hue * .55, hue + .12, smoothstep(.3, .66, g)) * mix(1.6, (.35 + .65 * pow(z, .6)) * 1.15, big) * (1.0 - .7 * spot);
          a = smoothstep(1.0 + edge, 1.0 - edge, d); c = mix(c, face, a);
        }
        o = vec4(c * (1.0 + h.x * .2), a * big) * dim; return;
      }
      float far = smoothstep(9.0, 3.0, px);
      vec4 dot_ = vec4(t.rgb * dim * (exp(-d * d * 2.4) * 1.5 + .16 * exp(-d * 1.4)) * (1.0 + h.x * 1.6), 0);       // 멀면 반짝이는 점
      if (far >= .999) { o = dot_; return; }
      vec4 c = vec4(0); float edge = fwidth(d) + .001; mat3 back = transpose(mat3(view));
      vec3 N = normalize(mat3(view) * AXIS); float rz = -(q.x * N.x + q.y * N.y) / (abs(N.z) < .06 ? .06 * sign(N.z + 1e-5) : N.z); vec3 rp = vec3(q, rz); float rr = length(rp), ringA = h.z > .5 ? rings(rr) : 0.0;
      float along = dot(rp, L); float shade = along < 0.0 ? smoothstep(.93, 1.05, length(rp - L * along)) : 1.0;       // 행성이 고리에 드리운 그림자
      vec4 ring = vec4(mix(t.rgb, vec3(.9, .84, .74), .6) * (.10 + 1.0 * shade * (.45 + .55 * abs(dot(N, L)))) * ringA, ringA * .92);
      if (d < 1.0 + edge) {
        float z = sqrt(max(0.0, 1.0 - d * d)); vec3 n = vec3(q, z), w = back * n; float turn = time * .05 + id; w = vec3(w.x * cos(turn) - w.z * sin(turn), w.y, w.x * sin(turn) + w.z * cos(turn));
        vec3 Lw = back * L; Lw = vec3(Lw.x * cos(turn) - Lw.z * sin(turn), Lw.y, Lw.x * sin(turn) + Lw.z * cos(turn)); vec3 step_ = Lw * .035; int oct = px > 60.0 ? 6 : 4; vec3 base = t.rgb; float gloss = .12, bump = 0.0, wet = 0.0; vec3 s = w * 2.1 + id * 7.0;
        if (t.w < .5) { float f = fbm(s * 1.7, oct), hole = smoothstep(.6, .74, noise(s * 4.3)); bump = (f - fbm((s + step_ * 2.1) * 1.7, oct)) * 3.4 + (smoothstep(.6, .74, noise((s + step_ * 2.1) * 4.3)) - hole) * .55; base *= .45 + 1.05 * f - hole * .14; }                                     // 바위
        else if (t.w < 1.5) { float warp = fbm(s * vec3(1.0, 2.6, 1.0), oct); float band = sin(w.y * 13.0 + warp * 4.2) * .5 + .5; base = mix(base * .55, base * 1.25 + .06, band) * (.86 + .3 * fbm(s * vec3(2., 11., 2.), 4)); gloss = .18; }      // 가스
        else if (t.w < 2.5) { float f = fbm(s, oct), land = smoothstep(.5, .54, f); bump = land * (f - fbm(s + step_ * 2.1, oct)) * 3.0; wet = 1.0 - land; base = mix(vec3(.035, .085, .15) + base * .12, mix(base * .55, vec3(.36, .31, .22), .35) * (.6 + f * .8), land);
          float cl = smoothstep(.5, .74, fbm(s * 1.5 + vec3(time * .012, 0, 0) + 2.0 * fbm(s + 4.0, 3), oct)); base = mix(base, vec3(.8), cl * .85); wet *= 1.0 - cl; }                 // 바다와 구름
        else if (t.w < 3.5) { float f = fbm(s * 1.4 + 1.6 * fbm(s, 3), oct), crack = smoothstep(.05, .0, abs(f - .5)); base = mix(vec3(.62, .69, .74), base, .35) * (.75 + .5 * f) - crack * .16; gloss = .4; bump = (f - fbm((s + step_ * 2.1) * 1.4 + 1.6 * fbm(s + step_ * 2.1, 3), oct)) * 1.2; }     // 얼음
        else { float f = fbm(s * 2.4, oct); base *= .55 + .6 * f; gloss = .8; bump = (f - fbm((s + step_ * 2.1) * 2.4, oct)) * .8; }                                                                                   // 금속
        float raw = dot(n, L), lit = raw + clamp(bump, -.5, .5) * smoothstep(-.15, .25, raw) * smoothstep(6.0, 24.0, px), day = smoothstep(-.05, .3, lit) * (.12 + .88 * max(lit, 0.0));
        if (h.z > .5) { float k = dot(L, N); float m = -dot(n, N) / (abs(k) < .02 ? .02 : k); if (m > 0.0) day *= 1.0 - .72 * rings(length(n + L * m)); }                            // 고리가 행성에 드리운 그림자
        vec3 H = normalize(L + vec3(0, 0, 1)); float shine = pow(max(dot(n, H), 0.0), mix(22.0, 70.0, wet)) * (gloss * .3 + wet * .5) * step(0.0, dot(n, L));
        vec3 face = base * (day * .98 + .012) + vec3(1.0, .95, .86) * shine;
        float rim = pow(1.0 - z, 3.0); face += mix(vec3(.38, .55, .8), t.rgb, .45) * rim * smoothstep(-.18, .7, raw) * .5;                                              // 대기
        face += vec3(1.0, .84, .6) * h.x * rim * .07;
        float a = smoothstep(1.0 + edge, 1.0 - edge, d); c = vec4(face * a, a);
        if (ringA > 0.0 && rz > z) c = ring + c * (1.0 - ring.a);
      } else c = ring;
      float air = exp(-(d - 1.0) * 16.0) * step(1.0, d) * smoothstep(-.3, .7, dot(normalize(vec3(q, .15)), L)) * .17; c.rgb += mix(vec3(.38, .55, .8), t.rgb, .45) * air * (1.0 - c.a);
      o = mix(c * dim, dot_, far); if (o.a + o.r + o.g + o.b < .002) discard;
    }`);
  /* 문서 사이를 잇는 가는 빛줄기 */
  const tieP = program(`layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in vec3 tone; layout(location=3) in vec2 how; ${PROJ} out vec3 c; out vec2 w; flat out float flow;
    vec3 way(float t) { vec3 m = mix(a, b, t); m.y += sin(t * 3.14159) * min(length(a - b) * .13, 60.0) * how.y; return m; }
    void main() { float t = float(gl_VertexID >> 1) / 24.0, side = float(gl_VertexID & 1) * 2.0 - 1.0; vec4 p = toEye((view * vec4(way(t), 1)).xyz), n = toEye((view * vec4(way(t + .02), 1)).xyz);
      vec2 dir = normalize((n.xy / n.w - p.xy / p.w) * half_ + 1e-5); p.xy += vec2(-dir.y, dir.x) * side * (how.x > .5 ? 1.9 : 1.0) * dpr / half_ * p.w; gl_Position = p.w < .5 ? vec4(2, 2, 2, 1) : p; c = tone; w = vec2(t, side); flow = how.x; }`,
    `in vec3 c; in vec2 w; flat in float flow; uniform float time; out vec4 o; void main() { float soft = exp(-w.y * w.y * 3.2), pulse = flow > .5 ? .5 + 2.2 * pow(.5 + .5 * sin((w.x * 2.0 - time * .5) * 6.2832), 14.0) : 1.0; o = vec4(c * soft * pulse * smoothstep(0.0, .05, w.x) * smoothstep(1.0, .95, w.x), 0); }`);
  const joinP = program(QUAD, `uniform sampler2D gas, star; in vec2 uv; out vec4 o; void main() { vec4 s = texture(star, uv); o = vec4(texture(gas, uv).rgb * (1.0 - s.a) + s.rgb, 1); }`);
  const lastP = program(QUAD, `uniform sampler2D tex, glow; uniform float light, seed; in vec2 uv; out vec4 o; ${TONE}
    void main() { vec3 c = texture(tex, uv).rgb + texture(glow, uv).rgb * .17; vec2 v = uv - .5; c *= light * (1.0 - dot(v, v) * .55); float l = dot(c, vec3(.3, .55, .15)); c = mix(vec3(l), c, .9); o = vec4(film(c + vec3(.0008, .001, .0017)) + grain(gl_FragCoord.xy + seed) / 170.0, 1); }`);

  /* ---------- 한 장 그리기 ---------- */
  let W = 0, H = 0, P = 1, quality = 1, half = null, star = null, whole = null, glow = null;
  function size(w, h, dpr) {
    if (w === W && h === H && dpr === P && half) return;
    W = w; H = h; P = dpr;
    canvas.width = Math.round(w * P * quality); canvas.height = Math.round(h * P * quality);
    for (const t of [half, star, whole, glow]) t && t.free();
    half = target(canvas.width / 2, canvas.height / 2); star = target(canvas.width, canvas.height, { depth: true }); whole = target(canvas.width, canvas.height); glow = kit.bloom(canvas.width, canvas.height, 6);
  }
  /* 한 장에 걸린 시간(ms)을 듣고 느리면 해상도를 낮춤 */
  function pace(ms) { if (ms < 20 || quality < .4) return false; quality *= .75; const [w, h, p] = [W, H, P]; W = 0; size(w, h, p); return true; }
  function draw(cam, count, links, time) {
    if (gl.isContextLost() || !half) return;
    const { view, focal, mid } = cam, k = P * quality, eye = { view, half_: [canvas.width / 2, canvas.height / 2], mid, focal: focal * k, dpr: Math.max(.8, k), time };
    const puff = (b, n, more, from = 0) => { puffP({ ...eye, cloud: cloudT.tex, scale: .5, near_: 14, much: cam.fade, ...more }); gl.bindVertexArray(b.vao); gl.drawArrays(gl.POINTS, from, n); };
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
    half.use(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); puff(gasB, GAS, { veil: 0, near_: 45 });
    gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); puff(dustB, DUST, { veil: 1 });
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); puff(pinkB, PINK, { veil: 0, near_: 110 });
    star.use(); gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    skyP(eye); gl.bindVertexArray(skyB.vao); gl.drawArrays(gl.POINTS, 0, sky.length / 7);
    starP({ ...eye, veil: half.tex, up: cam.up, fade: cam.fade }); gl.bindVertexArray(starsB.vao); gl.drawArrays(gl.POINTS, 0, STARS);
    if (links) { tieP(eye); gl.bindVertexArray(tieB.vao); gl.bindBuffer(gl.ARRAY_BUFFER, tieB.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ties.subarray(0, links * 11)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 50, links); }
    if (count) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); bodyP(eye); gl.bindVertexArray(bodyB.vao); gl.bindBuffer(gl.ARRAY_BUFFER, bodyB.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, bodies.subarray(0, count * 16)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); }      // 먼 것부터 넣어 주므로 겹쳐도 맞음
    gl.disable(gl.BLEND); whole.use(); joinP({ gas: half.tex, star: star.tex }); full();
    glow.run(whole, .55);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); lastP({ tex: whole.tex, glow: glow.tex, light: cam.light, seed: time % 7 }); full();
  }
  return { gl, size, draw, pace, bodies, ties, MOST, arm, R, get quality() { return quality; } };
};
