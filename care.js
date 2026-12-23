"use strict";
/* 자동화 작업실 · 상황 모드 (jarvis_flow.py) / 최적화 센터 · 스마트 정리 · 타임머신 (jarvis_care.py).
   app.js 의 $, el, api, toast, changed, option 을 씀. 밖에서 온 글은 textContent 로만 넣음. */
const Care = (() => {
  const DAYS = ["월", "화", "수", "목", "금", "토", "일"], FLOW = ["auto", "mode"], CARE = ["care", "tidy", "vault"];
  let flow = null, care = null, timer = 0, found = null, edits = {};
  const picks = { twins: new Set(), installs: new Set(), big: new Set(), plan: new Set() };

  const button = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };
  const say = (e, text) => toast(e.detail || text);
  const about = (words) => words.test(care.note) ? care.note : "";      // 알림 말은 하나를 함께 쓰므로, 그 화면의 이야기일 때만 보임
  const mb = (n) => n > 1e9 ? `${(n / 1073741824).toFixed(1)}GB` : n > 1e6 ? `${Math.round(n / 1048576)}MB` : `${Math.max(0, Math.round(n / 1024))}KB`;
  const when = (t) => new Date(t * 1000).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const days = (d) => d.length === 7 ? "매일" : d.join() === "0,1,2,3,4" ? "평일" : d.join() === "5,6" ? "주말" : d.map((x) => DAYS[x]).join("·");
  async function send(path, body, fail) { try { const r = await api(path, body); if (r.message) toast(r.message); await poll(); return r; } catch (e) { say(e, fail || "하지 못했어요"); } }
  const f_ = (body, fail) => send("/api/flow", body, fail), c_ = (body, fail) => send("/api/care", body, fail);

  async function poll() {
    clearTimeout(timer);
    const at = screen, mine = FLOW.includes(at) ? "flow" : CARE.includes(at) ? "care" : "";
    if (!mine || document.hidden || (window.Remote && !Remote.base)) return;
    try {
      if (mine === "flow") flow = await api("/api/flow"); else care = await api("/api/care");
      ({ auto, mode, care: center, tidy, vault })[at]();
    } catch (e) { if (e instanceof TypeError && !/fetch/i.test(e.message)) Report.send(e.message, e.stack); }      // 연결 끊김은 app.js 가 알림
    timer = setTimeout(poll, (mine === "flow" ? flow && (flow.making || flow.runs.some((r) => r.state === "run")) : care && care.busy) ? 1200 : 8000);
  }
  document.addEventListener("visibilitychange", poll);

  /* ---------- 자동화 작업실 ---------- */
  const name = (id) => id === "off" ? "모드 끄기" : `${(flow.modes.find((m) => m.id === id) || { name: id }).name} 모드`;
  const WHEN = { time: (w) => `${days(w.days)} ${w.at}`, battery: (w) => `배터리 ${w.n}% 되면`, app: (w) => `${w.name} 켜면`, wifi: (w) => `와이파이 ${w.name} 에 이어지면`, dday: (w) => w.n ? `D-day ${w.n}일 전` : "D-day 당일", hand: () => "직접 누를 때" };
  const ONLY = { rain: () => "비·눈 오는 날만", cold: (c) => `${c.n}도보다 추운 날만`, hours: (c) => `${c.from}~${c.to} 에만`, weekday: () => "평일만", weekend: () => "주말만", tasks: () => "오늘 할 일이 있을 때만", plugged: () => "충전 중일 때만" };
  const PC = { volume: "소리", bright: "밝기", mute: "소리 끄기·켜기", play: "음악 재생·멈춤", next: "다음 곡", prev: "이전 곡", lock: "윈도우 잠금", desktop: "창 모두 내리기" };
  const STEP = { say: (s) => `자비스에게 “${s.text}”`, ask: (s) => `글 만들기: ${s.text}`, notify: (s) => `휴대폰으로 ${s.text.includes("{답}") ? "만든 글 보내기" : `“${s.text}”`}`, mode: (s) => name(s.id), pc: (s) => PC[s.op] + (s.value === undefined ? "" : ` ${s.value}`), wait: (s) => `${s.min}분 기다리기` };
  function chain(f) {
    const box = el("div", "flow-steps");
    box.append(el("span", "when", WHEN[f.when.type](f.when)), ...f.only.map((c) => el("span", "only", ONLY[c.type](c))));
    f.steps.forEach((s) => box.append(el("i", "", "→"), el("span", "", STEP[s.do](s))));
    return box;
  }
  function auto() {
    $("flow-go").disabled = flow.making;
    if (changed("flow-draft", [flow.draft, flow.making])) {
      const d = flow.draft, box = $("flow-draft");
      box.hidden = !d && !flow.making;
      if (flow.making) box.replaceChildren(el("p", "wait", "말을 규칙으로 바꾸는 중이에요"));
      else if (d && d.error) box.replaceChildren(el("p", "empty", d.error));
      else if (d) {
        const row = el("div", "row2");
        row.style.marginTop = "14px";
        row.append(button("talk", "이대로 저장", () => f_({ op: "add", flow: d }, "저장하지 못했어요").then((r) => { if (r) { $("flow-text").value = ""; toast("자동화를 만들었어요"); } })), button("chip", "버리기", () => f_({ op: "drop" })));
        box.replaceChildren(el("h2", "", `이렇게 할까요? · ${d.name}`), chain(d), ...(d.doubt ? [el("p", "fine", "확인: " + d.doubt)] : []), row);
      }
    }
    if (changed("flows", [flow.flows, flow.modes.map((m) => m.name)])) $("flow-list").replaceChildren(...(flow.flows.length ? flow.flows.map((f) => {
      const box = el("div", "flow"), head = el("div", "title"), on = el("button", "switch"), row = el("div", "row2");
      on.setAttribute("role", "switch"); on.setAttribute("aria-checked", f.on); on.setAttribute("aria-label", f.name);
      on.addEventListener("click", () => f_({ op: "switch", id: f.id }));
      head.append(el("b", "", f.name), on);
      row.style.marginTop = "10px";
      row.append(button("chip", "지금 해 보기", () => f_({ op: "run", id: f.id }).then((r) => r && toast("시작했어요"))), button("chip danger", "지우기", () => f_({ op: "delete", id: f.id })), ...(f.at ? [el("span", "fine", `마지막 ${when(f.at)}`)] : []));
      box.append(head, chain(f), row);
      return box;
    }) : [el("p", "empty", "아직 없어요. 위에 말하듯 적어 보세요")]));
    if (changed("flow-runs", flow.runs)) $("flow-runs").replaceChildren(...(flow.runs.length ? flow.runs.map((r) => {
      const li = el("li", "row");
      li.append(el("i", "dot"), el("span", "what", r.name), el("span", "meta", r.state === "run" ? `${r.step}/${r.all} 단계` : r.state === "error" ? "못 함 · " + r.note : r.state === "stop" ? "멈춤" : "끝남"), el("span", "meta", when(r.at)));
      if (r.state === "run") li.append(button("chip", "멈추기", () => f_({ op: "stop", id: r.id })));
      return li;
    }) : [el("li", "empty", "아직 실행한 것이 없어요")]));
  }
  $("flow-form").addEventListener("submit", (e) => { e.preventDefault(); f_({ op: "make", text: $("flow-text").value }, "만들지 못했어요"); });
  $("flow-ideas").replaceChildren(...["평일 아침 7시에 오늘 날씨와 할 일을 정리해서 폰으로 보내 줘", "비 오는 날 아침 7시 20분에 우산 챙기라고 알려 줘", "배터리가 20% 되면 밝기를 30으로 낮추고 폰으로 알려 줘", "시험 하루 전에 공부 모드를 켜고 할 일을 보여 줘"].map((t) => button("chip", t, () => { $("flow-text").value = t; $("flow-text").focus(); })));

  /* ---------- 상황 모드 ---------- */
  function mode() {
    const now = flow.modes.find((m) => m.id === flow.now);
    $("mode-sum").textContent = now ? `지금 ${now.name} 모드${flow.by === "auto" ? " (저절로 켜짐)" : ""}` : "한 번 눌러 소리·밝기·알림을 바꾸고, 끄면 원래대로 돌아와요";
    $("mode-off").hidden = !now;
    if (!changed("modes", [flow.modes, flow.now, flow.wifi])) return;
    $("mode-list").replaceChildren(...flow.modes.map((m) => {
      const box = el("article", "glass card" + (m.id === flow.now ? " on" : "")), head = el("div", "title"), bars = el("div"), times = el("div", "times"), a = { ...m.auto, ...(edits[m.id] || {}) };
      head.append(el("h2", "", m.name), button(m.id === flow.now ? "chip" : "talk", m.id === flow.now ? "끄기" : "켜기", () => f_({ op: "mode", id: m.id === flow.now ? "off" : m.id })));
      for (const [key, text, low] of [["volume", "소리", 0], ["bright", "밝기", 5]]) {
        const label = el("label", "", text), input = el("input"), out = el("output", "", m[key]);
        Object.assign(input, { type: "range", min: low, max: 100, value: m[key] });
        input.setAttribute("aria-label", `${m.name} 모드의 ${text}`);
        input.addEventListener("input", () => { out.textContent = input.value; });
        input.addEventListener("change", () => f_({ op: "modeEdit", id: m.id, [key]: +input.value, ...(key === "volume" ? { mute: +input.value === 0 } : {}) }));
        label.append(input, out);
        bars.append(label);
      }
      const field = (type, key, label, hint) => { const i = el("input", "field"); i.type = type; i.value = a[key] || ""; i.setAttribute("aria-label", `${m.name} 모드 ${label}`); if (hint) i.placeholder = hint; i.addEventListener("input", () => { edits[m.id] = { ...(edits[m.id] || {}), [key]: i.value }; }); return i; };
      times.append(el("span", "", "저절로"), field("text", "wifi", "와이파이", flow.wifi ? `예) ${flow.wifi}` : "와이파이 이름"), field("time", "from", "시작"), el("span", "", "~"), field("time", "to", "끝"),
        button("chip", "저장", () => { const auto = { ...m.auto, ...(edits[m.id] || {}) }; if (!auto.days.length && auto.from) auto.days = [0, 1, 2, 3, 4]; f_({ op: "modeEdit", id: m.id, auto }, "저장하지 못했어요").then((r) => { if (r) { delete edits[m.id]; toast(auto.wifi || auto.from ? "때가 되면 저절로 켜져요" : "저절로 켜지지 않아요"); } }); }));
      box.append(head, el("p", "fine", m.about + (m.war ? ` (${m.war}분)` : "")), bars, times, el("p", "fine", m.auto.wifi || m.auto.from ? `${[m.auto.wifi && `와이파이 ${m.auto.wifi}`, m.auto.from && `${m.auto.days.length ? days(m.auto.days) + " " : ""}${m.auto.from}~${m.auto.to}`].filter(Boolean).join(", ")} 에 저절로` : "와이파이나 시간을 적으면 저절로 켜고 꺼요. 비우면 손으로만 켜요."));
      return box;
    }));
  }
  $("mode-off").addEventListener("click", () => f_({ op: "mode", id: "off" }));

  /* ---------- 고르는 목록 ---------- */
  function picker(key, rows, id, line) {
    const set = picks[key] || picks.plan, box = el("div", "pickers");      // 정리 계획은 폴더마다 나뉘어도 고른 것은 한 묶음
    if (picks[key]) for (const x of [...set]) if (!rows.some((r) => r[id] === x)) set.delete(x);
    box.append(...rows.map((r) => {
      const label = el("label"), check = el("input"), [main, sub, side] = line(r), text = el("span", "", main);
      check.type = "checkbox"; check.checked = set.has(r[id]);
      check.addEventListener("change", () => { check.checked ? set.add(r[id]) : set.delete(r[id]); total(picks[key] ? key : "plan"); });
      text.append(el("small", "", sub));
      label.append(check, text, el("em", "", side));
      return label;
    }));
    return box;
  }
  function total(key) {
    const out = $("sum-" + key);
    if (!out) return;
    const rows = key === "plan" ? care.plan : care.lists[key] || [], size = rows.filter((r) => picks[key].has(r.path)).reduce((n, r) => n + r.size, 0);
    out.textContent = picks[key].size ? key === "plan" ? `${picks[key].size}개 고름` : `${picks[key].size}개 · ${mb(size)}` : "고른 것 없음";
  }

  /* ---------- 최적화 센터 ---------- */
  function center() {
    const f = care.found, busy = !!care.busy;
    $("care-sum").textContent = busy ? `${care.busy} 하는 중이에요…` : about(/살펴|비웠|휴지통|시작/) || `디스크 ${mb(care.disk.total)} 가운데 ${mb(care.disk.free)} 비어 있어요`;
    $("care-scan").disabled = busy;
    if (changed("care-top", [f, care.disk.free >> 24, care.cleaned, care.weekly, busy, care.drain])) {
      const card = (title, value, text, b) => { const box = el("article", "glass card"); box.append(el("p", "", title), el("strong", "", value), el("p", "", text), ...(b ? [b] : [])); return box; };
      const temp = button("chip", "비우기", () => c_({ op: "temp" })), week = option("일주일마다 저절로 비우기", "쉬는 동안 임시 파일만", care.weekly, () => c_({ op: "weekly" }));
      temp.disabled = busy || !f.temp;
      $("care-top").replaceChildren(card("비어 있는 디스크", mb(care.disk.free), `전체 ${mb(care.disk.total)}`), card("오래된 임시 파일", f.at ? mb(f.temp) : "–", f.at ? `이틀 넘은 ${f.temps.toLocaleString()}개. 지워도 괜찮아요` : "살펴보기를 누르세요", temp),
        card("휴지통", f.at ? mb(f.bin) : "–", f.at ? `${f.bins.toLocaleString()}개. 비우는 것은 직접 해 주세요` : ""), card("배터리로 쓸 때", care.drain ? `${care.drain}%/시간` : "–", care.drain ? `가득 채우면 ${Math.round(100 / care.drain)}시간쯤` : "20분 넘게 배터리로 쓰면 알려 줘요"));
      $("care-week").replaceChildren(week);
    }
    if (changed("care-lists", [care.lists, busy])) {
      const parts = [["twins", "똑같은 파일", "내용이 완전히 같은 파일이에요. 원본 하나는 남겨요", (r) => [r.name, `${r.folder} · 원본: ${r.same}`, mb(r.size)]], ["installs", "오래된 설치·압축 파일", "받은 지 2주 넘은 것이에요. 설치가 끝났으면 필요 없는 때가 많아요", (r) => [r.name, r.folder + " · " + when(r.t), mb(r.size)]], ["big", "큰 파일", "200MB 넘는 파일이에요", (r) => [r.name, r.folder, mb(r.size)]]];
      $("care-lists").replaceChildren(...parts.filter(([key]) => (care.lists[key] || []).length).map(([key, title, about, line]) => {
        const box = el("article", "glass card"), rows = care.lists[key], foot = el("div", "sticky"), sum = el("span", "fine"), go = button("chip danger", "휴지통으로", async () => {
          if (!picks[key].size || !confirm(`${picks[key].size}개를 휴지통으로 보낼까요? 휴지통에서 되돌릴 수 있어요.`)) return;
          if (await c_({ op: "throw", paths: [...picks[key]] }, "보내지 못했어요")) picks[key].clear();
        });
        sum.id = "sum-" + key;
        foot.append(button("chip", "모두 고르기", () => { rows.forEach((r) => picks[key].add(r.path)); memo["care-lists"] = ""; center(); }), go, sum);
        box.append(el("h2", "", `${title} ${rows.length}`), el("p", "fine", about), picker(key, rows, "path", line), foot);
        return box;
      }));
      Object.keys(picks).forEach(total);
    }
    if (changed("care-apps", care.apps)) {
      const top = care.apps[0] ? care.apps[0].mem : 1;
      $("care-apps").replaceChildren(...care.apps.map((a) => { const d = el("div", "bar"), p = el("p"), track = el("div"), fill = el("i"); fill.style.width = a.mem / top * 100 + "%"; p.append(el("span", "", `${a.name}${a.count > 1 ? ` (${a.count}개)` : ""}`), el("b", "", mb(a.mem * 1048576))); track.append(fill); d.append(p, track); return d; }));
    }
    if (changed("care-start", care.startups)) $("care-start").replaceChildren(...(care.startups.length ? care.startups.map((s) => option(s.name, s.command, s.on, () => c_({ op: "startup", name: s.name, on: !s.on }, "바꾸지 못했어요"))) : [el("p", "empty", "없어요")]));
    chart();
  }
  /* 24시간 기록: 모두 0~100% 라 축 하나로 그림. 값은 마우스를 올리면 나옴 */
  const LINES = [["CPU", 1, "#86b6f5"], ["메모리", 2, "#b9a3f0"], ["배터리", 3, "#6fd3c3"]];
  let shown = -1;
  function chart() {
    const c = $("care-chart"), r = c.getBoundingClientRect(), g = c.getContext("2d"), rows = care.minutes, P = Math.min(2, devicePixelRatio || 1);
    if (!r.width) return;
    c.width = r.width * P; c.height = r.height * P; g.scale(P, P);
    $("care-chart-none").hidden = rows.length > 2;
    if (rows.length < 3) return;
    const end = rows[rows.length - 1][0], from = Math.min(rows[0][0], end - 3600), X = (t) => (t - from) / (end - from) * (r.width - 2) + 1, Y = (v) => r.height - 4 - v / 100 * (r.height - 10);
    g.strokeStyle = "rgba(255,255,255,.08)";
    for (const v of [0, 50, 100]) { g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(r.width, Y(v)); g.stroke(); }
    for (const [, i, color] of LINES) {
      g.strokeStyle = color; g.lineWidth = 2; g.lineJoin = "round"; g.beginPath();
      let before = 0;
      for (const m of rows) { if (m[i] === null) { before = 0; continue; } before && m[0] - before < 900 ? g.lineTo(X(m[0]), Y(m[i])) : g.moveTo(X(m[0]), Y(m[i])); before = m[0]; }
      g.stroke();
    }
    const at = shown < 0 ? rows[rows.length - 1] : rows.reduce((a, b) => Math.abs(X(b[0]) - shown) < Math.abs(X(a[0]) - shown) ? b : a);
    if (shown >= 0) { g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1; g.beginPath(); g.moveTo(X(at[0]), 0); g.lineTo(X(at[0]), r.height); g.stroke(); }
    $("care-legend").replaceChildren(...LINES.map(([text, i, color]) => { const s = el("span"), dot = el("i"); dot.style.background = color; s.append(dot, `${text} ${at[i] === null ? "–" : Math.round(at[i]) + "%"}`); return s; }), el("span", "", new Date(at[0] * 1000).toTimeString().slice(0, 5)));
  }
  $("care-chart").addEventListener("pointermove", (e) => { shown = e.offsetX; if (care) chart(); });
  $("care-chart").addEventListener("pointerleave", () => { shown = -1; if (care) chart(); });
  $("care-scan").addEventListener("click", () => c_({ op: "scan" }));

  /* ---------- 스마트 정리 ---------- */
  function tidy() {
    const busy = !!care.busy;
    $("tidy-sum").textContent = busy ? `${care.busy} 하는 중이에요… 30초쯤 걸려요` : about(/정했|옮|정리|되돌/) || `다운로드 폴더에 흩어진 파일 ${care.loose}개`;
    $("tidy-go").disabled = busy;
    if (changed("tidy-plan", [care.plan, busy])) {
      const groups = [...new Set(care.plan.map((p) => p.to))];
      if (care.plan.length && !picks.plan.size) care.plan.forEach((p) => picks.plan.add(p.name));
      $("tidy-plan").hidden = !care.plan.length;
      $("tidy-plan").replaceChildren(el("h2", "", "이렇게 옮길게요"), el("p", "fine", "옮기고 싶지 않은 것은 체크를 풀어 주세요. 지우는 것은 없고, 모두 되돌릴 수 있어요."), ...groups.map((to) => {
        const rows = care.plan.filter((p) => p.to === to), box = el("details", "dest"), sum = el("summary"), h = el("h3", "", to);
        h.append(el("small", "", `${rows.length}개 · ${rows[0].why}`));
        sum.append(h);
        box.append(sum, ...[picker("plan-" + to, rows, "name", (r) => [r.name, "", ""])]);
        return box;
      }), (() => { const foot = el("div", "sticky"), sum = el("span", "fine"); sum.id = "sum-plan"; foot.append(button("talk", "고른 것 옮기기", async () => { if (await c_({ op: "move", names: [...picks.plan] }, "옮기지 못했어요")) picks.plan.clear(); }), sum); return foot; })());
      total("plan");
    }
    if (changed("tidy-auto", [care.auto, care.moves])) {
      $("tidy-auto").replaceChildren(option("점심시간마다 저절로 정리", "쉬는 동안 새로 받은 파일을 정리하고 폰으로 알려요", care.auto, () => c_({ op: "auto" })));
      $("tidy-moves").replaceChildren(...(care.moves.length ? care.moves.map((m, i) => { const li = el("li", "row"); li.append(el("i", "dot"), el("span", "what", `${m.count}개 정리`), el("span", "meta", when(m.at)), ...(i ? [] : [button("chip", "되돌리기", () => c_({ op: "undo" }, "되돌리지 못했어요"))])); return li; }) : [el("li", "empty", "아직 정리한 적이 없어요")]));
    }
  }
  $("tidy-go").addEventListener("click", () => { picks.plan.clear(); c_({ op: "sort" }); });
  $("tidy-open").addEventListener("click", () => c_({ op: "folder", which: "down" }));

  /* ---------- 타임머신 ---------- */
  const date = (s) => `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일 ${s.slice(11, 13)}:${s.slice(13, 15)}`;
  function vault() {
    const busy = !!care.busy;
    $("vault-sum").textContent = busy ? `${care.busy} 하는 중이에요…` : care.last ? `마지막 백업 ${date(care.snaps[0])} · 파일 ${care.last.files.toLocaleString()}개를 지키고 있어요` : "아직 백업이 없어요";
    $("vault-go").disabled = busy;
    if (changed("vault-days", [care.snaps, care.daily, care.note])) {
      $("vault-auto").replaceChildren(option("날마다 저절로 백업", "전원을 꽂고 쉬는 동안, 바뀐 파일만 저장해요", care.daily, () => c_({ op: "daily" })));
      $("vault-days").replaceChildren(...(care.snaps.length ? care.snaps.map((s) => el("span", "chip", date(s))) : [el("p", "empty", "‘지금 백업’을 눌러 보세요")]));
      $("vault-note").textContent = about(/백업|되살/);
    }
    if (changed("vault-found", found)) $("vault-found").replaceChildren(...(!found ? [] : found.length ? found.map((f) => {
      const box = el("div", "flow"), row = el("div", "times-list");
      row.append(...f.times.map((t) => button("chip", `${date(t.snap)} · ${mb(t.size)}`, async () => { if (confirm(`${date(t.snap)} 의 ‘${f.name}’ 을 되살릴까요? 지금 파일은 그대로 두고 옆에 새로 만들어요.`)) c_({ op: "restore", path: f.path, snap: t.snap }, "되살리지 못했어요"); })));
      box.append(el("b", "", f.name), el("p", "fine", f.folder + (f.gone ? " · 지금은 없어진 파일" : "")), row);
      return box;
    }) : [el("p", "empty", "그런 이름의 백업이 없어요")]));
  }
  $("vault-go").addEventListener("click", () => c_({ op: "snapshot" }));
  $("vault-open").addEventListener("click", () => c_({ op: "folder", which: "vault" }));
  $("vault-form").addEventListener("submit", async (e) => { e.preventDefault(); try { found = (await api("/api/care", { op: "history", text: e.target.elements.text.value })).files; vault(); } catch (err) { say(err, "찾지 못했어요"); } });

  return { poll };
})();
