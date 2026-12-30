"use strict";

const $ = (id) => document.getElementById(id);
const NAMES = ["today", "voice", "tasks", "log", "lab", "control",      // 앞의 여섯은 왼쪽 막대와 숫자 키 1~6
  "projects", "memory", "status", "radar", "council", "compare", "war", "link", "study", "plan", "write", "auto", "files", "report", "mission", "know", "brain", "mode", "care", "tidy", "vault", "usage", "health"];
const RAIL = NAMES.slice(0, 6);
const often = () => { try { return JSON.parse(localStorage.getItem("often")) || {}; } catch (e) { return {}; } };      // 화면마다 연 횟수 (이 기기에만)
const LABEL = { idle: "대기 중", listen: "듣는 중", think: "생각 중", speak: "말하는 중" };

/* 열쇠는 주소 # 뒤로 받아 이 창에만 보관 */
if (!window.Remote && location.hash.length > 1) {         // window.Remote: 폰 앱(home/phone)에서만 있음
  sessionStorage.setItem("key", location.hash.slice(1));
  history.replaceState(null, "", "/");
}
const keyNow = () => window.Remote ? Remote.key : sessionStorage.getItem("key") || "";
const server = (path) => (window.Remote ? Remote.base : "") + path;

const ME = Math.random().toString(36).slice(2, 12);      // 어느 기기가 화면을 바꿨는지 구별
let viewed = null;
let screen = "today", data = null, offset = 0, last = "idle";
let core = null;
/* 입자 코어는 자비스 화면을 처음 열 때 만듦 (홈이 빨리 뜨게) */
let coreTried = false;
function wakeCore() {
  if (coreTried) return;
  coreTried = true;
  try { core = window.JarvisStage(); } catch (e) { console.error(e); }
  window.jarvisCore = core;
  if (core && themed) core.setTones(themed.split(","));
  drawLooks();
  dispatchEvent(new Event("resize"));                    // 화면 가운데 자리를 다시 알려 줌
}

/* 글자는 항상 textContent 로만 넣음 (할 일 제목 등은 밖에서 온 글) */
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

/* 다른 기기에서는 열쇠를 보내지 않고 요청마다 서명 (lab.js 의 Sign) */
let clockGap = null, stamp = 0;
async function auth(method, path, text) {
  if (!Lab.FAR) return { "X-Jarvis": keyNow() };
  if (clockGap === null) clockGap = (await (await fetch(server("/api/now"))).json()).now * 1000 - Date.now();
  stamp = Math.max(stamp + 1, Math.round(Date.now() + clockGap));
  return { "X-Time": String(stamp), "X-Sign": JarvisSign(keyNow(), `${method}\n${path}\n${stamp}\n${text}`) };
}

/* 폰에서는 읽기 답을 남겨 두고, 노트북이 안 닿으면 그것을 보여 줌. 바꾸는 요청은 닿을 때만 */
let up = false;
async function api(path, body) {
  const keepable = window.Remote && !body && !path.includes("?") && !["/api/state", "/api/now"].includes(path);
  try {
    if (window.Remote && (!Remote.base || (body && !up))) throw new Error("offline");
    const got = await ask(path, body);
    if (keepable) stash("jarvis-get:" + path, got);
    return got;
  } catch (e) {
    const old = keepable && !/^4/.test(e.message) && localStorage.getItem("jarvis-get:" + path);
    if (old) return JSON.parse(old);
    throw e;
  }
}
const stash = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 저장 공간이 없으면 다음에 */ } };

async function ask(path, body) {
  const text = body ? JSON.stringify(body) : "", method = body ? "POST" : "GET";
  const r = await fetch(server(path), {
    method,
    headers: await auth(method, path, text),
    body: body ? text : undefined,
    signal: AbortSignal.timeout(body ? 40000 : path === "/api/usage" ? 60000 : window.Remote ? 12000 : 5000),
  });
  if (!r.ok) {
    const error = new Error(r.status);
    error.detail = await r.json().then((j) => j.error).catch(() => "");
    throw error;
  }
  return r.json();
}

/* 화면이 스스로 찾은 오류를 노트북으로 보냄 (jarvis_fix 가 받아 고침). 연결이 끊긴 것은 오류로 보지 않고, 못 보낸 것은 두었다가 다시 보냄 */
const Report = (() => {
  const told = new Set(), version = () => [(document.querySelector('script[src*="app.js"]') || {}).src || ""].map((s) => (s.split("v=")[1] || "pc"))[0] + (window.JarvisApp && JarvisApp.version ? "/" + JarvisApp.version() : "");
  let queue = [];
  try { queue = JSON.parse(localStorage.getItem("errors")) || []; } catch (e) { /* 깨진 기록은 버림 */ }
  const keep = () => localStorage.setItem("errors", JSON.stringify(queue.slice(-10)));
  function send(message, stack = "", at = typeof screen === "string" ? screen : "") {
    message = String(message).slice(0, 400);
    if (told.has(at + message) || told.size > 8) return;
    told.add(at + message);
    queue.push({ where: window.Remote ? "phone" : "pc", screen: at, message, stack: String(stack || "").slice(0, 2500), version: version() });
    keep();
    flush();
  }
  let going = false;
  async function flush() {
    if (going || !queue.length) return;
    going = true;
    try { while (queue.length) { await api("/api/report", queue[0]); queue.shift(); keep(); } }
    catch (e) { if (e.message === "400") { queue.shift(); keep(); } }
    going = false;
  }
  const offline = (e) => !e || ["AbortError", "TimeoutError", "NetworkError", "NotAllowedError"].includes(e.name) || /^\d{3}$/.test(e.message) || /failed to fetch|load failed|networkerror/i.test(e.message || "");
  addEventListener("error", (e) => { if (e.message && !/ResizeObserver loop|^Script error/.test(e.message)) send(e.message, (e.error && e.error.stack) || `${e.filename}:${e.lineno}`); });
  addEventListener("unhandledrejection", (e) => { if (!offline(e.reason)) send("처리하지 않은 실패: " + ((e.reason && e.reason.message) || e.reason), e.reason && e.reason.stack); });
  /* 화면을 연 뒤 스스로 살핌: 옆으로 넘치거나 글 적는 칸이 찌그러졌는가 */
  function look(name) {
    if (screen !== name || document.hidden) return;
    if (document.documentElement.scrollWidth > innerWidth + 2) send(`화면이 옆으로 넘침 (${document.documentElement.scrollWidth} > ${innerWidth})`, "", name);
    for (const box of $(name).querySelectorAll('input:not([type]), input[type="search"]')) {
      const w = box.getBoundingClientRect().width;
      if (w && w < 90) send(`입력칸이 너무 좁음: ${box.getAttribute("aria-label") || box.id} (${Math.round(w)}px)`, "", name);
    }
  }
  return { send, flush, look };
})();

