"use strict";
/* 은하: 주제는 태양, 문서는 그 빛을 받는 행성 (PC 쪽은 jarvis_space.py, 그림은 galaxy.js).
   여기서는 자리·조작·기능(찾기, 묻기, 시간 여행, 별 잇기, 담기, 별표·메모)만 맡음. app.js 의 $, el, api, toast, go, changed 를 씀. */
const Space = (() => {
  const top = $("galaxy-top"), g = top.getContext("2d"), calm = matchMedia("(prefers-reduced-motion: reduce)"), small = matchMedia("(max-width: 720px)").matches;
  const HOME = { yaw: .55, pitch: .66, far: small ? 3200 : 1950, x: 0, y: 0, z: 0 }, cam = { ...HOME, far: 3600, pitch: 1.1 }, aim = { ...HOME }, NEAR = 9, FAR = 3600;
  const TEMPS = [5900, 3700, 9200, 4700, 12500, 5300, 7300, 4100, 6500, 10500], KIND = { PDF: [0, .50, .68, .88], PPT: [1, .84, .70, .50], 한글: [2, .42, .76, .76], 워드: [2, .50, .66, .92], 엑셀: [3, .52, .80, .68], 글: [3, .74, .79, .88] };
  let art = null, broken = false, data = null, stars = [], hubs = [], byId = new Map(), ties = [];
  let picked = null, over = null, hits = null, route = null, until = 0, onlyStar = false, tray = [], asked = null, linking = null;
  let raf = 0, last = 0, clock = 0, pace = 1, spin = true, touched = 0, W = 0, H = 0, mid = [0, 0], midAim = [0, 0], timer = 0, focal = 900, V = null, playing = 0, fresh = false, drawn = 0, floorAt = 0, press = 0, listed = false;
  const speed = { yaw: 0, pitch: 0 }, pointers = new Map();
  let drag = null, pinch = null;

  const button = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };
  const css = (c) => { const m = Math.max(...c), v = c.map((x) => Math.round(255 * (.18 + .82 * (x / m) ** .62))); return `rgb(${v})`; };
  const wake = () => { touched = performance.now(); if (raf === -1) next(0); };
  const saved = (() => { try { return JSON.parse(localStorage.getItem("space-moved")) || {}; } catch (e) { return {}; } })();
  const said = (e) => toast(e.detail || "하지 못했어요");
  const post = (body) => api("/api/space", body);

  /* ---------- 자리 잡기: 태양은 나선팔을 따라, 문서는 태양 둘레의 궤도에 ---------- */
  const arm = (r) => Math.log(Math.max(r, 60) / 90) * 3.27;
  function place() {
    const groups = [...data.topics.map((t, i) => ({ name: t.name, about: t.about, items: data.docs.filter((d) => d.topic === i).map((d) => ({ ...d, doc: true })) })), ...data.more].filter((x) => x.items.length);
    stars = []; hubs = []; byId = new Map(); ties = [];
    groups.forEach((group, i) => {
      const r = 205 + 610 * (i + .5) / groups.length, th = arm(r) + (i % 2) * Math.PI, c = starColor(TEMPS[i % TEMPS.length]).map((v, k) => v * .42 + [.40, .60, .74][k] * .58), old = saved[group.name];
      const hub = { name: group.name, about: group.about, group: true, x: old ? old[0] : Math.cos(th) * r, y: 0, z: old ? old[1] : Math.sin(th) * r, size: 4.6 + Math.cbrt(group.items.length) * .7, c, css: css(c), n: i, tilt: [Math.sin(i * 2.1) * .32, Math.cos(i * 3.7) * .32] };
      hub.items = [...group.items].sort((a, b) => (b.t || 0) - (a.t || 0)).map((item, k) => {
        const kind = item.doc ? KIND[item.kind] || KIND.글 : [4, .90, .74, .46], shift = ((item.id || k) * 37 % 17) / 17 - .5;
        const star = { ...item, keys: item.keys || [], hub, n: k, css: hub.css, orbit: 13 + 7.4 * Math.sqrt(k + .6), start: k * 2.399963 + i, lean: ((k * 53 % 13) / 13 - .5) * .22, kindOf: kind[0], c: [kind[1] * (1 + shift * .3), kind[2] * (1 + shift * .1), kind[3] * (1 - shift * .3)], size: item.doc ? .8 + Math.min(1.3, Math.log10(1 + item.chars / 700) * .75) : 1.25, near: [], pull: [0, 0, 0] };
        if (item.doc) byId.set(item.id, star);
        return star;
      });
      hubs.push(hub);
      stars.push(...hub.items);
    });
    for (const [a, b, w] of data.links) {
      const one = byId.get((data.docs[a] || {}).id), two = byId.get((data.docs[b] || {}).id);
      if (!one || !two) continue;
      one.near.push([w, two]); two.near.push([w, one]);
      ties.push([one, two, w]);
    }
    const find = (s) => s && (s.group ? hubs.find((h) => h.name === s.name) : s.doc ? byId.get(s.id) : stars.find((x) => !x.doc && x.name === s.name)) || null;      // 새 자료에서 같은 별을 다시 찾음
    picked = find(picked); over = null; tray = tray.map(find).filter(Boolean); route = route && route.map(find).every(Boolean) ? route.map(find) : null;
    if (hits) hits = new Set([...hits].map(find).filter(Boolean));
    ages();
  }
  function settle() {
    for (const s of stars) {
      const h = s.hub, w = s.start + clock * .055 * (13 / s.orbit) ** 1.5, x = Math.cos(w) * s.orbit, z = Math.sin(w) * s.orbit;
      s.x = h.x + x + s.pull[0]; s.z = h.z + z + s.pull[2]; s.y = h.y + x * (h.tilt[0] + s.lean) + z * (h.tilt[1] - s.lean) + s.pull[1];
    }
  }

  /* ---------- 보는 눈 ---------- */
  function look() {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), right = [cy, 0, -sy], up = [-sp * sy, cp, -sp * cy], back = [cp * sy, sp, cp * cy], e = [cam.x + back[0] * cam.far, cam.y + back[1] * cam.far, cam.z + back[2] * cam.far], dot = (a) => a[0] * e[0] + a[1] * e[1] + a[2] * e[2];
    V = { right, up, back, e, m: new Float32Array([right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, -dot(right), -dot(up), -dot(back), 1]) };
  }
  function project(s) {
    const x = s.x - V.e[0], y = s.y - V.e[1], z = s.z - V.e[2], d = -(x * V.back[0] + y * V.back[1] + z * V.back[2]);
    if (d < 1) return null;
    return [W / 2 * (1 + mid[0]) + (x * V.right[0] + y * V.right[1] + z * V.right[2]) * focal / d, H / 2 * (1 - mid[1]) - (x * V.up[0] + y * V.up[1] + z * V.up[2]) * focal / d, focal / d, d];
  }
  /* 화면의 점이 은하 원반(또는 그 높이의 면)에서 어디인지 */
  function ground(px, py, height = 0) {
    const a = (px - W / 2 * (1 + mid[0])) / focal, b = -(py - H / 2 * (1 - mid[1])) / focal, dir = [0, 1, 2].map((i) => V.right[i] * a + V.up[i] * b - V.back[i]), t = (height - V.e[1]) / dir[1];
    return t > 0 && t < 9000 ? [V.e[0] + dir[0] * t, V.e[2] + dir[2] * t] : null;
  }
  const hidden = (s) => s.doc ? until && s.t > until : until && !s.group;
  function dim(s) {
    if (hits) return hits.has(s) || s.group && s.items.some((i) => hits.has(i)) ? 1 : .1;
    if (route) return route.includes(s) ? 1 : .1;
    if (onlyStar) return s.star || s.group ? 1 : .1;
    if (!picked) return 1;
    const mine = picked.group ? picked : picked.hub;
    return s === picked || s === mine || s.hub === mine || picked.near && picked.near.some((n) => n[1] === s) ? 1 : .3;
  }

  /* ---------- 한 장 ---------- */
  /* 급할 때는 화면 주사율에 맞춰, 느긋할 때는 쉬었다가 부름 */
  let nap = 0;
  function next(ms) { clearTimeout(nap); if (ms < 20) raf = requestAnimationFrame(frame); else { raf = -1; nap = setTimeout(() => { raf = requestAnimationFrame(frame); }, ms - 8); } }
  function rest() { clearTimeout(nap); raf > 0 && cancelAnimationFrame(raf); raf = 0; }
  function frame(now) {
    const busy = pointers.size || now - touched < 2500 || playing, wait = busy ? Pace.busy : !document.hasFocus() ? 180 : now - touched > 60000 ? 110 : Pace.battery ? 62 : 40;
    next(wait);
    if (now - last < (wait < 20 ? wait : wait - 9)) return;
    const dt = Math.min(.1, (now - last) / 1000 || .03);
    last = now;
    pace += ((over && !over.group || drag && drag.star ? 0 : 1) - pace) * Math.min(1, dt * 5);       // 문서를 짚으면 궤도가 멈춰 누르기 쉬움
    clock += dt * pace * (calm.matches ? 0 : 1);
    if (playing) play(dt);
    settle();
    if (!pointers.size) {
      aim.yaw += speed.yaw * dt; aim.pitch = clampPitch(aim.pitch + speed.pitch * dt);
      const slow = Math.exp(-dt * 2.6); speed.yaw *= slow; speed.pitch *= slow;
      if (spin && !calm.matches && !picked && now - touched > 1800) aim.yaw += dt * .014;
      for (const s of stars) if (s.pull[0] || s.pull[1] || s.pull[2]) { s.v = s.v || [0, 0, 0]; let still = true; for (let i = 0; i < 3; i++) { s.v[i] += (-s.pull[i] * 60 - s.v[i] * 9) * dt; s.pull[i] += s.v[i] * dt; if (Math.abs(s.pull[i]) + Math.abs(s.v[i]) > .05) still = false; } if (still) { s.pull = [0, 0, 0]; s.v = null; } }      // 놓으면 튕기며 궤도로
    }
    if (picked) Object.assign(aim, { x: picked.x, y: picked.y, z: picked.z });
    const ease = calm.matches ? 1 : 1 - Math.exp(-dt * 4.2);
    for (const k in cam) cam[k] = k === "far" ? cam.far * (aim.far / cam.far) ** ease : cam[k] + (aim[k] - cam[k]) * ease;
    mid = mid.map((v, i) => v + (midAim[i] - v) * ease);
    look();
    if (art) try { if (paint()) drawn++; } catch (e) { broken = true; art = null; Report.send(e.message, e.stack); }      // 셰이더는 처음 그릴 때 확인되므로 여기서 잡음
    if (art && fresh && data && drawn) { fresh = false; if (bench(1) > 400) { broken = true; art = null; $("galaxy").hidden = true; toast("이 기기에서는 은하 그림이 무거워 이름과 목록만 보여 드려요"); } else for (let i = 0; i < 4 && art.pace(bench(2)); i++); }
    labels();
  }
  const clampPitch = (p) => Math.max(-1.45, Math.min(1.45, p));
  function put(s, at) {
    const b = art.bodies, i = at * 16, focus = s === picked || s === over || linking === s;
    b[i] = s.x; b[i + 1] = s.y; b[i + 2] = s.z; b[i + 3] = s.size;
    b[i + 4] = s.c[0]; b[i + 5] = s.c[1]; b[i + 6] = s.c[2]; b[i + 7] = s.group ? 9 : s.kindOf;
    const sun = s.group ? s : s.hub; b[i + 8] = sun.x; b[i + 9] = sun.y; b[i + 10] = sun.z; b[i + 11] = (s.group ? s.n : s.hub.n * 1.7 + s.n) * .37;
    s.shown = (s.shown === undefined ? 0 : s.shown) + ((hidden(s) ? 0 : dim(s)) - (s.shown || 0)) * .16;
    b[i + 12] = focus ? 1 : hits && hits.has(s) || route && route.includes(s) ? .7 : 0; b[i + 13] = s.shown; b[i + 14] = s.star ? 1 : 0; b[i + 15] = (s.group ? 2.3 : focus ? 2.4 : 1.35) * (small ? .62 : 1);
  }
  function paint() {
    const all = [...stars, ...hubs]; let n = 0, m = 0;
    for (const s of all) s.d = (s.x - V.e[0]) * V.back[0] + (s.y - V.e[1]) * V.back[1] + (s.z - V.e[2]) * V.back[2];
    all.sort((a, b) => a.d - b.d);
    for (const s of all) if (n < art.MOST && s.d < 0 && !(s.shown < .01 && hidden(s))) put(s, n++); else if (hidden(s)) s.shown = 0;
    const tie = (a, b, c, k, flow, bend) => { if (m >= 890 || hidden(a) || hidden(b)) return; art.ties.set([a.x, a.y, a.z, b.x, b.y, b.z, c[0] * k, c[1] * k, c[2] * k, flow, bend], m++ * 11); };
    const focus = picked && !picked.group ? picked : over && !over.group ? over : null, near = Math.max(0, Math.min(1, (900 - cam.far) / 500)) * Math.max(0, Math.min(1, (cam.far - 45) / 90));
    for (const [a, b, w] of ties) { const hot = focus === a || focus === b, k = hot ? .3 : Math.min(.07, w * .1) * near * Math.min(a.shown || 0, b.shown || 0); if (k > .002 && !route) tie(a, b, a.hub.c, k, hot ? 1 : 0, a.hub === b.hub ? .3 : 1); }
    if (route) for (let i = 1; i < route.length; i++) tie(route[i - 1], route[i], [1, .76, .42], .85, 1, 1);
    if (drag && drag.star && drag.target) tie(drag.star, drag.target, [1, .76, .42], .85, 1, 0);
    const near_ = (a, b) => Math.max(0, Math.min(1, (cam.far - a) / (b - a))), home = picked && (picked.group ? picked : picked.hub), discs = [{ at: [0, -4, 0], lean: [0, 0], reach: 1000, rings_: 10, power: (small ? .07 : .13) * near_(260, 1100) }];
    if (home) discs.push({ at: [home.x, home.y, home.z], lean: home.tilt, reach: 20 + 7.4 * Math.sqrt(home.items.length), rings_: 6, power: .20 * near_(25, 110) * near_(900, 500) });
    return art.draw({ view: V.m, discs, focal, mid, up: V.e[1] > 0 ? 1 : -1, light: 1.12, fade: hits || route || onlyStar ? .45 : 1 - .45 * Math.max(0, Math.min(1, (420 - cam.far) / 380)) }, n, m, clock);
  }
  function labels() {
    const p = top.width / W, used = [];
    g.setTransform(p, 0, 0, p, 0, 0); g.clearRect(0, 0, W, H); g.textAlign = "center"; g.lineJoin = "round";
    const all = [...hubs, ...stars].filter((s) => (s.at = hidden(s) ? null : project(s))), wall = midAim[0] < -.05 ? W - 380 : W, floor = midAim[1] > .1 ? floorAt : H + 20;
    const write = (s, size, alpha, strong) => {
      const x = s.at[0], y = s.at[1] + Math.max(5, s.size * s.at[2] * (s.star && s.at[2] > 4 ? 1.7 : 1.1)) + size + 2;
      if (alpha < .06 || x < -60 || x > wall + 20 || y < 0 || y > floor) return;
      const pic = word(s, size, strong, p), w = pic.width / p, box = [x - w / 2, y - size, x + w / 2, y + 5];
      if (!strong && used.some((u) => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1])) return;
      used.push(box);
      g.globalAlpha = alpha; g.drawImage(pic, Math.round((x - w / 2) * p) / p, Math.round((y - size - 5) * p) / p, w, pic.height / p);
    };
    if (picked && picked.at) for (const s of all) if (s !== picked && s.at && s.at[3] > picked.at[3] && Math.hypot(s.at[0] - picked.at[0], s.at[1] - picked.at[1]) < picked.size * picked.at[2] * 1.05) s.at = null;      // 고른 별 뒤에 가려진 것은 이름도 숨기고 눌리지도 않게
    for (const s of new Set([picked, over, linking])) if (s && s.at) { write(s, 15, 1, true); aimAt(s); }
    for (const h of hubs) if (h.at && h !== picked && h !== over && dim(h) > .2) write(h, 13, Math.min(1, dim(h) * 1.1) * Math.max(small ? .9 : .6, Math.min(1, 1700 / h.at[3])), false);
    const close = stars.filter((s) => s.at && s !== picked && s !== over && dim(s) > .5 && (hits || route || s.at[2] > (small ? 3.4 : 2.7))).sort((a, b) => a.at[3] - b.at[3]).slice(0, 34);
    for (const s of close) write(s, 12, hits || route ? .95 : Math.min(.9, (s.at[2] - 2.2) / 2), false);
    g.globalAlpha = 1;
  }
  /* 이름표는 한 번 그려 두고 옮겨 붙이기만 함 (글자 그림자가 가장 느린 일이었음) */
  const words_ = new Map();
  function word(s, size, strong, p) {
    const text = s.name.length > 28 ? s.name.slice(0, 27) + "…" : s.name, key = `${text}|${size}|${strong}|${!!s.group}|${p}`;
    let pic = words_.get(key);
    if (pic) return pic;
    if (words_.size > 500) words_.clear();
    pic = document.createElement("canvas"); const c = pic.getContext("2d"), font = `${strong ? 600 : 500} ${size}px ${FONT}`;
    c.font = font; pic.width = Math.ceil((c.measureText(text).width + 14) * p); pic.height = Math.ceil((size + 16) * p);
    c.scale(p, p); c.font = font; c.shadowColor = "rgba(0, 4, 10, .95)"; c.shadowBlur = 7 * p; c.fillStyle = strong ? "#fff" : s.group ? "#dfeefa" : "#b9cad8"; c.fillText(text, 7, size + 5); c.fillText(text, 7, size + 5);
    words_.set(key, pic);
    return pic;
  }
  /* 고른 별을 겨누는 모서리 표시와 짧은 정보 */
  function aimAt(s) {
    const [x, y, k] = s.at, r = Math.max(13, s.size * k * (s.group || s.star ? 2.25 : 1.3)), t = Math.min(16, r * .35);
    if (r > Math.min(W, H) * .6) return;
    g.globalAlpha = s === picked ? .8 : .55; g.strokeStyle = s === linking ? "#ffcf87" : "#a9d6f5"; g.lineWidth = 1.2; g.beginPath();
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(x + a * r, y + b * (r - t)); g.lineTo(x + a * r, y + b * r); g.lineTo(x + a * (r - t), y + b * r); }
    g.stroke();
    const info = s.group ? `${s.items.length}개` : s.doc ? `${s.kind} · ${s.chars.toLocaleString()}자` : s.info;
    if (info && r > 24) { g.beginPath(); g.moveTo(x + r, y - r); g.lineTo(x + r + 16, y - r - 12); g.lineTo(x + r + 34, y - r - 12); g.stroke(); g.textAlign = "left"; g.font = `500 11px ${FONT}`; g.fillStyle = "#a9d6f5"; g.fillText(info.slice(0, 30), x + r + 38, y - r - 8); g.textAlign = "center"; }
  }
  const FONT = '"Noto Sans KR", "Segoe UI Variable Display", "Malgun Gothic", sans-serif';

  /* ---------- 움직이기 ---------- */
  function fly(s, far) {
    wake(); speed.yaw = speed.pitch = 0;
    if (!s) return Object.assign(aim, HOME, { yaw: aim.yaw, far: far || HOME.far });
    Object.assign(aim, { x: s.x, y: s.y, z: s.z, far: far || (s.group ? 105 + s.items.length * 1.5 : s.size * 11) });
    if (!s.group) {                                             // 태양을 비스듬히 등지고 보아 낮과 밤이 함께 보이게
      const want = Math.atan2(s.hub.x - s.x, s.hub.z - s.z) + 1.15; aim.yaw = cam.yaw + Math.atan2(Math.sin(want - cam.yaw), Math.cos(want - cam.yaw)); aim.pitch = .3;
    } else aim.pitch = Math.max(.42, Math.min(.8, aim.pitch));
  }
  function near(x, y, touch, skip) {
    let best = null, how = touch ? 26 : 14;
    for (const s of [...hubs, ...stars]) {
      if (!s.at || s === skip || dim(s) < .2) continue;
      const r = Math.max(s.size * s.at[2], 2), d = Math.hypot(s.at[0] - x, s.at[1] - y) - Math.min(r, 400), edge = s.group && s.at[3] > 420 ? d - 9 : d, score = d < 0 && r > 6 ? -1000 + s.at[3] : edge;      // 멀리서는 문서 점보다 태양이 먼저 잡힘
      if (score < how) { how = score; best = s; }
    }
    return best;
  }
  const spot = (e) => { const r = top.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  top.addEventListener("contextmenu", (e) => e.preventDefault());
  top.addEventListener("pointerdown", (e) => {
    if (!V) return;
    top.setPointerCapture(e.pointerId); wake(); speed.yaw = speed.pitch = 0;
    const at = spot(e), s = e.button === 0 && pointers.size === 0 ? near(...at, e.pointerType === "touch") : null;
    pointers.set(e.pointerId, at);
    drag = pointers.size > 1 ? null : { from: at, far: 0, star: null, held: s, pan: e.button === 2 || e.shiftKey, t: performance.now(), free: e.pointerType !== "touch" };
    pinch = null;
    clearTimeout(press);
    const mine = drag;                                         // 손가락은 끌면 늘 은하가 돌고, 꾹 눌렀다 끌 때만 별이 움직임
    if (mine && !mine.free && s) press = setTimeout(() => { if (drag === mine && mine.far < 8) { mine.free = true; over = s; wake(); navigator.vibrate && navigator.vibrate(18); } }, 380);
  });
  top.addEventListener("pointermove", (e) => {
    if (!V) return;
    const [x, y] = spot(e), was = pointers.get(e.pointerId);
    if (!was) { const s = near(x, y); if (s !== over) { over = s; wake(); } top.style.cursor = linking ? "crosshair" : over ? "pointer" : "grab"; return; }
    wake(); pointers.set(e.pointerId, [x, y]);
    const dx = x - was[0], dy = y - was[1];
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (pinch) { zoom(pinch.d / d, ...c); shift(c[0] - pinch.c[0], c[1] - pinch.c[1]); }
      pinch = { d, c };
      return;
    }
    if (!drag) return;
    drag.far += Math.abs(dx) + Math.abs(dy);
    if (drag.held && drag.free && drag.far > 9 && !drag.star && !drag.pan && drag.held !== picked) drag.star = drag.held;
    if (drag.star) {                                           // 태양을 끌면 태양계가 옮겨지고, 행성을 다른 행성에 끌면 길을 이음
      const s = drag.star, at = ground(x, y, s.group ? 0 : s.y);
      if (!at) return;
      if (s.group) { const r = Math.hypot(...at), k = Math.min(1, 1050 / r); s.x = at[0] * k; s.z = at[1] * k; } else { s.pull[0] += at[0] - s.x; s.pull[2] += at[1] - s.z; settle(); drag.target = near(x, y, true, s); if (drag.target && (drag.target.group || !drag.target.doc || !s.doc)) drag.target = null; }
      return;
    }
    if (drag.pan) return shift(dx, dy);
    const k = Math.min(.0055, 3.2 / Math.min(W, H)); aim.yaw -= dx * k; aim.pitch = clampPitch(aim.pitch + dy * k); cam.yaw += (aim.yaw - cam.yaw) * .6; cam.pitch += (aim.pitch - cam.pitch) * .6;
    const dt = Math.max(8, performance.now() - drag.t) / 1000; drag.t = performance.now();
    speed.yaw = speed.yaw * .6 - dx * k / dt * .4; speed.pitch = speed.pitch * .6 + dy * k / dt * .4;
  });
  const up = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    const d = drag; drag = null; pinch = null; clearTimeout(press);
    if (e.pointerType === "touch") over = null;
    if (!d) return;
    if (performance.now() - d.t > 90 || d.star || d.pan) speed.yaw = speed.pitch = 0;
    if (d.star) {
      if (d.star.group) { saved[d.star.name] = [Math.round(d.star.x), Math.round(d.star.z)]; try { localStorage.setItem("space-moved", JSON.stringify(saved)); } catch (err) { /* 저장 칸이 없으면 이번만 */ } toast(`‘${d.star.name}’ 별자리를 옮겼어요`, "처음 자리로", () => { delete saved[d.star.name]; localStorage.setItem("space-moved", JSON.stringify(saved)); place(); }); }
      else if (d.target && e.type === "pointerup") join(d.star, d.target);
    } else if (d.far < 8 && e.type === "pointerup") { const s = near(...spot(e), e.pointerType === "touch"); linking && s && s.doc && s !== linking ? join(linking, s) : linking && s ? toast("다른 문서를 골라 주세요") : select(s); }
  };
  top.addEventListener("pointerup", up);
  top.addEventListener("pointercancel", up);
  top.addEventListener("pointerleave", () => { over = null; });
  function shift(dx, dy) { if (picked) { picked = null; panel(); } const k = cam.far / focal; for (const [i, ax] of [[0, "x"], [2, "z"]]) aim[ax] = Math.max(-1100, Math.min(1100, aim[ax] - (V.right[i] * dx - (V.up[i] || 0) * dy - (Math.abs(V.up[1]) > .97 ? V.back[i] * dy : 0)) * k)); aim.y = Math.max(-300, Math.min(300, aim.y + V.up[1] * dy * k)); }
  function zoom(f, x, y) {
    const to = Math.max(NEAR, Math.min(FAR, aim.far * f)), at = !picked && f < 1 && ground(x, y);
    if (at) { const k = 1 - to / aim.far; aim.x += (at[0] - aim.x) * k; aim.z += (at[1] - aim.z) * k; aim.y *= 1 - k; }
    if (picked && to > (picked.group ? 900 : 260)) { picked = null; panel(); }
    if (to > 1500) { const k = (to - 1500) / 2000; aim.x *= 1 - k; aim.y *= 1 - k; aim.z *= 1 - k; }
    aim.far = to; wake();
  }
  top.addEventListener("wheel", (e) => { e.preventDefault(); V && zoom(Math.exp(Math.max(-90, Math.min(90, e.deltaY * (e.deltaMode ? 30 : 1))) * .0021), ...spot(e)); }, { passive: false });
  top.addEventListener("dblclick", (e) => { if (!near(...spot(e))) { select(null); fly(null); } });
  top.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: ["yaw", -.2], ArrowRight: ["yaw", .2], ArrowUp: ["pitch", .14], ArrowDown: ["pitch", -.14] }[e.key];
    if (step) { aim[step[0]] += step[1]; aim.pitch = clampPitch(aim.pitch); }
    else if (e.key === "+" || e.key === "=") zoom(.8, W / 2, H / 2);
    else if (e.key === "-") zoom(1.25, W / 2, H / 2);
    else if (e.key === "Escape" && (picked || linking || hits || route)) { linking = null; clear(); select(null); fly(null); }
    else return;
    e.preventDefault(); e.stopPropagation(); wake();
  });

  /* ---------- 별 잇기: 닮은 문서를 따라 가장 짧은 길 ---------- */
  function join(a, b) {
    linking = null;
    const byKey = new Map(); for (const s of byId.values()) for (const k of s.keys) byKey.set(k, [...(byKey.get(k) || []), s]);
    const cost = new Map([[a, 0]]), from = new Map(), open = new Set([a]);
    while (open.size) {
      const s = [...open].reduce((p, q) => cost.get(p) < cost.get(q) ? p : q);
      if (s === b) break;
      open.delete(s);
      const same = new Map();                                    // 핵심 낱말이 같은 문서끼리도 이어진 것으로 봄 (여러 개가 같을수록 가까움)
      for (const k of s.keys) for (const t of byKey.get(k) || []) if (t !== s) same.set(t, (same.get(t) || 0) + 1);
      for (const [w, t] of [...s.near, ...[...same].map(([t, n]) => [Math.min(.5, n * .2 - .5), t])]) { const c = cost.get(s) + 1.6 - w; if (c < (cost.get(t) ?? 1e9)) { cost.set(t, c); from.set(t, s); open.add(t); } }
    }
    clear();
    if (!cost.has(b)) { const both = a.keys.filter((k) => b.keys.includes(k)); toast(both.length ? `이어진 길은 없지만 ‘${both[0]}’ 이(가) 함께 나와요` : "두 문서를 잇는 길이 없어요"); return select(a); }
    route = [b]; while (route[0] !== a) route.unshift(from.get(route[0]));
    picked = null;
    const box = [0, 1, 2].map((i) => route.map((s) => [s.x, s.y, s.z][i])), wide = Math.max(...box.map((v) => Math.max(...v) - Math.min(...v)));
    Object.assign(aim, { x: avg(box[0]), y: avg(box[1]), z: avg(box[2]), far: Math.max(110, wide * 1.9) }); wake(); panel();
  }
  const avg = (v) => v.reduce((a, b) => a + b, 0) / v.length;

  /* ---------- 시간 여행 ---------- */
  let first = 0, latest = 0;
  function ages() {
    const t = data.docs.map((d) => d.t).sort((a, b) => a - b), bar = $("space-ages");
    $("space-time").hidden = t.length < 3;
    if (t.length < 3) return;
    first = t[Math.floor(t.length * .02)] - 86400; latest = t[t.length - 1];
    const bins = Array(48).fill(0); t.forEach((v) => { bins[Math.max(0, Math.min(47, Math.floor((v - first) / (latest - first || 1) * 48)))]++; });
    const most = Math.sqrt(Math.max(...bins));
    bar.replaceChildren(...bins.map((n) => { const i = el("i"); i.style.height = n ? 12 + 88 * Math.sqrt(n) / most + "%" : "2px"; return i; }));
    when();
  }
  function when() {
    const k = +$("space-when").value / 1000; until = k >= 1 ? 0 : first + (latest - first) * k;
    [...$("space-ages").children].forEach((i, n) => i.classList.toggle("on", (n + .5) / 48 <= k));
    const n = until ? data.docs.filter((d) => d.t <= until).length : data.docs.length;
    $("space-date").textContent = until ? `${new Date(until * 1000).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" })} · 문서 ${n}개` : `지금 · 문서 ${n}개`;
    $("space-when").setAttribute("aria-valuetext", $("space-date").textContent); wake();
  }
  function play(dt) { const r = $("space-when"), v = +r.value + dt * 90; r.value = v; when(); if (v >= 1000) stop(); }
  function stop() { playing = 0; $("space-play").textContent = "시간 여행"; $("space-play").setAttribute("aria-pressed", false); }
  $("space-when").addEventListener("input", () => { playing && stop(); when(); });
  $("space-play").addEventListener("click", () => { if (playing) return stop(); if (+$("space-when").value >= 995) $("space-when").value = 0; playing = 1; select(null); clear(); fly(null); $("space-play").textContent = "멈추기"; $("space-play").setAttribute("aria-pressed", true); });

  /* ---------- 알려 주는 판 ---------- */
  const day = (t) => new Date(t * 1000).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" }), bare = (s) => s.name.replace(/\.\w{2,5}$/, "");
  function clear() { hits = null; route = null; onlyStar = false; $("space-star").setAttribute("aria-pressed", false); $("space-found").textContent = ""; }
  function select(s) {
    if (s && (route && !route.includes(s) || hits && !hits.has(s))) clear();
    picked = s; linking = null; wake();
    if (s) fly(s);
    panel();
  }
  const row = (s, side) => { const b = button("", "", () => select(s)), dot = el("i"); dot.style.background = s.css; b.append(dot, el("span", "", s.name)); if (side) b.append(el("small", "", side)); return b; };
  const rows = (list) => { const box = el("div", "constellations"); box.append(...list); return box; };
  const words = (keys) => { const box = el("div", "row2"); box.append(...keys.map((k) => button("chip", k, () => { $("space-find").value = k; find(); }))); return box; };
  const acts = (...list) => { const box = el("div", "row2 acts"); box.append(...list.filter(Boolean)); return box; };
  function panel() {
    const box = $("space-info"), s = picked, out = [];
    box.hidden = !data;
    if (!data) return;
    const back = button("link", "← 은하 전체", () => { asked = null; clear(); select(null); fly(null); });
    if (s && s.group) {
      const keys = {}; s.items.forEach((d) => d.keys.slice(0, 4).forEach((k) => { keys[k] = (keys[k] || 0) + 1; }));
      const best = Object.entries(keys).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k]) => k), docs = s.items.filter((d) => d.doc);
      out.push(back, el("h2", "", s.name), el("p", "", s.about || ""));
      if (docs.length) out.push(acts(button("talk", "이 주제 요약", () => ask(`‘${s.name}’ 자료들의 핵심을 주제별로 정리해 줘`, center(docs))), button("chip", "공부 카드 만들기", () => study(center(docs).slice(0, 4)))));
      if (best.length) out.push(el("h3", "", "자주 나오는 말"), words(best));
      out.push(el("h3", "", `행성 ${s.items.length}개`), rows(s.items.slice(0, 60).map((d) => row(d, d.info || (d.star ? "★ " : "") + (d.kind || "")))));
    } else if (s && s.doc) {
      const inTray = tray.includes(s), note = el("textarea", "field");
      Object.assign(note, { maxLength: 500, rows: 2, placeholder: "이 문서에 메모", value: s.note || "" }); note.setAttribute("aria-label", "메모");
      note.addEventListener("change", () => post({ op: "mark", id: s.id, note: note.value }).then(() => { s.note = note.value.trim(); toast("메모했어요"); }, said));
      const twins = [...s.near].sort((a, b) => b[0] - a[0]).slice(0, 6), tomorrow = new Date(Date.now() + 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
      out.push(back, el("h2", "", s.name), el("p", "fine", [s.kind, s.folder, day(s.t), `${s.chars.toLocaleString()}자`].join(" · ")),
        acts(button("talk", "열기", () => post({ op: "open", id: s.id }).then(() => toast(window.Remote ? "노트북 화면에 열었어요" : "열었어요"), said)), button("chip", "핵심 요약", () => ask("이 문서의 핵심을 다섯 줄로 정리해 줘", [s])), button("chip", "공부 카드", () => study([s]))),
        acts(button("chip", s.star ? "★ 별표 끄기" : "☆ 별표", () => post({ op: "mark", id: s.id, star: !s.star }).then(() => { s.star = !s.star; panel(); }, said)), button("chip", inTray ? "담은 것에서 빼기" : "담기", () => { keep(s); panel(); }), button("chip", "다른 별과 잇기", () => { linking = s; toast("이을 문서를 눌러 주세요"); if (cam.far < 60) { picked = null; fly(s.hub); panel(); linking = s; } }), button("chip", "내일 복습", () => api("/api/todo", { op: "add", text: `${bare(s)} 복습`.slice(0, 200), date: tomorrow, list: "" }).then(() => toast("내일 할 일에 넣었어요"), said))),
        note, ...(s.keys.length ? [el("h3", "", "핵심 낱말"), words(s.keys)] : []), ...(twins.length ? [el("h3", "", "닮은 문서"), rows(twins.map(([w, d]) => row(d, `${Math.round(w * 100)}%`)))] : []), button("link", `별자리 ‘${s.hub.name}’ 보기`, () => select(s.hub)));
    } else if (s) out.push(back, el("h2", "", s.name), el("p", "", s.info || ""), acts(button("talk", "열어 보기", () => go(s.go))), button("link", `별자리 ‘${s.hub.name}’ 보기`, () => select(s.hub)));
    else if (route) {
      const steps = []; route.forEach((d, i) => { if (i) { const both = route[i - 1].keys.filter((k) => d.keys.includes(k)).slice(0, 3); steps.push(el("p", "why", both.length ? `↓ ${both.join(" · ")}` : "↓ 비슷한 내용")); } steps.push(row(d, d.hub.name)); });
      out.push(back, el("h2", "", "두 문서를 잇는 길"), el("p", "fine", "닮은 문서를 따라가는 가장 가까운 길이에요. 사이에 적힌 것은 함께 나오는 낱말이에요."), rows(steps), acts(button("talk", "어떤 관계인지 묻기", () => ask("이 문서들이 서로 어떻게 이어지는지, 함께 쓰면 좋은 탐구 주제는 무엇인지 알려 줘", route.slice(0, 8)))));
    } else if (asked) {
      out.push(back, el("h2", "", asked.text));
      if (asked.state === "run") out.push(el("p", "wait", "문서를 읽고 답을 쓰는 중이에요"));
      else if (asked.state === "error") out.push(el("p", "empty", asked.note));
      else out.push(el("p", "answer", asked.answer), ...(asked.sources.length ? [el("h3", "", "근거가 된 문서"), rows([...new Set(asked.sources.map((x) => x.id ?? x.name))].map((id) => { const mine = asked.sources.filter((x) => (x.id ?? x.name) === id), d = byId.get(id), no = mine.map((x) => `[${x.i}]`).join(""); return d ? row(d, no) : el("p", "why", `${no} ${mine[0].name}`); }))] : []));
    } else if (hits) out.push(back, el("h2", "", `${hits.size}개를 찾았어요`), rows([...hits].slice(0, 60).map((d) => row(d, d.group ? "별자리" : d.info || d.hub.name))));
    else out.push(el("h2", "", "별자리"), el("p", "fine", small ? "끌면 돌고, 두 손가락으로 다가가요. 별을 누르면 열리고, 꾹 눌러 끌면 옮기거나 이어져요." : "끌면 돌고, 굴리면 다가가요. 오른쪽 단추로 끌면 옮겨 다녀요. 태양을 끌면 자리가 바뀌고, 행성을 다른 행성에 끌면 두 문서가 이어져요."), acts(button("chip", "오늘의 발견", discover), small && button("chip", listed ? "목록 접기" : "별자리 목록", () => { listed = !listed; panel(); })), ...(small && !listed ? [] : [rows(hubs.map((h) => row(h, h.items.length)))]));      // 폰에서는 목록을 접어 은하를 넓게
    box.replaceChildren(...out); box.scrollTop = 0; size();
  }
  /* 별자리에서 이웃이 가장 많은(대표) 문서들 */
  const center = (docs) => [...docs].sort((a, b) => b.near.length + Math.min(3, b.chars / 4000) - a.near.length - Math.min(3, a.chars / 4000)).slice(0, 8);
  function discover() {                                       // 한 달 넘게 안 본 문서 가운데 날마다 다른 셋
    const old = stars.filter((s) => s.doc && s.chars > 600 && Date.now() / 1000 - s.t > 30 * 86400), today = Math.floor(Date.now() / 864e5), n = old.length;
    if (!n) return toast("한 달 넘은 문서가 아직 없어요");
    clear(); hits = new Set([0, 1, 2].map((i) => old[(today * 7919 + i * 104729) % n])); picked = null; fly(null, 1500); panel();
    $("space-info").querySelector("h2").textContent = "오늘의 발견 · 잊고 있던 문서";
  }
  function keep(s) { tray = tray.includes(s) ? tray.filter((x) => x !== s) : tray.length < 8 ? [...tray, s] : (toast("여덟 개까지 담을 수 있어요"), tray); drawTray(); }
  function drawTray() {
    const box = $("space-tray"); box.hidden = !tray.length;
    if (tray.length) box.replaceChildren(el("b", "", `담은 문서 ${tray.length}`), ...tray.map((s) => { const b = button("chip", bare(s).slice(0, 14) + " ×", () => { keep(s); panel(); }); b.setAttribute("aria-label", `${s.name} 빼기`); return b; }), acts(button("talk", "함께 요약", () => ask("이 문서들을 견주어 공통점과 차이점, 핵심을 정리해 줘", tray)), button("chip", "공부 카드", () => study(tray)), button("chip", "비우기", () => { tray = []; drawTray(); panel(); })));
  }
  const study = (list) => post({ op: "study", ids: list.map((s) => s.id) }).then(() => { toast("공부 카드와 문제를 만들고 있어요 · 1분쯤"); go("study"); }, said);
  async function ask(text, list) {
    try { await post({ op: "ask", text, ...(list ? { ids: list.map((s) => s.id) } : {}) }); } catch (e) { return said(e); }
    clear(); if (list && list.length > 1) hits = new Set(list);
    asked = { text, state: "run" }; if (!list || list.length > 1) fly(null, 1500);
    picked = null; memo["space-asked"] = ""; panel(); poll();
  }
  function heard(a) {
    if (!a || !changed("space-asked", [a.id, a.state])) return;
    if (!asked || asked.state !== "run") return;               // 예전에 물은 것은 다시 띄우지 않음
    asked = a;
    if (a.state === "done") { const from = a.sources.map((x) => byId.get(x.id)).filter(Boolean); clear(); if (from.length) hits = new Set(from); picked = null; fly(null, 1500); }
    panel();
  }
  function find() {
    const text = $("space-find").value.trim().toLowerCase(); route = null; asked = null;
    hits = text.length > 1 ? new Set([...stars, ...hubs].filter((s) => [s.name, s.info, s.note, ...(s.keys || [])].join(" ").toLowerCase().includes(text))) : null;
    $("space-found").textContent = hits ? `${hits.size}개` : "";
    if (hits) { picked = null; fly(null, 1500); }
    panel();
  }
  $("space-find").addEventListener("input", find);
  $("space-form").addEventListener("submit", (e) => { e.preventDefault(); if (hits && hits.size) { const [one] = hits; select(one); } else if ($("space-find").value.trim()) ask($("space-find").value.trim()); });
  $("space-ask").addEventListener("click", () => { const t = $("space-find").value.trim(); t ? ask(t) : (toast("궁금한 것을 적어 주세요"), $("space-find").focus()); });
  $("space-star").addEventListener("click", () => { const on = !onlyStar; clear(); onlyStar = on; $("space-star").setAttribute("aria-pressed", on); if (on && !stars.some((s) => s.star)) toast("별표한 문서가 아직 없어요. 별표하면 행성에 고리가 생겨요"); select(null); fly(null); });
  $("space-spin").addEventListener("click", () => { spin = !spin; $("space-spin").setAttribute("aria-pressed", spin); });
  $("space-again").addEventListener("click", () => post({ op: "rename" }).then(() => { toast("별자리를 새로 짓고 있어요 · 30초쯤"); poll(); }, said));

  function size() {
    const r = top.getBoundingClientRect();
    if (!r.width) return;
    const p = Math.min(1.5, devicePixelRatio || 1);
    if (r.width !== W || r.height !== H) { W = r.width; H = r.height; top.width = Math.round(W * p); top.height = Math.round(H * p); }
    focal = Math.min(W, H) * 1.12 + 90;
    if (art) art.size(W, H, Math.min(p, Pace.battery ? 1 : 1.25));
    const info = $("space-info"), box = info.hidden ? null : info.getBoundingClientRect(), narrow = W < 720;
    floorAt = box ? box.top - r.top - 4 : H;
    midAim = [box && !narrow ? (box.left - r.left) / W - 1 : 0, box && narrow ? 1 - (box.top - r.top + 96) / H : -.03];
  }
  addEventListener("pace", () => screen === "space" && size());
  addEventListener("resize", () => screen === "space" && size());
  $("galaxy").addEventListener("webglcontextlost", (e) => { e.preventDefault(); art = null; });
  $("galaxy").addEventListener("webglcontextrestored", () => { start(); });
  function start() { try { art = Galaxy($("galaxy"), small); W = 0; fresh = true; drawn = 0; size(); } catch (e) { broken = true; Report.send(e.message, e.stack); } }

  async function poll() {
    clearTimeout(timer);
    if (screen !== "space" || document.hidden) { rest(); if (screen !== "space") playing && stop(); return; }
    if (!art && !broken) start();
    size();
    if (!raf) { last = 0; wake(); raf = requestAnimationFrame(frame); }
    if (window.Remote && !Remote.base) return;
    let soon = false;
    try {
      const got = await api("/api/space");
      $("space-sum").textContent = got.busy ? "별자리를 엮는 중이에요…" : got.problem || (got.docs.length ? `문서 ${got.docs.length}개가 ${got.topics.length}개의 태양을 돌고 있어요` : "지식 창고가 문서를 읽으면 별이 생겨요");
      if (changed("space", [got.at, got.topics.length, got.more])) { data = got; place(); panel(); }
      heard(got.asked); soon = got.busy || got.asked && got.asked.state === "run";
    } catch (e) { if (e instanceof TypeError && !/fetch/i.test(e.message)) Report.send(e.message, e.stack); }
    clearTimeout(timer); timer = setTimeout(poll, soon ? 1500 : 30000);
  }
  document.addEventListener("visibilitychange", poll);
  function bench(n = 20) { if (!art || !V) return 0; const px = new Uint8Array(4), gl = art.gl, t = performance.now(); for (let i = 0; i < n; i++) { paint(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / n).toFixed(1); }
  return { poll, bench, get stats() { return { stars: stars.length, hubs: hubs.length, lines: ties.length, W, H, drawn, art: !!art, quality: art && +art.quality.toFixed(2) }; }, at: (name) => { const s = [...hubs, ...stars].find((x) => x.name.includes(name)); return s && s.at && s.at.map(Math.round); }, select: (name) => select([...hubs, ...stars].find((s) => s.name.includes(name))) };
})();
