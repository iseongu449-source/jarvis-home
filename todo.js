/* 할 일 화면: '할 일' 앱의 데이터를 보여 주고, 고치는 일은 앱에 명령으로 부탁함 (데이터 주인은 앱 하나).
   app.js 의 el · api · toast · taskRow 를 실행 중에 씀. 글자는 모두 textContent 로만 넣음. */
"use strict";

const Todo = (() => {
  const byId = (id) => document.getElementById(id);
  const L = window.Lib;                                   // 할 일 앱의 날짜 계산 (lib.js)
  const VIEWS = [["today", "오늘"], ["upcoming", "예정"], ["calendar", "캘린더"], ["all", "전체"], ["done", "완료"]];
  let view = "today", search = "", month = "", day = "", data = null, drawn = "", editing = null, subs = [], dragId = null;

  const today = () => L.fmt(new Date());
  const state = () => (L && data && data.todo && data.todo.data) || null;
  // 앱이 꺼져 있어도 읽은 목록이 있으면 누를 수 있음 (서버가 앱을 켜서 처리)
  const usable = () => !!(data && data.todo && data.todo.installed && state());
  const alive = () => !!(usable() && data.todo.alive);
  const connected = (d) => !!(L && d && d.todo && d.todo.data);
  const byDue = (a, b) => (a.date || "9999").localeCompare(b.date || "9999") || (a.order || 0) - (b.order || 0)
    || (a.time || "").localeCompare(b.time || "") || b.prio - a.prio;
  const keyOf = (date) => !date ? "none" : date < today() ? "late" : date === today() ? "today" : date === L.addDays(today(), 1) ? "tomorrow" : "later";
  const label = (d) => d === today() ? "오늘" : d === L.addDays(today(), 1) ? "내일" : d === L.addDays(today(), -1) ? "어제" : d.slice(5).replace("-", "/");
  const reminders = (d) => ((d.status && d.status.todos) || []).map((t) =>
    [{ reminder: t.id, source: "자비스", title: t.title, date: t.due.slice(0, 10) }, keyOf(t.due.slice(0, 10))]);
  const collected = (d, skip) => d.tasks.groups.flatMap((g) => g.items.map((i) => [i, g.key])).filter(([i]) => !skip.includes(i.source));
  const others = (d) => [...reminders(d), ...collected(d, ["할일앱", "클래스룸", "자비스"])];

  /* 오늘 화면용: 앱의 남은 일 + 다른 곳(자비스·MS To Do 등). 연결 전에는 모아 읽은 목록 */
  function merged(d) {
    if (!connected(d)) return L ? [...collected(d, ["자비스"]), ...reminders(d)] : collected(d, []);
    const mine = d.todo.data.todos.filter((t) => !t.done).sort(byDue)
      .map((t) => [{ id: t.id, source: t.list || "할 일", title: t.title, date: t.date }, keyOf(t.date)]);
    const order = { late: 0, today: 1, tomorrow: 2, later: 3, none: 4 };
    return [...mine, ...others(d)].sort((a, b) => order[a[1]] - order[b[1]]);
  }

  async function send(cmd, message, undo) {
    try {
      if (!alive()) toast("할 일 앱을 켜서 처리하고 있어요…");
      await api("/api/todo", cmd);
      soon();
      if (message) toast(message, undo && "되돌리기", undo);
      return true;
    } catch (e) {
      toast(e.message === "409" ? "할 일 앱을 켜지 못했어요. 잠시 뒤 다시 눌러 주세요" : "바꾸지 못했어요");
      return false;
    }
  }

  /* 할 일 하나를 완료로 (앱 · 자비스 알림) */
  async function remind(body, message, undo) {
    try {
      await api("/api/reminder", body);
      soon();
      toast(message, undo && "되돌리기", undo);
    } catch (e) { toast(e.detail || "바꾸지 못했어요"); }
  }
  function blocked(item) {
    if (["할일앱", "클래스룸"].includes(item.source) || item.id) toast("할 일 앱과 연결돼 있지 않아요", "다시 켜서 연결", restart);
    else toast(`${item.source} 의 할 일은 그 앱에서만 바꿀 수 있어요`);
  }
  function finish(item) {
    if (item.reminder) return remind({ op: "done", id: item.reminder }, "완료했어요", () => remind({ op: "undo", id: item.reminder }, "되돌렸어요"));
    const t = item.id && lookup(item.id);
    if (!t) return blocked(item);
    // 반복 일정은 앱이 다음 날짜로 넘기므로 되돌리기는 원래 날짜로 고치는 것
    send({ op: "toggle", id: t.id }, t.repeat && t.repeat !== "none" ? "완료했어요. 다음 일정으로 넘어가요" : "완료했어요",
      () => t.repeat && t.repeat !== "none" ? send(editCommand(t, {}), "되돌렸어요") : send({ op: "toggle", id: t.id }, "되돌렸어요"));
  }
  const lookup = (id) => latest && latest.todo && latest.todo.installed && latest.todo.data && latest.todo.data.todos.find((x) => x.id === id);

  let latest = null, picking = null;
  function pickDate(item) {
    if (!item.reminder && !(item.id && lookup(item.id))) return blocked(item);
    picking = item;
    byId("when-title").textContent = item.title;
    const day0 = today(), dow = new Date().getDay();
    const quick = [["오늘", day0], ["내일", L.addDays(day0, 1)], ["모레", L.addDays(day0, 2)],
      ["토요일", L.addDays(day0, (6 - dow + 7) % 7 || 7)], ["다음 주 월요일", L.addDays(day0, (8 - dow) % 7 || 7)], ["날짜 없음", ""]];
    byId("when-quick").replaceChildren(...quick.map(([name, date]) => button("chip", name, () => moveTo(date))));
    byId("when-form").elements.date.value = item.date || day0;
    byId("when").showModal();
  }
  function moveTo(date) {
    const item = picking, done = date ? `${label(date)}(으)로 옮겼어요` : "날짜를 지웠어요";
    byId("when").close();
    if (item.reminder) return remind({ op: "date", id: item.reminder, date }, done);
    const t = lookup(item.id);
    if (!t) return blocked(item);
    send(editCommand(t, { date }), done, () => send(editCommand(t, {}), "되돌렸어요"));
  }
  byId("when-form").addEventListener("submit", (e) => { e.preventDefault(); moveTo(e.target.elements.date.value); });
  byId("when").addEventListener("click", (e) => { if (e.target === byId("when")) byId("when").close(); });   // 바깥을 누르면 닫힘

  async function restart() {
    if (!confirm("할 일 앱을 껐다가 다시 켤까요?\n저장된 할 일은 그대로이고, 끄기 전에 한 번 복사해 둡니다.")) return;
    const b = byId("todo-restart");
    b.disabled = true;
    toast("할 일 앱을 다시 켜고 있어요…");
    try { toast((await api("/api/action", { name: "todoRestart" })).message); } catch (e) { toast("다시 켜지 못했어요"); }
    b.disabled = false;
  }
  byId("todo-restart").addEventListener("click", restart);

  const remove = (t) => send({ op: "del", id: t.id }, "삭제했어요", () => send({ op: "undo" }, "되돌렸어요"));
  const editCommand = (t, change) => ({ op: "edit", id: t.id, title: t.title, note: t.note || "", date: t.date || "", time: t.time || "",
    prio: t.prio || 0, repeat: t.repeat || "none", list: t.list || "", sub: t.sub || [], ...change });

  function button(cls, text, onClick, aria) {
    const b = el("button", cls, text);
    b.type = "button";
    if (aria) b.setAttribute("aria-label", aria);
    b.addEventListener("click", onClick);
    return b;
  }

  function icon(name, aria, onClick) {
    const b = button("icon-btn", undefined, onClick, aria);
    b.title = aria;
    const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), use = document.createElementNS(ns, "use");
    svg.setAttribute("class", "ic");
    use.setAttribute("href", "#i-" + name);
    svg.append(use);
    b.append(svg);
    return b;
  }

  function row(t) {
    const late = !t.done && t.date && (t.time ? `${t.date}T${t.time}` < `${today()}T${new Date().toTimeString().slice(0, 5)}` : t.date < today());
    const li = el("li", `task p${t.prio}${t.done ? " done" : ""}${late ? " late" : ""}`);
    const check = button("check", t.done ? "✓" : "", () => t.done ? send({ op: "toggle", id: t.id }, "다시 할 일로 옮겼어요") : finish(t), `완료: ${t.title}`);
    check.setAttribute("role", "checkbox");
    check.setAttribute("aria-checked", t.done ? "true" : "false");
    const body = button("body", undefined, () => openEdit(t));
    const meta = el("small");
    const chip = (text, cls) => text && meta.append(el("span", cls, text));
    if (t.date) chip(`${label(t.date)}${t.time ? " " + t.time : ""}`, "due");
    const d = !t.done && L.dday(t.date, today());
    if (d) chip(d.label, d.days < 0 ? "over" : d.days <= 3 ? "soon" : "");
    chip({ daily: "매일", weekly: "매주", monthly: "매월" }[t.repeat] && `반복 ${{ daily: "매일", weekly: "매주", monthly: "매월" }[t.repeat]}`);
    chip(t.list);
    (t.tags || []).forEach((g) => chip("#" + g));
    if (t.sub && t.sub.length) chip(`하위 ${t.sub.filter((s) => s.done).length}/${t.sub.length}`);
    if (t.pomos) chip(`집중 ${t.pomos}회`);
    if (t.note) chip("메모 있음");
    body.append(el("b", "", t.title), meta);
    li.append(check, body);
    if (!t.done) {
      li.append(icon("date", "날짜 바꾸기", () => pickDate({ id: t.id, title: t.title, date: t.date })));
      li.append(icon("timer", "이 할 일로 집중 시작", () => send({ op: "pomo", action: "start", id: t.id }, "집중 타이머를 시작해요")));
      li.draggable = true;
      li.addEventListener("dragstart", (e) => { dragId = t.id; e.dataTransfer.setData("text/plain", t.id); });
    }
    li.append(icon("trash", "삭제", () => remove(t)));
    if (!usable()) li.querySelectorAll("button").forEach((b) => { b.disabled = true; });
    return li;
  }

  function list(items, empty) {
    if (!items.length) return el("p", "empty", empty);
    const ul = el("ul");
    ul.append(...items.map(row));
    return ul;
  }

  function calendar(open) {
    const first = L.parse(month), y = first.getFullYear(), m = first.getMonth();
    const lead = first.getDay(), days = new Date(y, m + 1, 0).getDate();
    const head = el("div", "cal-head");
    const move = (n) => () => { const d = L.parse(month); d.setMonth(d.getMonth() + n); month = L.fmt(d); draw(true); };
    head.append(button("chip", "이전", move(-1)), el("b", "", `${y}년 ${m + 1}월`), button("chip", "다음", move(1)));
    const grid = el("div", "cal");
    grid.append(...["일", "월", "화", "수", "목", "금", "토"].map((d) => el("span", "dow", d)));
    for (let i = 0; i < Math.ceil((lead + days) / 7) * 7; i++) {
      const date = new Date(y, m, 1 - lead + i), key = L.fmt(date), ts = open.filter((t) => t.date === key).sort(byDue);
      const cell = button(`${date.getMonth() !== m ? "out " : ""}${key === today() ? "today " : ""}${key === day ? "sel" : ""}`,
        undefined, () => { day = key; draw(true); }, `${key} 할 일 ${ts.length}개`);
      cell.append(el("span", "", date.getDate()));
      if (ts.length) cell.append(el("em", "", ts[0].title));
      if (ts.length > 1) cell.append(el("em", "", `외 ${ts.length - 1}개`));
      cell.addEventListener("dragover", (e) => { e.preventDefault(); cell.classList.add("drop"); });
      cell.addEventListener("dragleave", () => cell.classList.remove("drop"));
      cell.addEventListener("drop", (e) => {
        e.preventDefault();
        cell.classList.remove("drop");
        const t = state().todos.find((x) => x.id === dragId);
        if (t) send(editCommand(t, { date: key }), `${label(key)}(으)로 옮겼어요`);
      });
      grid.append(cell);
    }
    return [head, grid, el("p", "group-head", `${day} 일정`), list(open.filter((t) => t.date === day).sort(byDue), "이 날은 일정이 없어요")];
  }

  function side(s) {
    const open = s ? s.todos.filter((t) => !t.done) : [];
    const count = { today: open.filter((t) => t.date && t.date <= today()).length, upcoming: open.filter((t) => t.date > today()).length, all: open.length };
    const nav = (key, name, n) => {
      const b = button("", undefined, () => { view = key; draw(true); });
      b.append(el("span", "", name), el("b", "", n || ""));
      if (view === key) b.setAttribute("aria-current", "true");
      return b;
    };
    byId("t-views").replaceChildren(...VIEWS.map(([k, n]) => nav(k, n, count[k])));
    byId("t-lists").replaceChildren(...(s ? s.lists : []).map((name) => {
      const line = el("div");
      const x = button("x", "×", () => confirm(`'${name}' 목록을 지울까요? 할 일은 남아요.`) && send({ op: "listRemove", name }, "목록을 지웠어요"), `${name} 목록 삭제`);
      x.disabled = !usable();
      line.append(nav("list:" + name, name, open.filter((t) => t.list === name).length), x);
      return line;
    }));
  }

  function pomodoro(s) {
    const p = (s && s.pomo) || { mode: "work", running: false, left: 1500, task: null };
    const left = p.running ? Math.max(0, Math.round((p.end - Date.now()) / 1000)) : p.left;
    const two = (n) => String(n).padStart(2, "0");
    byId("pomo-time").textContent = `${two(Math.floor(left / 60))}:${two(left % 60)}`;
    const task = s && s.todos.find((t) => t.id === p.task);
    byId("pomo-info").textContent = (p.mode === "work" ? "집중" : "휴식") + (task ? " · " + task.title : "");
    byId("pomo-go").textContent = p.running ? "일시정지" : "시작";
  }

  function draw(force) {
    if (!data) return;
    const s = state();
    if (!month && L) { month = today().slice(0, 7) + "-01"; day = today(); }
    pomodoro(s);
    const week = L ? new Set(Array.from({ length: 7 }, (_, i) => L.addDays(today(), -i))) : new Set();
    byId("t-at").textContent = s ? `오늘 완료 ${s.log.filter((d) => d === today()).length} · 최근 7일 ${s.log.filter((d) => week.has(d)).length}` : "읽기 전용 목록";
    const days = L && s ? Array.from({ length: 7 }, (_, i) => L.addDays(today(), i - 6)).map((d) => [d, s.log.filter((x) => x === d).length]) : [], most = Math.max(1, ...days.map((d) => d[1]));
    byId("t-week").parentNode.hidden = !days.length;
    if (changed("t-week", days)) byId("t-week").replaceChildren(...days.map(([d, n]) => {
      const li = el("li", d === today() ? "now" : ""), bar = el("i"), name = "일월화수목금토"[new Date(d + "T00:00").getDay()];
      bar.style.height = n ? Math.max(12, n / most * 100) + "%" : "2px";
      li.title = `${shortDate(d)} ${name}요일 · ${n}개`;
      const track = el("span", "track"); track.append(bar);
      li.append(el("b", "", n || ""), track, el("small", "", name));
      return li;
    }));
    byId("problems").textContent = data.tasks.problems.join("\n");

    const notice = !data.todo ? "자비스를 다시 켜면 할 일 앱과 연결돼요."
      : alive() ? ""
      : !data.todo.installed ? "할 일 앱에 연결 파일이 없어 읽기만 할 수 있어요."
      : !s ? "할 일 앱이 옛 버전으로 켜져 있거나 꺼져 있어요. 한 번 다시 켜면 여기서 추가·완료·날짜 변경을 할 수 있어요."
      : "할 일 앱이 꺼져 있어요. 무엇이든 누르면 자비스가 켜서 이어서 처리해요.";
    byId("t-notice-text").textContent = notice;
    byId("todo-restart").hidden = !data.todo || !data.todo.installed;
    byId("t-notice").hidden = !notice;
    for (const id of ["cls-sync", "t-input", "pomo-go", "pomo-reset"]) byId(id).disabled = !usable();
    byId("t-quick").querySelector("button").disabled = !usable();
    byId("t-newlist").querySelector("input").disabled = !usable();

    const sig = JSON.stringify([s && s.todos, s && s.lists, data.tasks.groups, data.status && data.status.todos, view, search, month, day, alive(), L && today()]);
    if (!force && sig === drawn) return;
    drawn = sig;
    side(s);

    const box = byId("t-content");
    const scroll = box.scrollTop;
    if (!s) {                                             // 연결 전: 모아 읽은 목록을 읽기 전용으로
      const rows = merged(data), names = { late: "기한 지남", today: "오늘", tomorrow: "내일", later: "예정", none: "기한 없음" };
      const nodes = Object.keys(names).filter((k) => rows.some((r) => r[1] === k)).flatMap((k) => {
        const mine = rows.filter((r) => r[1] === k), ul = el("ul");
        ul.append(...mine.map(([i]) => taskRow(i, k)));
        return [el("p", "group-head", `${names[k]} ${mine.length}`), ul];
      });
      box.replaceChildren(...(nodes.length ? nodes : [el("p", "empty", data.tasks.at ? "남은 일이 없어요" : "할 일을 읽는 중이에요…")]));
      return;
    }
    const q = search.toLowerCase();
    const match = (t) => !q || `${t.title} ${t.note} ${(t.tags || []).join(" ")}`.toLowerCase().includes(q);
    const open = s.todos.filter((t) => !t.done);
    if (view === "calendar" && !q) box.replaceChildren(...calendar(open));
    else {
      const items = s.todos.filter((t) => match(t) && (view === "done" ? t.done : !t.done
        && (view === "today" ? t.date && t.date <= today() : view === "upcoming" ? t.date > today()
          : view.startsWith("list:") ? t.list === view.slice(5) : true))).sort(byDue);
      const nodes = [list(items, view === "done" ? "완료한 일이 아직 없어요" : "할 일이 없어요")];
      const extra = others(data).filter(([i, k]) => (view === "all" || (view === "today" && (k === "today" || k === "late"))) && (!q || i.title.toLowerCase().includes(q)));
      if (extra.length) {
        const ul = el("ul");
        ul.append(...extra.map(([i, k]) => taskRow(i, k)));
        nodes.push(el("p", "group-head", "자비스 알림 · 다른 곳의 할 일"), ul);
      }
      box.replaceChildren(...nodes);
    }
    box.scrollTop = scroll;
  }

  /* ---------- 고치기 창 ---------- */
  function drawSubs() {
    byId("edit-subs").replaceChildren(...subs.map((s, i) => {
      const line = el("div"), done = el("input"), text = el("input");
      done.type = "checkbox"; done.checked = s.done; done.setAttribute("aria-label", "하위 작업 완료");
      done.addEventListener("change", () => { s.done = done.checked; });
      text.value = s.t; text.maxLength = 200; text.setAttribute("aria-label", "하위 작업");
      text.addEventListener("input", () => { s.t = text.value; });
      line.append(done, text, button("chip", "빼기", () => { subs.splice(i, 1); drawSubs(); }));
      return line;
    }));
  }

  function openEdit(t) {
    editing = t;
    subs = (t.sub || []).map((s) => ({ ...s }));
    const f = byId("edit-form").elements;
    f.title.value = t.title; f.note.value = t.note || ""; f.date.value = t.date || ""; f.time.value = t.time || "";
    f.prio.value = t.prio || 0; f.repeat.value = t.repeat || "none";
    f.list.replaceChildren(...["", ...state().lists].map((name) => {
      const o = el("option", "", name || "받은 편지함");
      o.value = name;
      return o;
    }));
    f.list.value = t.list || "";
    drawSubs();
    byId("edit").showModal();
  }

  byId("edit-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = byId("edit-form").elements, title = f.title.value.trim();
    if (!title) return;
    const ok = await send(editCommand(editing, { title, note: f.note.value, date: f.date.value, time: f.time.value,
      prio: +f.prio.value, repeat: f.repeat.value, list: f.list.value, sub: subs.filter((s) => s.t.trim()) }), "저장했어요");
    if (ok) byId("edit").close();
  });
  byId("edit-addsub").addEventListener("click", () => { subs.push({ t: "", done: false }); drawSubs(); byId("edit-subs").lastElementChild.querySelectorAll("input")[1].focus(); });
  byId("edit-cancel").addEventListener("click", () => byId("edit").close());
  byId("edit-del").addEventListener("click", () => { byId("edit").close(); remove(editing); });

  /* ---------- 추가 · 검색 · 타이머 ---------- */
  byId("t-quick").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = byId("t-input").value.trim();
    if (!text || !usable()) return;
    const date = view === "today" ? today() : view === "calendar" ? day : "";
    if (await send({ op: "add", text, date, list: view.startsWith("list:") ? view.slice(5) : "" }, "추가했어요")) byId("t-input").value = "";
  });
  byId("t-newlist").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = e.target.querySelector("input"), name = input.value.trim();
    if (name && await send({ op: "listAdd", name }, "목록을 만들었어요")) input.value = "";
  });
  byId("t-search").addEventListener("input", (e) => { search = e.target.value.trim(); draw(true); });
  byId("pomo-go").addEventListener("click", () => send({ op: "pomo", action: "toggle" }));
  byId("pomo-reset").addEventListener("click", () => send({ op: "pomo", action: "reset" }));
  byId("cls-sync").addEventListener("click", () => send({ op: "sync" }, "Classroom 을 동기화해요"));

  /* 아래에 더 있으면 끝을 흐리게 */
  const fade = () => {
    const b = byId("t-content");
    b.classList.toggle("more-below", b.scrollHeight - b.scrollTop - b.clientHeight > 4);
  };
  byId("t-content").addEventListener("scroll", fade);

  return { merged, connected, send, finish, pickDate, latest(d) { latest = d; }, render(d) { data = d; draw(false); fade(); } };
})();