const copy = (text) => navigator.clipboard ? navigator.clipboard.writeText(text).then(() => toast("복사했어요"), () => toast("복사하지 못했어요")) : toast("이 기기에서는 복사할 수 없어요");
let toastTimer = 0;   // 알림 문구
function toast(text, label, fn) {
  const t = $("toast");
  t.textContent = text;
  if (label) {
    const b = el("button", "link", label);
    b.addEventListener("click", () => { t.hidden = true; fn(); });
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, label ? 5000 : 2600);
}

function go(name, auto) {
  if (name === "space") name = "brain";                // 예전 이름으로 부르는 기기
  if (!NAMES.includes(name) || document.readyState === "loading") return;      // 뒤의 파일(care.js 등)을 읽는 중에 누른 것은 넘김
  const was = screen;
  screen = name;
  for (const n of NAMES) $(n).hidden = n !== name;
  document.querySelectorAll(".rail [data-go]").forEach((b) => b.toggleAttribute("aria-current", false));
  (document.querySelector(`.rail [data-go="${name}"]`) || document.querySelector(`.rail [data-go="${["status", "link"].includes(name) ? "control" : "lab"}"]`)).setAttribute("aria-current", "page");
  document.body.classList.toggle("on-voice", name === "voice");
  setTimeout(() => Report.look(name), 1200);
  if (!auto && !RAIL.includes(name) && name !== was) { const n = often(); n[name] = (n[name] || 0) + 1; localStorage.setItem("often", JSON.stringify(n)); }
  if (!auto && data && data.view && data.view.linked) api("/api/view", { screen: name, by: ME }).then((r) => { viewed = r.n; }, () => {});
  Lab.poll();
  Desk.poll();
  Big.poll();
  Care.poll();
  Usage.poll();
  Health.poll();
  Brain.poll();
  Orbit.run();
  Aura.poll();
  Nerve.move(name, was);
  Hand.moved(name);
  if (name === "voice" || name === "war") {
    wakeCore();
    if (!ticking) audioTick();
    core && core.start();
    name === "voice" ? autoMic() : stopMic();
  } else {
    stopMic();
    setTimeout(() => screen !== "voice" && screen !== "war" && core && core.stop(), 650);   // 사라지는 동안은 계속 그림
  }
  render();
}

/* ---------- 그리기 ---------- */
const shortDate = (d) => d ? `${+d.slice(5, 7)}/${+d.slice(8)}` : "";

function taskRow(item, key) {
  const li = el("li", "row" + (key === "late" ? " late" : ""));
  const meta = el("span", "meta");
  meta.append(el("div", "", item.source), el("div", "", key === "today" ? "오늘" : key === "tomorrow" ? "내일" : shortDate(item.date)));
  const mark = el("button", "check");                   // 어디서 온 할 일이든 완료·날짜 변경 (못 바꾸는 상태면 이유를 알려 줌)
  mark.setAttribute("role", "checkbox");
  mark.setAttribute("aria-checked", "false");
  mark.setAttribute("aria-label", `완료: ${item.title}`);
  mark.addEventListener("click", () => Todo.finish(item));
  const when = el("button", "icon-btn");
  when.title = "날짜 바꾸기";
  when.setAttribute("aria-label", `날짜 바꾸기: ${item.title}`);
  when.append(icon("date"));
  when.addEventListener("click", () => Todo.pickDate(item));
  li.append(mark, el("span", "what", item.title), meta, when);
  return li;
}

function logRow(r) {
  const li = el("li", "row" + (r.mark === "⚠" ? " late" : ""));
  li.append(el("i", "dot"), el("span", "what", r.name), el("span", "meta", r.start));
  return li;
}

/* 칸에 들어가는 만큼만 보여 주고 나머지는 "외 N개" (잘린 줄이 보이지 않게) */
function fit(list, rows, empty) {
  list.replaceChildren(...rows);
  if (!rows.length) { list.append(el("li", "empty", empty)); return; }
  if (getComputedStyle(list).flexGrow === "0") {        // 좁은 화면: 5개까지만
    if (rows.length > 5) { rows.slice(5).forEach((r) => r.remove()); list.append(el("li", "more", `외 ${rows.length - 5}개`)); }
    return;
  }
  let hidden = 0;
  const more = el("li", "more");
  while (list.scrollHeight > list.clientHeight && rows.length - hidden > 1) {
    rows[rows.length - 1 - hidden].remove();
    hidden++;
    more.textContent = `외 ${hidden}개`;
    list.append(more);
  }
}

const memo = {};
function changed(key, value) {          // 내용이 바뀐 때만 다시 그림 (스크롤·포커스 유지)
  const s = JSON.stringify(value);
  if (memo[key] === s) return false;
  memo[key] = s;
  return true;
}

