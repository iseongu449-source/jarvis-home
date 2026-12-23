/* 자비스 코어: WebGL2 입자. 위치·속도는 GPU(transform feedback)에서 계산하고,
   잔상 텍스처에 쌓은 뒤 빛 번짐을 더해 그림. JarvisCore(canvas) → { setState, setAudio, start, stop } */
"use strict";

window.JarvisCore = function (canvas) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const float = !!gl.getExtension("EXT_color_buffer_float");   // 없으면 8비트 잔상으로
  const COUNT = matchMedia("(max-width: 720px)").matches ? 42000 : 110000;      // 작은 입자를 많이

  /* 상태별 목표값: 반지름, 흐름 세기, 흐름 촘촘함, 소용돌이, 밝기 */
  const STATES = {
    idle:   { r: .60, amp: .11, freq: 2.1, swirl: .10, light: .80 },
    listen: { r: .50, amp: .15, freq: 2.8, swirl: .26, light: 1.05 },
    think:  { r: .33, amp: .30, freq: 3.6, swirl: 1.15, light: 1.15 },
    speak:  { r: .63, amp: .19, freq: 2.4, swirl: .18, light: 1.15 },
  };
  let state = "idle";
  const now = Object.assign({}, STATES.idle);
  let radius = now.r, radiusV = 0;                 // 반지름만 스프링(살짝 튕기며 따라감)
  const target = { low: 0, mid: 0, high: 0 }, band = { low: 0, mid: 0, high: 0 };
  let burst = 0, wave = 9, level = 0;

  function program(vs, fs, varyings) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, "#version 300 es\nprecision highp float;\n" + src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    if (varyings) gl.transformFeedbackVaryings(p, varyings, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  /* 입자 움직임: 구면 위의 흐름함수 회전(뭉치지 않는 소용돌이 흐름) + 관성 + 반지름 스프링 */
  const update = program(`
    layout(location=0) in vec3 pos; layout(location=1) in vec3 vel; layout(location=2) in vec4 seed;
    uniform float dt, time, radius, amp, freq, swirl, jitter, burst, wave;
    uniform float scale, mpow, shockAge;
    uniform vec2 center, mouse, mvel, shockAt;
    out vec3 vPos; out vec3 vVel;
    vec3 touch(vec3 p) {                      // 화면에서의 힘을 입자 좌표계의 힘으로
      float a = time * .09, b = .34 + .08 * sin(time * .21);
      vec3 q = vec3(p.x * cos(a) + p.z * sin(a), p.y, p.z * cos(a) - p.x * sin(a));
      q = vec3(q.x, q.y * cos(b) - q.z * sin(b), q.y * sin(b) + q.z * cos(b));
      vec2 xy = center + q.xy * (2.6 / (2.6 - q.z)) * scale;
      vec2 f = vec2(0);
      vec2 d = xy - mouse;
      float len = max(length(d), 1.0), near = max(0.0, 1.0 - len / (scale * .5));
      vec2 away = d / len;
      f += (away * 2.0 + vec2(-away.y, away.x) * 1.8 + mvel / scale * .9) * near * near * mpow;
      if (shockAge < .9) {
        vec2 s = xy - shockAt;
        float l = max(length(s), 1.0), ring = shockAge * scale * 2.4;
        f += s / l * exp(-pow((l - ring) / (scale * .1), 2.0)) * (1.0 - shockAge / .9) * 11.0;
      }
      vec3 v = vec3(f.x, f.y * cos(b), -f.y * sin(b));
      return vec3(v.x * cos(a) - v.z * sin(a), v.y, v.x * sin(a) + v.z * cos(a));
    }
    vec3 wv(vec3 p, vec3 k, float t) { return normalize(k) * cos(dot(p, k) + t); }   // 물결 하나의 기울기
    vec3 grad(vec3 p, float t) {
      return wv(p, vec3(1.0, .4, -.7), t) + wv(p, vec3(-.5, 1.2, .6), -t * 1.3 + 2.1)
        + .7 * (wv(p, vec3(2.1, -1.6, .9), t * 1.7 + 4.0) + wv(p, vec3(.8, 1.9, -2.3), -t * 1.1 + 1.0))
        + .45 * (wv(p, vec3(-3.9, 2.2, 2.8), t * 2.3 + .5) + wv(p, vec3(2.6, 4.1, 1.7), -t * 2.0 + 3.3));
    }
    void main() {
      float life = fract(time / (7.0 + seed.y * 7.0) + seed.w);      // 수명이 다하면 새 자리에서 다시 태어남 (한곳에 뭉치지 않게)
      if (life < dt / (7.0 + seed.y * 7.0)) {
        float h = fract(sin(seed.x * 127.1 + time) * 43758.5453) * 2.0 - 1.0, a = fract(sin(seed.y * 311.7 + time) * 24634.6345) * 6.2831853;
        vPos = vec3(sqrt(1.0 - h * h) * cos(a), h, sqrt(1.0 - h * h) * sin(a)) * radius * (.75 + seed.z * .4);
        vVel = vec3(0);
        return;
      }
      float len = max(length(pos), 1e-4);
      vec3 dir = pos / len;
      vec3 p = pos * freq;
      vec3 flow = cross(dir, grad(p, time * .27)) + dir * .35 * sin(dot(p, vec3(1.3, -1.9, 1.1)) + time * .8);
      float shell = radius * (1.0 + (seed.x - .5) * (seed.z < .55 ? .95 : .42));   // 먼 층일수록 넓게 퍼짐
      vec3 axis = normalize(vec3(.25, 1.0, .35));
      vec3 want = flow * amp * (.65 + seed.y * .7) + cross(axis, pos) * swirl * (1.6 - min(len, 1.2));
      vec3 v = vel + (want - vel) * min(1.0, dt * 2.4);                            // 관성
      v += dir * (shell - len) * dt * 5.5;                                          // 모양을 잡는 스프링
      v += (vec3(fract(sin(seed.w * 91.7 + time * 31.0) * 4375.5), fract(sin(seed.x * 47.3 + time * 27.0) * 2371.1),
                 fract(sin(seed.y * 13.9 + time * 37.0) * 5813.3)) - .5) * jitter * dt * 9.0;
      v += dir * burst * dt * (.5 + seed.y * 1.5);
      v += dir * exp(-pow((len - wave) * 9.0, 2.0)) * dt * 1.6;                     // 퍼져 나가는 음파
      v -= dir * max(len - min(radius * 1.3, .82), 0.0) * dt * 26.0;             // 글자 자리까지 퍼지지 않게 울타리
      v += touch(pos) * dt;
      v *= exp(-dt * .35);
      vPos = pos + v * dt; vVel = v;
    }`, "out vec4 c; void main() { c = vec4(0); }", ["vPos", "vVel"]);

  const draw = program(`
    layout(location=0) in vec3 pos; layout(location=1) in vec3 vel; layout(location=2) in vec4 seed;
    uniform float time, light, scale, high, pixel; uniform vec2 size, center; uniform vec3 c1, c2, c3;
    out vec4 color; out float soft;
    void main() {
      float a = time * .09, b = .34 + .08 * sin(time * .21);
      vec3 p = vec3(pos.x * cos(a) + pos.z * sin(a), pos.y, pos.z * cos(a) - pos.x * sin(a));
      p = vec3(p.x, p.y * cos(b) - p.z * sin(b), p.y * sin(b) + p.z * cos(b));
      float persp = 2.6 / (2.6 - p.z);
      vec2 xy = center + p.xy * persp * scale;
      gl_Position = vec4(xy / size * 2.0 - 1.0, 0, 1);
      float near = clamp(p.z * .9 + .5, 0.0, 1.0);                       // 0 먼 곳 · 1 가까운 곳
      float layer = seed.z < .55 ? 0.0 : seed.z < .91 ? 1.0 : 2.0;
      float base = layer == 0.0 ? 1.0 : layer == 1.0 ? 1.55 : 2.5;
      soft = 1.0 - near;                                                 // 멀수록 흐리게
      gl_PointSize = pixel * base * persp;
      float alpha = (layer == 0.0 ? .34 : layer == 1.0 ? .50 : 1.0) * (.10 + 1.15 * near * near);
      float speed = clamp(length(vel) * 1.8, 0.0, 1.0);
      float twinkle = .82 + .18 * sin(time * (1.5 + seed.y * 4.0) + seed.w * 40.0);
      twinkle += high * step(.93, seed.y) * 2.2;                         // 높은 소리에 일부가 반짝임
      vec3 tone = mix(c1, c2, clamp(near * .8 + speed * .5, 0.0, 1.0));
      tone = mix(tone, c3, layer == 2.0 ? near : 0.0);
      float life = fract(time / (7.0 + seed.y * 7.0) + seed.w);
      alpha *= smoothstep(0.0, .14, life) * smoothstep(1.0, .86, life);   // 나타나고 사라질 때 부드럽게
      color = vec4(tone, alpha * twinkle * light);
    }`, `
    in vec4 color; in float soft; out vec4 o;
    void main() {
      float d = length(gl_PointCoord - .5) * 2.0;
      float a = smoothstep(1.0, .45, d) * color.a;
      o = vec4(color.rgb * a, a);
    }`);

  const QUAD = `out vec2 uv; void main() { uv = vec2(gl_VertexID == 1 ? 2 : 0, gl_VertexID == 2 ? 2 : 0); gl_Position = vec4(uv * 2.0 - 1.0, 0, 1); }`;
  const fade = program(QUAD, "uniform sampler2D tex; uniform float keep, cut; in vec2 uv; out vec4 o; void main() { o = max(texture(tex, uv) * keep - cut, 0.0); }");
  const blur = program(QUAD, `uniform sampler2D tex; uniform vec2 step_; in vec2 uv; out vec4 o;
    void main() {
      o = texture(tex, uv) * .227;
      for (int i = 1; i < 5; i++) {
        float w = i == 1 ? .1946 : i == 2 ? .1216 : i == 3 ? .054 : .0162;
        o += (texture(tex, uv + step_ * float(i)) + texture(tex, uv - step_ * float(i))) * w;
      }
    }`);
  const compose = program(QUAD, `uniform sampler2D tex, glow; uniform float halo, aspect, scaleY; uniform vec2 mid; uniform vec3 glowTone; in vec2 uv; out vec4 o;
    void main() {
      vec3 c = texture(tex, uv).rgb + texture(glow, uv).rgb * .10;
      vec2 d = (uv - mid) * vec2(aspect, 1.0) / scaleY;
      c += glowTone * exp(-dot(d, d) * 90.0) * halo;           // 한가운데 은은한 빛
      c = 1.0 - exp(-c * 3.4); c *= smoothstep(.03, .26, max(c.r, max(c.g, c.b)));      // 옅은 안개는 검정으로
      float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 255.0;   // 띠 현상 방지
      c = max(c + n - .5 / 255.0, 0.0);
      o = vec4(c, clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0));
    }`);

  /* 입자 버퍼 (두 벌을 번갈아 씀) */
  const seeds = new Float32Array(COUNT * 4), init = new Float32Array(COUNT * 6);
  for (let i = 0; i < COUNT; i++) {
    seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    const r = .2 + Math.random() * .6;
    init.set([s * Math.cos(a) * r, z * r, s * Math.sin(a) * r, 0, 0, 0], i * 6);
  }
  const seedBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, seedBuf);
  gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
  const sets = [0, 1].map(() => {
    const buf = gl.createBuffer(), vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, init, gl.DYNAMIC_COPY);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, seedBuf);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
    return { buf, vao };
  });
  const empty = gl.createVertexArray();
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  /* 화면 크기에 맞춘 잔상·번짐 텍스처 */
  let stage = null;                                              // 코어가 놓일 칸 {x: 가운데, width} (CSS px)
  let W = 0, H = 0, trails, glows, centerX = 0, centerY = 0, scale = 0, dpr = 1;
  function target_(w, h) {
    const tex = gl.createTexture(), fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, float ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h };
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);            // 4K 에서도 60fps 를 지키도록 상한
    const w = Math.max(2, Math.round(canvas.clientWidth * dpr)), h = Math.max(2, Math.round(canvas.clientHeight * dpr));
    const rail = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--rail")) || 0;
    centerX = stage ? stage.x * dpr : w / 2 + rail * dpr / 2;
    centerY = stage && stage.y ? h - stage.y * dpr : h * .52;
    scale = Math.min(stage ? stage.width * dpr * 1.24 : w - rail * dpr, stage && stage.height ? stage.height * dpr * 1.2 : h) * .42;                    // 위 상태 글자·아래 자막과 겹치지 않는 크기
    if (w === W && h === H) return;
    for (const t of [...(trails || []), ...(glows || [])]) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); }
    W = canvas.width = w; H = canvas.height = h;
    trails = [target_(w, h), target_(w, h)];
    glows = [target_(w >> 2 || 1, h >> 2 || 1), target_(w >> 2 || 1, h >> 2 || 1)];
  }

  function pass(prog, to, textures, uniforms) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null);
    gl.viewport(0, 0, to ? to.w : W, to ? to.h : H);
    gl.useProgram(prog.p);
    textures.forEach(([name, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniform1i(prog.u[name], i); });
    for (const k in uniforms) {
      const v = uniforms[k];
      !Array.isArray(v) ? gl.uniform1f(prog.u[k], v) : v.length === 3 ? gl.uniform3fv(prog.u[k], v) : gl.uniform2fv(prog.u[k], v);
    }
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* 색(시간·날씨)과 커서. 색은 서서히 바뀜 */
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  let tones = ["#7a5010", "#b97f16", "#ffc23d", "#fff0c4"].map(rgb);
  const paint = tones.map((c) => c.slice());
  const pointer = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, on: false, power: 0 }, hit = { x: 0, y: 0, age: 9 };
  const toCanvas = (x, y) => [x * dpr, H - y * dpr];          // 화면 좌표 → GL 좌표(아래가 0)

  let raf = 0, last = 0, time = 0, cur = 0, frames = 0, spent = 0, drawn = COUNT, cutFrom = 0, capped = false;
  const api = {
    fps: 0,
    get count() { return drawn; },
    get state() { return state; },
    setState(s) { if (STATES[s] && s !== state) { if (s === "speak" || s === "listen") wave = .05; state = s; } },
    setAudio(low, mid, high) { target.low = low; target.mid = mid; target.high = high; },
    setStage(x, width, y, height) { stage = width > 0 ? { x, width, y, height } : null; },
    setTones(list) { tones = list.map(rgb); },
    setPointer(x, y) {
      if (x === null) { pointer.on = false; return; }
      const [cx, cy] = toCanvas(x, y);
      if (!pointer.on) { pointer.px = cx; pointer.py = cy; }
      pointer.x = cx; pointer.y = cy; pointer.on = true;
    },
    shock(x, y) { [hit.x, hit.y] = toCanvas(x, y); hit.age = 0; },
    start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } },
    stop() { cancelAnimationFrame(raf); raf = 0; },
  };

  function frame(stamp) {
    raf = requestAnimationFrame(frame);
    // 조용할 때(대기 중, 소리·마우스 움직임 없음)는 30fps, 아니면 60fps
    const calm = state === "idle" && level < .04 && hit.age > 1.2 && Math.abs(pointer.vx) + Math.abs(pointer.vy) < 8;
    if (last && stamp - last < (calm ? 30 : 14)) return;
    const dt = last ? Math.min(.05, (stamp - last) / 1000) : 1 / 60;
    if (calm) frames = spent = 0;            // 일부러 늦춘 것을 느린 PC 로 잘못 보지 않게
    else if (last) { frames++; spent += stamp - last; }
    last = stamp;
    if (spent >= 1000) {                     // 느리면 입자 수를 줄이고, 여유가 생기면 되돌림
      api.fps = Math.round(frames * 1000 / spent);
      if (api.fps < 48 && !capped) {
        if (cutFrom && api.fps < cutFrom + 4) { capped = true; drawn = COUNT; }   // 줄여도 그대로면 화면 주사율 상한
        else { cutFrom = api.fps; drawn = Math.max(14000, Math.round(drawn * .75)); }
      } else {
        cutFrom = 0;
        if (api.fps > 57) drawn = Math.min(COUNT, Math.round(drawn * 1.1));
      }
      frames = spent = 0;
    }
    time += dt;
    resize();
    paint.forEach((c, i) => c.forEach((v, k) => { c[k] = v + (tones[i][k] - v) * (1 - Math.exp(-dt * .9)); }));
    const follow = 1 - Math.exp(-dt * 12);
    pointer.vx += ((pointer.x - pointer.px) / dt - pointer.vx) * follow;
    pointer.vy += ((pointer.y - pointer.py) / dt - pointer.vy) * follow;
    pointer.px = pointer.x; pointer.py = pointer.y;
    pointer.power += ((pointer.on ? 1 : 0) - pointer.power) * (1 - Math.exp(-dt * 6));
    hit.age += dt;

    const want = STATES[state], ease = 1 - Math.exp(-dt * 2.8);
    for (const k in want) now[k] += (want[k] - now[k]) * ease;
    radiusV += (now.r - radius) * 20 * dt;
    radiusV *= Math.exp(-dt * 4.5);
    radius += radiusV * dt;
    for (const k in band)                    // 커질 때는 빠르게, 잦아들 때는 천천히
      band[k] += (target[k] - band[k]) * (1 - Math.exp(-dt * (target[k] > band[k] ? 18 : 2.6)));
    const loud = band.low * .5 + band.mid * .35 + band.high * .15;
    const rise = Math.max(0, loud - level);
    level = loud;
    burst = Math.max(burst * Math.exp(-dt * 6), rise * 5);
    wave += dt * 1.5;
    if (rise > .07 && wave > .75) wave = radius * .4;
    const breathe = .018 * Math.sin(time * 1.3);

    /* 1) 움직임 계산 */
    gl.disable(gl.BLEND);
    gl.useProgram(update.p);
    const u = update.u;
    gl.uniform1f(u.dt, dt); gl.uniform1f(u.time, time);
    gl.uniform1f(u.radius, radius * (1 + breathe + .18 * band.low));
    gl.uniform1f(u.amp, now.amp + .2 * band.mid);
    gl.uniform1f(u.freq, now.freq); gl.uniform1f(u.swirl, now.swirl + .25 * band.mid);
    gl.uniform1f(u.jitter, .06 + .6 * band.high); gl.uniform1f(u.burst, burst); gl.uniform1f(u.wave, wave);
    gl.uniform1f(u.scale, scale); gl.uniform1f(u.mpow, pointer.power); gl.uniform1f(u.shockAge, hit.age);
    gl.uniform2f(u.center, centerX, centerY); gl.uniform2f(u.mouse, pointer.x, pointer.y);
    gl.uniform2f(u.mvel, Math.max(-4000, Math.min(4000, pointer.vx)), Math.max(-4000, Math.min(4000, pointer.vy)));
    gl.uniform2f(u.shockAt, hit.x, hit.y);
    gl.bindVertexArray(sets[cur].vao);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, sets[1 - cur].buf);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, COUNT);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    cur = 1 - cur;

    /* 2) 지난 그림을 흐리게 남기고 그 위에 입자를 더함 */
    pass(fade, trails[1], [["tex", trails[0]]], { keep: Math.exp(-dt * 19), cut: float ? 0 : 1 / 255 });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(draw.p);
    const d = draw.u;
    gl.uniform1f(d.time, time); gl.uniform1f(d.light, now.light * (1 + .5 * loud) * (float ? .85 : 1));
    gl.uniform1f(d.scale, scale); gl.uniform1f(d.high, band.high); gl.uniform1f(d.pixel, Math.max(1, scale / 470));
    gl.uniform2f(d.size, W, H); gl.uniform2f(d.center, centerX, centerY);
    gl.uniform3fv(d.c1, paint[1]); gl.uniform3fv(d.c2, paint[2]); gl.uniform3fv(d.c3, paint[3]);
    gl.bindVertexArray(sets[cur].vao);
    gl.drawArrays(gl.POINTS, 0, drawn);
    gl.disable(gl.BLEND);
    trails.reverse();

    /* 3) 빛 번짐 후 화면에 */
    pass(blur, glows[0], [["tex", trails[0]]], { step_: [2 / W, 0] });
    pass(blur, glows[1], [["tex", glows[0]]], { step_: [0, 1 / glows[0].h * 1.6] });
    pass(blur, glows[0], [["tex", glows[1]]], { step_: [1 / glows[0].w * 1.6, 0] });
    pass(compose, null, [["tex", trails[0]], ["glow", glows[0]]],
      { halo: .07 + .22 * loud + (state === "think" ? .08 : 0), aspect: W / H, scaleY: scale * 2 / H, mid: [centerX / W, centerY / H], glowTone: paint[1] });
  }

  return api;
};
