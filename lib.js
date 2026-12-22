// 화면과 무관한 순수 로직(날짜 계산, 빠른 추가 문장 해석). test.js로 검증한다.
(function (root) {
  const pad = n => String(n).padStart(2, "0");
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return fmt(d); };

  // 반복 일정의 다음 날짜. 매월은 말일을 넘지 않게 맞춘다(1/31 -> 2/28).
  function nextDate(s, repeat) {
    const d = parse(s);
    if (repeat === "daily") d.setDate(d.getDate() + 1);
    else if (repeat === "weekly") d.setDate(d.getDate() + 7);
    else if (repeat === "monthly") {
      const day = d.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + 1);
      d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    }
    return fmt(d);
  }

  const DOW = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 };
  const PRIO = { 높음: 3, 중간: 2, 낮음: 1, 1: 3, 2: 2, 3: 1 };

  // "내일 오후 3시 회의 #업무 !높음 매주" -> { title, date, time, prio, tags, repeat }
  function parseQuick(text, now = new Date()) {
    let t = " " + text + " ";
    const r = { title: "", date: "", time: "", prio: 0, tags: [], repeat: "none" };
    const today = fmt(now);
    // 패턴을 찾으면 문장에서 지우고 콜백을 실행한다
    const take = (re, fn) => { t = t.replace(re, (...m) => { fn(m); return " "; }); };

    take(/\s#(\S+)/g, m => r.tags.push(m[1]));
    take(/\s!(높음|중간|낮음|[123])(?=\s)/, m => { r.prio = PRIO[m[1]]; });
    take(/\s매(일|주|월)(?=\s)/, m => { r.repeat = { 일: "daily", 주: "weekly", 월: "monthly" }[m[1]]; });

    take(/\s(\d{4}-\d{2}-\d{2})(?=\s)/, m => { r.date = fmt(parse(m[1])) === m[1] ? m[1] : ""; }); // 2026-02-31 같은 없는 날짜는 무시
    take(/\s(\d{1,2})월\s*(\d{1,2})일/, m => {
      let d = new Date(now.getFullYear(), m[1] - 1, +m[2]);
      if (fmt(d) < today) d = new Date(now.getFullYear() + 1, m[1] - 1, +m[2]);
      r.date = fmt(d);
    });
    take(/\s(\d+)일\s*후/, m => { r.date = addDays(today, +m[1]); });
    take(/\s(오늘|내일|모레)(?=\s)/, m => { r.date = addDays(today, { 오늘: 0, 내일: 1, 모레: 2 }[m[1]]); });
    take(/\s(다음\s*주\s*)?([일월화수목금토])(?:요일|욜)/, m => {
      const cur = now.getDay(), dow = DOW[m[2]];
      if (m[1]) { // 다음 주(월요일 시작)의 해당 요일
        r.date = addDays(today, ((8 - cur) % 7 || 7) + (dow + 6) % 7);
      } else {
        r.date = addDays(today, (dow - cur + 7) % 7 || 7);
      }
    });

    take(/\s(\d{1,2}):(\d{2})(?=\s)/, m => { r.time = `${pad(m[1])}:${m[2]}`; });
    take(/\s(오전|오후)?\s*(\d{1,2})시(?:\s*(\d{1,2})분|\s*(반))?/, m => {
      let h = +m[2];
      if (m[1] === "오후" && h < 12) h += 12;
      else if (m[1] === "오전" && h === 12) h = 0;
      else if (!m[1] && h >= 1 && h <= 6) h += 12; // "3시"는 보통 오후 3시
      r.time = `${pad(h)}:${pad(m[4] ? 30 : m[3] || 0)}`;
    });

    if (r.time && !r.date) r.date = today;
    r.title = t.replace(/\s+/g, " ").trim();
    return r;
  }

  // ---------- Google Classroom ----------
  // Classroom의 마감 시각은 UTC라서 로컬 날짜/시간으로 바꾼다. 시간이 없으면 날짜만 쓴다.
  function dueLocal(dueDate, dueTime) {
    if (!dueDate) return { date: "", time: "" };
    const { year, month, day } = dueDate;
    if (!dueTime) return { date: `${year}-${pad(month)}-${pad(day)}`, time: "" };
    const d = new Date(Date.UTC(year, month - 1, day, dueTime.hours || 0, dueTime.minutes || 0));
    return { date: fmt(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
  }

  const TAGS = [
    ["수행평가", /수행\s*평가/], ["보고서", /보고서|레포트|리포트/], ["발표", /발표|PPT|피피티/i],
    ["글쓰기", /독후감|에세이|논술|서술형|감상문|소감문/], ["시험", /시험|퀴즈|(?<!수행)평가/],
  ];
  const tagsFor = text => TAGS.filter(([, re]) => re.test(text)).map(([tag]) => tag);

  // 가져온 과제를 할 일 목록에 합친다. 새 과제는 추가, 마감 변경은 갱신, 제출한 건 완료 처리.
  // 사용자가 지운 과제(S.ignored)와 30일 넘게 지난 과제는 다시 가져오지 않는다.
  function mergeClassroom(S, items, make, today) {
    const r = { added: 0, updated: 0, done: 0 };
    const ignored = new Set(S.ignored || []);
    const limit = addDays(today, -30);
    for (const it of items) {
      const due = `${it.date}T${it.time}`;
      const t = S.todos.find(x => x.src === it.key);
      if (t) {
        if (it.turnedIn && !t.done) { t.done = true; t.autoDone = true; r.done++; }
        else if (!it.turnedIn && t.done && t.autoDone) { t.done = false; t.autoDone = false; r.updated++; } // Classroom에서 제출 취소
        else if (!it.turnedIn && t.srcDue !== due) { Object.assign(t, { date: it.date, time: it.time, srcDue: due }); r.updated++; }
        continue;
      }
      if (it.turnedIn || ignored.has(it.key) || (it.date && it.date < limit)) continue;
      const tags = tagsFor(`${it.title} ${it.desc}`);
      if (!S.lists.includes("클래스룸")) S.lists.push("클래스룸");
      S.todos.push(make({
        title: `[${it.course}] ${it.title}`, date: it.date, time: it.time, list: "클래스룸",
        tags: [...tags, it.course.replace(/\s+/g, "")], prio: tags.includes("수행평가") || tags.includes("보고서") ? 3 : 0,
        note: [it.link, it.desc.slice(0, 300)].filter(Boolean).join("\n"), src: it.key, srcDue: due,
      }));
      r.added++;
    }
    return r;
  }

  // 마감까지 남은 날: "D-3", "D-day", 지나면 "D+2"
  function dday(date, today) {
    if (!date) return null;
    const days = Math.round((parse(date) - parse(today)) / 864e5);
    return { days, label: days === 0 ? "D-day" : days > 0 ? `D-${days}` : `D+${-days}` };
  }

  const Lib = { fmt, parse, addDays, nextDate, parseQuick, dueLocal, tagsFor, mergeClassroom, dday };
  if (typeof module !== "undefined") module.exports = Lib;
  else root.Lib = Lib;
})(this);