function render() {
  const t = new Date();
  $("clock").textContent = t.toTimeString().slice(0, 5);
  $("date").textContent = t.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" });
  const h = t.getHours();
  $("greet").textContent = h < 5 ? "늦은 밤이에요" : h < 12 ? "좋은 아침이에요" : h < 18 ? "좋은 오후예요" : "좋은 저녁이에요";
  if (!data) return;
  applyTheme(data.theme);
  Lab.war(data.war || { on: false });
  Todo.latest(data);
  const { tasks, history: log, stats } = data;
  const all = Todo.merged(data);
  const late = all.filter(([, k]) => k === "late").length;
  const unread = !tasks.at && !Todo.connected(data);
  const size = [innerWidth, innerHeight];

  renderJob((data.status || {}).job);
  if (screen === "today") renderFit();
  if (screen === "today") {
    Lab.news(data.cards || []);
    $("n-open").textContent = unread ? "–" : all.length;
    $("n-late").textContent = unread ? "–" : late;
    $("n-late").classList.toggle("warn", late > 0);
    if (changed("today", [all, unread, size, !data.weather])) {
      const now = all.filter(([, k]) => k === "late" || k === "today");
      const soon = all.filter(([, k]) => k !== "late" && k !== "today");
      fit($("today-tasks"), [...now, ...soon].map(([i, k]) => taskRow(i, k)),
        unread ? "할 일을 읽는 중이에요…" : "남은 일이 없어요");
    }
    renderSky(data.weather);
    Orbit.weather(data.weather);
    renderDeck(data.pc);
    renderDdays(data.ddays || []);
    const going = (data.claude || []).filter((c) => c.state !== "done");
    if (changed("today-log", [log, going, size, !data.weather])) fit($("today-log"), [...going.map(claudeRow), ...[...log].reverse().map(logRow)], "아직 기록된 작업이 없어요");
  }

  if (screen === "projects") {
    const items = data.projects || [];
    $("p-sum").textContent = `${items.length}개 · 누르면 홈을 닫고 엽니다`;
    if (changed("projects", items)) {
      const groups = [...new Set(items.map((p) => p.group))].map((name) => {
        const box = el("div"), grid = el("div", "apps");
        for (const p of items.filter((x) => x.group === name)) {
          const b = el("button", "glass app");
          b.disabled = !p.ok;
          const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), use = document.createElementNS(ns, "use");
          svg.setAttribute("class", "ic");
          use.setAttribute("href", `#i-${{ web: "web", doc: "doc", folder: "folder" }[p.kind] || "apps"}`);
          svg.append(use);
          const text = el("span");
          text.append(el("b", "", p.name), el("em", "", p.ok ? p.desc : "파일을 찾을 수 없어요"));
          b.append(svg, text);
          b.addEventListener("click", () => api("/api/open", { id: p.id }).catch(() => toast("열지 못했어요")));
          grid.append(b);
        }
        box.append(el("h2", "", name), grid);
        return box;
      });
      $("p-groups").replaceChildren(...groups);
      if (!items.length) $("p-groups").append(el("p", "empty", "jarvis_data/projects.json 에 적으면 여기에 보여요"));
    }
  }

  if (screen === "tasks") Todo.render(data);

  if (screen === "status") {
    const up = stats.uptime || 0;
    $("c-up").textContent = `PC 켠 지 ${Math.floor(up / 3600)}시간 ${Math.floor(up % 3600 / 60)}분`;
    gauge("CPU", stats.cpu);
    gauge("메모리", stats.mem);
    gauge("배터리", stats.battery, stats.charging ? "배터리 · 충전 중" : "배터리");
    const st = data.status || { engines: [], links: [], net: { ms: null, level: "warn" } };
    gauge("네트워크", netScore(st.net), "네트워크", netText(st.net));
    lamps("s-engines", st.engines);
    renderHeal(data.heal);
    lamps("s-links", st.links.length ? st.links : [{ name: "확인하는 중", level: "warn", text: "" }]);
  }

  if (screen === "memory") renderMemory();

  if (screen === "control" && data.status && data.status.proactive) {
    if (changed("pro", [data.status.proactive, data.status.done])) {
      $("pro-list").replaceChildren(option("작업 완료 팝업", "Claude 작업이 끝나면 화면에 띄우고 말로 알려요", data.status.done, () => api("/api/action", { name: "doneSay" }).then(soon, () => toast("바꾸지 못했어요"))), ...PRO.map(([key, name, desc]) => option(name, desc, data.status.proactive[key], () => api("/api/action", { name: "proactive", key }).then(soon, () => toast("바꾸지 못했어요")))));
    }
    if (changed("permits", data.permits)) $("permit-list").replaceChildren(...(data.permits || []).map((p) => option(p.name, p.why, p.on, () => api("/api/action", { name: "permission", key: p.key }).then(soon, () => toast("바꾸지 못했어요")))));
    if (changed("set", [data.motion, data.hud, data.face, micWant])) $("set-list").replaceChildren(
      option("손동작·얼굴 인식", "카메라로 손동작 명령과 잠금 화면을 써요", data.motion, () => act("camera")),
      option("바탕 화면 카드", "왼쪽 아래 작은 창", data.hud, () => act("hud")),
      ...(Lab.FAR ? [] : [option("파티클이 목소리에 반응", "자비스 화면에서 이 PC 의 마이크 소리에 맞춰 움직여요", micWant, () => { micWant = !micWant; localStorage.setItem("mic", micWant ? "1" : "0"); if (micWant) startMic(); render(); }),
        option("얼굴 등록", data.face ? "등록돼 있어요. 다시 등록하려면 누르세요 (홈을 닫고 시작)" : "잠금 화면을 내 얼굴로 풀어요 (홈을 닫고 시작)", null, () => act("enroll"), data.face ? "다시 등록" : "등록")]));
  }

  if (screen === "voice") {
    const v = data.voice_state;
    const st = data.status || { engines: [], net: { ms: null, level: "warn" }, talk: [], wake: true };
    $("v-hint").textContent = !data.voice ? "음성 자비스가 꺼져 있어요"
      : v.state !== "idle" ? "" : st.wake ? "“Hey Jarvis” 라고 부르거나 말하기를 누르세요" : "호출어를 껐어요. 말하기 버튼은 계속 쓸 수 있어요";
    const wake = st.wake ? "호출어 듣는 중 · 누르면 끄기" : "호출어 꺼짐 · 누르면 켜기";
    $("wake").setAttribute("aria-pressed", st.wake);
    $("wake").setAttribute("aria-label", wake);
    $("wake").title = wake;
    $("wake-icon").setAttribute("href", st.wake ? "#i-ear" : "#i-ear-off");
    lamps("v-engines", st.engines);
    bars([["CPU", stats.cpu], ["메모리", stats.mem], [stats.charging ? "배터리 · 충전 중" : "배터리", stats.battery],
      ["네트워크", netScore(st.net), netText(st.net)]]);
    renderTalk(st.talk);
    renderLive(v);
    const mid = $("v-mid").getBoundingClientRect();
    if (core) { const a = document.querySelector(".voice-top").getBoundingClientRect().bottom, b = $("command").getBoundingClientRect().top; b - a > 60 ? core.setStage(mid.left + mid.width / 2, mid.width, (a + b) / 2, b - a) : core.setStage(mid.left + mid.width / 2, mid.width); }      // 단추 줄과 입력 칸 사이의 빈자리에
  }
}

/* ---------- 날씨 · 신호등 · 대화 · 기억 ---------- */
const NS = "http://www.w3.org/2000/svg";
function icon(name, cls) {
  const svg = document.createElementNS(NS, "svg"), use = document.createElementNS(NS, "use");
  svg.setAttribute("class", "ic" + (cls ? " " + cls : ""));
  use.setAttribute("href", "#i-" + name);
  svg.append(use);
  return svg;
}
const skyIcon = (sky, day) => sky === "clear" && day === false ? "moon" : sky;
const deg = (n) => `${Math.round(n) || 0}°`;

function renderSky(w) {
  $("sky").hidden = !w;
  if (!w || !changed("sky", w)) return;
  $("sky-icon").setAttribute("href", "#i-" + skyIcon(w.sky, w.day));
  $("sky-icon").parentNode.classList.toggle("sun", w.sky === "clear" && w.day);
  $("sky-temp").textContent = deg(w.temp);
  $("sky-name").textContent = `${w.city} · ${w.name}`;
  $("sky-more").textContent = `체감 ${deg(w.feels)} · 습도 ${w.humidity}% · 바람 ${w.wind}m/s`;
  const cell = (top, r, main, wet) => {
    const li = el("li", r.sky === "clear" && r.day !== false ? "sun" : "");
    li.append(el("span", "", top), icon(skyIcon(r.sky, r.day)), el("b", "", main));
    if (wet) li.append(el("em", "", r.rain >= 10 ? `${r.rain}%` : ""));   // 비 소식이 있는 줄에만 확률 칸
    li.title = `${r.name} · 비 올 확률 ${r.rain ?? "-"}%`;
    return li;
  };
  const wet = (rows) => rows.some((r) => r.rain >= 10);
  $("sky-hours").replaceChildren(...w.hours.map((r) => cell(`${+r.at}시`, r, deg(r.temp), wet(w.hours))));
  $("sky-days").replaceChildren(...w.days.map((r, i) =>
    cell(i ? "일월화수목금토"[new Date(r.date + "T00:00").getDay()] : "오늘", r, `${deg(r.max)} / ${deg(r.min)}`, wet(w.days))));
}

