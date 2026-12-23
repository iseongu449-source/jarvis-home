"use strict";
/* 자비스의 모습들. 기존 입자 코어(core.js)와 같은 단추(setState, setAudio, …)를 가져 그대로 바꿔 낄 수 있음.
   블랙홀은 빛의 길을 중력으로 휘게 계산함(슈바르츠실트 근사): 원반이 구멍 위아래로 감겨 보이고, 다가오는 쪽이 더 밝고 푸름. */
const CORES = [["hole", "블랙홀"], ["dust", "입자"], ["sun", "항성"], ["worm", "웜홀"], ["arc", "아크 리액터"], ["plasma", "플라스마"], ["pulsar", "펄서"], ["aurora", "오로라"]];
window.JarvisCores = function (canvas) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" });
  if (!gl) return null;
  const kit = GLKit(gl), { program, target, full, QUAD, NOISE } = kit, small = matchMedia("(max-width: 720px)").matches;
  const HEAD = `in vec2 uv; out vec4 o; uniform float time, spin, loud, low, mid_, high, think, talk, hear, shock, wide; uniform vec2 lean; uniform vec3 c1, c2, c3; const float PI = 3.14159265; ${NOISE}
    vec2 rot(vec2 p, float a) { return vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a)); }
    void done(vec3 c, float solid, vec2 p) { float edge = smoothstep(1.98, 1.35, length(p)); c *= edge; o = vec4(c, clamp(max(solid, max(c.r, max(c.g, c.b))), 0.0, 1.0) * edge); }\n`;
  /* p: 가운데가 0, 무대 가장자리가 2 */
  const LOOKS = {
    hole: `vec3 heat(float t) { return mix(mix(vec3(.50, .07, .02), vec3(1.0, .42, .12), smoothstep(.0, .42, t)), vec3(1.0, .90, .76), smoothstep(.42, 1.0, t)); }
      void main() { vec2 p = (uv * 2.0 - 1.0) * 2.0;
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
    sun: `void main() { vec2 p = (uv * 2.0 - 1.0) * 2.0; float R = .82 + low * .07 + .015 * sin(time * 1.4) - think * .06, d = length(p) / R; vec3 c = vec3(0), hot = mix(c2, vec3(1.0, .62, .22), .5); float a = atan(p.y, p.x), solid = 0.0;
        if (d < 1.0) { float z = sqrt(1.0 - d * d); vec3 n = vec3(p / R, z); n.xz = rot(n.xz, spin * .16 + lean.x * .5); n.yz = rot(n.yz, .3 + lean.y * .3); vec3 q = n * 3.2; float w = fbm(q + time * .06, 4), g = fbm(q * 2.4 + w * 3.0 - time * .09, 5), cell = fbm(n * 17.0 + time * .3, 3), spot = smoothstep(.60, .70, fbm(n * 1.9 + 7.0, 4));
          c = mix(hot * vec3(.75, .28, .10), hot * 1.25 + vec3(.20, .12, .04), smoothstep(.30, .68, g * .75 + cell * .3)); c += vec3(1.0, .82, .5) * pow(smoothstep(.52, .80, g), 2.0) * (1.0 + mid_ * 1.6); c *= (.42 + .75 * pow(z, .55)) * (1.0 - .62 * spot); solid = 1.0; }
        float out_ = max(d - 1.0, 0.0), fl = fbm(vec3(cos(a) * 2.2, sin(a) * 2.2, out_ * 1.8 - time * .16), 5); c += hot * exp(-out_ * (5.5 - 2.0 * loud)) * smoothstep(.22, .8, fl + .16) * 1.4 * step(1.0, d); c += hot * exp(-out_ * 2.4) * .26 * smoothstep(.9, 1.05, d);
        for (int i = 0; i < 4; i++) { float t = fract(time * .045 + float(i) * .27), b = float(i) * 1.9 + floor(time * .045 + float(i) * .27) * 2.3; vec2 q = rot(p / R, -b) - vec2(1.0, 0); float r = .17 + .12 * hash(vec3(b, 1, 2)) + high * .1, arc = exp(-pow((length(q * vec2(1.0, 1.25)) - r * smoothstep(0.0, .5, t)) * 34.0, 2.0)); c += vec3(1.0, .50, .20) * arc * sin(t * PI) * step(1.0, d) * (1.1 + loud); }      // 홍염
        c += vec3(1.0, .8, .5) * shock * exp(-pow((d - 1.0 - (1.0 - shock) * 1.1) * 9.0, 2.0)) * .5; done(1.0 - exp(-c * 1.2), solid, p); }`,
    worm: `void main() { vec2 p = (uv * 2.0 - 1.0) * 2.0; float r = length(p), R = 1.12 + low * .10 - think * .10, a = atan(p.y, p.x); vec3 c = vec3(0); float k = r / R;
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
    plasma: `void main() { vec2 p = (uv * 2.0 - 1.0) * 2.0; float R = 1.20, r = length(p), a = atan(p.y, p.x); vec3 violet = vec3(.56, .36, 1.0), pink = vec3(1.0, .46, .72), blue = vec3(.36, .60, 1.0), c = vec3(0); float in_ = smoothstep(R, R - .02, r);
        for (int i = 0; i < 9; i++) { float f = float(i), b = f * .698 + sin(time * .23 + f * 2.1) * .7 + spin * .10, len = .60 + .40 * hash(vec3(f, floor(time * .7 + f * .37), 2)); b = mix(b, atan(lean.y, lean.x), i < 3 ? smoothstep(.2, .8, length(lean)) * .75 : 0.0); vec2 q = rot(p, -b); float t = clamp(q.x / R, 0.0, 1.0);      // 커서 쪽으로 모이는 번개
          float y = (fbm(vec3(q.x * 3.2 - time * .9, f * 7.0, time * .55), 4) - .47) * 1.15 * t * (1.2 - t * .4) + (noise(vec3(q.x * 13.0, f, time * 3.0)) - .5) * .09 * t, dd = abs(q.y - y), on = step(0.0, q.x) * smoothstep(len * 1.12 + loud * .4, len * .9, t); c += (mix(violet, blue, hash(vec3(f, 4, 4))) * .010 / (dd + .012) + vec3(1.0, .92, 1.0) * .0030 / (dd + .003)) * on * (.40 + loud * 1.2 + talk * .25) * in_; c += pink * exp(-length(q - vec2(R * .97, y)) * 11.0) * on * .55; }
        c += mix(pink, vec3(1), .5) * exp(-r * r * 75.0) * (1.6 + low * 2.0) + violet * exp(-r * 3.4) * (.50 + .4 * think) + violet * .045 * in_; float rim = exp(-pow((r - R) * 30.0, 2.0)); c += blue * rim * .45 + blue * pow(clamp(r / R, 0.0, 1.0), 7.0) * in_ * .16; vec2 hl = p / R - vec2(-.42, .50); c += vec3(.75, .85, 1.0) * exp(-dot(hl * vec2(2.0, 4.2), hl * vec2(2.0, 4.2)) * 3.6) * .15; c += violet * shock * rim * 1.6;
        done(1.0 - exp(-c * 1.15), in_ * .55, p); }`,
    pulsar: `void main() { vec2 p = (uv * 2.0 - 1.0) * 2.0; float r = length(p), turn = spin * (1.0 + think), tilt = .42; vec3 ice = vec3(.48, .76, 1.0), c = vec3(0); vec3 ax = normalize(vec3(sin(turn) * tilt, 1.0, cos(turn) * tilt)); vec2 dir = normalize(ax.xy); float along = dot(p, dir), side = dot(p, vec2(-dir.y, dir.x)), wide = .035 + abs(along) * (.10 + .05 * loud), look = .55 + .9 * pow(abs(ax.z), 2.0);
        c += mix(ice, vec3(1), .35) * exp(-pow(side / wide, 2.0)) * smoothstep(.12, .35, abs(along)) * exp(-abs(along) * (.95 - .3 * loud)) * look * (.70 + .5 * noise(vec3(along * 6.0 - sign(along) * time * 6.0, side * 9.0, 0))) * (.85 + talk * .5);                       // 등대처럼 도는 두 줄기
        for (int i = 0; i < 6; i++) { float f = float(i), ph = f * PI / 6.0 + turn * .5, L = .72 + .22 * mod(f, 3.0) + low * .10; vec2 q = vec2(side, along); float th = atan(q.x, q.y), shape = L * 1.35 * pow(sin(th), 2.0) * abs(cos(ph)); float dd = abs(length(q) - shape); c += mix(ice, vec3(.66, .46, 1.0), f / 6.0) * .0052 / (dd + .010) * smoothstep(.0, .3, shape) * (.38 + mid_) * smoothstep(1.9, 1.0, r); }      // 자기력선
        float R = .20 + low * .02, solid = smoothstep(R + .01, R, r); vec3 n = vec3(p / R, sqrt(max(0.0, 1.0 - r * r / R / R))); n.xz = rot(n.xz, turn); float g = fbm(n * 4.0 + time * .2, 4); c = mix(c, vec3(.70, .88, 1.0) * (.75 + g) + vec3(.5) * n.z, solid); c += ice * (exp(-r * 6.0) * 1.3 + exp(-r * 1.7) * .13);
        float neb = fbm(vec3(rot(p, time * .02) * 1.5, time * .03), 5), sh = smoothstep(.55, 1.1, r) * smoothstep(1.85, 1.2, r); c += (mix(vec3(.72, .22, .30), vec3(.16, .46, .60), smoothstep(.35, .65, fbm(vec3(p * 1.2, 5.0), 3))) * pow(neb, 2.2) * 1.5) * sh; c += ice * shock * exp(-pow((r - (1.0 - shock) * 1.9) * 8.0, 2.0)) * .6; done(1.0 - exp(-c * 1.15), solid, p); }`,
    aurora: `void main() { vec2 p = (uv * 2.0 - 1.0) * 2.0; float r = length(p), R = 1.02 + low * .05; vec3 c = vec3(0); float solid = 0.0; vec3 g1 = vec3(.22, .90, .62), g2 = vec3(.30, .52, 1.0), g3 = vec3(.84, .40, .86);
        if (r < R) { float z = sqrt(1.0 - r * r / R / R); vec3 n = vec3(p / R, z), w = n; w.xz = rot(w.xz, spin * .14 + lean.x * .6); w.yz = rot(w.yz, lean.y * .4); vec3 q = w * 1.7; vec3 s = vec3(fbm(q + time * .10, 4), fbm(q + 7.0 - time * .08, 4), fbm(q + 13.0, 4)); float a = fbm(q * 1.2 + s * 2.6, 5), b = fbm(q * 1.6 - s * 2.2 + 4.0, 4), fold = pow(1.0 - abs(2.0 * a - 1.0), 7.0 - 3.0 * loud), fold2 = pow(1.0 - abs(2.0 * b - 1.0), 9.0);
          c = vec3(.010, .020, .038) + mix(g1, g2, smoothstep(.35, .62, s.y)) * fold * (.85 + mid_ * 1.8) + mix(g3, c2, .3) * fold2 * (.45 + high * 1.5) + g2 * pow(1.0 - z, 3.0) * .75; vec3 h = normalize(vec3(-.45, .65, 1.0)); c += vec3(.9, .97, 1.0) * (pow(max(dot(n, h), 0.0), 60.0) * .75 + pow(max(dot(n, h), 0.0), 8.0) * .06); solid = smoothstep(R, R - .015, r) * .9; }
        float out_ = max(r - R, 0.0); c += mix(g1, g2, .5 + .5 * sin(atan(p.y, p.x) * 2.0 + time * .3)) * exp(-out_ * 6.0) * step(R, r) * (.32 + loud * .5) + g2 * shock * exp(-pow((r - R - (1.0 - shock) * .9) * 9.0, 2.0)) * .6; done(1.0 - exp(-c * 1.2), solid, p); }`,
  };
  const looks = {}, make = (id) => looks[id] || (looks[id] = program(QUAD, HEAD.replace("STEPS", "") + LOOKS[id].replace("STEPS", small ? "64" : "96")));
  const last_ = program(QUAD, `uniform sampler2D tex, glow; uniform vec4 box; in vec2 uv; out vec4 o; void main() { vec2 p = (gl_FragCoord.xy - box.xy) / box.zw + .5; if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) { o = vec4(0); return; } vec4 c = texture(tex, p); vec3 g = texture(glow, p).rgb * .16; vec2 e = smoothstep(vec2(0), vec2(.10), p) * smoothstep(vec2(1), vec2(.90), p); g *= e.x * e.y; c.rgb += g; float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5; o = vec4(c.rgb + n / 200.0 * c.a, clamp(max(c.a, max(g.r, max(g.g, g.b))), 0.0, 1.0)); }`);

  const FEEL = { idle: [.35, 0, 0, 0], listen: [.6, 0, 0, 1], think: [1.9, 1, 0, 0], speak: [.75, 0, 1, 0] };      // 도는 빠르기, 생각, 말하기, 듣기
  let look = "hole", state = "idle", raf = 0, last = 0, time = 3, spin = 0, W = 0, H = 0, box = null, soft = null, glow = null, stage = null, scale = 1, tuned = false, hit = 0, tones = [[.72, .5, .09], [1, .76, .24], [1, .94, .77]];
  const now = { spin: .35, think: 0, talk: 0, hear: 0 }, want = { low: 0, mid: 0, high: 0 }, band = { low: 0, mid: 0, high: 0 }, lean = [0, 0], aim = [0, 0], rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  function size() {
    const p = Math.min(1.5, devicePixelRatio || 1), w = Math.round(canvas.clientWidth * p), h = Math.round(canvas.clientHeight * p), rail = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--rail")) || 0;
    const tall = stage && stage.height ? stage.height * p * 1.34 : h, wide = Math.min(stage ? stage.width * p * 1.24 : w - rail * p, tall) * .98, x = stage ? stage.x * p : w / 2 + rail * p / 2; box = [x, stage && stage.y ? h - (stage.y - canvas.getBoundingClientRect().top) * p : h * .52, wide * 1.12, wide * 1.12];
    const n = Math.round(Math.min(small ? 420 : 640, wide * 1.12) * scale);
    if (w === W && h === H && soft && soft.w === n) return;
    W = canvas.width = Math.max(2, w); H = canvas.height = Math.max(2, h); soft && (soft.free(), glow.free()); soft = target(n, n); glow = kit.bloom(n, n, 4);
  }
  function draw() {
    size(); gl.disable(gl.BLEND); soft.use();
    make(look)({ time, spin, loud: band.low * .5 + band.mid * .35 + band.high * .15, low: band.low, mid_: band.mid, high: band.high, think: now.think, talk: now.talk, hear: now.hear, shock: hit, lean, c1: tones[0], c2: tones[1], c3: tones[2] }); full();
    glow.run(soft, .55); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); last_({ tex: soft.tex, glow: glow.tex, box }); full();
  }
  function bench(n = 10) { const px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < n; i++) { draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / n).toFixed(1); }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const loud = band.low + band.mid + band.high, busy = state !== "idle" || loud > .06 || hit > .02 || Math.abs(aim[0] - lean[0]) + Math.abs(aim[1] - lean[1]) > .01;
    if (t - last < (busy ? Pace.busy : 32) || gl.isContextLost()) return;
    make(look); if (!kit.ready()) return;                          // 새 모습은 뒤에서 준비되면 나타남
    const dt = Math.min(.06, (t - last) / 1000 || .016), feel = FEEL[state], k = 1 - Math.exp(-dt * 2.8); last = t; time += dt;
    ["spin", "think", "talk", "hear"].forEach((n, i) => { now[n] += (feel[i] - now[n]) * k; });
    for (const b in band) band[b] += (want[b] - band[b]) * (1 - Math.exp(-dt * (want[b] > band[b] ? 18 : 3)));
    spin += dt * (now.spin + (band.low + band.mid) * .6); hit *= Math.exp(-dt * 2.2); lean.forEach((v, i) => { lean[i] = v + (aim[i] - v) * (1 - Math.exp(-dt * 4)); });
    draw();
    if (!tuned) { tuned = true; bench(1); for (let i = 0; i < 4 && Math.min(bench(1), bench(2), bench(2)) > 14; i++) scale *= .78; }
  }
  return {
    fps: 0, bench, get state() { return state; }, get look() { return look; }, get scale() { return scale; },
    setLook(id) { if (LOOKS[id] && id !== look) { look = id; tuned = false; scale = 1; } },
    setState(s) { if (FEEL[s]) state = s; }, setAudio(low, mid, high) { Object.assign(want, { low, mid, high }); }, setStage(x, width, y, height) { stage = width > 0 ? { x, width, y, height } : null; },
    setTones(list) { const t = list.map(rgb); tones = [t[1], t[2], t[3]]; },
    setPointer(x, y) { if (x === null || !box) { aim[0] = aim[1] = 0; return; } const p = canvas.width / canvas.clientWidth; aim[0] = Math.max(-1, Math.min(1, (x * p - box[0]) / box[2] * 2)); aim[1] = Math.max(-1, Math.min(1, (H - y * p - box[1]) / box[3] * 2)); },
    shock() { hit = 1; }, start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }, stop() { cancelAnimationFrame(raf); raf = 0; },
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
    setPointer: (...a) => now.setPointer(...a), shock: (...a) => now.shock(...a), start() { on = true; now.start(); }, stop() { on = false; now.stop(); },
  };
};
