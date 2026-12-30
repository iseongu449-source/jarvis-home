"use strict";

/* 건강·활동 (jarvis_health.py). 노트북이 날짜별 값과 리포트를 주고 여기서 기간을 골라 그림. 건강 기록은 이 PC 화면에만 */
const Health = (() => {
  const far = !!window.Remote || Lab.FAR;
  if (far) document.querySelector('.rail [data-go="health"]').hidden = true;
  const SPANS = [["day", "오늘", 1], ["week", "1주", 7], ["month", "1개월", 30]];
  const n = (v) => v.toLocaleString("ko-KR", { maximumFractionDigits: 1 });
  const hm = (v) => v >= 60 ? `${Math.floor(v / 60)}시간 ${Math.round(v % 60)}분` : `${Math.round(v)}분`;
  const unit = (u) => (v) => `${n(Math.round(v * 10) / 10)}${u}`;
  const clock = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  /* sum: 기간 합(하루 평균도 보임), mean: 기간 평균, last: 가장 최근 값. low: 0 이 뜻 없는 값이라 최저 근처부터 그림 */
  const METRICS = [
    ["활동", "act", [
      { key: "steps", name: "걸음", how: "sum", show: unit("보"), hours: "st" },
      { key: "dist", name: "거리", how: "sum", show: (v) => v >= 1000 ? `${n(Math.round(v / 100) / 10)}km` : `${n(v)}m` },
      { key: "akcal", name: "활동 칼로리", how: "sum", show: unit("kcal") },
      { key: "kcal", name: "총 소모 칼로리", how: "sum", show: unit("kcal") },
      { key: "floors", name: "오른 층", how: "sum", show: unit("층") },
      { key: "wmin", name: "운동", how: "sum", show: hm }]],
    ["수면", "sleep", [
      { key: "sleep", name: "수면", how: "mean", show: hm }]],
    ["심장 · 활력", "heart", [
      { key: "hr", name: "심박수", how: "mean", show: unit("회/분"), hours: "hr", low: true },
      { key: "rhr", name: "안정 심박", how: "mean", show: unit("회/분"), low: true },
      { key: "spo2", name: "산소포화도", how: "mean", show: unit("%"), low: true },
      { key: "sys", name: "혈압", how: "last", show: unit("mmHg"), low: true },
      { key: "glu", name: "혈당", how: "last", show: unit("mg/dL"), low: true },
      { key: "temp", name: "체온", how: "last", show: unit("℃"), low: true }]],
    ["몸 · 식사", "body", [
      { key: "kg", name: "체중", how: "last", show: unit("kg"), low: true },
      { key: "fat", name: "체지방", how: "last", show: unit("%"), low: true },
      { key: "height", name: "키", how: "last", show: unit("cm"), low: true },
      { key: "water", name: "물", how: "sum", show: unit("mL") },
      { key: "food", name: "섭취 칼로리", how: "sum", show: unit("kcal") }]]];
  const SPORT = { 1: "배드민턴", 2: "야구", 3: "농구", 4: "자전거", 8: "맨몸 운동", 10: "댄스", 20: "고강도 인터벌", 21: "등산", 27: "필라테스", 31: "조정", 33: "달리기", 34: "러닝머신", 41: "축구", 44: "계단 오르기",
    45: "근력 운동", 46: "스트레칭", 48: "바다 수영", 49: "수영", 50: "탁구", 52: "배구", 53: "걷기", 55: "웨이트", 57: "요가", 58: "기타 운동", 59: "계단 기구", 60: "일립티컬", 61: "로잉머신" };
  const STAGES = [["deep", "깊은 잠"], ["light", "얕은 잠"], ["rem", "렘"], ["awake", "깸"]];

  let timer = 0, drawn = "", got = null, span = "day", open = null;

  const dates = (count) => Array.from({ length: count }, (_, i) => {
    const d = new Date(got.today + "T12:00");
    d.setDate(d.getDate() - (count - 1 - i));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const short = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  const at = (date, key) => { const v = (got.days[date] || {})[key]; return v === undefined ? null : v; };
  const length = () => SPANS.find((s) => s[0] === span)[2];
  const exact = (m, d) => m.key === "sys" ? `${at(d, "sys")}/${at(d, "dia")}mmHg` : m.show(at(d, m.key));

  /* 고른 기간의 대표값과 곁말 */
  function sum(m) {
    const has = dates(length()).map((d) => [d, at(d, m.key)]).filter(([, v]) => v !== null);
    if (m.how === "last" || (span === "day" && m.how === "mean" && !has.length)) {      // 가끔 재는 값은 최근 것을 날짜와 함께
      const last = dates(30).reverse().find((d) => at(d, m.key) !== null);
      return last ? { text: exact(m, last), sub: `${short(last)} 기록` } : null;
    }
    if (!has.length) return null;
    const total = has.reduce((a, [, v]) => a + v, 0);
    if (span === "day") return { text: m.show(total), sub: "오늘" };
    return m.how === "sum" ? { text: m.show(total), sub: `하루 평균 ${m.show(Math.round(total / has.length))}` } : { text: m.show(total / has.length), sub: `${has.length}일 평균` };
  }

  /* 그래프의 칸들 [이름, 값]. 오늘은 시간대별이 있으면 그것, 없으면 최근 7일 */
  function series(m) {
    const hours = span === "day" && m.hours && ((got.days[got.today] || {}).hours || {})[m.hours];
    if (hours) return hours.map((v, i) => [`${i}시`, v || null]);
    return dates(span === "day" ? 7 : length()).map((d) => [short(d), at(d, m.key)]);
  }

  function chart(cells, m, big) {
    const box = el("div", "h-bars" + (big ? " big" : ""));
    const values = cells.map((c) => c[1]).filter((v) => v !== null), top = Math.max(0, ...values);
    box.setAttribute("role", "img");
    box.setAttribute("aria-label", values.length ? cells.filter((c) => c[1] !== null).map(([l, v]) => `${l} ${m.show(v)}`).join(", ") : "기록 없음");
    const floor = m.low && values.length ? Math.min(...values) * 0.9 : 0;
    box.append(...cells.map(([label, v]) => {
      const col = el("i"), fill = el("b");
      col.title = `${label} · ${v === null ? "기록 없음" : m.show(v)}`;
      fill.style.height = v === null || !top ? "0" : `${Math.max(3, (v - floor) / (top - floor || 1) * 100)}%`;
      col.append(fill);
      return col;
    }));
    return box;
  }

  /* 걸음 반원: 오늘은 오늘 걸음, 그 밖에는 하루 평균. 옆에는 거리·칼로리·운동 */
  function hero() {
    const has = dates(length()).map((d) => at(d, "steps")).filter((v) => v !== null);
    const value = has.length ? Math.round(has.reduce((a, b) => a + b, 0) / has.length) : null;
    const share = Math.min(1, (value || 0) / got.goal), ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 220 122");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", value === null ? "걸음 기록 없음" : `걸음 ${n(value)}보, 목표의 ${Math.round(share * 100)}%`);
    for (const [cls, part] of [["track", 1], ["fill", share]]) {
      if (!part) continue;
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", "M 16 112 A 94 94 0 0 1 204 112");
      path.setAttribute("class", cls);
      path.setAttribute("pathLength", "100");
      path.setAttribute("stroke-dasharray", `${part * 100} 100`);
      svg.append(path);
    }
    const note = span === "day" ? `목표 ${n(got.goal)}보의 ${Math.round(share * 100)}%` : `하루 평균 · 목표 달성 ${has.filter((v) => v >= got.goal).length}/${has.length}일`;
    const card = el("article", "glass card h-gauge");
    card.append(svg, el("strong", "", value === null ? "–" : n(value)), el("span", "fine", value === null ? "걸음 기록 없음" : note));
    const side = el("div", "h-tiles");
    side.append(...["dist", "akcal", "wmin"].map((key) => {
      const m = METRICS[0][2].find((x) => x.key === key), s = sum(m), tile = el("div", "glass card");
      tile.append(el("span", "fine", m.name), el("strong", "", s ? s.text : "–"), el("span", "fine", s ? s.sub : "데이터 없음"));
      return tile;
    }));
    return [card, side];
  }

  function nights(days) {
    const with_ = days.filter((d) => STAGES.some(([k]) => at(d, k)));
    if (!with_.length) return [];
    const legend = el("p", "h-legend");
    legend.append(...STAGES.map(([k, name]) => el("span", "st-" + k, name)));
    return [el("h3", "", "수면 단계"), legend, ...with_.slice(0, 14).map((d) => {
      const row = el("div", "h-night"), bar = el("div", "h-stack"), parts = STAGES.filter(([k]) => at(d, k));
      bar.title = parts.map(([k, name]) => `${name} ${hm(at(d, k))}`).join(", ");
      bar.setAttribute("role", "img");
      bar.setAttribute("aria-label", bar.title);
      bar.append(...parts.map(([k]) => { const piece = el("i", "st-" + k); piece.style.flexGrow = at(d, k); return piece; }));
      row.append(el("span", "fine", short(d)), bar);
      return row;
    })];
  }

  function line(m, d) {
    let text = exact(m, d);
    if (m.key === "hr") text += ` (${at(d, "hrmin")}~${at(d, "hrmax")})`;
    if (m.key === "spo2" && at(d, "spo2min") !== null) text += ` (최저 ${at(d, "spo2min")}%)`;
    if (m.key === "wmin") text = (at(d, "ex") || []).map(([t, start, min]) => `${clock(start)} ${SPORT[t] || "운동"} ${hm(min)}`).join(" · ") || text;
    if (m.key === "sleep" && at(d, "bed") !== null) text += ` · 취침 ${clock(at(d, "bed"))}`;
    return text;
  }

  function detail(m, tone) {
    open = [m, tone];
    const box = $("health-detail"), s = sum(m), cells = series(m);
    box.dataset.tone = tone;
    $("h-d-title").textContent = `${m.name} · ${SPANS.find((x) => x[0] === span)[1]}`;
    $("h-d-value").textContent = s ? `${s.text} · ${s.sub}` : "이 기간에는 기록이 없어요";
    const values = cells.map((c) => c[1]).filter((v) => v !== null), parts = [];
    if (values.length) {
      const read = el("p", "fine", "막대에 올리면 값이 보여요"), graph = chart(cells, m, true), axis = el("div", "h-axis");
      graph.addEventListener("pointerover", (e) => { const col = e.target.closest("i"); if (col) read.textContent = col.title; });
      axis.append(...[0, Math.floor(cells.length / 2), cells.length - 1].map((i) => el("span", "", cells[i][0])));
      parts.push(el("p", "h-stats", `평균 ${m.show(values.reduce((a, b) => a + b, 0) / values.length)} · 최고 ${m.show(Math.max(...values))} · 최저 ${m.show(Math.min(...values))}`), graph, axis, read);
    }
    const days = dates(length()).reverse().filter((d) => at(d, m.key) !== null);
    if (m.key === "sleep") parts.push(...nights(days));
    if (days.length) {
      const table = el("table");
      table.append(...days.map((d) => { const row = el("tr"); row.append(el("th", "", short(d)), el("td", "", line(m, d))); return row; }));
      parts.push(table);
    }
    $("h-d-body").replaceChildren(...parts);
    if (!box.open) { box.showModal(); box.scrollTop = 0; }
  }

  function draw() {
    $("health-when").textContent = got.updated ? `${new Date(got.updated * 1000).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}에 받음` : "아직 받은 기록이 없어요";
    const any = Object.keys(got.days).length > 0;
    $("health-guide").hidden = any;
    $("health-span").replaceChildren(...SPANS.map(([key, name]) => {
      const b = el("button", "chip", name);
      b.type = "button";
      b.setAttribute("aria-pressed", String(key === span));
      b.addEventListener("click", () => { span = key; draw(); });
      return b;
    }));
    const lines = [...got.report.unusual.map((t) => ["h-warn", "⚠ " + t]), ...got.report.week.map((t) => ["", t])];
    $("health-report").hidden = !lines.length;
    $("health-lines").replaceChildren(...lines.map(([cls, t]) => el("li", cls, t)));
    $("health-hero").replaceChildren(...(any ? hero() : []));
    $("health-cards").replaceChildren(...(any ? METRICS : []).map(([title, tone, list]) => {
      const group = el("div", "h-group");
      group.dataset.tone = tone;
      group.append(el("h2", "", title), ...list.map((m) => {
        const s = sum(m), row = el("button", "glass h-row" + (s ? "" : " none"));
        row.type = "button";
        row.disabled = !dates(30).some((d) => at(d, m.key) !== null);
        const head = el("span", "h-name");
        head.append(el("span", "fine", m.name), el("strong", "", s ? s.text : "데이터 없음"), el("span", "fine", s ? s.sub : ""));
        row.append(head, chart(series(m), m));
        row.addEventListener("click", () => detail(m, tone));
        return row;
      }));
      return group;
    }));
    if (open && $("health-detail").open) detail(...open);
  }

  $("h-d-close").addEventListener("click", () => $("health-detail").close());
  $("health-detail").addEventListener("click", (e) => { if (e.target === $("health-detail")) $("health-detail").close(); });

  async function poll() {
    clearTimeout(timer);
    if (screen !== "health" || document.hidden || far) return;
    try {
      const next = await api("/api/health"), text = JSON.stringify(next);
      if (text !== drawn) { drawn = text; got = next; draw(); }
    } catch (e) { if (e instanceof TypeError && !/fetch/i.test(e.message)) Report.send(e.message, e.stack); }      // 연결 끊김은 app.js 가 알림
    timer = setTimeout(poll, 30000);
  }
  document.addEventListener("visibilitychange", poll);
  return { poll };
})();