const LEVEL = { ok: "정상", warn: "주의", bad: "문제", off: "사용 안 함" };
function lamps(id, rows) {
  if (!changed(id, rows)) return;
  $(id).replaceChildren(...rows.map((r) => {
    const li = el("li"), dot = el("i", r.level);
    dot.setAttribute("role", "img");
    dot.setAttribute("aria-label", LEVEL[r.level] || "");
    dot.title = LEVEL[r.level] || "";
    li.append(dot, el("span", "", r.name), el("small", "", r.text));
    return li;
  }));
}

const netScore = (n) => n.ms === null ? (n.level === "bad" ? 0 : null) : Math.max(10, Math.round(100 - n.ms / 5));
const netText = (n) => n.ms === null ? (n.level === "bad" ? "끊김" : "–") : `${n.ms}ms`;

function bars(rows) {
  const box = $("v-bars");
  while (box.children.length < rows.length) {
    const d = el("div", "bar"), p = el("p"), track = el("div");
    p.append(el("span"), el("b"));
    track.append(el("i"));
    d.append(p, track);
    box.append(d);
  }
  rows.forEach(([name, value, text], i) => {
    const d = box.children[i], known = typeof value === "number";
    d.querySelector("span").textContent = name;
    d.querySelector("b").textContent = text || (known ? value + "%" : "–");
    d.querySelector("i").style.width = (known ? value : 0) + "%";
  });
}

/* 오늘 화면의 한 줄 건강 상태: 자가 점검, 엔진, 인터넷을 합침. 누르면 상태 화면 */
function renderFit() {
  const h = data.heal, st = data.status || { engines: [], net: {} };
  const bad = new Set([...(h ? h.rows : []).filter((r) => r.level === "warn"), ...st.engines.filter((r) => r.level === "bad"), ...(st.net.level === "bad" ? [{ name: "인터넷" }] : [])].map((r) => r.name));
  $("fit").hidden = !h || !h.at && !bad.size;
  if (!changed("fit", [...bad])) return;
  $("fit").classList.toggle("bad", bad.size > 0);
  $("fit").textContent = bad.size ? `확인할 것 ${bad.size}개 · ${[...bad][0]}` : "모두 정상";
  $("fit").title = bad.size ? [...bad].join(", ") : "자비스가 스스로 살펴본 결과예요";
}

/* 게이지 아래의 최근 흐름: 화면이 상태를 받을 때 2초에 한 번 적음 (홈을 연 동안만) */
const TRAIL = 120, trail = { "CPU": [], "메모리": [], "네트워크": [] };
let trailAt = 0;
function track() {
  if (Date.now() - trailAt < 2000) return;
  trailAt = Date.now();
  const s = data.stats || {}, net = (data.status || {}).net || {};
  for (const [name, v] of [["CPU", s.cpu], ["메모리", s.mem], ["네트워크", net.ms]]) {
    trail[name].push(typeof v === "number" ? v : null);
    if (trail[name].length > TRAIL) trail[name].shift();
  }
}
function drawTrail(line, name) {
  const all = trail[name], known = (all || []).filter((v) => v !== null);
  line.parentNode.style.display = known.length > 1 ? "" : "none";
  if (known.length < 2) return;
  const top = name === "네트워크" ? Math.max(200, ...known) : 100, unit = name === "네트워크" ? "ms" : "%";
  line.setAttribute("points", all.map((v, i) => v === null ? "" : `${(100 - (all.length - 1 - i) / (TRAIL - 1) * 100).toFixed(1)},${(27 - v / top * 25).toFixed(1)}`).filter(Boolean).join(" "));
  line.parentNode.setAttribute("aria-label", `${name} 최근 흐름: 가장 낮을 때 ${Math.min(...known)}${unit}, 가장 높을 때 ${Math.max(...known)}${unit}`);
  line.parentNode.firstChild.textContent = `최근 ${Math.max(1, Math.round(all.length * 2 / 60))}분 · ${Math.min(...known)}~${Math.max(...known)}${unit}`;
}

/* 스스로 살피고 고친 것 */
function renderHeal(h) {
  $("heal-sum").textContent = !h || !h.at ? "켠 지 2분 안에 처음 살펴요" : h.busy ? "살피는 중…" : `${new Date(h.at * 1000).toTimeString().slice(0, 5)} 확인 · 오늘 고친 횟수 ${h.count}/${h.limit}`;
  lamps("heal-rows", h && h.rows.length ? h.rows : [{ name: "곧 확인해요", level: "off", text: "" }]);
  if (changed("heal-done", h && h.done)) $("heal-done").replaceChildren(...(h ? h.done : []).map((d) => el("li", "", `${new Date(d.t * 1000).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} · ${d.name}: ${d.what} → ${d.ok ? "고침" : "못 고침"}`)));
}

/* Claude 앱에서 하는 일도 최근 작업 맨 위에 */
function claudeRow(c) {
  const li = el("li", "row"), pct = c.total ? Math.round(c.done / c.total * 100) + "%" : "";
  li.append(el("i", "dot"), el("span", "what", c.title), el("span", "meta", c.state === "wait" ? "답을 기다림" : [pct, c.current].filter(Boolean).join(" · ").slice(0, 24) || "하는 중"));
  return li;
}

/* 음성이나 글로 맡긴 일: 퍼센트, 단계, 지금 하는 일, 지나온 일 */
const JOB = { run: "진행 중", wait: "허용을 기다리는 중", done: "끝났어요", error: "끝내지 못했어요" };
function renderJob(job) {
  const going = !!job && (job.state === "run" || job.state === "wait"), old = job && !going ? Date.now() / 1000 + offset - job.updated : 0;
  if (old > (job && job.state === "error" ? 60 : 12)) job = null;                       // 끝나면 잠깐 보여 주고 치움 (답은 대화 기록에 남음)
  $("job").hidden = !job;
  $("job-pill").hidden = !going || screen === "voice" || screen === "war";
  if (!job) return;
  const sec = Math.max(0, Math.round((going ? Date.now() / 1000 + offset : job.updated) - job.started));
  $("job-state").textContent = `${JOB[job.state]} · ${sec < 60 ? `${sec}초` : `${Math.floor(sec / 60)}분 ${sec % 60}초`}`;
  if (!changed("job", job)) return;
  $("job").dataset.state = job.state;
  $("job-title").textContent = job.title;
  $("job-title").title = job.model || "";
  $("job-pct").textContent = job.state === "done" ? "✓" : job.state === "error" ? "!" : job.pct;
  $("job-bar").setAttribute("aria-valuenow", job.pct);
  $("job-bar").querySelector(".fill").style.strokeDashoffset = 100 - job.pct;
  $("job-steps").replaceChildren(...(going ? job.steps : []).map(([name, state]) => {
    const li = el("li", state, name);
    if (state === "in_progress") { li.setAttribute("aria-current", "step"); if (job.action) li.append(el("small", "", job.action)); }
    return li;
  }));
  $("job-now").textContent = going ? (job.steps.length ? "" : job.action || "생각하는 중") : job.state === "error" ? job.summary : "";
  /* 다른 화면에서는 알약 하나: 게이지 + 지금 단계, 단계만큼의 점 */
  const ring = el("i", "mini-ring"), dots = el("span", "dots"); ring.style.setProperty("--p", job.pct); dots.append(...job.steps.map(([, state]) => el("i", state)));
  $("job-pill").replaceChildren(ring, el("b", "", job.current || job.action || job.title), dots);
  $("job-pill").setAttribute("aria-label", `자비스 작업 ${job.pct}% · ${job.current || job.title}`);
  $("job").querySelector(".job-more").hidden = !job.log.length;
  $("job-log").replaceChildren(...job.log.slice(-30).reverse().map((r) => {
    const li = el("li", r.ok === false ? "bad" : "");
    li.append(el("time", "", new Date(r.t * 1000).toTimeString().slice(0, 8)), el("span", "", r.text),
      el("small", "", r.ok === null ? "하는 중" : r.ok ? (r.sec ? `${r.sec}초` : "✓") : "실패"));
    return li;
  }));
}

