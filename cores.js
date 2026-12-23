"use strict";
/* 자비스의 모습들. 기존 입자 코어(core.js)와 같은 단추(setState, setAudio, …)를 가져 그대로 바꿔 낄 수 있음.
   모습마다 바탕 그림(셰이더) 위에 물리로 움직이는 미세한 입자 수만 개가 흐름(회오리 물결)을 타고, 소리·상태·손길에 밀림.
   블랙홀은 빛의 길을 중력으로 휘게 계산함(슈바르츠실트 근사): 원반이 구멍 위아래로 감겨 보이고, 다가오는 쪽이 더 밝고 푸름. */
const CORES = [["hole", "블랙홀"], ["dust", "입자"], ["sun", "항성"], ["worm", "웜홀"], ["arc", "아크 리액터"], ["plasma", "플라스마"], ["pulsar", "펄서"], ["aurora", "오로라"]];
window.JarvisCores = function (canvas) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" });
  if (!gl) return null;
  const kit = GLKit(gl), { program, target, full, QUAD, NOISE } = kit, small = matchMedia("(max-width: 720px)").matches;
  const HEAD = `in vec2 uv; out vec4 o; uniform float time, spin, loud, low, mid_, high, think, talk, hear, shock, wide; uniform vec2 lean, jit; uniform vec3 c1, c2, c3; const float PI = 3.14159265; ${NOISE}
    vec2 rot(vec2 p, float a) { return vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a)); }
    void done(vec3 c, float solid, vec2 p) { float edge = smoothstep(1.98, 1.35, length(p)); c *= edge; o = vec4(c, clamp(max(solid, max(c.r, max(c.g, c.b))), 0.0, 1.0) * edge); }\n`;
  /* p: 가운데가 0, 무대 가장자리가 2 */
  const LOOKS = {
    hole: `vec3 heat(float t) { return mix(mix(vec3(.50, .07, .02), vec3(1.0, .42, .12), smoothstep(.0, .42, t)), vec3(1.0, .90, .76), smoothstep(.42, 1.0, t)); }
      void main() { vec2 p = ((uv + jit) * 2.0 - 1.0) * 2.0;
        float tilt = .20 + lean.y * .10 + .03 * sin(time * .13), yaw = lean.x * .35; vec3 ro = vec3(0, sin(tilt), cos(tilt)) * 12.0, f = -normalize(ro), r_ = normalize(cross(f, vec3(.10, 1, 0))), u = cross(r_, f), rd = normalize(f + (r_ * p.x + u * p.y) * .52), pos = ro, vel = rd;
        vec3 hv = cross(pos, vel); float h2 = dot(hv, hv), near = 1e3, open = 1.0; vec3 c = vec3(0); float gone = 0.0, outer = 6.9 + loud * 1.5 + shock * 1.5, inner = 2.55 - think * .25;
        for (int i = 0; i < STEPS; i++) {
          float r = length(pos); near = min(near, r); if (r < 1.0) { gone = 1.0; break; } if (r > 14.0 && dot(pos, vel) > 0.0) break;
          float s = clamp(r * .11, .05, .8) * (i < 1 ? hash(vec3(gl_FragCoord.xy, 1.0)) * .6 + .5 : 1.0); vec3 was = pos; vel += -1.5 * h2 * pos / pow(r, 5.0) * s; pos += vel * s;
          if (was.y * pos.y < 0.0) { vec3 x = mix(was, pos, was.y / (was.y - pos.y)); float d = length(x.xz);                       // 원반을 뚫고 지나간 자리마다 빛을 더함: 한 번에 여러 겹
            if (d > inner && d < outer) { float a = atan(x.z, x.x), w = pow(2.6 / d, 1.5) * (spin * 1.9), t = (outer - d) / (outer - inner);
              float n = fbm(vec3(cos(a + w) * d * .62, sin(a + w) * d * .62, d * 1.7), 4), streak = fbm(vec3(d * 6.5, cos(a + w) * 1.3, sin(a + w) * 1.3), 3);
              float dens = smoothstep(0.0, .22, t) * smoothstep(1.0, .93, t) * (.10 + 1.7 * n * streak * 1.5) * (1.0 + mid_ * 1.2);
              vec3 run = normalize(vec3(-x.z, 0, x.x)); float beam = 1.0 / (1.0 + dot(run, normalize(vel)) * .62 * sqrt(2.6 / d)); beam = clamp(pow(beam, 2.0), .28, 1.9);                  // 다가오면 밝고 푸르게, 멀어지면 어둡고 붉게
              vec3 tone = heat(clamp(t * .95 * beam + .10, 0.0, 1.15)); tone = mix(tone, vec3(.60, .76, 1.0) * 1.15, clamp((beam - 1.05) * .75, 0.0, .62)); tone = mix(tone, vec3(.62, .30, .72) * dot(tone, vec3(.5)) * 1.3, .55 * smoothstep(.34, .02, t));      // 바깥은 보랏빛으로 식음
              c += tone * dens * beam * open * .62; open *= 1.0 - clamp(dens * .55, 0.0, .8); } } }
        float ring = exp(-pow((near - 1.52) * 7.5, 2.0)) * (1.0 - gone); c += vec3(1.0, .80, .56) * ring * (.55 + loud * .9 + high * .6) * open;
        vec3 d = normalize(vel); vec3 g = floor(d * 95.0); float st = step(.985, hash(g)) * exp(-dot(fract(d * 95.0) - .5, fract(d * 95.0) - .5) * 34.0); c += mix(vec3(.7, .82, 1.0), vec3(1.0, .84, .64), hash(g + 3.0)) * st * .7 * (1.0 - gone) * open;      // 뒤편의 별도 함께 휘어 보임
        float rr = length(p); c += vec3(.26, .15, .46) * .09 * exp(-rr * 1.0) + vec3(.9, .45, .18) * .07 * exp(-rr * 1.9); float jet = exp(-pow(p.x * (7.0 - 3.0 * talk), 2.0)) * smoothstep(.25, .6, abs(p.y)) * exp(-abs(p.y) * 1.5) * (talk * .5 + loud * .6); c += vec3(.45, .62, 1.0) * jet * (.6 + .6 * noise(vec3(p.x * 9.0, abs(p.y) * 5.0 - time * 5.0, 0)));
        c = 1.0 - exp(-c * 1.25); done(c, gone * .98 * open + .0, p); }`,
    sun: `void main() { vec2 p = ((uv + jit) * 2.0 - 1.0) * 2.0; float R = .82 + low * .07 + .015 * sin(time * 1.4) - think * .06, d = length(p) / R; vec3 c = vec3(0), hot = mix(c2, vec3(1.0, .62, .22), .5); float a = atan(p.y, p.x), solid = 0.0;
        if (d < 1.0) { float z = sqrt(1.0 - d * d); vec3 n = vec3(p / R, z); n.xz = rot(n.xz, spin * .16 + lean.x * .5); n.yz = rot(n.yz, .3 + lean.y * .3); vec3 q = n * 3.2; float w = fbm(q + time * .06, 4), g = fbm(q * 2.4 + w * 3.0 - time * .09, 5), cell = fbm(n * 17.0 + time * .3, 3), spot = smoothstep(.60, .70, fbm(n * 1.9 + 7.0, 4));
          c = mix(hot * vec3(.75, .28, .10), hot * 1.25 + vec3(.20, .12, .04), smoothstep(.30, .68, g * .75 + cell * .3)); c += vec3(1.0, .82, .5) * pow(smoothstep(.52, .80, g), 2.0) * (1.0 + mid_ * 1.6); c *= (.42 + .75 * pow(z, .55)) * (1.0 - .62 * spot); solid = 1.0; }
        float out_ = max(d - 1.0, 0.0), fl = fbm(vec3(cos(a) * 2.2, sin(a) * 2.2, out_ * 1.8 - time * .16), 5); c += hot * exp(-out_ * (5.5 - 2.0 * loud)) * smoothstep(.22, .8, fl + .16) * 1.4 * step(1.0, d); c += hot * exp(-out_ * 2.4) * .26 * smoothstep(.9, 1.05, d);
        for (int i = 0; i < 4; i++) { float t = fract(time * .045 + float(i) * .27), b = float(i) * 1.9 + floor(time * .045 + float(i) * .27) * 2.3; vec2 q = rot(p / R, -b) - vec2(1.0, 0); float r = .17 + .12 * hash(vec3(b, 1, 2)) + high * .1, arc = exp(-pow((length(q * vec2(1.0, 1.25)) - r * smoothstep(0.0, .5, t)) * 34.0, 2.0)); c += vec3(1.0, .50, .20) * arc * sin(t * PI) * step(1.0, d) * (1.1 + loud); }      // 홍염
        c += vec3(1.0, .8, .5) * shock * exp(-pow((d - 1.0 - (1.0 - shock) * 1.1) * 9.0, 2.0)) * .5; done(1.0 - exp(-c * 1.2), solid, p); }`,
    worm: `void main() { vec2 p = ((uv + jit) * 2.0 - 1.0) * 2.0; float r = length(p), R = 1.12 + low * .10 - think * .10, a = atan(p.y, p.x); vec3 c = vec3(0); float k = r / R;
        if (k < 1.0) { float bend = pow(k, 1.0 + .4 * think), depth = .34 / (1.02 - bend * .98); vec2 q = p + lean * .22 * (1.0 - k); float aa = atan(q.y, q.x) + depth * .30, z = depth * 1.4 - spin * .8;                       // 통로: 가장자리로 갈수록 가까운 벽
          float n = fbm(vec3(cos(aa) * 2.4, sin(aa) * 2.4, z * 1.7), 5), rib = pow(.5 + .5 * sin(z * 9.0 + n * 5.0), 10.0), line = pow(.5 + .5 * cos(aa * 12.0 + n * 3.0), 18.0); vec3 A = mix(vec3(.16, .42, .95), vec3(.62, .28, .92), .5 + .5 * sin(aa + z * .5)), B = mix(c2, vec3(1.0, .74, .42), .5);
          c = A * (.10 + 1.15 * n * n) + B * rib * .42 + A * line * .32 * (1.0 + mid_ * 2.0); c *= smoothstep(.02, .55, k) * .9 + .12; c += vec3(.85, .93, 1.0) * exp(-k * k * 26.0) * (1.0 + loud * 1.4 + talk * .5);
          vec3 g = vec3(floor(vec2(aa * 22.0, z * 5.0)), 1.0); vec2 f = fract(vec2(aa * 22.0, z * 5.0)) - .5; c += vec3(.9, .95, 1.0) * step(.93, hash(g)) * exp(-dot(f * vec2(2.4, .8), f * vec2(2.4, .8)) * 16.0) * (.8 + high * 2.0) * k; }
        float rim = exp(-pow((k - 1.0) * 16.0, 2.0)), wisp = fbm(vec3(cos(a) * 3.0, sin(a) * 3.0, r * 2.0 - time * .4), 4); c += mix(vec3(.38, .62, 1.0), c2, .5 + .5 * sin(a * 2.0 + time * .4)) * (rim * (.8 + loud) + exp(-abs(k - 1.0) * 7.0) * .55 * wisp * step(1.0, k) * 1.8); c += vec3(.6, .8, 1.0) * shock * exp(-pow((r - R - (1.0 - shock)) * 8.0, 2.0)) * .5;
        done(1.0 - exp(-c * 1.15), step(k, 1.0) * .94, p); }`,
    arc: `float line(float x, float w) { return smoothstep(w + .008, w, abs(x)); }
      void main() { vec2 p = (uv * 2.0 - 1.0) * 2.24 / (1.0 + low * .05); float r = length(p), a = atan(p.y, p.x), beat = .5 + .5 * sin(time * 2.0); vec3 ice = vec3(.42, .82, 1.0), gold = mix(c2, vec3(1.0, .74, .34), .4), c = vec3(0);
        c += ice * (1.0 - smoothstep(.20, .30, r)) * (1.15 + loud * 1.3 + .15 * beat) + ice * exp(-r * 4.2) * .9 + ice * exp(-r * 1.4) * .13; float tri = max(abs(p.x) * .866 + p.y * .5, -p.y); c += vec3(.92, .98, 1.0) * line(tri - .19, .010) * .9;
        float seg = fract((a / (2.0 * PI)) * 10.0 + spin * .05), coil = smoothstep(.10, .16, seg) * smoothstep(.90, .84, seg) * smoothstep(.44, .47, r) * smoothstep(.72, .69, r); float wind = .5 + .5 * sin((r - .44) * 150.0); c += mix(vec3(.30, .19, .10), gold, .45 + .4 * wind) * coil * (.40 + .35 * smoothstep(.2, .5, seg)) + ice * coil * exp(-abs(r - .44) * 12.0) * (.7 + mid_ * 2.0);                       // 구리 코일 열 개
        c += ice * (line(r - .38, .012) + line(r - .775, .008) * .8) + gold * line(r - .84, .020) * step(.18, fract(a * 3.0 / PI - spin * .12)) * .8; float tick = abs(fract(a * 36.0 / PI) - .5); c += ice * smoothstep(.12, .08, tick) * smoothstep(.93, .94, r) * smoothstep(1.0, .99, r) * .55;
        c += ice * line(r - 1.10, .007) * step(.30, fract(a / PI + spin * .16)) + gold * line(r - 1.17, .012) * step(.72, fract(a / PI - spin * .22 + .3)) * 1.2; float lv = floor(fract(a / (2.0 * PI)) * 64.0), bar = .03 + .26 * max(noise(vec3(lv * .6, time * 3.0, 1)) * (loud * 1.8 + .10), 0.0), sl = abs(fract(a / (2.0 * PI) * 64.0) - .5); c += mix(ice, gold, clamp(bar * 3.0, 0.0, 1.0)) * smoothstep(.32, .26, sl) * smoothstep(1.26, 1.27, r) * smoothstep(1.27 + bar, 1.26 + bar, r) * .85;      // 둘레의 소리 막대
        float sw = fract((a / (2.0 * PI)) - spin * .07); c += ice * exp(-sw * 9.0) * .16 * step(r, 1.1) * step(.42, r) + ice * shock * exp(-pow((r - (1.0 - shock) * 1.8) * 9.0, 2.0)) * .6; vec3 metal = vec3(.050, .060, .075) * smoothstep(.90, .86, r) * (1.0 + .6 * (p.y * .6 - p.x * .4)); done(1.0 - exp(-(c + metal) * 1.15), smoothstep(.90, .88, r) * .86, p); }`,
    plasma: `void main() { vec2 p = ((uv + jit) * 2.0 - 1.0) * 2.0; float R = 1.20, r = length(p), a = atan(p.y, p.x); vec3 violet = vec3(.56, .36, 1.0), pink = vec3(1.0, .46, .72), blue = vec3(.36, .60, 1.0), c = vec3(0); float in_ = smoothstep(R, R - .02, r);
        for (int i = 0; i < 9; i++) { float f = float(i), b = f * .698 + sin(time * .23 + f * 2.1) * .7 + spin * .10, len = .60 + .40 * hash(vec3(f, floor(time * .7 + f * .37), 2)); b = mix(b, atan(lean.y, lean.x), i < 3 ? smoothstep(.2, .8, length(lean)) * .75 : 0.0); vec2 q = rot(p, -b); float t = clamp(q.x / R, 0.0, 1.0);      // 커서 쪽으로 모이는 번개
          float y = (fbm(vec3(q.x * 3.2 - time * .9, f * 7.0, time * .55), 4) - .47) * 1.15 * t * (1.2 - t * .4) + (noise(vec3(q.x * 13.0, f, time * 3.0)) - .5) * .09 * t, dd = abs(q.y - y), on = step(0.0, q.x) * smoothstep(len * 1.12 + loud * .4, len * .9, t); c += (mix(violet, blue, hash(vec3(f, 4, 4))) * .010 / (dd + .012) + vec3(1.0, .92, 1.0) * .0030 / (dd + .003)) * on * (.40 + loud * 1.2 + talk * .25) * in_; c += pink * exp(-length(q - vec2(R * .97, y)) * 11.0) * on * .55; }
        c += mix(pink, vec3(1), .5) * exp(-r * r * 75.0) * (1.6 + low * 2.0) + violet * exp(-r * 3.4) * (.50 + .4 * think) + violet * .045 * in_; float rim = exp(-pow((r - R) * 30.0, 2.0)); c += blue * rim * .45 + blue * pow(clamp(r / R, 0.0, 1.0), 7.0) * in_ * .16; vec2 hl = p / R - vec2(-.42, .50); c += vec3(.75, .85, 1.0) * exp(-dot(hl * vec2(2.0, 4.2), hl * vec2(2.0, 4.2)) * 3.6) * .15; c += violet * shock * rim * 1.6;
        done(1.0 - exp(-c * 1.15), in_ * .55, p); }`,
    pulsar: `void main() { vec2 p = ((uv + jit) * 2.0 - 1.0) * 2.0; float r = length(p), turn = spin * (1.0 + think), tilt = .42; vec3 ice = vec3(.48, .76, 1.0), c = vec3(0); vec3 ax = normalize(vec3(sin(turn) * tilt, 1.0, cos(turn) * tilt)); vec2 dir = normalize(ax.xy); float along = dot(p, dir), side = dot(p, vec2(-dir.y, dir.x)), wide = .035 + abs(along) * (.10 + .05 * loud), look = .55 + .9 * pow(abs(ax.z), 2.0);
        c += mix(ice, vec3(1), .35) * exp(-pow(side / wide, 2.0)) * smoothstep(.12, .35, abs(along)) * exp(-abs(along) * (.95 - .3 * loud)) * look * (.70 + .5 * noise(vec3(along * 6.0 - sign(along) * time * 6.0, side * 9.0, 0))) * (.85 + talk * .5);                       // 등대처럼 도는 두 줄기
        for (int i = 0; i < 6; i++) { float f = float(i), ph = f * PI / 6.0 + turn * .5, L = .72 + .22 * mod(f, 3.0) + low * .10; vec2 q = vec2(side, along); float th = atan(q.x, q.y), shape = L * 1.35 * pow(sin(th), 2.0) * abs(cos(ph)); float dd = abs(length(q) - shape); c += mix(ice, vec3(.66, .46, 1.0), f / 6.0) * .0052 / (dd + .010) * smoothstep(.0, .3, shape) * (.38 + mid_) * smoothstep(1.9, 1.0, r); }      // 자기력선
        float R = .20 + low * .02, solid = smoothstep(R + .01, R, r); vec3 n = vec3(p / R, sqrt(max(0.0, 1.0 - r * r / R / R))); n.xz = rot(n.xz, turn); float g = fbm(n * 4.0 + time * .2, 4); c = mix(c, vec3(.70, .88, 1.0) * (.75 + g) + vec3(.5) * n.z, solid); c += ice * (exp(-r * 6.0) * 1.3 + exp(-r * 1.7) * .13);
        float neb = fbm(vec3(rot(p, time * .02) * 1.5, time * .03), 5), sh = smoothstep(.55, 1.1, r) * smoothstep(1.85, 1.2, r); c += (mix(vec3(.72, .22, .30), vec3(.16, .46, .60), smoothstep(.35, .65, fbm(vec3(p * 1.2, 5.0), 3))) * pow(neb, 2.2) * 1.5) * sh; c += ice * shock * exp(-pow((r - (1.0 - shock) * 1.9) * 8.0, 2.0)) * .6; done(1.0 - exp(-c * 1.15), solid, p); }`,
    aurora: `void main() { vec2 p = ((uv + jit) * 2.0 - 1.0) * 2.0; float r = length(p), R = 1.02 + low * .05; vec3 c = vec3(0); float solid = 0.0; vec3 g1 = vec3(.22, .90, .62), g2 = vec3(.30, .52, 1.0), g3 = vec3(.84, .40, .86);
        if (r < R) { float z = sqrt(1.0 - r * r / R / R); vec3 n = vec3(p / R, z), w = n; w.xz = rot(w.xz, spin * .14 + lean.x * .6); w.yz = rot(w.yz, lean.y * .4); vec3 q = w * 1.7; vec3 s = vec3(fbm(q + time * .10, 4), fbm(q + 7.0 - time * .08, 4), fbm(q + 13.0, 4)); float a = fbm(q * 1.2 + s * 2.6, 5), b = fbm(q * 1.6 - s * 2.2 + 4.0, 4), fold = pow(1.0 - abs(2.0 * a - 1.0), 7.0 - 3.0 * loud), fold2 = pow(1.0 - abs(2.0 * b - 1.0), 9.0);
          c = vec3(.010, .020, .038) + mix(g1, g2, smoothstep(.35, .62, s.y)) * fold * (.85 + mid_ * 1.8) + mix(g3, c2, .3) * fold2 * (.45 + high * 1.5) + g2 * pow(1.0 - z, 3.0) * .75; vec3 h = normalize(vec3(-.45, .65, 1.0)); c += vec3(.9, .97, 1.0) * (pow(max(dot(n, h), 0.0), 60.0) * .75 + pow(max(dot(n, h), 0.0), 8.0) * .06); solid = smoothstep(R, R - .015, r) * .9; }
        float out_ = max(r - R, 0.0); c += mix(g1, g2, .5 + .5 * sin(atan(p.y, p.x) * 2.0 + time * .3)) * exp(-out_ * 6.0) * step(R, r) * (.32 + loud * .5) + g2 * shock * exp(-pow((r - R - (1.0 - shock) * .9) * 9.0, 2.0)) * .6; done(1.0 - exp(-c * 1.2), solid, p); }`,
  };
  const looks = {}, make = (id) => looks[id] || (looks[id] = program(QUAD, HEAD.replace("STEPS", "") + LOOKS[id].replace("STEPS", small ? "64" : "96")));
  /* ---------- 입자 ---------- */
  const COUNT = small ? 26000 : 96000, KIND = { hole: 0, sun: 1, worm: 2, arc: 3, plasma: 4, pulsar: 5, aurora: 6 };
  const FIELD = `const float PI = 3.14159265; uniform int look; uniform float time, spin, dt, loud, low, mid_, high, think, talk, hear, hit, hold; uniform vec4 mouse; uniform vec3 shock;      // mouse: 자리, 속도. shock: 자리, 지난 시간
    vec3 rnd(vec4 s, float k) { return fract(sin(vec3(dot(s, vec4(127.1, 311.7, 74.7, 53.3)), dot(s, vec4(269.5, 183.3, 246.1, 97.1)), dot(s, vec4(113.5, 271.9, 124.6, 41.7))) + k) * 43758.5453); }
    vec3 wave(vec3 p, vec3 k, vec3 a, float t) { return cross(k, a) * cos(dot(p, k) + t); }                 // 발산이 없는 회오리: 뭉치지 않고 액체처럼 흐름
    vec3 curl(vec3 p, float t) { vec3 q = p + .35 * vec3(sin(p.y * 2.1 + t), sin(p.z * 1.9 - t * .8), sin(p.x * 2.3 + t * .6));
      return wave(q, vec3(1.7, .6, -1.1), vec3(.3, .9, .2), t) + wave(q, vec3(-.8, 1.9, 1.2), vec3(.8, -.1, .6), -t * 1.2 + 2.0) + .55 * (wave(q, vec3(3.6, -2.7, 1.5), vec3(.2, .5, .8), t * 1.7 + 4.0) + wave(q, vec3(1.4, 3.3, -3.9), vec3(.7, .3, -.4), -t * 1.5 + 1.0)) + .30 * wave(q, vec3(-6.7, 3.8, 4.8), vec3(.4, .6, .3), t * 2.4 + .5); }
    vec3 hill(vec3 p, float t) { return vec3(1.7, .6, -1.1) * cos(dot(p, vec3(1.7, .6, -1.1)) + t) + vec3(-.8, 1.9, 1.2) * cos(dot(p, vec3(-.8, 1.9, 1.2)) - t * 1.2 + 2.0) + .5 * vec3(3.6, -2.7, 1.5) * cos(dot(p, vec3(3.6, -2.7, 1.5)) + t * 1.7 + 4.0) + .5 * vec3(1.4, 3.3, -3.9) * cos(dot(p, vec3(1.4, 3.3, -3.9)) - t * 1.5 + 1.0) + .28 * vec3(-6.7, 3.8, 4.8) * cos(dot(p, vec3(-6.7, 3.8, 4.8)) + t * 2.4); }      // 구 표면에서는 언덕의 등고선을 따라 흘러야 한곳에 몰리지 않음
    vec3 ball(vec3 r) { float z = r.x * 2.0 - 1.0, a = r.y * 2.0 * PI, s = sqrt(1.0 - z * z); return vec3(s * cos(a), z, s * sin(a)); }
    vec3 pole() { float a = spin * (1.0 + think); return normalize(vec3(sin(a) * .42, 1.0, cos(a) * .42)); }\n`;
  const move = program(`layout(location=0) in vec4 P; layout(location=1) in vec4 V; layout(location=2) in vec4 S; out vec4 oP; out vec4 oV; ${FIELD}
    void main() {
      vec3 p = P.xyz, v = V.xyz, want = vec3(0), r = rnd(S, floor(time * 7.0)); float age = P.w + dt / (2.5 + S.y * 5.0), soft = 3.0, push = 1.0; bool born = age >= 1.0; float len = length(p), rush = 1.0 + loud * 2.4 + hit * 1.5;
      if (look == 0) {                                                              // 블랙홀: 케플러 속도로 돌며 천천히 빨려 들고, 말할 때 축으로 뿜음
        bool jet = S.x < .05 + .22 * talk; float d = length(p.xz);
        if (born || d < 1.7 && !jet || d > 9.5 || abs(p.y) > 7.5) { float R = 2.5 + 5.0 * pow(r.x, 1.5), a = r.y * 2.0 * PI; p = jet && r.z < .5 + talk ? vec3((r.x - .5) * .5, (r.y < .5 ? -1.0 : 1.0) * (.9 + r.z * .3), (r.y - .5) * .5) : vec3(cos(a) * R, (r.z - .5) * .16 * R * .5, sin(a) * R); v = vec3(0); age = 0.0; d = length(p.xz); }
        if (jet && d < 1.4) { want = vec3(-p.z * 5.0, sign(p.y) * (1.2 + (talk * 4.0 + loud * 9.0)), p.x * 5.0) + curl(p * 1.4, time) * .25 * abs(p.y); soft = 5.0; }
        else { vec3 t = vec3(-p.z, 0, p.x) / max(d, .1); want = t * 3.0 / sqrt(d) * (.55 + spinrate * .9) * (1.0 + loud * .7) - vec3(p.x, 0, p.z) / max(d, .1) * (.10 + think * .55 + S.z * .10) + curl(p * .55, time * .5) * (.10 + mid_ * .9 + hit * .8) * vec3(1, .5, 1); want.y -= p.y * (3.2 - loud * 1.8); soft = 2.6; } push = 3.0;
      } else if (look == 1) {                                                       // 항성: 표면의 대류와 바깥으로 부는 바람
        bool wind = S.x < .30 + loud * .3; if (born || len > 2.1 || len < .5) { p = ball(r) * (.83 + S.z * .03); v = vec3(0); age = 0.0; len = length(p); } vec3 n = p / max(len, .01), c = cross(n, hill(p * 2.2, time * .35));
        want = c * (.11 + mid_ * .6) + cross(vec3(.1, 1, 0), p) * .16 * spinrate * 2.0; want += wind ? n * (.10 + .32 * S.z) * rush * smoothstep(0.0, .3, age) + c * .10 : n * (.86 + S.z * .05 + low * .10 - len) * 5.0; soft = 2.4;
      } else if (look == 2) {                                                       // 웜홀: 테두리에서 나선을 그리며 빨려 듦
        float d = length(p.xy); if (born || d < .05) { float a = r.x * 2.0 * PI, R = 1.05 + r.y * r.y * .85; p = vec3(cos(a) * R, sin(a) * R, (r.z - .5) * .2); v = vec3(0); age = 0.0; d = R; } vec2 n = p.xy / d; want = vec3(vec2(-n.y, n.x) * (.30 + .42 / (d + .35)) * (.7 + spinrate), 0) - vec3(n, 0) * (.17 + .42 / (d + .4)) * (1.0 + think * 1.6 + loud) * smoothstep(1.9, .8, d + S.z * .2) + curl(p * 1.9, time * .5) * (.10 + mid_ * .5); want.z = -p.z; soft = 3.2;
      } else if (look == 3) {                                                       // 아크 리액터: 여러 궤도를 도는 전류와 튀는 불꽃
        float ring = floor(S.x * 5.0), R = ring < 1.0 ? .335 : ring < 2.0 ? .69 : ring < 3.0 ? .75 : ring < 4.0 ? .985 : 1.13, way = mod(ring, 2.0) < 1.0 ? 1.0 : -1.0; bool fly = S.y < .10 + loud * .45; if (born) { float a = r.x * 2.0 * PI; p = vec3(cos(a) * R, sin(a) * R, 0); v = fly ? vec3(p.xy / R * (.3 + r.y) * rush * .55, 0) : vec3(0); age = 0.0; } float d = length(p.xy); vec2 n = p.xy / max(d, .01); want = fly ? v + vec3(-n.y, n.x, 0) * .3 + curl(p * 3.0, time) * .16 : vec3(vec2(-n.y, n.x) * way * (.22 + ring * .05) * (.6 + spinrate) * rush, 0) + vec3(n * (R + (S.z - .5) * .035 + low * .05 - d) * 9.0, 0) + curl(p * 4.0, time) * (.02 + mid_ * .30); soft = fly ? .9 : 5.0;
      } else if (look == 4) {                                                       // 플라스마: 가운데에서 껍질로 뻗는 가지
        float f = floor(S.x * 9.0), b = f * .698 + sin(time * .31 + f * 2.1) * .34 + spin * .12, tilt = sin(f * 4.7 + time * .17) * .5; if (length(mouse.xy) < 1.4 && f < 4.0) b = mix(b, atan(mouse.y, mouse.x), .8 * min(1.0, mouse.z + mouse.w + .6)); if (born || len > 1.22) { p = ball(r) * .06; v = vec3(0); age = 0.0; len = .06; } vec3 dir = normalize(vec3(cos(b), sin(b), tilt)); vec3 off = p - dir * dot(p, dir); want = dir * (.45 + S.z * .5) * rush - off * (4.2 - 2.6 * S.w) + curl(p * 4.2 + f * 1.7, time * 1.5) * (.42 + mid_ * 1.2) * min(1.0, len * 1.6); soft = 4.0;
      } else if (look == 5) {                                                       // 펄서: 자기력선을 따라 흐르고 두 극으로 쏟아짐
        vec3 m = pole(); bool beam = S.x < .42 + talk * .2; if (born || len > 2.0 || len < .17) { vec3 b = ball(r); p = beam ? (m * (r.x < .5 ? -1.0 : 1.0) + b * .10) * .24 : normalize(m * (.9 + S.z * .3) + b * .55) * .23; v = vec3(0); age = 0.0; len = length(p); } vec3 n = p / len; float side = dot(n, m); vec3 B = 3.0 * side * n - m; want = beam ? m * sign(dot(p, m)) * (.75 + S.z * .6) * rush + cross(m, p) * 1.6 + (m * dot(p, m) - p) * .6 : normalize(B) * (.32 + .18 / (len + .3)) * rush + cross(m, p) * .45; want += curl(p * 2.6, time) * (.04 + mid_ * .4); soft = 6.0;
      } else {                                                                      // 오로라: 구 껍질을 흐르는 커튼
        if (born) { p = ball(r) * 1.02; v = vec3(0); age = 0.0; len = 1.02; } vec3 n = p / max(len, .01), c = cross(n, hill(p * 1.5, time * .22) + .45 * hill(p * 3.4 + 9.0, -time * .3)); want = c * (.13 + .08 * spinrate + mid_ * .8 + hit * .5) + cross(vec3(.15, 1, 0), p) * .14 * (1.0 + spinrate) + n * (1.02 + (S.z - .5) * .05 + pow(S.w, 7.0) * .30 + low * .12 * S.y - len) * 5.0; soft = 2.6;
      }
      v += (want - v) * min(1.0, dt * soft);                                         // 관성: 물에 실린 것처럼 늦게 따라감
      vec2 at = look == 0 ? p.xz * vec2(1, .30) / 6.24 : p.xy; vec2 d = at - mouse.xy; float near = exp(-dot(d, d) * (look == 0 ? 9.0 : 7.0)); vec2 f = (mouse.zw * 1.5 + vec2(-d.y, d.x) * 2.2) * near * push - d * near * hold * 9.0 * push;      // 손길: 저으면 휘말리고, 누르고 있으면 모임
      vec2 e = at - shock.xy; float l = length(e) + .01, front = shock.z * 2.6; f += e / l * exp(-pow((l - front) * 5.0, 2.0)) * 5.0 * push * exp(-shock.z * 2.2);                                              // 누른 곳에서 퍼지는 충격
      v += (look == 0 ? vec3(f.x, 0, f.y * 2.0) : vec3(f, 0)) * dt * 3.0; p += v * dt; oP = vec4(p, age); oV = vec4(v, V.w); }`.replace(/spinrate/g, "rate").replace("uniform vec4 mouse;", "uniform vec4 mouse; uniform float rate;"), "out vec4 c; void main() { c = vec4(0); }", ["oP", "oV"]);
  const grainP = program(`layout(location=0) in vec4 P; layout(location=1) in vec4 V; layout(location=2) in vec4 S; uniform vec2 lean; uniform vec3 c2; uniform float dot_, gain; out vec3 c; ${FIELD}
    vec3 heat(float t) { return mix(mix(vec3(.62, .10, .03), vec3(1.0, .46, .14), smoothstep(.0, .45, t)), vec3(1.0, .92, .80), smoothstep(.45, 1.0, t)); }
    void main() { vec3 p = P.xyz; float a = smoothstep(0.0, .10, P.w) * smoothstep(1.0, .78, P.w), sp = length(V.xyz), size = 1.0; vec2 q = p.xy; vec3 ice = vec3(.50, .78, 1.0);
      if (look == 0) { float tilt = .20 + lean.y * .10 + .03 * sin(time * .13); vec3 ro = vec3(0, sin(tilt), cos(tilt)) * 12.0, f = -normalize(ro), x = normalize(cross(f, vec3(.10, 1, 0))), u = cross(x, f), e = p - ro; float z = dot(e, f); q = vec2(dot(e, x), dot(e, u)) / z / .52; float back = max(z - 12.0, 0.0), l = length(q);
          float E = back * .030; q *= .5 * (1.0 + sqrt(1.0 + 4.0 * E / max(l * l, .004))); l = length(q); if (l < .42 && z > 11.6) a = 0.0;                                                          // 뒤편의 입자는 중력에 휘어 구멍 위로 돌아 보임
          float d = length(p.xz), beam = 1.0 - dot(normalize(V.xyz + 1e-4), f) * .55; c = abs(p.y) > .8 && d < 1.5 ? vec3(.50, .66, 1.0) * .9 : mix(heat(clamp((7.4 - d) / 5.0 * beam, 0.0, 1.1)), vec3(.66, .40, .86), smoothstep(5.0, 8.0, d) * .7); c = mix(c, vec3(.70, .84, 1.0), clamp(beam - 1.12, 0.0, .5)); a *= .42 * beam * beam; size = 12.0 / z; }
      else if (look == 1) { c = mix(vec3(1.0, .42, .12), vec3(1.0, .88, .58), S.y); if (length(p.xy) < .80 && p.z < 0.0) a = 0.0; a *= length(p) > .92 ? .55 * smoothstep(2.0, .95, length(p)) : .16 + .5 * S.w * S.w; }
      else if (look == 2) { float d = length(q); c = mix(mix(vec3(.30, .55, 1.0), vec3(.72, .42, 1.0), .5 + .5 * sin(atan(q.y, q.x) + time * .3)), mix(c2, vec3(1.0, .82, .56), .5), step(.86, S.y)); a *= .55 * smoothstep(1.95, 1.2, d) * (.35 + smoothstep(0.0, .5, d)); size = .55 + d * .6; }
      else if (look == 3) { c = S.y < .10 + loud * .45 ? vec3(1.0, .72, .34) : mod(floor(S.x * 5.0), 2.0) < 1.0 ? ice : mix(ice, vec3(1.0, .80, .48), .7); a *= .62; }
      else if (look == 4) { float l = length(p); c = mix(vec3(1.0, .86, 1.0), mix(vec3(.62, .42, 1.0), vec3(1.0, .48, .76), smoothstep(.85, 1.2, l)), smoothstep(0.0, .35, l)); a *= .34; }
      else if (look == 5) { c = S.x < .42 + talk * .2 ? mix(ice, vec3(1), .35) : mix(ice, vec3(.72, .52, 1.0), S.y); if (length(p.xy) < .19 && p.z < 0.0) a = 0.0; a *= .40 * smoothstep(1.95, 1.0, length(p)); }
      else { float h = .5 + .5 * sin(p.y * 2.4 + p.x * 1.3 + time * .25); c = mix(vec3(.26, .96, .68), mix(vec3(.36, .58, 1.0), vec3(.92, .48, .88), S.y), h); if (p.z < 0.0) a *= .30; a *= .16 + .55 * smoothstep(.10, .55, sp); }
      float tw = .75 + .25 * sin(time * (2.0 + S.x * 5.0) + S.w * 40.0) + high * step(.90, S.w) * 2.5; c = c * a * tw * gain * (1.0 + loud * .5); gl_Position = a < .004 ? vec4(2, 2, 2, 1) : vec4(q / 2.0, 0, 1); gl_PointSize = dot_ * size * (.80 + 1.0 * pow(S.z, 6.0)); }`,
    "in vec3 c; out vec4 o; void main() { vec2 d = gl_PointCoord - .5; o = vec4(c * exp(-dot(d, d) * 11.0), 0); }");
  const keepP = program(QUAD, "uniform sampler2D tex; uniform float keep; in vec2 uv; out vec4 o; void main() { o = max(texture(tex, uv) * keep - .0006, 0.0); }"), blendP = program(QUAD, "uniform sampler2D tex, old; uniform float k; in vec2 uv; out vec4 o; void main() { o = mix(texture(tex, uv), texture(old, uv), k); }");
  const seeds = new Float32Array(COUNT * 4).map(() => Math.random()), first = new Float32Array(COUNT * 8); for (let i = 0; i < COUNT; i++) first[i * 8 + 3] = 1 + Math.random() * .01;
  const seedB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, seedB); gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
  const sets = [0, 1].map(() => { const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, first, gl.DYNAMIC_COPY); for (const k of [0, 1]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, k * 16); } gl.bindBuffer(gl.ARRAY_BUFFER, seedB); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0); return { vao, buf }; });
  gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); let cur = 0;
  const last_ = program(QUAD, `uniform sampler2D tex, dust, glow; uniform vec4 box; in vec2 uv; out vec4 o; void main() { vec2 p = (gl_FragCoord.xy - box.xy) / box.zw + .5; if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) { o = vec4(0); return; } vec2 e = smoothstep(vec2(0), vec2(.09), p) * smoothstep(vec2(1), vec2(.91), p); vec4 c = texture(tex, p); vec3 g = (texture(dust, p).rgb + texture(glow, p).rgb * .15) * e.x * e.y; g = 1.0 - exp(-g * 1.15); c.rgb = 1.0 - (1.0 - min(c.rgb, 1.0)) * (1.0 - g); float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5; o = vec4(c.rgb + n / 220.0 * c.a, clamp(max(c.a, max(g.r, max(g.g, g.b))), 0.0, 1.0)); }`);

  const FEEL = { idle: [.35, 0, 0, 0], listen: [.6, 0, 0, 1], think: [1.9, 1, 0, 0], speak: [.75, 0, 1, 0] };      // 도는 빠르기, 생각, 말하기, 듣기
  let look = "hole", state = "idle", raf = 0, last = 0, time = 3, spin = 0, W = 0, H = 0, box = null, soft = null, was = null, fresh = null, dust = null, rest = null, glow = null, step = 0, alive = COUNT, held = 0, press = false, shockAt = [0, 0, 9], handAim = null, handWas = null, stage = null, scale = 1, tuned = false, hit = 0, tones = [[.72, .5, .09], [1, .76, .24], [1, .94, .77]];
  const now = { spin: .35, think: 0, talk: 0, hear: 0 }, want = { low: 0, mid: 0, high: 0 }, band = { low: 0, mid: 0, high: 0 }, bandV = { low: 0, mid: 0, high: 0 }, lean = [0, 0], leanV = [0, 0], aim = [0, 0], hand = [9, 9, 0, 0], rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  function size() {
    const p = Math.min(small ? 2 : 1.75, devicePixelRatio || 1), w = Math.round(canvas.clientWidth * p), h = Math.round(canvas.clientHeight * p), rail = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--rail")) || 0;
    const tall = stage && stage.height ? stage.height * p * 1.34 : h, wide = Math.min(stage ? stage.width * p * 1.24 : w - rail * p, tall) * .98, x = stage ? stage.x * p : w / 2 + rail * p / 2; box = [x, stage && stage.y ? h - (stage.y - canvas.getBoundingClientRect().top) * p : h * .52, wide * 1.12, wide * 1.12];
    const n = Math.round(Math.min(small ? 520 : 900, wide * 1.12) * scale), m = Math.round(Math.min(small ? 900 : 1350, wide * 1.12));      // n: 바탕 그림, m: 입자(화면 점 하나까지 또렷하게)
    if (w === W && h === H && soft && soft.w === n && dust.w === m) return;
    W = canvas.width = Math.max(2, w); H = canvas.height = Math.max(2, h); for (const t of [soft, was, fresh, dust, rest, glow]) t && t.free();
    [soft, was, fresh] = [0, 0, 0].map(() => target(n, n)); [dust, rest] = [0, 0].map(() => { const t = target(m, m); t.use(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return t; }); glow = kit.bloom(m, m, 5);
  }
  function draw(dt = .016) {
    size(); gl.disable(gl.BLEND); step++;
    const loud = Math.max(0, band.low * .5 + band.mid * .35 + band.high * .15), feel = { time, spin, loud, low: Math.max(0, band.low), mid_: Math.max(0, band.mid), high: Math.max(0, band.high), think: now.think, talk: now.talk, hear: now.hear, lean, c1: tones[0], c2: tones[1], c3: tones[2] };
    /* 바탕: 한 장마다 반 점씩 어긋나게 그려 앞 장과 섞음 → 해상도가 두 배처럼 매끈해짐 */
    fresh.use(); make(look)({ ...feel, shock: hit, jit: [((step * .7549) % 1 - .5) / fresh.w, ((step * .5698) % 1 - .5) / fresh.w] }); full();
    [soft, was] = [was, soft]; soft.use(); blendP({ tex: fresh.tex, old: was.tex, k: step < 3 ? 0 : .55 }); full();
    /* 입자: 움직임은 GPU 에서 */
    const sim = { ...feel, look: KIND[look], dt, rate: now.spin, hit, hold: held, mouse: hand, shock: shockAt };
    move(sim); gl.bindVertexArray(sets[cur].vao); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, sets[1 - cur].buf); gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, alive); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); cur = 1 - cur;
    [dust, rest] = [rest, dust]; dust.use(); keepP({ tex: rest.tex, keep: Math.exp(-dt * (look === "arc" ? 13 : 8.5)) }); full();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); grainP({ ...sim, dot_: Math.max(1.5, dust.w / 620), gain: Math.min(2.2, 34000 / alive) * dt / .016 * .62 }); gl.bindVertexArray(sets[cur].vao); gl.drawArrays(gl.POINTS, 0, alive); gl.disable(gl.BLEND);
    glow.run(dust, .30); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); last_({ tex: soft.tex, dust: dust.tex, glow: glow.tex, box }); full();
  }
  function bench(n = 10) { const px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < n; i++) { draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / n).toFixed(1); }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const loud = band.low + band.mid + band.high, busy = state !== "idle" || press || shockAt[2] < 2 || Math.hypot(hand[2], hand[3]) > .15 || loud > .06 || hit > .02 || Math.abs(aim[0] - lean[0]) + Math.abs(aim[1] - lean[1]) > .01;
    if (t - last < (busy ? Pace.busy : 32) || gl.isContextLost()) return;
    make(look); if (!kit.ready()) return;                          // 새 모습은 뒤에서 준비되면 나타남
    const dt = Math.min(.06, (t - last) / 1000 || .016), feel = FEEL[state], k = 1 - Math.exp(-dt * 2.8); last = t; time += dt;
    ["spin", "think", "talk", "hear"].forEach((n, i) => { now[n] += (feel[i] - now[n]) * k; });
    /* 소리: 스프링으로 따라가 살짝 넘쳤다 돌아옴. 갑자기 커지면 충격파 */
    for (const b in band) { if (b === "low" && want.low - band.low > .22 && hit < .3) hit = Math.min(1, .35 + want.low * .6); bandV[b] += ((want[b] - band[b]) * (want[b] > band[b] ? 420 : 120) - bandV[b] * (want[b] > band[b] ? 27 : 17)) * dt; band[b] += bandV[b] * dt; }
    spin += dt * (now.spin + (band.low + band.mid) * .9); hit *= Math.exp(-dt * 2.2); lean.forEach((v, i) => { leanV[i] += ((aim[i] - v) * 46 - leanV[i] * 9) * dt; lean[i] += leanV[i] * dt; });
    held += ((press ? 1 : 0) - held) * (1 - Math.exp(-dt * 7)); shockAt[2] += dt;
    if (handAim) { const was_ = handWas || handAim; for (let i = 0; i < 2; i++) { hand[2 + i] += ((handAim[i] - was_[i]) / dt - hand[2 + i]) * .35; hand[i] = handAim[i]; } handWas = handAim.slice(); const l = Math.hypot(hand[2], hand[3]); if (l > 9) { hand[2] *= 9 / l; hand[3] *= 9 / l; } } else { hand[0] = hand[1] = 9; hand[2] = hand[3] = 0; handWas = null; }
    draw(dt);
    if (!tuned) { tuned = true; bench(1); for (let i = 0; i < 5 && Math.min(bench(1), bench(2), bench(2)) > 11; i++) { scale *= .80; if (i > 1) alive = Math.round(alive * .75); } }
  }
  return {
    fps: 0, bench, get state() { return state; }, get look() { return look; }, get scale() { return scale; },
    setLook(id) { if (LOOKS[id] && id !== look) { look = id; tuned = false; scale = 1; alive = COUNT; step = 0; } },
    setState(s) { if (FEEL[s]) state = s; }, setAudio(low, mid, high) { Object.assign(want, { low, mid, high }); }, setStage(x, width, y, height) { stage = width > 0 ? { x, width, y, height } : null; },
    setTones(list) { const t = list.map(rgb); tones = [t[1], t[2], t[3]]; },
    setPointer(x, y) { if (x === null || !box) { aim[0] = aim[1] = 0; handAim = null; return; } const p = canvas.width / canvas.clientWidth; aim[0] = Math.max(-1, Math.min(1, (x * p - box[0]) / box[2] * 2)); aim[1] = Math.max(-1, Math.min(1, (H - y * p - box[1]) / box[3] * 2)); handAim = [(x * p - box[0]) / box[2] * 4, (H - y * p - box[1]) / box[3] * 4]; },
    shock(x, y) { hit = 1; if (box && x !== undefined) { const p = canvas.width / canvas.clientWidth; shockAt = [(x * p - box[0]) / box[2] * 4, (H - y * p - box[1]) / box[3] * 4, 0]; } }, press(on) { press = on; }, get count() { return alive; }, start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }, stop() { cancelAnimationFrame(raf); raf = 0; },
    clear() { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); },
  };
};
/* 고른 모습으로 바꿔 끼움. 밖에서는 코어 하나로 보임 */
window.JarvisStage = function () {
  const made = {}, get = (id) => { const kind = id === "dust" ? "dust" : "look"; if (!(kind in made)) { try { made[kind] = kind === "dust" ? window.JarvisCore(document.getElementById("core")) : window.JarvisCores(document.getElementById("core2")); } catch (e) { made[kind] = null; console.error(e); } } return made[kind]; };
  let look = CORES.some(([id]) => id === localStorage.getItem("core-look")) ? localStorage.getItem("core-look") : "hole", on = false, tones = null, stage = null;
  let now = get(look) || get("dust"); if (!now) return null;
  const show = () => { document.body.dataset.core = look === "dust" ? "dust" : "look"; now.setLook && now.setLook(look); tones && now.setTones(tones); stage && now.setStage(...stage); };
  show();
  return {
    get state() { return now.state; }, get look() { return look; }, bench: (n) => now.bench ? now.bench(n) : 0,
    setLook(id) { const next = get(id); if (!next) return false; const state = now.state; if (next !== now) { now.stop(); now = next; now.setState(state); on && now.start(); } look = id; try { localStorage.setItem("core-look", id); } catch (e) { /* 이번만 */ } show(); return true; },
    setState: (s) => now.setState(s), setAudio: (...a) => now.setAudio(...a), setTones(t) { tones = t; now.setTones(t); }, setStage(...a) { stage = a; now.setStage(...a); },
    setPointer: (...a) => now.setPointer(...a), shock: (...a) => now.shock(...a), press: (on) => now.press && now.press(on), get count() { return now.count; }, start() { on = true; now.start(); }, stop() { on = false; now.stop(); },
  };
};
