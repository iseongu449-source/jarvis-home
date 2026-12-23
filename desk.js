"use strict";
/* 공부방 · 주간 계획 · 글 작업대 · 자동화 · 파일 찾기 · 주간 리포트 (PC 쪽은 jarvis_desk.py).
   app.js 의 $, el, icon, api, toast, go, changed, option, NAMES 를 씀. 밖에서 온 글은 textContent 로만 넣음. */
const Desk = (() => {
  const SCREENS = ["study", "plan", "write", "auto", "files", "report"], DAYS = ["월", "화", "수", "목", "금", "토", "일"];
  const MODES = [["en", "영어로"], ["ko", "한국어로"], ["polish", "다듬기"], ["short", "요약"], ["easy", "쉽게 설명"]];
  let state = null, timer = 0, weekData = null, deck = "", tab = "cards", flipped = false, answers = {}, mode = "en", days = new Set([0, 1, 2, 3, 4]), found = null, looking = false;

  const button = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };
  const say = (e, text) => toast(e.detail || text);
  const post = async (body) => { const r = await api("/api/desk", body); if (!["files", "fileOpen"].includes(body.op)) await poll(); return r; };
  const time = (m) => m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ""}`;
  const dayOf = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
  const short = (iso) => { const d = dayOf(iso); return [DAYS[(d.getDay() + 6) % 7], `${d.getMonth() + 1}/${d.getDate()}`]; };
  const job = (kind) => state.jobs[kind][0];
  const busy = (kind) => !!job(kind) && job(kind).state === "run";

  async function poll() {
    clearTimeout(timer);
    if (!SCREENS.includes(screen) || document.hidden || (window.Remote && !Remote.base)) return;
    try {
      state = await api("/api/desk");
      if (screen === "report" && (!weekData || Date.now() - weekData.at > 60000)) weekData = { at: Date.now(), ...await api("/api/week") };
      render();
    } catch (e) { if (e instanceof TypeError && !/fetch/i.test(e.message)) Report.send(e.message, e.stack); }      // 연결 끊김은 app.js 가 알림
    timer = setTimeout(poll, state && Object.keys(state.jobs).some(busy) ? 1000 : 6000);
  }
  document.addEventListener("visibilitychange", poll);

  function render() { if (state) ({ study, plan, write, auto, files, report })[screen]?.(); }

  /* 하는 중·실패를 알리는 한 줄. 끝났으면 null */
  function waiting(kind, text) {
    const j = job(kind);
    if (!j || j.state === "done") return null;
    return el("p", j.state === "run" ? "wait" : "empty", j.state === "run" ? text : j.note);
  }

  /* ---------- 공부방 ---------- */
  function study() {
    const d = state.decks.find((x) => x.id === deck), wait = waiting("study", "자료를 읽고 요약, 문제, 카드를 만드는 중이에요 · 30초쯤");
    $("study-sum").textContent = state.due ? `오늘 복습할 카드 ${state.due}장` : state.decks.length ? "오늘 복습은 다 했어요" : "자료를 넣으면 요약, 문제, 암기 카드를 만들어요";
    $("study-form").hidden = !!d;
    $("study-go").disabled = busy("study");
    if (!changed("study", [state.decks, deck, tab, flipped, answers, wait && wait.textContent])) return;
    if (!d) {
      deck = "";
      $("study-body").replaceChildren(...(wait ? [wait] : []), el("div", "decks"));
      $("study-body").lastChild.replaceChildren(...state.decks.map((x) => {
        const b = button("glass", undefined, () => { deck = x.id; tab = x.due ? "cards" : "sum"; flipped = false; answers = {}; render(); });
        b.append(el("b", "", x.title), el("small", "", `카드 ${x.cards.length} · 문제 ${x.quiz.length}`), el("em", "", x.due ? `복습 ${x.due}장` : "복습 끝"));
        return b;
      }));
      return;
    }
    const tabs = el("div", "study-tabs"), body = el("div", "glass card");
    tabs.append(button("chip", "← 목록", () => { deck = ""; render(); }), ...[["sum", "요약"], ["cards", `카드 ${d.due}`], ["quiz", `문제 ${d.quiz.length}`]].map(([id, name]) => {
      const b = button("chip", name, () => { tab = id; flipped = false; render(); });
      b.setAttribute("aria-pressed", tab === id);
      return b;
    }), button("link", "지우기", () => { if (confirm(`‘${d.title}’ 자료를 지울까요? 되돌릴 수 없어요.`)) post({ op: "studyDelete", deck: d.id }).catch((e) => say(e, "지우지 못했어요")); }));
    if (tab === "sum") {
      const list = el("ul", "points");
      list.append(...d.points.map((p) => el("li", "", p)));
      body.append(el("h2", "", d.title), el("p", "out-text", d.summary), list);
      $("study-body").replaceChildren(tabs, body);
    } else if (tab === "cards") {
      const i = d.cards.findIndex((c) => c.due <= state.today), c = d.cards[i];
      if (!c) { body.append(el("p", "empty", d.cards.length ? "오늘 볼 카드를 다 봤어요. 잊을 때쯤 다시 나와요." : "카드가 없어요")); return $("study-body").replaceChildren(tabs, body); }
      const flash = button("glass flash", undefined, () => { flipped = !flipped; render(); }), keys = el("div", "flash-keys");
      flash.append(el("small", "", flipped ? "답" : "생각해 보고 누르세요"), el("span", "", flipped ? c.b : c.f));
      const rate = (ok) => () => { flipped = false; post({ op: "cardRate", deck: d.id, i, ok }).catch((e) => say(e, "저장하지 못했어요")); };
      if (flipped) keys.append(button("chip", "몰랐어요", rate(false)), button("talk", "알았어요", rate(true)));
      $("study-body").replaceChildren(tabs, flash, keys);
    } else {
      const done = Object.keys(answers).length, right = d.quiz.filter((q, n) => answers[n] === q.answer).length;
      $("study-body").replaceChildren(tabs, ...d.quiz.map((q, n) => {
        const box = el("article", "glass card quiz"), row = el("div", "choices");
        row.append(...q.choices.map((text, k) => {
          const b = button(answers[n] === undefined ? "" : k === q.answer ? "right" : k === answers[n] ? "wrong" : "", text, () => { answers = { ...answers, [n]: k }; render(); });
          b.disabled = answers[n] !== undefined;
          return b;
        }));
        box.append(el("h3", "", `${n + 1}. ${q.q}`), row);
        if (answers[n] !== undefined) box.append(el("p", "fine", (answers[n] === q.answer ? "맞았어요. " : `정답은 ${q.answer + 1}번이에요. `) + q.why));
        return box;
      }), ...(done && done === d.quiz.length ? [el("p", "out-text", `${d.quiz.length}문제 가운데 ${right}개 맞았어요.`), button("chip", "다시 풀기", () => { answers = {}; render(); })] : []));
    }
  }
  $("study-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await post({ op: "studyNew", text: $("study-text").value }); $("study-text").value = ""; } catch (err) { say(err, "시작하지 못했어요"); }
  });

  /* ---------- 주간 계획 ---------- */
  function plan() {
    const j = job("plan"), wait = waiting("plan", "할 일과 D-day 를 보고 일주일을 짜는 중이에요 · 20초쯤");
    $("plan-go").disabled = busy("plan");
    if (!changed("plan", j)) return;
    if (!j || wait) return $("plan-body").replaceChildren(wait || el("p", "empty", "‘계획 짜기’를 누르면 남은 할 일과 D-day 로 일주일을 나눠 줘요"));
    const week = el("div", "week"), all = [];
    week.append(...j.out.days.map((d, day) => {
      const box = el("article", "glass"), [name, date] = short(d.date), h = el("h3", "", `${name} `);
      h.append(el("small", "", date));
      box.append(h, ...d.items.map((it, i) => {
        const b = button("", it.text, () => add(day, i));
        b.append(el("small", "", it.added ? "할 일에 넣었어요" : `${time(it.min)} · ${it.why}`));
        b.disabled = it.added;
        if (!it.added) all.push([day, i]);
        return b;
      }), ...(d.items.length ? [] : [el("small", "fine", "쉬는 날")]));
      return box;
    }));
    async function add(day, i) { try { await post({ op: "planAdd", id: j.id, day, i }); } catch (e) { say(e, "넣지 못했어요"); throw e; } }
    const row = el("div", "row2");
    if (all.length) row.append(button("talk", `${all.length}개 모두 할 일에 넣기`, async (e) => { e.target.disabled = true; try { for (const [day, i] of all) await api("/api/desk", { op: "planAdd", id: j.id, day, i }); toast("모두 넣었어요"); } catch (err) { say(err, "넣지 못한 것이 있어요"); } poll(); }));
    $("plan-body").replaceChildren(el("p", "out-text", j.out.note), week, row);
  }
  $("plan-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    try { await post({ op: "planNew", hours: +f.hours.value, note: f.note.value }); } catch (err) { say(err, "시작하지 못했어요"); }
  });

  /* ---------- 글 작업대 ---------- */
  $("write-modes").replaceChildren(...MODES.map(([id, name]) => {
    const b = button("chip", name, () => { mode = id; document.querySelectorAll("#write-modes .chip").forEach((x) => x.setAttribute("aria-pressed", x === b)); });
    b.setAttribute("aria-pressed", id === mode);
    return b;
  }));
  function write() {
    const wait = waiting("write", "쓰는 중이에요"), j = job("write");
    $("write-go").disabled = busy("write");
    if (!changed("write", state.jobs.write)) return;
    const name = (id) => (MODES.find((m) => m[0] === id) || ["", ""])[1], cards = state.jobs.write.filter((x) => x.state === "done").map((x) => {
      const box = el("article", "glass card"), head = el("div", "title");
      head.append(el("h2", "", `${name(x.out.mode)} · ${x.title.slice(0, 24)}`), button("link", "복사", async () => { try { await navigator.clipboard.writeText(x.out.text); toast("복사했어요"); } catch (e) { toast("복사하지 못했어요. 글을 길게 눌러 골라 주세요"); } }),
        button("link", "지우기", () => post({ op: "jobDelete", kind: "write", id: x.id }).catch((e) => say(e, "지우지 못했어요"))));
      box.append(head, el("p", "out-text", x.out.text));
      return box;
    });
    $("write-body").replaceChildren(...(j && wait ? [wait] : []), ...cards);
  }
  $("write-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await post({ op: "writeNew", mode, text: $("write-text").value }); } catch (err) { say(err, "시작하지 못했어요"); }
  });

  /* ---------- 자동화 ---------- */
  const WHEN = { time: (w) => `${w.days.length === 7 ? "매일" : w.days.join() === "0,1,2,3,4" ? "평일" : w.days.join() === "5,6" ? "주말" : w.days.map((d) => DAYS[d]).join("·")} ${w.at}`, battery: (w) => `배터리가 ${w.n}% 로 줄면`, app: (w) => `${w.name} 을(를) 켜면`, dday: (w) => w.n ? `D-day ${w.n}일 전 아침 8시` : "D-day 당일 아침 8시" };
  $("rule-days").replaceChildren(...DAYS.map((name, n) => {
    const b = button("chip", name, () => { days.has(n) ? days.delete(n) : days.add(n); b.setAttribute("aria-pressed", days.has(n)); });
    b.setAttribute("aria-pressed", days.has(n));
    return b;
  }));
  function kind() {
    const k = $("rule-kind").value;
    $("rule-time").hidden = $("rule-days").hidden = k !== "time";
    $("rule-n").hidden = !["battery", "dday"].includes(k);
    $("rule-app").hidden = k !== "app";
    if (k === "battery") $("rule-n").value = 20;
    if (k === "dday") $("rule-n").value = 1;
  }
  $("rule-kind").addEventListener("change", kind);
  kind();
  function auto() {
    if (!changed("auto", state.rules)) return;
    $("rule-list").replaceChildren(...(state.rules.length ? state.rules.map((r) => {
      const row = option(WHEN[r.when.type](r.when), `“${r.text}”${r.at ? ` · 마지막 ${new Date(r.at * 1000).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}` : ""}`, r.on, () => post({ op: "ruleSwitch", id: r.id }).catch((e) => say(e, "바꾸지 못했어요")));
      row.append(button("chip", "지금 해 보기", () => post({ op: "ruleRun", id: r.id }).then(() => toast("자비스에게 시켰어요"), (e) => say(e, "하지 못했어요"))), button("chip danger", "지우기", () => post({ op: "ruleDelete", id: r.id }).catch((e) => say(e, "지우지 못했어요"))));
      return row;
    }) : [el("p", "empty", "아직 없어요. 예) 평일 07:00 · “브리핑 해 줘”")]));
  }
  $("rule-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const type = $("rule-kind").value, when = type === "time" ? { type, at: $("rule-time").value, days: [...days] } : type === "app" ? { type, name: $("rule-app").value } : { type, n: Math.round(+$("rule-n").value) };
    try { await post({ op: "ruleAdd", when, text: $("rule-text").value }); $("rule-text").value = ""; toast("자동화를 더했어요"); } catch (err) { say(err, "더하지 못했어요"); }
  });

  /* ---------- 파일 찾기 ---------- */
  const size = (n) => n < 0 ? "" : n < 1048576 ? `${Math.max(1, Math.round(n / 1024))}KB` : `${(n / 1048576).toFixed(1)}MB`;
  function files() {
    if (!changed("files", [found, looking])) return;
    if (looking || !found) return $("files-body").replaceChildren(el("p", looking ? "wait" : "empty", looking ? "찾는 중이에요" : "파일 이름의 일부를 적어 보세요. 예) 보고서 · 발표 pdf"));
    const list = el("ul", "files");
    list.append(...found.map((f) => {
      const li = el("li", "row"), what = el("span", "what", f.name), openIt = (folder) => api("/api/desk", { op: "fileOpen", path: f.path, folder }).then((r) => toast(r.message + (window.Remote ? " · 노트북 화면에서" : "")), (e) => say(e, "열지 못했어요"));
      what.append(el("small", "", f.folder));
      what.title = f.path;
      li.append(icon(f.dir ? "folder" : "doc"), what, el("span", "meta", [f.at ? new Date(f.at * 1000).toLocaleDateString("ko-KR", { year: "2-digit", month: "numeric", day: "numeric" }) : "", f.dir ? "" : size(f.size)].filter(Boolean).join(" · ")), button("chip", "열기", () => openIt(false)), button("chip", "폴더", () => openIt(true)));
      return li;
    }));
    $("files-body").replaceChildren(found.length ? list : el("p", "empty", "그런 이름의 파일을 찾지 못했어요. 낱말을 줄여 보세요"));
  }
  $("files-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    looking = true; files();
    try { found = (await post({ op: "files", text: e.target.elements.text.value })).files; } catch (err) { say(err, "찾지 못했어요"); }
    looking = false; files();
  });

  /* ---------- 주간 리포트 ---------- */
  function report() {
    const w = weekData, j = job("report"), wait = waiting("report", "일주일을 돌아보는 중이에요");
    $("report-go").disabled = busy("report");
    if (!w || !changed("report", [w, j])) return;
    const most = Math.max(60, ...w.days.map((d) => d.min)), top = Math.max(1, ...w.hours), diff = w.total - w.before;
    const nums = el("div", "nums");
    for (const [name, value, more] of [["이번 7일", time(w.total), w.before ? `지난 7일보다 ${time(Math.abs(diff))} ${diff >= 0 ? "많아요" : "적어요"}` : "지난주 기록은 없어요"], ["하루 평균", time(Math.round(w.total / 7)), ""], ["끝내거나 맡긴 일", `${w.did}개`, ""]]) {
      const box = el("article", "glass card");
      box.append(el("p", "", name), el("strong", "", value), el("p", "", more));
      nums.append(box);
    }
    const chart = el("div", "chart7"), left = el("article", "glass card"), right = el("article", "glass card"), hours = el("div", "hours"), x = el("div", "hours-x"), bars = el("div", "bars");
    chart.append(...w.days.map((d, n) => {
      const box = el("div", n === 6 ? "now" : ""), bar = el("i"), [name, date] = short(d.date);
      bar.style.height = `${Math.round(d.min / most * 150)}px`;
      box.title = `${date} ${time(d.min)}`;
      box.append(el("span", "", d.min ? time(d.min) : "–"), bar, el("span", "", n === 6 ? "오늘" : name));
      return box;
    }));
    hours.append(...w.hours.map((m, h) => { const i = el("i"); i.style.setProperty("--v", Math.round(m / top * 100)); i.title = `${h}시 ${time(m)}`; return i; }));
    const peak = w.hours.indexOf(Math.max(...w.hours));
    x.append(...["0시", "6시", "12시", "18시", "24시"].map((t) => el("span", "", t)));
    left.append(el("h2", "", "날마다 쓴 시간"), chart, el("h2", "", w.total ? `시간대 · ${peak}시쯤 가장 많이 써요` : "시간대"), hours, x);
    right.append(el("h2", "", "많이 쓴 프로그램"), bars);
    bars.append(...w.apps.map((a) => { const row = el("div", "bar"), head = el("p"), track = el("div"), fill = el("i"); head.append(el("span", "", a.name), el("b", "", time(a.min))); fill.style.width = `${Math.max(2, a.min / w.apps[0].min * 100)}%`; track.append(fill); row.append(head, track); return row; }));
    if (!w.apps.length) bars.append(el("p", "empty", "이번 주 기록이 없어요. ‘기록’에서 블랙박스를 켜 주세요"));
    const words = el("article", "glass card");
    words.append(el("h2", "", "자비스의 한마디"), wait || el("p", "out-text", j ? j.out.text : "‘돌아보기’를 누르면 잘한 점과 다음 주에 해 볼 것을 말해 줘요"));
    const grid = el("div", "report-grid");
    grid.append(left, right);
    $("report-body").replaceChildren(nums, words, grid);
  }
  $("report-go").addEventListener("click", () => post({ op: "reportNew" }).catch((e) => say(e, "시작하지 못했어요")));

  return { poll, SCREENS };
})();