/* 지금 하는 말(받아 적는 중)과 자비스의 대답. 끝나면 잠깐 두었다가 사라지고, 기록은 오른쪽에 남음 */
let liveUntil = 0;
function renderLive(v) {
  const who = v.state === "speak" ? "자비스" : v.state === "idle" ? "" : "나", text = v.state === "speak" ? v.reply || "" : v.me || (v.state === "listen" ? "말씀하세요" : ""), box = $("v-live");
  if (who && text) { liveUntil = Date.now() + 6000; $("v-live-who").textContent = who; $("v-live-text").textContent = text.replace(/^나: /, ""); box.className = "v-live" + (who === "나" ? "" : " jarvis") + (v.state === "listen" ? " typing" : ""); }
  box.hidden = Date.now() > liveUntil;
}

function renderTalk(talk) {
  $("talk-clear").hidden = !talk.length;
  if (!changed("talk", talk)) return;
  const log = $("talk-log");
  log.replaceChildren(...talk.map((m) => {
    const li = el("li", m.who === "me" ? "me" : "jarvis", m.text);
    const mine = m.who === "me", again = el("button", "link", mine ? "다시 시키기" : "복사"), time = el("time", "", new Date(m.t * 1000).toTimeString().slice(0, 5));
    again.type = "button";
    again.addEventListener("click", () => { if (mine) { $("text").value = m.text; $("text").focus(); } else copy(m.text); });
    time.append(again);
    li.append(time);
    return li;
  }));
  if (!talk.length) log.append(el("li", "empty", "아직 나눈 대화가 없어요. 자비스를 켜 둔 동안의 대화만 보여요."));
  log.scrollTop = log.scrollHeight;
}

/* 빠른 조작: 이 PC 의 소리·밝기·음악·창. 폰에서 눌러도 노트북이 바뀜 */
let holding = 0;                                          // 막대를 움직이는 중에는 서버의 값으로 되돌리지 않음
function renderDeck(pc) {
  $("deck").hidden = !pc || (pc.volume === null && pc.bright === null);
  if (!pc || Date.now() < holding) return;
  for (const [id, value] of [["deck-volume", pc.volume], ["deck-bright", pc.bright]]) {
    $(id).disabled = value === null;
    $(id).value = value === null ? 0 : value;
    $(id + "-n").textContent = value === null ? "–" : value;
  }
  $("deck-light").hidden = pc.bright === null;
  $("deck-mute").setAttribute("aria-pressed", !!pc.mute);
  $("deck-sound").setAttribute("href", pc.mute ? "#i-quiet" : "#i-sound");
}
async function doPc(op, value) {
  try {
    const r = await api("/api/pc", value === undefined ? { op } : { op, value });
    if (value === undefined) toast(r.message);
    data.pc = r.pc;
    renderDeck(r.pc);
  } catch (e) { toast(e.detail || "하지 못했어요"); }
}
document.querySelectorAll("[data-pc]").forEach((b) => b.addEventListener("click", () => doPc(b.dataset.pc)));
for (const [id, op] of [["deck-volume", "volume"], ["deck-bright", "bright"]]) {
  let timer = 0;
  $(id).addEventListener("input", () => {
    holding = Date.now() + 2500;
    $(id + "-n").textContent = $(id).value;
    clearTimeout(timer);
    timer = setTimeout(() => doPc(op, +$(id).value), 120);
  });
}

function renderDdays(rows) {
  if (!changed("ddays", rows)) return;
  const add = el("button", "chip", "+ D-day");
  add.addEventListener("click", () => { $("dday-form").reset(); $("dday").showModal(); });
  $("ddays").replaceChildren(...rows.slice(0, innerWidth > 1000 ? 3 : 5).map((d) => {
    const box = el("div", "glass dday" + (d.left <= 7 && d.left >= 0 ? " near" : "")), x = el("button", "", "×");
    x.setAttribute("aria-label", `${d.title} 지우기`);
    x.addEventListener("click", () => api("/api/dday", { op: "delete", id: d.id }).then((r) => { renderDdays(r.ddays); toast(`지웠어요 · ${d.title}`, "되돌리기", () => api("/api/dday", { op: "add", title: d.title, date: d.date }).then((back) => renderDdays(back.ddays))); }, () => toast("지우지 못했어요")));
    box.title = d.date;
    box.append(el("b", "", d.left > 0 ? `D-${d.left}` : d.left === 0 ? "D-day" : `D+${-d.left}`), el("span", "", d.title), x);
    return box;
  }), add);
}
$("dday-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  try { renderDdays((await api("/api/dday", { op: "add", title: f.title.value, date: f.date.value })).ddays); $("dday").close(); } catch (err) { toast(err.detail || "더하지 못했어요"); }
});
$("dday").addEventListener("click", (e) => { if (e.target === $("dday")) $("dday").close(); });

/* 이름·설명과 스위치 한 줄. on 이 null 이면 스위치 대신 버튼 */
function option(name, desc, on, run, label) {
  const row = el("div", "opt"), text = el("div"), b = el("button", on === null ? "chip" : "switch", on === null ? label : undefined);
  text.append(el("b", "", name), el("small", "", desc));
  if (on !== null) { b.setAttribute("role", "switch"); b.setAttribute("aria-checked", on); b.setAttribute("aria-label", name); }
  b.addEventListener("click", run);
  row.append(text, b);
  return row;
}

