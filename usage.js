"use strict";
/* 토큰 사용량 (jarvis_usage.py). 서버는 대화·시간·모델별 숫자만 주고, 기간과 종류별 합계는 여기서 냄.
   app.js 의 $, el, api, changed 를 씀. 제목은 밖에서 온 글이라 textContent 로만 넣음. */
const Usage = (() => {
  const KINDS = [["", "전체"], ["jarvis", "자비스"], ["app", "Claude 앱"], ["term", "터미널·기타"]], SPANS = [["today", "오늘"], ["yesterday", "어제"], ["week", "7일"], ["month", "30일"], ["all", "전체 기간"]];
  /* 따로 모아 보는 프로젝트: 작업 폴더나 제목에 이름이 있는 대화. 받아쓰기·임시명 철자(pinapple)도 */
  const PINE = /[pf]i(ne?)?apple|파인애플/i, fits = (s) => !kind || (kind === "pine" ? PINE.test(`${s.folder} ${s.title}`) : s.kind === kind);
  /* 줄: [대화, 시, 모델, 답 수, 새 입력, 캐시 저장, 캐시 읽기, 출력] */
  const PARTS = [["all", "모두 더한 토큰", "아래 넷의 합"], [4, "새 입력", "처음 보낸 말"], [5, "캐시 저장", "다시 쓰려고 넣어 둔 것"], [6, "캐시 읽기", "앞 대화를 다시 읽은 것"], [7, "출력", "Claude 가 쓴 글"]];
  const TONE = { 4: "#3987e5", 5: "#199e70", 6: "#9085e9", 7: "#d95926" };      // 숫자 종류마다 늘 같은 색 (색약이어도 갈리는지 dataviz 검사 통과). 금색은 가장 많이 쓴 때에만
  const open = new Set();
  let got = null, timer = 0, span = "today", from = 0, to = 0, kind = "", part = "all", most = 20;

  const button = (cls, text, on, fn) => { const b = el("button", cls, text); b.type = "button"; if (on !== null) b.setAttribute("aria-pressed", on); b.addEventListener("click", fn); return b; };
  const day = (t, move = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + move).getTime(); };
  const iso = (t) => { const d = new Date(t); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
  const short = (n) => n >= 1e8 ? `${(n / 1e8).toFixed(1)}억` : n >= 1e5 ? `${Math.round(n / 1e4).toLocaleString()}만` : n >= 1e4 ? `${(n / 1e4).toFixed(1)}만` : n.toLocaleString();
  const date = (t) => new Date(t).toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "short" });
  const when = (t) => new Date(t * 1000).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const model = (id) => id.replace(/^claude-/, "").replace(/-\d{8}$/, "").replace(/^(\w)(\w*)-(\d+)(?:-(\d+))?$/, (_, a, b, x, y) => `${a.toUpperCase()}${b} ${x}${y ? "." + y : ""}`);
  const worth = (r) => part === "all" ? r[4] + r[5] + r[6] + r[7] : r[part];
  const share = (n, all) => n && n / all < .01 ? "1% 미만" : `${Math.round(n / all * 100)}%`;
  const sum = (rows, f) => rows.reduce((n, r) => n + f(r), 0);
  const group = (rows, key) => { const out = new Map(); for (const r of rows) { const k = key(r); out.has(k) ? out.get(k).push(r) : out.set(k, [r]); } return out; };

  /* 색 띠: 모두 볼 때는 네 종류로 나뉘고, 하나를 고르면 그 색만. 1% 가 안 되는 조각은 보이지 않아 뺌 (숫자는 표에) */
  function paint(box, rows, all = part === "all") {
    const n = all ? sum(rows, (r) => r[4] + r[5] + r[6] + r[7]) : sum(rows, worth);
    for (const i of all ? [6, 5, 7, 4] : [part]) {
      const v = sum(rows, (r) => r[i]);
      if (!v || v / n < .01) continue;
      const b = el("b");
      b.style.flexGrow = v / n; b.style.setProperty("--c", TONE[i]);
      box.append(b);
    }
    return box;
  }
  /* 숫자가 차오르는 효과 */
  function rise(node, n, still) {
    node.textContent = short(n);
    if (still || !n || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t0 = performance.now(), step = (t) => {
      const k = Math.min(1, Math.max(0, t - t0) / 650);
      node.textContent = short(Math.round(n * (1 - (1 - k) ** 3)));
      if (k < 1 && node.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function pick(name) {
    const now = Date.now();
    span = name;
    [from, to] = { today: [day(now), day(now, 1)], yesterday: [day(now, -1), day(now)], week: [day(now, -6), day(now, 1)], month: [day(now, -29), day(now, 1)],
      all: [day(got && got.rows.length ? Math.min(...got.rows.map((r) => r[1])) * 1000 : now), day(now, 1)] }[name];
  }
  function custom(a, b) { span = ""; from = a; to = b; most = 20; draw(); }

  async function poll() {
    clearTimeout(timer);
    if (screen !== "usage" || document.hidden || (window.Remote && !Remote.base)) return;
    if (!got) $("usage-count").textContent = "기록을 세는 중이에요… 처음에는 몇 초 걸려요";
    try { got = await api("/api/usage"); if (span) pick(span); draw(drawn); }
    catch (e) { if (e instanceof TypeError && !/fetch/i.test(e.message)) Report.send(e.message, e.stack); }      // 연결 끊김은 app.js 가 알림
    timer = setTimeout(poll, 15000);
  }
  document.addEventListener("visibilitychange", poll);

  /* 표: 처음 칸은 이름, 나머지는 숫자 */
  function table(name, groups) {
    const t = el("table", "use-table"), head = el("tr"), body = el("tbody"), top = el("thead"), box = el("div", "use-wide");
    head.append(...[name, "합계", "새 입력", "캐시 저장", "캐시 읽기", "출력", "답"].map((x) => { const th = el("th", "", x); th.scope = "col"; return th; }));
    for (const [label, rows] of groups) {
      const tr = el("tr"), th = el("th", "", label);
      th.scope = "row";
      tr.append(th, ...[sum(rows, (r) => r[4] + r[5] + r[6] + r[7]), ...[4, 5, 6, 7, 3].map((i) => sum(rows, (r) => r[i]))].map((n) => { const td = el("td", "", short(n)); td.title = n.toLocaleString(); return td; }));
      body.append(tr);
    }
    top.append(head); t.append(top, body); box.append(t);
    return box;
  }
  const days = (rows) => [...group(rows, (r) => day(r[1] * 1000))].sort((a, b) => b[0] - a[0]).map(([t, r]) => [date(t), r]);
  const models = (rows) => [...group(rows, (r) => model(r[2]))].sort((a, b) => sum(b[1], worth) - sum(a[1], worth));

  function chart(rows) {
    const hourly = day(from, 1) >= to, slots = [];
    if (hourly) for (let h = 0; h < 24; h++) slots.push(new Date(from).setHours(h)); else for (let t = from; t < to; t = day(t, 1)) slots.push(t);
    const by = group(rows, (r) => hourly ? r[1] * 1000 : day(r[1] * 1000)), values = slots.map((t) => sum(by.get(t) || [], worth)), peak = values.indexOf(Math.max(...values)), top = Math.max(...values, 1), step = Math.ceil(slots.length / 6);
    const name = (t) => hourly ? `${new Date(t).getHours()}시` : date(t), say = (i) => { $("usage-read").textContent = `${name(slots[i])} · ${values[i].toLocaleString()} 토큰`; $("usage-read").classList.toggle("peak", i === peak && values[i] > 0); };
    $("usage-when").textContent = hourly ? `${date(from)} 시간별` : "날짜별";
    $("usage-chart").replaceChildren(...slots.map((t, i) => {
      const b = button("", undefined, null, () => hourly ? say(i) : custom(t, day(t, 1))), bar = paint(el("i", i === peak && values[i] ? "peak" : ""), by.get(t) || []);
      bar.style.setProperty("--i", i / slots.length);
      bar.style.height = values[i] ? `max(3px, ${values[i] / top * 100}%)` : "0";
      b.setAttribute("aria-label", `${name(t)} ${values[i].toLocaleString()} 토큰${hourly ? "" : ", 눌러서 시간별로 보기"}`);
      b.addEventListener("pointerenter", () => say(i)); b.addEventListener("focus", () => say(i));
      b.append(bar);
      return b;
    }));
    $("usage-axis").replaceChildren(...slots.filter((_, i) => i % step === 0).map((t) => el("span", "", hourly ? `${new Date(t).getHours()}시` : `${new Date(t).getMonth() + 1}/${new Date(t).getDate()}`)));
    $("usage-axis").style.gridTemplateColumns = slots.filter((_, i) => i % step === 0).map((_, i, a) => i < a.length - 1 ? `${step}fr` : `${slots.length - step * i}fr`).join(" ");
    say(peak);
    return hourly;
  }

  function session(s, rows, total) {
    const box = el("details", "use-one"), head = el("summary"), text = el("span", "what", s.title), side = el("span", "meta", `${short(sum(rows, worth))} · ${share(sum(rows, worth), total)}`), line = el("div", "use-line"), fill = paint(el("i"), rows);
    text.append(el("small", "", [KINDS.find((k) => k[0] === s.kind)[1], s.folder, `${when(s.first)} ~ ${when(s.last)}`].filter(Boolean).join(" · ")));
    fill.style.width = `${sum(rows, worth) / total * 100}%`;
    line.append(fill); head.append(text, side, line); box.append(head);
    const fillIn = () => { if (box.open && box.children.length < 2) box.append(table("모델", models(rows)), table("날짜", days(rows))); };
    box.open = open.has(s.id); fillIn();
    box.addEventListener("toggle", () => { box.open ? open.add(s.id) : open.delete(s.id); fillIn(); });
    return box;
  }

  let drawn = false;
  /* still: 저절로 새로 읽었을 때는 움직이는 효과를 되풀이하지 않음 */
  /* 자비스가 새 코드로 다시 켜지기 전에는 saved 와 skills 가 없음. 스킬별 절약: context-mode 만 줄이기 전 크기가 남아 있어 실제로 뺄 수 있음. 나머지는 비교할 원래 답이 없어 숫자를 지어내지 않음 */
  function savings(rows, mine) {
    const cut = (got.saved || []).filter(mine), was = sum(cut, (r) => r[2]) / 4, now = sum(cut, (r) => r[3]) / 4, token = (n) => `약 ${short(Math.round(n))}`;
    const on = (skill) => { const r = rows.filter((x) => got.sessions[x[0]].skills?.includes(skill)); return [`켜고 한 대화 ${new Set(r.map((x) => x[0])).size}개`, `출력 ${short(sum(r, (x) => x[7]))}`]; };
    const card = (name, value, about, fill) => {
      const box = el("div"), track = el("div", "use-line"), bar = el("i");
      box.append(el("span", "", name), el("strong", "", value));
      if (fill !== undefined) { bar.append(el("b")); bar.style.width = `${fill * 100}%`; bar.style.setProperty("--c", TONE[5]); track.append(bar); box.append(track); }
      box.append(el("small", "", about));
      return box;
    };
    $("usage-saved").replaceChildren(
      card("context-mode · 잰 값", was ? `${token(was - now)} 토큰 아낌` : "아낀 기록 없음", was ? `긴 결과 ${sum(cut, (r) => r[4]).toLocaleString()}개를 ${token(was)}에서 ${token(now)}으로 줄임 (${share(was - now, was)} 절약)` : "이 기간에는 줄인 결과가 없어요", was ? (was - now) / was : undefined),
      card("포니테일 · 공개 시험 평균", "출력 45% 적음", [...on("ponytail"), "내 대화에서 아낀 양은 잴 수 없어요"].join(" · ")),
      card("케이브맨", "잰 값 없음", [...on("caveman"), "내 대화에서 아낀 양은 잴 수 없어요"].join(" · ")));
  }

  function draw(still = false) {
    if (!got || !changed("usage", [got.sessions, got.rows, got.saved, span, from, to, kind, part, most])) return;
    drawn = true;
    $("usage").classList.toggle("still", still);
    const mine = (r) => r[1] * 1000 >= from && r[1] * 1000 < to && fits(got.sessions[r[0]]), rows = got.rows.filter(mine), total = sum(rows, worth) || 1;
    $("usage-sum").textContent = day(from, 1) >= to ? date(from) : `${date(from)} ~ ${date(day(to, -1))}`;
    $("usage-span").replaceChildren(...SPANS.map(([id, name]) => button("chip", name, span === id, () => { pick(id); most = 20; draw(); })));
    $("usage-kind").replaceChildren(...[...KINDS, ["pine", "Fineapple"]].map(([id, name]) => button("chip", name, kind === id, () => { kind = id; most = 20; draw(); })));
    $("usage-from").value = iso(from); $("usage-to").value = iso(day(to, -1));
    $("usage-parts").replaceChildren(...PARTS.map(([id, name, about]) => {
      const b = button("glass", undefined, part === id, () => { part = id; draw(); }), n = sum(rows, (r) => id === "all" ? r[4] + r[5] + r[6] + r[7] : r[id]), value = el("strong"), mix = paint(el("i", "use-mix"), id === "all" ? rows : [], true);
      if (id !== "all") { b.style.setProperty("--c", TONE[id]); mix.append(Object.assign(el("b"), { style: `--c:${TONE[id]};flex:0 0 ${n / (sum(rows, (r) => r[4] + r[5] + r[6] + r[7]) || 1) * 100}%` })); }
      rise(value, n, still); value.title = n.toLocaleString();
      b.append(el("span", "", name), value, el("small", "", id === "all" ? `답 ${sum(rows, (r) => r[3]).toLocaleString()}번 · 대화 ${new Set(rows.map((r) => r[0])).size}개` : about), mix);
      return b;
    }));
    const what = PARTS.find((p) => p[0] === part)[1], hourly = chart(rows);
    $("usage-what").textContent = what;
    savings(rows, mine);
    $("usage-legend").replaceChildren(...PARTS.filter(([id]) => id !== "all" && (part === "all" || part === id)).map(([id, name]) => { const s = el("span"), dot = el("i"); dot.style.background = TONE[id]; s.append(dot, name); return s; }), (() => { const s = el("span"), dot = el("i"); dot.style.background = "var(--point)"; s.append(dot, "가장 많이 쓴 때"); return s; })());
    $("usage-table").replaceChildren(...(rows.length ? [table(hourly ? "시각" : "날짜", hourly ? [...group(rows, (r) => r[1])].sort((a, b) => a[0] - b[0]).map(([t, r]) => [`${new Date(t * 1000).getHours()}시`, r]) : days(rows))] : [el("p", "empty", "이 기간에는 쓴 것이 없어요")]));
    $("usage-models").replaceChildren(...(rows.length ? models(rows).map(([name, r]) => {
      const d = el("div", "bar"), p = el("p"), track = el("div"), fill = paint(el("i"), r), n = sum(r, worth);
      fill.style.width = `${n / total * 100}%`;
      p.append(el("span", "", name), el("b", "", `${short(n)} · ${share(n, total)}`)); track.append(fill); d.append(p, track);
      return d;
    }) : [el("p", "empty", "이 기간에는 쓴 것이 없어요")]));
    const list = [...group(rows, (r) => r[0])].sort((a, b) => sum(b[1], worth) - sum(a[1], worth));
    $("usage-count").textContent = `세션별 ${list.length}`;
    $("usage-list").replaceChildren(...list.slice(0, most).map(([i, r]) => session(got.sessions[i], r, total)), ...(list.length > most ? [button("chip", `${list.length - most}개 더 보기`, null, () => { most = Infinity; draw(); })] : []), ...(list.length ? [] : [el("p", "empty", "이 기간에는 쓴 것이 없어요")]));
  }
  for (const id of ["usage-from", "usage-to"]) $(id).addEventListener("change", () => {
    const [a, b] = ["usage-from", "usage-to"].map((x) => $(x).value ? new Date($(x).value + "T00:00").getTime() : NaN);
    if (a <= b) custom(a, day(b, 1)); else toast("시작 날짜가 끝 날짜보다 늦어요");
  });

  return { poll };
})();
