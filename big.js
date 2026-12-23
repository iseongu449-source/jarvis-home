"use strict";
/* 미션 센터 · 지식 창고 (PC 쪽은 jarvis_mission.py, jarvis_know.py). app.js 의 $, el, icon, api, toast, changed 를 씀. 밖에서 온 글은 textContent 로만 넣음. */
const Big = (() => {
  const SIZE = [["short", "짧게"], ["normal", "보통"], ["long", "자세히"]], KIND = [["report", "보고서 (워드)"], ["slides", "발표 자료 (PPT)"]];
  const pick = { kind: "report", size: "normal", docs: true, ask: false };
  let mission = null, know = null, timer = 0, shown = "";

  const button = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };
  const say = (e, text) => toast(e.detail || text);
  const went = (p, text) => p.catch((e) => say(e, text));
  const sec = (s) => s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${s % 60}초`;
  const file = (path) => path.split("\\").pop();
  const day = (t) => new Date(t * 1000).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" });
  async function send(path, body) { const r = await api(path, body); await poll(); return r; }
  const m_ = (body) => send("/api/mission", body), k_ = (body) => send("/api/know", body);

  async function poll() {
    clearTimeout(timer);
    if (!["mission", "know"].includes(screen) || document.hidden || (window.Remote && !Remote.base)) return;
    const at = screen;
    try {
      if (at === "mission") { mission = await api("/api/mission"); missions(); } else { know = await api("/api/know"); knows(); }
    } catch (e) { if (e instanceof TypeError && !/fetch/i.test(e.message)) Report.send(e.message, e.stack); }      // 연결 끊김은 app.js 가 알림
    const busy = at === "mission" ? mission && mission.running : know && (know.left || know.jobs.some((j) => j.state === "run"));
    timer = setTimeout(poll, busy ? 1200 : 6000);
  }
  document.addEventListener("visibilitychange", poll);

  /* ---------- 미션 센터 ---------- */
  function choices() {
    const group = (key, list) => list.map(([id, name]) => { const b = button("chip", name, () => { pick[key] = id; choices(); }); b.setAttribute("aria-pressed", pick[key] === id); return b; });
    const flip = (key, name) => { const b = button("chip", name, () => { pick[key] = !pick[key]; choices(); }); b.setAttribute("aria-pressed", pick[key]); return b; };
    $("mission-kind").replaceChildren(el("span", "", "만들 것"), ...group("kind", KIND));
    $("mission-size").replaceChildren(el("span", "", "분량"), ...group("size", SIZE));
    $("mission-more").replaceChildren(flip("docs", "내 문서도 참고"), flip("ask", "계획을 먼저 보여 줘"));
  }
  choices();
  $("mission-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { shown = (await m_({ op: "new", text: $("mission-text").value, ...pick })).id; $("mission-text").value = ""; missions(); } catch (err) { say(err, "시작하지 못했어요"); }
  });

  function missions() {
    const all = mission.missions, m = all.find((x) => x.id === shown) || all[0], run = mission.running;
    $("mission-sum").textContent = run ? "여럿이 나눠 일하는 중이에요. 홈을 닫아도 계속해요" : "목표만 주면 기획, 조사, 작성, 검토를 나눠서 파일로 완성해요 · 2~8분";
    $("mission-go").disabled = !!run;
    if (changed("mission-past", [all.map((x) => [x.id, x.state, x.plan && x.plan.title]), m && m.id])) $("mission-past").replaceChildren(...all.slice(0, 6).map((x) => {
      const name = x.plan ? x.plan.title : x.goal, b = button("chip", name.length > 16 ? name.slice(0, 16) + "…" : name, () => { shown = x.id; missions(); });
      b.title = name;
      b.setAttribute("aria-pressed", x === m);
      return b;
    }));
    if (!changed("mission", m)) return;
    if (!m) return $("mission-body").replaceChildren(el("p", "empty", "예) 교실 이산화 탄소가 집중력에 미치는 영향 · 과학 시간 5분 발표"));
    const on = m.state === "run" || m.state === "stopping", card = el("article", "glass card"), head = el("div", "mission-head"), text = el("div"), track = el("ol", "track"), row = el("div", "row2");
    text.append(el("h2", "", m.plan ? m.plan.title : m.goal.slice(0, 80)), el("p", "", m.note || (m.state === "wait" ? "계획을 보고 괜찮으면 시작해 주세요" : m.state === "done" ? `${sec(m.took)} 걸렸어요` : m.state === "stopping" ? "하던 말만 마치고 멈춰요" : m.plan ? m.plan.angle : "목표를 읽고 있어요")));
    head.append(text, el("strong", "", `${m.pct}%`));
    track.append(...mission.stages.map(([key, name]) => el("li", m.done.includes(key) ? "done" : on && m.stage === key ? "now" : "", name)));
    card.append(head, track);
    if (m.crew.length) { const crew = el("ul", "crew"); crew.append(...m.crew.map((c) => { const li = el("li"); li.append(el("span", "", c.who), el("small", "", sec(c.sec))); return li; })); card.append(crew); }
    if (m.state === "run") row.append(button("chip", "멈추기", () => went(m_({ op: "stop", id: m.id }), "멈추지 못했어요")));
    if (m.state === "stop" && !run) row.append(button("talk", "이어서 하기", () => went(m_({ op: "go", id: m.id }), "시작하지 못했어요")));
    if (m.state === "wait") row.append(button("talk", "이대로 시작", () => went(m_({ op: "go", id: m.id }), "시작하지 못했어요")));
    if (!on) row.append(button("chip", "기록 지우기", () => { if (confirm("이 미션의 기록을 지울까요? 만든 파일은 그대로 남아요.")) { shown = ""; went(m_({ op: "delete", id: m.id }), "지우지 못했어요"); } }));
    row.style.marginTop = "18px";
    card.append(row);
    const out = [card], grid = el("div", "big-grid"), side = el("div", "stack");
    if (m.files.length) {
      const box = el("article", "glass card"), list = el("ul", "made");
      list.append(...m.files.map((path) => {
        const li = el("li", "row"), go = (folder) => api("/api/mission", { op: "open", id: m.id, path, folder }).then(() => toast(window.Remote ? "노트북 화면에 열었어요" : "열었어요"), (e) => say(e, "열지 못했어요"));
        li.append(icon("doc"), el("span", "what", file(path)), button("chip", "열기", () => go(false)), button("chip", "폴더", () => go(true)));
        return li;
      }));
      box.append(el("h2", "", "완성한 파일"), list, el("p", "fine", "초안이에요. 숫자와 출처를 확인하고 내 말로 고쳐서 쓰세요."));
      if (m.state === "done") box.append(change(m, "고쳐 달라고 하기. 예) 결론을 더 짧게, 예시를 우리 학교로", "고치기", (value) => ({ op: "change", text: value.text, part: value.part })));
      out.push(box);
    }
    if (m.plan) {
      const box = el("article", "glass card"), list = el("ol", "outline");
      list.append(...m.plan.parts.map((p, i) => { const li = el("li", i < m.written || m.done.includes("write") ? "done" : ""); li.append(el("b", "", p.title), el("small", "", p.point)); return li; }));
      box.append(el("h2", "", "차례"), list);
      if (m.state === "wait") box.append(change(m, "바꾸고 싶은 것. 예) 역사 부분은 빼고 실험을 넣어 줘", "다시 짜기", (value) => ({ op: "replan", text: value.text })));
      grid.append(box);
    }
    if (m.review) {
      const box = el("article", "glass card"), list = el("ul", "points");
      list.append(...m.review.issues.map((i) => el("li", "", `${i.part}번: ${i.what}${m.done.includes("fix") ? " → 고쳤어요" : ""}`)));
      box.append(el("h2", "", m.review.score === null ? "검토" : `검토 ${m.review.score}점`), el("p", "out-text", m.review.good), list);
      side.append(box);
    }
    if (m.sources.length || m.mine.length) {
      const box = el("article", "glass card"), list = el("ul", "fine-list");
      list.append(...m.mine.map((n) => { const li = el("li", "", n); li.append(el("small", "", " · 내 문서")); return li; }), ...m.sources.map((s) => {
        const li = el("li"), a = el("a", "", s.title);
        if (/^https?:\/\//.test(s.url)) a.href = s.url;
        a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = s.url;
        li.append(a, el("small", "", ` · 사실 ${s.n}개`));
        return li;
      }));
      box.append(el("h2", "", `찾아 읽은 자료 ${m.sources.length + m.mine.length}`), list);
      side.append(box);
    }
    if (side.childElementCount) grid.append(side);
    if (grid.childElementCount) out.push(grid);
    $("mission-body").replaceChildren(...out);
  }
  /* 말로 고치기: 어느 부분인지와 어떻게 */
  function change(m, hint, name, body) {
    const form = el("form", "change"), input = el("input", "field"), part = el("select", "field"), go = el("button", "talk", name);
    input.maxLength = 1000; input.required = true; input.placeholder = hint; input.setAttribute("aria-label", hint);
    part.append(new Option("전체", "0"), ...m.plan.parts.map((p, i) => new Option(`${i + 1}. ${p.title}`.slice(0, 24), i + 1)));
    part.setAttribute("aria-label", "고칠 부분");
    form.append(...(m.state === "done" ? [part] : []), input, go);
    form.addEventListener("submit", (e) => { e.preventDefault(); went(m_({ id: m.id, ...body({ text: input.value, part: +part.value }) }), "하지 못했어요"); });
    return form;
  }

  /* ---------- 지식 창고 ---------- */
  function knows() {
    const s = know.stats, busy = know.jobs.some((j) => j.state === "run");
    $("know-sum").textContent = know.left ? `문서를 읽는 중 · ${know.left}개 남음 · ${know.now}` : s.files ? `내 문서 ${s.files}개를 읽어 두었어요` : know.on ? "곧 문서를 읽기 시작해요" : "꺼져 있어요";
    $("know-go").disabled = busy;
    $("know-on").setAttribute("aria-checked", know.on);
    if (changed("know-nums", s)) $("know-nums").replaceChildren(...Object.entries(s.kinds).sort((a, b) => b[1] - a[1]).map(([name, n]) => el("span", "chip", `${name} ${n}`)), ...(s.bad ? [el("span", "chip", `못 읽음 ${s.bad} (그림뿐인 PDF 등)`)] : []));
    if (!changed("know", know.jobs)) return;
    $("know-body").replaceChildren(...(know.jobs.length ? know.jobs.map((j) => {
      const box = el("article", "glass card qa");
      box.append(el("h2", "", j.text));
      if (j.state !== "done") { box.append(el("p", j.state === "run" ? "wait" : "empty", j.state === "run" ? "문서를 뒤져 읽는 중이에요" : j.note)); return box; }
      box.append(el("p", "out-text", j.out.answer));
      if (j.out.sources.length) {
        const list = el("div", "cites");
        list.append(...j.out.sources.map((c) => {
          const d = el("details"), sum = el("summary");
          sum.append(el("b", "", `[${c.i}]`), el("span", "what", c.name), el("small", "fine", `${c.kind} · ${day(c.at)}`), button("chip", "열기", (e) => { e.preventDefault(); api("/api/know", { op: "open", path: c.path }).then(() => toast(window.Remote ? "노트북 화면에 열었어요" : "열었어요"), (err) => say(err, "열지 못했어요")); }));
          d.append(sum, el("p", "", c.text + "…"));
          return d;
        }));
        box.append(list);
      }
      return box;
    }) : [el("p", "empty", "예) 가우디 발표 대본에 나온 건축물이 뭐였지? · 지난 실험 보고서의 결론 알려 줘")]));
  }
  $("know-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = e.target.elements.text;
    try { await k_({ op: "ask", text: input.value }); input.value = ""; } catch (err) { say(err, "묻지 못했어요"); }
  });
  $("know-on").addEventListener("click", () => went(k_({ op: "switch" }), "바꾸지 못했어요"));
  $("know-again").addEventListener("click", () => went(k_({ op: "again" }).then(() => toast("바뀐 문서를 다시 읽어요")), "하지 못했어요"));
  $("know-clear").addEventListener("click", () => went(k_({ op: "clear" }), "지우지 못했어요"));
  $("know-forget").addEventListener("click", () => { if (confirm("읽어 둔 내용을 모두 지우고 지식 창고를 끌까요? 원래 문서는 그대로 있어요.")) went(k_({ op: "forget" }), "지우지 못했어요"); });

  return { poll };
})();