const PRO = [["brief", "아침 브리핑", "하루 처음 켰을 때 날씨·할 일·못 끝낸 작업"], ["rest", "휴식 권유", "한 시간 넘게 쉬지 않으면 (카메라가 켜져 있으면 50분 눈 휴식)"],
  ["deadline", "마감 알림", "마감 1시간 전, 저녁 6시에 남은 일을 휴대폰으로도"], ["routine", "습관 제안", "이 시간에 자주 쓰던 프로그램을 물어봄"], ["battery", "배터리 경고", "배터리가 20%, 10% 남으면 화면에 12초 동안 알림"],
  ["away", "자리 비움 소식", "잠긴 동안 Claude 작업이 끝나거나 답을 기다리면 휴대폰(ntfy)으로"]];
$("phone").addEventListener("click", async () => {
  const on = $("phone").getAttribute("aria-checked") !== "true";
  if (on && !confirm("휴대폰에서 이 PC를 쓸 수 있게 켤까요?\n\n내 Claude 계정으로 로그인한 기기에서 이 PC의 파일을 보고 명령을 시킬 수 있게 됩니다. 언제든 여기서 끌 수 있어요.")) return;
  $("phone").disabled = true;
  toast(on ? "연결을 켜고 있어요…" : "끄고 있어요…");
  try { toast((await api("/api/action", { name: on ? "remoteOn" : "remoteOff" })).message); } catch (e) { toast("바꾸지 못했어요"); }
  $("phone").disabled = false;
  Lab.poll(); soon();
});

let editingNote = null;
function renderMemory(force) {
  const all = (data.status && data.status.memory) || [];
  const q = $("m-search").value.trim().toLowerCase();
  const items = all.filter((m) => m.text.toLowerCase().includes(q)).reverse();
  $("m-sum").textContent = `자비스가 이 PC에 저장한 기억 ${all.length}개`;
  if (editingNote !== null && !force) return;            // 고치는 중에는 다시 그리지 않음
  if (!changed("memory", [items, editingNote]) && !force) return;
  const save = async (body, done) => {
    try {
      await api("/api/memory", body);
      editingNote = null;
      data.status.memory = body.op === "delete" ? all.filter((m) => m.id !== body.id)
        : all.map((m) => m.id === body.id ? { ...m, text: body.text.trim() } : m);
      renderMemory(true);
      toast(done);
    } catch (e) { toast(e.detail || "바꾸지 못했어요"); }
  };
  $("notes").replaceChildren(...items.map((m) => {
    const card = el("article", "glass note"), foot = el("div", "foot");
    const btn = (name, label, fn) => {
      const b = el("button", "icon-btn");
      b.type = "button"; b.title = label;
      b.setAttribute("aria-label", `${label}: ${m.text.slice(0, 40)}`);
      b.append(icon(name));
      b.addEventListener("click", fn);
      return b;
    };
    const chip = (text, fn) => { const b = el("button", "chip", text); b.addEventListener("click", fn); return b; };
    foot.append(el("span", "", m.date));
    if (editingNote === m.id) {
      const area = el("textarea");
      area.value = m.text; area.maxLength = 500; area.setAttribute("aria-label", "기억 내용");
      foot.append(chip("취소", () => { editingNote = null; renderMemory(true); }),
        chip("저장", () => save({ op: "edit", id: m.id, text: area.value }, "고쳤어요")));
      card.append(area, foot);
      setTimeout(() => area.focus());
    } else {
      foot.append(btn("pen", "고치기", () => { editingNote = m.id; renderMemory(true); }),
        btn("trash", "지우기", () => confirm(`이 기억을 지울까요? 되돌릴 수 없어요.\n\n${m.text}`) && save({ op: "delete", id: m.id }, "지웠어요")));
      card.append(el("p", "", m.text), foot);
    }
    return card;
  }));
  if (!items.length) $("notes").append(el("p", "empty", q ? "찾는 기억이 없어요" : "아직 기억한 것이 없어요. “기억해 줘” 라고 말해 보세요"));
}
$("m-add").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("m-new").value.trim();
  if (!text) return;
  try { await api("/api/memory", { op: "add", text }); $("m-new").value = ""; toast("기억했어요"); soon(); } catch (err) { toast(err.detail || "기억하지 못했어요"); }
});
$("m-search").addEventListener("input", () => data && renderMemory(true));
$("kakao-renew").addEventListener("click", async (e) => {
  e.target.disabled = true;
  try { toast((await api("/api/action", { name: "kakaoRenew" })).message); } catch (err) { toast("갱신하지 못했어요"); }
  e.target.disabled = false;
});

const gauges = {};
function gauge(name, value, label, shown) {
  if (!gauges[name]) {
    const card = el("article", "glass card gauge");
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 112 112");
    const ring = (cls) => {
      const c = document.createElementNS(ns, "circle");
      c.setAttribute("cx", 56); c.setAttribute("cy", 56); c.setAttribute("r", 49);
      c.setAttribute("class", cls);
      svg.append(c);
      return c;
    };
    ring("track");
    const arc = ring("value");
    arc.style.strokeDasharray = 2 * Math.PI * 49;
    const text = el("div"), num = el("strong"), cap = el("p");
    text.append(num, cap);
    const flow = document.createElementNS(ns, "svg"), tip = document.createElementNS(ns, "title"), line = document.createElementNS(ns, "polyline");
    flow.setAttribute("class", "trail"); flow.setAttribute("viewBox", "0 0 100 28"); flow.setAttribute("preserveAspectRatio", "none"); flow.setAttribute("role", "img");
    flow.append(tip, line);
    card.append(svg, text, flow);
    $("gauges").append(card);
    gauges[name] = { arc, num, cap, line };
  }
  drawTrail(gauges[name].line, name);
  const g = gauges[name], known = typeof value === "number";
  g.arc.style.strokeDashoffset = 2 * Math.PI * 49 * (1 - (known ? value : 0) / 100);
  g.arc.style.opacity = known && value > 0 ? 1 : 0;
  g.num.textContent = shown || (known ? value + "%" : "–");
  g.cap.textContent = label || name;
}

/* ---------- 시간·날씨 색 ---------- */
let themed = "";
function applyTheme(t) {
  if (!t) return;
  const temp = typeof t.temp === "number" ? ` · ${Math.round(t.temp)}°` : "";
  $("weather").textContent = `${t.city} · ${t.label}${temp}`;
  const key = t.tones.join();
  if (key === themed) return;
  themed = key;
  ["--deep", "--mid", "--gold", "--core"].forEach((name, i) => document.documentElement.style.setProperty(name, t.tones[i]));
  core && core.setTones(t.tones);
}

/* ---------- 자비스의 모습 고르기 ---------- */
function drawLooks() {
  const box = $("looks");
  if (!core) { box.hidden = true; return; }
  box.replaceChildren(...CORES.map(([id, name]) => { const b = el("button", "", name); b.type = "button"; b.setAttribute("aria-pressed", id === core.look); b.addEventListener("click", () => { if (core.setLook(id)) { drawLooks(); core.shock(innerWidth / 2, innerHeight / 2); } else toast("이 기기에서는 이 모습을 그릴 수 없어요"); }); return b; }));
  const on = box.querySelector('[aria-pressed="true"]'); on && on.scrollIntoView({ block: "nearest", inline: "center" });
}

/* ---------- 마우스 → 입자 ---------- */
let held = null;      // 자비스를 잡고 돌리는 중: 마지막 자리와 때, 움직인 거리
addEventListener("pointermove", (e) => {
  if (!core || screen !== "voice") return;
  core.setPointer(e.clientX, e.clientY);
  if (!held || held.id !== e.pointerId) return;
  if (!e.buttons) { core.press(false); core.drop(true); held = null; return; }      // 창 밖에서 놓은 경우
  const dx = e.clientX - held.x, dy = e.clientY - held.y; held.far += Math.hypot(dx, dy);
  if (held.far > 4) { core.press(false); core.drag(dx, dy, (e.timeStamp - held.t) / 1000); }
  Object.assign(held, { x: e.clientX, y: e.clientY, t: e.timeStamp });
});
document.documentElement.addEventListener("pointerleave", () => core && core.setPointer(null));
addEventListener("pointerdown", (e) => {
  if (core && screen === "voice" && !e.target.closest("button, input, form, nav, dialog, select, .glass")) { core.setPointer(e.clientX, e.clientY); core.shock(e.clientX, e.clientY); core.press(true); core.grab(); held = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, far: 0 }; }      // 누르면 퍼지고, 누르고 있으면 모임
});

for (const n of ["pointerup", "pointercancel", "blur"]) addEventListener(n, (e) => { if (!core) return; core.press(false); if (held) { core.drop(e.timeStamp - held.t > 90); held = null; } });      // 멈췄다 놓으면 그 자리에 섬
addEventListener("keydown", (e) => {                                               // 화살표로도 돌림. Home 은 처음 방향
  const way = { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, -40], ArrowDown: [0, 40] }[e.key];
  if (!core || screen !== "voice" || e.target.closest("input, textarea, select, dialog, nav, [role=listbox], [role=tablist]") || !way && e.key !== "Home") return;
  e.preventDefault(); if (way) { core.grab(); core.drag(...way, .1); core.drop(); } else core.upright();
});

/* ---------- 소리 → 입자 ---------- */
let mic = null, micWant = localStorage.getItem("mic") !== "0";

const hearing = () => screen === "voice" || data && data.voice_state.state === "listen";      // 다른 화면에서는 듣는 동안만
/* 자비스가 지금 듣는 마이크의 이름 (hey_jarvis 가 "듣는 중 · 이름" 으로 적음) */
function earName() {
  const row = ((data && data.status || {}).engines || []).find((e) => e.name === "음성 인식");
  return row && row.level === "ok" && row.text.includes(" · ") ? row.text.split(" · ").pop() : "";
}
async function myMic() {
  const name = earName(), all = name ? await navigator.mediaDevices.enumerateDevices() : [];
  const same = all.find((d) => d.kind === "audioinput" && !["default", "communications"].includes(d.deviceId) && d.label.includes(name));
  return same ? { deviceId: { ideal: same.deviceId } } : true;      // 못 찾으면 윈도우 기본 마이크
}
async function startMic() {
  if (mic || !hearing()) return;
  mic = {};                                            // 두 번 열리지 않게 먼저 표시
  const mine = mic;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: window.Remote ? true : await myMic() });
    if (mic !== mine || !hearing()) { stream.getTracks().forEach((t) => t.stop()); if (mic === mine) mic = null; return; }
    const ctx = new AudioContext(), an = ctx.createAnalyser();
    an.fftSize = 1024;
    an.smoothingTimeConstant = .55;
    ctx.createMediaStreamSource(stream).connect(an);    // 분석만 하고 소리를 내거나 저장하지 않음
    Object.assign(mine, { ear: earName(), stream, ctx, an, bins: new Uint8Array(an.frequencyBinCount) });
  } catch (e) {
    mic = null;
    toast("마이크를 쓸 수 없어요. 허용하면 목소리에 맞춰 움직여요");
  }
}

function stopMic() {
  if (mic && mic.stream) { mic.stream.getTracks().forEach((t) => t.stop()); mic.ctx.close(); }
  mic = null;
}

async function autoMic() {             // 전에 허용한 적이 있을 때만 저절로 켬
  try {
    const p = await navigator.permissions.query({ name: "microphone" });
    if (p.state === "granted" && micWant) startMic();
  } catch (e) { /* 지원하지 않으면 버튼으로 */ }
}

function micBands() {
  const { an, bins, ctx } = mic;
  an.getByteFrequencyData(bins);
  const hz = ctx.sampleRate / an.fftSize;
  return [[80, 300], [300, 2000], [2000, 8000]].map(([a, b], i) => {
    let sum = 0, n = 0;
    for (let k = Math.floor(a / hz); k < Math.min(bins.length, b / hz); k++, n++) sum += bins[k];
    return Math.min(1, Math.max(0, sum / n / 255 - [.22, .14, .06][i]) * [1.8, 2.2, 3][i]);
  });
}

/* 지금 목소리: 말하는 중이면 자비스의 소리, 아니면 마이크 */
function voiceNow() {
  const v = data ? data.voice_state : { state: "idle" };
  if (v.state !== "speak") return { state: v.state, bands: mic && mic.an ? micBands() : [0, 0, 0] };
  const i = Math.floor((Date.now() / 1000 + offset - v.t) / .05), b = v.bands || [];
  return { state: i >= b.length ? "idle" : "speak", bands: b[i] || [0, 0, 0] };
}

let ticking = false;
function audioTick() {                       // 자비스 화면에 있을 때만 돎
  ticking = !!core && screen === "voice";
  if (!ticking) return;
  requestAnimationFrame(audioTick);
  const v = voiceNow();
  core.setState(v.state);
  core.setAudio(...v.bands);
  const name = LABEL[core.state];
  if ($("v-state").textContent !== name) $("v-state").textContent = name;
}

/* ---------- 상태 받아 오기 ---------- */
let okAt = Date.now(), boot = "", pollTimer = 0, hurry = 0;
async function poll() {
  clearTimeout(pollTimer);
  const asked = Date.now();
  let got = null;
  try {
    got = await api("/api/state");
  } catch (e) { /* 아래에서 얼마나 오래됐는지로 판단 */ }
  up = !!got;
  if (got && window.Remote) stash("jarvis-state", got);
  if (got) {
    okAt = Date.now();
    if (boot && got.boot && got.boot !== boot) {                               // 자비스가 다시 켜졌거나 화면이 고쳐짐 → 새 화면으로. 적거나 말하는 중이면 끝난 뒤에
      const at = document.activeElement, writing = at && /^(INPUT|TEXTAREA)$/.test(at.tagName) && at.type !== "range" && at.value;
      if (!writing && (!got.voice_state || got.voice_state.state === "idle")) { location.reload(); return; }
    } else boot = got.boot || "";
  } else if (Date.now() - asked > 60000) okAt = Date.now();                     // 잠들었다 깨어난 직후는 끊김으로 세지 않음
  $("lost").hidden = Date.now() - okAt < (window.Remote ? 20000 : 8000);
  if (window.Remote && !got) { clockGap = null; await Remote.find(); }        // PC 를 다시 켜면 주소가 바뀜
  try {
    if (got) { receive(got); Report.flush(); if (window.Remote) Todo.flush(got); }
  } catch (e) { console.error(e); Report.send(e.message, e.stack); }                                             // 그리다 난 오류는 연결 끊김이 아님
  pollTimer = setTimeout(poll, !got ? 1500 : window.Remote ? (document.hidden ? 60000 : Date.now() < hurry || last !== "idle" ? 1200 : 3000) : document.hidden ? 4000 : Date.now() < hurry || screen === "voice" || last !== "idle" ? 250 : 1000);
}

document.addEventListener("visibilitychange", () => document.hidden || !boot || poll());      // boot: 처음 연결된 뒤부터
/* 방금 바꾼 것이 곧바로 보이게 잠깐 자주 받아 옴 */
function soon() {
  hurry = Date.now() + 3000;
  clearTimeout(pollTimer);
  pollTimer = setTimeout(poll, 200);
}

function receive(got) {
    data = got;
    const v = got.view;                                   // 다른 기기나 음성이 바꾼 화면을 따라감
    if (v && v.n !== viewed) {
      const follow = v.by !== ME && (viewed === null ? got.now - v.t < 20 : v.linked || v.by === "jarvis");
      viewed = v.n;
      if (follow && v.screen && v.screen !== screen) { go(v.screen, true); if (v.by === "jarvis") Aura.sweep(); }      // 말로 연 화면은 대화가 끝나도 그대로 둠
      if (follow && v.fly && screen === "brain") Brain.command(v.fly);
      if (follow && v.by === "jarvis" && v.do) Hand.run(v.do);
    }
    if (got.lan) Lab.talk(got.status.talk);
    offset = data.now - Date.now() / 1000;
    track();
    if (mic && mic.stream && mic.ear !== earName()) { stopMic(); autoMic(); }      // 이어폰을 끼거나 빼서 자비스가 듣는 마이크가 바뀜
    const s = data.voice_state.state;
    if (s === "listen" && last !== "listen") Hand.tell();
    if (!["voice", "war"].includes(screen) && s !== last && !window.Remote) s === "listen" ? autoMic() : stopMic();
    last = s;
    Aura.poll();
    render();
}

/* ---------- 조작 ---------- */
const SAID = { briefNow: "곧 브리핑할게요", links: "다시 확인하고 있어요", todoApp: "할 일 앱을 켜요", capture: "화면을 저장할게요", effect: "이펙트를 재생해요", enroll: "카메라를 바라봐 주세요", voice: "말씀하세요", chat: "Claude 를 열어요", tasks: "할 일을 다시 읽어요" };

async function act(name) {
  if (window.Remote && !up) return toast("노트북이 연결되면 쓸 수 있어요");
  try {
    await api("/api/action", { name });
    if (SAID[name]) toast(SAID[name]);
  } catch (e) {
    toast("실행하지 못했어요. 자비스가 켜져 있는지 확인해 주세요");
  }
}

document.addEventListener("jarvis-act", (e) => act(e.detail));
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-go],[data-action]");
  if (!b) return;
  if (b.dataset.go) return go(b.dataset.go);
  if (window.Remote && b.dataset.action === "voice") {                     // 폰에서는 폰의 마이크로
    toast("말씀하세요");
    return Remote.listen((text) => { Lab.hear(); api("/api/command", command(text)).then(() => { toast(`보냈어요 · ${text}`); soon(); }, () => toast("보내지 못했어요")); }, toast);
  }
  if (["voice", "briefNow"].includes(b.dataset.action) && data && !data.voice) return toast("음성 자비스가 꺼져 있어요");
  if (b.dataset.action === "close") b.blur();          // 다시 열었을 때 스페이스·엔터로 또 닫히지 않게
  act(b.dataset.action);
});


/* 고른 모델을 기억해 명령과 함께 보냄. 기본은 Sonnet 5.6 */
const command = (text) => ({ text, model: $("model").value });
$("model").value = localStorage.getItem("model");
if (!$("model").value) $("model").selectedIndex = 0;          // 고른 적이 없거나 없어진 모델이면 기본
$("model").addEventListener("change", () => localStorage.setItem("model", $("model").value));

$("command").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("text").value.trim();
  if (!text) return;
  if (data && !data.voice) return toast("음성 자비스가 꺼져 있어 보내지 않았어요");
  try {
    await api("/api/command", command(text));
    $("text").value = "";
    toast("보냈어요");
  } catch (err) {
    toast("보내지 못했어요. 다시 시도해 주세요");
  }
});

addEventListener("keydown", (e) => {
  if (e.isComposing || $("edit").open || $("when").open || $("dday").open || $("find").open || $("health-detail").open) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { if (e.key === "Escape") e.target.blur(); return; }
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === "Escape") { if (!Lab.FAR) act("close"); }
  else if (e.key === "/") { e.preventDefault(); Lab.open(); }
  else if (+e.key >= 1 && +e.key <= 6) go(NAMES[+e.key - 1]);
});
addEventListener("resize", render);

const begin = () => {               // lab.js 까지 읽힌 뒤 시작
document.body.classList.toggle("lan", Lab.FAR);
document.body.classList.toggle("away", !!window.Remote);
if (window.Remote) {
  const link = el("button", "link", "새로 연결하기");
  link.addEventListener("click", Remote.again);
  $("lost").replaceChildren("노트북 끊김 · 할 일은 연결되면 보내요 ", link);
}
else if (Lab.FAR) $("lost").textContent = "PC 와 연결이 끊겼어요. PC 홈의 ‘화면 이어받기’에서 QR 을 다시 찍어 주세요.";
go("today");
if (window.Remote) {                 // 마지막으로 받은 내용부터 그림. 그때의 화면 이동·음성 상태는 빼고
  try {
    const old = JSON.parse(localStorage.getItem("jarvis-state"));
    if (old) { okAt = 0; receive({ ...old, view: null, war: null, lan: false, voice_state: { state: "idle" }, status: { ...old.status, job: null }, now: Date.now() / 1000 }); }
  } catch (e) { console.error(e); }
}
window.JarvisOpen = (to) => {        // 안드로이드 앱의 위젯 버튼에서 바로 갈 곳
  if (to === "ask") { go("voice"); setTimeout(() => $("text").focus(), 80); }
  else if (NAMES.includes(to) || to === "space") go(to);
};
if (window.JarvisApp) JarvisOpen(JarvisApp.want());
poll();
setInterval(render, 5000);
/* 홈이 뜬 뒤 한가할 때 다음 화면의 그림을 미리 준비: 처음 열 때 기다리지 않게 */
if (!window.Remote) { setTimeout(() => { wakeCore(); core && core.warm(); }, 2500); setTimeout(() => Brain.warm(), 5000); }
};
addEventListener("DOMContentLoaded", () => window.Remote ? Remote.start(begin) : begin());
