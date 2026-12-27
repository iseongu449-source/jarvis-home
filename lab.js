"use strict";
/* 홈의 기능 화면들: 기능 찾기, 레이더, 회의실, 비교 보드, 기록, 워룸, 화면 이어받기.
   app.js 다음에 읽히고(시작은 둘 다 읽힌 뒤), app.js 의 $, el, icon, api, toast, go, changed 를 씀. 밖에서 온 글은 textContent 로만 넣음. */

/* ---------- 다른 기기: 열쇠 대신 서명을 보냄 (http 에서는 브라우저의 암호 기능을 못 써서 직접 계산) ---------- */
const Sign = (() => {
  const K = [], H0 = [];
  for (let n = 2; K.length < 64; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (!prime) continue;
    const frac = (x) => (x - Math.floor(x)) * 4294967296 >>> 0;
    if (H0.length < 8) H0.push(frac(Math.sqrt(n)));
    K.push(frac(Math.cbrt(n)));
  }
  const rot = (x, n) => x >>> n | x << 32 - n;
  function sha256(bytes) {
    const size = (bytes.length + 9 + 63 >> 6) << 6, data = new Uint8Array(size), view = new DataView(data.buffer), h = H0.slice(), w = new Uint32Array(64);
    data.set(bytes);
    data[bytes.length] = 128;
    view.setUint32(size - 4, bytes.length * 8);
    for (let p = 0; p < size; p += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(p + i * 4);
      for (let i = 16; i < 64; i++) {
        const a = w[i - 15], b = w[i - 2];
        w[i] = w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ a >>> 3) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ b >>> 10);
      }
      let [a, b, c, d, e, f, g, x] = h;
      for (let i = 0; i < 64; i++) {
        const t = x + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + (e & f ^ ~e & g) + K[i] + w[i] | 0;
        const s = (rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + (a & b ^ a & c ^ b & c) | 0;
        x = g; g = f; f = e; e = d + t | 0; d = c; c = b; b = a; a = t + s | 0;
      }
      [a, b, c, d, e, f, g, x].forEach((v, i) => { h[i] = h[i] + v >>> 0; });
    }
    const out = new Uint8Array(32), end = new DataView(out.buffer);
    h.forEach((v, i) => end.setUint32(i * 4, v));
    return out;
  }
  const join = (a, b) => { const c = new Uint8Array(a.length + b.length); c.set(a); c.set(b, a.length); return c; };
  return (key, text) => {
    const enc = new TextEncoder(), k = new Uint8Array(64);
    k.set(enc.encode(key));                              // 열쇠는 32자라 64 바이트를 넘지 않음
    const inner = sha256(join(k.map((v) => v ^ 0x36), enc.encode(text)));
    return [...sha256(join(k.map((v) => v ^ 0x5c), inner))].map((v) => v.toString(16).padStart(2, "0")).join("");
  };
})();
window.JarvisSign = Sign;

const Lab = (() => {
  const SCREENS = ["lab", "radar", "council", "compare", "log", "link", "war"];
  const FAR = !!window.Remote || !["127.0.0.1", "localhost"].includes(location.hostname);
  const WHO = ["#c98a1b", "#1fa08f", "#9277e8", "#d9645a"];       // 색 구분 검사를 통과한 순서. 항목마다 고정
  const CAST = [["real", "현실주의자", "단점과 위험을 짚어요"], ["hope", "낙관론자", "가능성을 넓혀요"], ["doer", "실행가", "오늘 할 순서를 정해요"], ["chair", "총괄 자비스", "결론을 내려요"]];
  const KIND = { app: "프로그램", claude: "Claude", talk: "대화", memo: "기억", todo: "끝낸 일", jarvis: "자비스", lab: "회의·비교" };
  let state = null, timer = 0, picked = { council: "", compare: "" }, date = "", dayRows = null, filter = "main", off = new Set();

  const post = (body) => api("/api/lab", body);
  const say = (e, text) => toast(e.detail || text);
  const button = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };
  const ago = (t) => { const m = Math.max(0, Math.round((Date.now() / 1000 - t) / 60)); return m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`; };
  const mins = (s) => s < 60 ? `${s}초` : s < 3600 ? `${Math.round(s / 60)}분` : `${Math.floor(s / 3600)}시간 ${Math.round(s % 3600 / 60)}분`;
  const clock = (t) => new Date(t * 1000).toTimeString().slice(0, 5);

  /* 바깥 링크: PC 에서는 평소 쓰는 브라우저로, 다른 기기에서는 그 기기에서 */
  function link(url, text, cls) {
    if (!FAR) return button(cls, text, () => post({ op: "open", url }).catch((e) => say(e, "열지 못했어요")));
    const a = el("a", cls, text);
    if (/^https:\/\//.test(url)) a.href = url;
    a.target = "_blank"; a.rel = "noopener noreferrer";
    return a;
  }

  async function poll() {
    clearTimeout(timer);
    if (!SCREENS.includes(screen) || document.hidden || (window.Remote && !Remote.base)) return;
    if (screen === "lab") favorites();      // 이 기기의 기록이라 서버 답을 기다리지 않음
    try { state = await api("/api/lab"); render(); } catch (e) { /* 연결 끊김은 app.js 가 알림 */ }
    const busy = state && (state.radar.busy || (screen === "link" && state.widget && state.widget.open) || Object.values(state.jobs).some((v) => v.some((j) => j.state === "run")));
    timer = setTimeout(poll, busy ? 900 : 5000);
  }
  document.addEventListener("visibilitychange", poll);

  function render() {
    if (!state) return;
    ({ lab: hub, radar, council, compare, log, link: handoff })[screen]?.();
  }

  /* ---------- 기능 목록과 찾기 ---------- */
  const act = (name) => () => document.dispatchEvent(new CustomEvent("jarvis-act", { detail: name }));
  const focus = (id) => setTimeout(() => $(id).querySelector("input").focus(), 60);
  /* 맨 끝 숫자가 1 이면 PC 에서만, 2 면 PC 와 폰 앱에서 */
  /* 함께 쓰면 좋은 기능끼리: 뉴런 은하, 기능 목록, 화면 위의 '이어진 기능' 이 함께 씀 */
  const KIN = "voice-listen voice-council voice-memory know-study know-write know-files know-mission know-brain study-pomo study-dday study-plan plan-tasks plan-dday plan-report tasks-today tasks-pomo tasks-log mission-write mission-compare mission-files mission-projects compare-council compare-radar radar-brief radar-auto brief-today auto-mode auto-link mode-pomo mode-deck pomo-war war-dday war-tasks files-tidy files-projects tidy-vault tidy-care vault-care care-status status-deck status-control status-link control-permits control-enroll control-link permits-memory memory-brain brain-log log-report report-pomo link-capture capture-files council-write usage-report usage-status".split(" ").map((p) => p.split("-"));
  const kin = (id) => KIN.filter((p) => p.includes(id)).map((p) => ITEMS.find((i) => i.id === p[p[0] === id ? 1 : 0])).filter(Boolean);
  const ITEMS = [
    ["brain", "뉴런 은하", "문서·기능·기억·기록이 어떻게 이어지는지 한눈에 보는 3D 지도", "brain", "은하 우주 마인드맵 별자리 주제 별표 시간 여행 신경망 두뇌 시냅스 데이터베이스 맵 전체 지도 기억 기록 연결 관계 3차원", () => { go("brain"); }, "", 2],
    ["auto", "자동화 작업실", "말하듯 적으면 여러 단계 자동화를 만들어 줘요", "auto", "루틴 예약 매일 아침 자동 실행 규칙 알람 배터리 날씨 우산 워크플로", () => { go("auto"); }, "", 2],
    ["mode", "상황 모드", "수업·공부·발표·취침에 맞게 소리와 화면을 한 번에 바꿔요", "mode", "수업 모드 무음 방해 금지 프로필 와이파이 자동 전환 장면", () => { go("mode"); }, "", 2],
    ["care", "최적화 센터", "디스크 청소, 똑같은 파일, 메모리, 시작 프로그램을 돌봐요", "care", "최적화 청소 느려 용량 정리 중복 파일 임시 파일 배터리 그래프 속도", () => { go("care"); }, "", 2],
    ["tidy", "스마트 정리", "흩어진 다운로드 파일을 주제별로 정리해요 (되돌리기 가능)", "tidy", "다운로드 폴더 정리 분류 파일 옮기기", () => { go("tidy"); }, "", 2],
    ["vault", "타임머신", "문서를 날마다 백업하고 지난 모습을 되살려요", "vault", "백업 복구 복원 되돌리기 실수로 지운 파일 이전 버전", () => { go("vault"); }, "", 2],
    ["usage", "토큰 사용량", "Claude 토큰을 얼마나 썼는지 기간별·세션별로 봐요", "chart", "토큰 사용량 클로드 크레딧 비용 세션 대화 모델 통계 얼마나 썼지 캐시", () => { go("usage"); }, "", 2],
    ["mission", "미션 센터", "목표만 주면 여럿이 나눠 조사하고 써서 보고서나 PPT 파일로 완성해요", "mission", "보고서 레포트 발표 자료 피피티 ppt 파워포인트 워드 탐구 과제 조사 자동 작성 에이전트", () => { go("mission"); }, "", 2],
    ["know", "지식 창고", "내 한글·워드·PDF·PPT 를 읽어 두고 물으면 근거와 함께 답해요", "know", "문서 검색 내용 찾기 자료 질문 요약 어디 있었지 파일 속 내용 기억", () => { go("know"); focus("know-form"); }, "", 2],
    ["study", "공부방", "자료를 넣으면 요약, 문제, 암기 카드를 만들고 잊을 때쯤 다시 내줘요", "study", "플래시카드 퀴즈 시험 공부 복습 암기 외우기 정리 노트 필기 교과서 문제집", () => { go("study"); }, "", 2],
    ["plan", "주간 계획", "할 일과 D-day 를 보고 일주일 계획을 짜 줘요", "date", "플래너 스케줄 시간표 공부 계획 계획표 일정 나누기", () => { go("plan"); }, "", 2],
    ["write", "글 작업대", "번역, 다듬기, 요약, 쉽게 설명하기", "pen", "영어 번역기 맞춤법 교정 줄이기 에세이 자소서 문장 고치기 해석", () => { go("write"); }, "", 2],
    ["files", "파일 찾기", "노트북 전체에서 파일을 찾아 바로 열어요", "folder", "검색 문서 다운로드 어디 있지 한글 파일 pdf 열기 폴더", () => { go("files"); focus("files-form"); }, "", 2],
    ["report", "주간 리포트", "일주일 동안 쓴 시간과 습관을 그래프로 봐요", "chart", "통계 스크린타임 사용 시간 돌아보기 분석 그래프 이번 주", () => { go("report"); }, "", 2],
    ["radar", "정보 레이더", "관심 주제의 새 소식을 24시간 살피고 중요한 것만 골라 줘요", "radar", "뉴스 소식 알림 모니터링 감시 트렌드 이슈 속보 밤사이 관심사 주제 구독 입시 일정 정보 찾아 줘 요즘 무슨 일", () => go("radar"), "기본"],
    ["log", "기록 · 블랙박스", "전에 한 일, 본 창, 나눈 대화를 되감아 찾아요", "log", "타임라인 시간 여행 과거 예전 어제 지난주 며칠 전 그때 찾던 에러 해결 방법 다시 뭐 했지 얼마나 오래 썼지 사용 시간 스크린타임 히스토리 되돌아보기", () => go("log"), "기본"],
    ["council", "가상 회의실", "현실주의자·낙관론자·실행가가 토론하고 결론을 내려요", "council", "토론 고민 상담 아이디어 브레인스토밍 의견 조언 진로 기획 발표 주제 결정 못 하겠어 어떻게 할까 논쟁 관점 장단점", () => { go("council"); focus("council-form"); }],
    ["compare", "비교 보드", "웹을 조사해 표와 그래프로 비교해요", "compare", "비교 조사 추천 뭐가 더 나아 살까 구매 스펙 가격 장단점 제품 표 차트 그래프 크롤링 검색 vs 대결 고르기", () => { go("compare"); focus("compare-form"); }],
    ["war", "워룸", "남은 시간과 꼭 할 일 3가지만 남기고 집중해요", "war", "집중 모드 시험 기간 마감 데드라인 발표 전날 벼락치기 공부 타이머 방해 금지 방해 차단 디데이 카운트다운 초집중", () => go("war")],
    ["link", "폰 연결", "Claude 앱, 위젯, 홈 앱, 태블릿으로 자비스를 써요", "link", "위젯 안드로이드 원격 밖에서 외출 리모트 조종 부리기 클로드 앱 화면 이어받기 태블릿 휴대폰 핸드폰 폰 아이패드 넘기기 넘겨 줘 옮기기 핸드오프 동기화 미러링 다른 기기 침대 거실 qr", () => go("link")],
    ["voice", "자비스와 대화", "말하거나 글로 명령해요", "core", "음성 대화 채팅 명령 말하기 물어보기 파티클 마이크 챗봇", () => go("voice")],
    ["listen", "말하기 시작", "지금 바로 듣기를 시작해요", "mic", "음성 인식 듣기 마이크 켜기 부르기", act("voice"), "", 1],
    ["tasks", "할 일", "할 일 추가·완료·날짜 바꾸기, 달력", "tasks", "투두 todo 숙제 과제 수행평가 일정 달력 캘린더 마감 추가 체크리스트 계획 클래스룸", () => go("tasks")],
    ["pomo", "집중 타이머", "25분 집중, 5분 휴식", "tasks", "뽀모도로 포모도로 타이머 25분 공부 시간", () => go("tasks")],
    ["today", "오늘", "날씨, 지금 할 일, 최근 작업", "today", "홈 첫 화면 날씨 기온 비 우산 요약 대시보드", () => go("today")],
    ["deck", "빠른 조작", "소리·밝기·음악·창을 바로 바꿔요", "sound", "볼륨 음량 음소거 노래 다음 곡 멈춰 화면 밝게 어둡게 잠금 바탕화면", () => go("today")],
    ["dday", "D-day", "시험이나 약속까지 며칠 남았는지 봐요", "date", "디데이 시험 기말 중간 수능 모의고사 남은 날 카운트다운", () => { go("today"); $("dday-form").reset(); $("dday").showModal(); }],
    ["permits", "자비스 권한", "자비스가 할 수 있는 일을 켜고 꺼요", "control", "허용 금지 막기 파일 위치 클립보드 전원 보안", () => go("control")],
    ["memory", "기억", "자비스가 기억한 것을 보고 고쳐요", "memory", "메모 메모리 취향 기억해 잊어 노트 저장한 것", () => go("memory"), "", 2],
    ["projects", "프로젝트", "내가 만든 앱과 문서를 열어요", "apps", "내가 만든 것 앱 열기 폴더 파일 작품 실행", () => go("projects"), "", 2],
    ["status", "PC 와 연결 상태", "CPU·배터리·인터넷·자가 점검을 봐요", "pulse", "느려 성능 메모리 배터리 네트워크 와이파이 속도 연결 오류 점검 카카오 토큰", () => go("status")],
    ["control", "설정", "손동작, 바탕 화면 카드, 알림을 켜고 꺼요", "control", "제어 hud 위젯 숨기기 모션 설정 환경설정 옵션 켜기 끄기 스위치 손동작 제스처 카메라", () => go("control"), "", 2],
    ["capture", "화면 캡처", "홈을 닫고 화면을 저장해요", "capture", "스크린샷 캡쳐 사진 저장 화면 찍기", act("capture"), "", 1],
    ["brief", "지금 브리핑", "날씨와 할 일을 소리로 알려 줘요", "today", "아침 브리핑 읽어 줘 요약 알려 줘 오늘 일정 보고", act("briefNow")],
    ["enroll", "얼굴 등록", "잠금 화면을 내 얼굴로 풀어요", "face", "잠금 얼굴 인식 보안 face lock 로그인", act("enroll"), "", 1],
  ].filter((i) => !FAR || !i[7] || (i[7] === 2 && window.Remote)).map(([id, name, desc, ic, words, run, tag]) => ({ id, name, desc, ic, words, run, tag }));

  const flat = (s) => s.toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
  const grams = (s) => { const out = new Set(); for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2)); return out; };
  const END = /(하고|하는|할래|하기|해줘|해|싶어|싶은데|좀|이랑|랑|으로|로|에서|에|을|를|은|는|이|가|줘|거|것|기능)$/;
  for (const i of ITEMS) {
    i.keys = [i.name, ...i.words.split(" ")].map(flat).filter((w) => w.length > 1);
    i.all = grams(flat(i.name + i.words)); for (const g of grams(flat(i.desc))) i.all.add(g);
  }
  function score(item, text) {
    const q = flat(text);
    if (!q) return 0;
    if (flat(item.name).startsWith(q)) return 3;
    let best = 0;
    for (const word of text.split(/\s+/).map(flat).filter(Boolean)) {
      const w = word.length > 2 ? word.replace(END, "") || word : word;
      if (w.length < 2) continue;
      for (const k of item.keys) {
        if (k === w || k === word) best += 1.2;
        else if (k.includes(w) || w.includes(k)) best += .8 * Math.min(k.length, w.length) / Math.max(k.length, w.length) + .2;
        else continue;
        break;
      }
    }
    const g = grams(q);
    let hit = 0;
    for (const x of g) if (item.all.has(x)) hit++;
    return best + (g.size ? hit / g.size : 0) * .8;
  }
  const search = (text) => ITEMS.map((i) => [score(i, text), i]).filter(([s]) => s >= .45).sort((a, b) => b[0] - a[0]).slice(0, 6);

  let rows = [], at = 0, asked = 0, askTimer = 0;
  function show(text, extra) {
    const t = text.trim(), found = t ? (extra || search(t).map(([, i]) => i)) : ITEMS.slice(0, 7);
    rows = found.map((i) => ({ icon: i.ic, name: i.name, desc: i.desc, run: i.run }));
    if (t.length > 3) {
      const send = (kind, name, ic) => rows.push({ icon: ic, name: `“${t.length > 34 ? t.slice(0, 34) + "…" : t}”`, desc: name, own: true, run: () => { go(kind === "recall" ? "log" : kind); start(kind, t); } });
      send("council", "가상 회의실에서 토론하기", "council");
      send("compare", "웹에서 조사해 비교하기", "compare");
      send("recall", "지난 기록에서 되짚기", "log");
      rows.push({ icon: "core", name: `“${t.length > 34 ? t.slice(0, 34) + "…" : t}”`, desc: "자비스에게 시키기", own: true, run: () => { go("voice"); api("/api/command", { text: t, model: $("model").value }).then(() => toast("보냈어요"), () => toast("보내지 못했어요")); } });
    }
    at = 0;
    paint();
    const sure = t && !extra && (search(t)[0] || [0])[0] >= 1;
    $("find-note").textContent = !t ? "예) 시험 공부에 집중하고 싶어 · 어제 보던 페이지 · 뭐가 더 싼지 알아봐 줘" : "";
    clearTimeout(askTimer);
    if (t.length > 1 && !sure && !extra) {                 // 비슷한 말이 없으면 Claude 에게 어떤 기능인지 물어봄
      const mine = ++asked;
      $("find-note").textContent = "비슷한 기능을 찾는 중…";
      askTimer = setTimeout(async () => {
        try {
          const { ids } = await post({ op: "find", text: t.slice(0, 100), items: ITEMS.map((i) => [i.id, `${i.name} - ${i.desc}`.slice(0, 80)]) });
          if (mine !== asked || !$("find").open) return;
          if (ids.length) show(text, ids.map((id) => ITEMS.find((i) => i.id === id)));
          else $("find-note").textContent = rows.length > 4 ? "" : "꼭 맞는 기능이 없어요. 아래에서 자비스에게 바로 시킬 수 있어요";
        } catch (e) { if (mine === asked) $("find-note").textContent = ""; }
      }, 700);
    } else asked++;
  }
  function paint() {
    $("find-list").replaceChildren(...rows.map((r, i) => {
      const li = el("li", r.own && !(rows[i - 1] || {}).own && i ? "sep" : ""), text = el("div");
      li.setAttribute("role", "option"); li.id = "find-" + i;
      li.setAttribute("aria-selected", i === at);
      text.append(el("b", "", r.name), el("small", "", r.desc));
      li.append(icon(r.icon), text);
      li.addEventListener("click", () => run(i));
      li.addEventListener("pointermove", () => { if (at !== i) { at = i; mark(); } });
      return li;
    }));
    mark();
  }
  function mark() {
    [...$("find-list").children].forEach((li, i) => li.setAttribute("aria-selected", i === at));
    $("find-text").setAttribute("aria-activedescendant", rows.length ? "find-" + at : "");
    $("find-list").children[at]?.scrollIntoView({ block: "nearest" });
  }
  function run(i) { const r = rows[i]; if (r) { $("find").close(); r.run(); } }
  function open(text = "") { if ($("find").open) return; $("find-text").value = text; $("find").showModal(); show(text); $("find-text").focus(); }
  $("find-text").addEventListener("input", (e) => show(e.target.value));
  $("find-text").addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % Math.max(1, rows.length); mark(); }
  });
  $("find-form").addEventListener("submit", (e) => { e.preventDefault(); run(at); });
  $("find").addEventListener("click", (e) => e.target === $("find") && $("find").close());
  document.addEventListener("click", (e) => e.target.closest("[data-find]") && open());
  addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); } });

  function favorites() {
    const n = often(), top = ITEMS.filter((i) => n[i.id] > 2 && !RAIL.includes(i.id)).sort((a, b) => n[b.id] - n[a.id]).slice(0, 5);
    if (changed("often", top.map((i) => i.id))) {
      $("often").hidden = !top.length;
      $("often").replaceChildren(el("span", "fine", "자주 쓰는 기능"), ...top.map((i) => { const b = button("chip", undefined, i.run); b.append(icon(i.ic), el("span", "", i.name)); return b; }));
    }
  }

  function hub() {
    if (!changed("hub", [state.radar.on, state.timeline])) return;
    $("hub").replaceChildren(...ITEMS.filter((i) => !["today", "voice", "tasks", "log", "control", "listen", "pomo", "brief", "enroll", "deck", "dday", "permits"].includes(i.id)).map((i) => {      // 막대나 설정에 이미 있는 것은 뺌 (찾기에는 나옴)
      const b = button("glass tile", undefined, i.run), name = el("b", "", i.name);
      if (i.tag && (i.id === "radar" ? state.radar.on : state.timeline)) name.append(el("i", "", "늘 켜짐"));
      b.append(icon(i.ic), name, el("em", "", i.desc)); b.dataset.kin = i.id;
      return b;
    }));
  }

  /* ---------- 시작하기 ---------- */
  async function start(kind, text) {
    try {
      const { id } = await post({ op: kind, text });
      if (kind !== "recall") picked[kind] = id;
      poll();
      return true;
    } catch (e) { say(e, "시작하지 못했어요"); }
  }
  for (const kind of ["council", "compare", "recall"]) {
    $(kind + "-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = e.target.elements.text, text = input.value.trim();
      if (text && await start(kind, text)) input.value = "";
    });
  }
  function current(kind) { const all = state.jobs[kind]; return all.find((j) => j.id === picked[kind]) || all[0]; }
  function past(kind) {
    const all = state.jobs[kind], now = current(kind);
    if (!changed("past-" + kind, [all.map((j) => [j.id, j.state]), now && now.id])) return;
    $(kind + "-past").replaceChildren(...all.slice(0, 5).map((j) => {
      const b = button("chip", j.text.length > 14 ? j.text.slice(0, 14) + "…" : j.text, () => { picked[kind] = j.id; render(); });
      b.title = j.text;
      b.setAttribute("aria-pressed", j === now);
      return b;
    }));
  }
  function tools(kind, job) {
    const row = el("div", "row2");
    if (job.state === "run") row.append(button("chip", "멈추기", () => post({ op: "stop", kind }).then(poll)));
    else row.append(button("chip", "지우기", () => post({ op: "delete", kind, id: job.id }).then(poll)));
    return row;
  }

  /* ---------- 레이더 ---------- */
  function newsCard(c, big) {
    const b = button("glass", undefined, () => big && !FAR ? post({ op: "open", url: c.link }).catch((e) => say(e, "열지 못했어요")) : big ? window.open(c.link, "_blank", "noopener") : go("radar"));
    b.append(el("em", "", c.topic), el("b", "", c.head || c.title));
    if (big) b.append(el("p", "", c.why), el("small", "", `${c.source} · ${ago(c.at)}`));
    return b;
  }
  function news(cards) {
    if (!changed("t-news", cards)) return;
    $("t-news").hidden = !cards.length;
    $("t-news").replaceChildren(...cards.map((c) => newsCard(c)));
  }
  function radar() {
    const r = state.radar;
    $("r-sum").textContent = r.busy ? "새 소식을 읽는 중…" : r.problem || (r.checked ? `${ago(r.checked)}에 확인 · 모은 소식 ${r.items.length}개` : "곧 처음 확인해요");
    $("radar-on").setAttribute("aria-checked", r.on);
    $("radar-now").disabled = r.busy;
    if (changed("r-cards", [r.cards, r.busy])) $("r-cards").replaceChildren(...(r.cards.length ? r.cards.map((c) => newsCard(c, true)) : [el("p", r.busy ? "wait" : "empty", r.busy ? "중요한 소식을 고르는 중이에요" : "아직 고른 소식이 없어요. ‘지금 확인’을 눌러 보세요")]));
    if (changed("topics", r.topics)) $("topics").replaceChildren(...r.topics.map((t) => {
      const span = el("span", "topic", t), x = button("", "×", () => post({ op: "topicRemove", text: t }).then(poll));
      x.setAttribute("aria-label", `${t} 그만 살피기`);
      span.append(x);
      return span;
    }));
    if (changed("feed", r.items)) $("feed").replaceChildren(...(r.items.length ? r.items.slice(0, 40).map((i) => {
      const li = el("li", "row");
      li.append(el("i", "dot"), link(i.link, i.title, ""), el("span", "meta", `${i.source} · ${ago(i.at)}`));
      return li;
    }) : [el("li", "empty", "아직 없어요")]));
  }
  $("radar-now").addEventListener("click", () => post({ op: "radarNow" }).then(() => setTimeout(poll, 300)));
  $("radar-on").addEventListener("click", () => post({ op: "radar" }).then(poll));
  $("topic-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = e.target.elements.text;
    try { await post({ op: "topicAdd", text: input.value }); input.value = ""; setTimeout(poll, 300); } catch (err) { say(err, "추가하지 못했어요"); }
  });

  /* ---------- 회의실 ---------- */
  function council() {
    past("council");
    const job = current("council"), now = job && job.state === "run" ? job.note : "";
    if (changed("seats", now)) $("seats").replaceChildren(...CAST.map(([key, name, desc]) => {
      const d = el("div", `seat glass ${key}${key === now ? " on" : ""}`);
      d.append(el("b", "", name), el("small", "", desc));
      return d;
    }));
    if (changed("debate", job && [job.id, job.turns.length, job.state])) {
      const list = $("debate");
      list.replaceChildren();
      if (!job) list.append(el("li", "empty", "주제를 적으면 셋이 두 번씩 말하고, 자비스가 결론과 선택지를 정리해요."));
      else {
        const head = el("li", "empty", `주제: ${job.text}`);
        head.append(tools("council", job));
        list.append(head, ...job.turns.map((t) => { const li = el("li", t.who); li.append(el("b", "", t.name + (t.round === 2 ? " · 반론" : "")), document.createTextNode(t.text)); return li; }));
        if (job.state === "error") list.append(el("li", "empty", job.note));
        if (job.state === "run") list.lastChild.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }
    if (changed("chair", job && job.out)) {
      const out = job && job.out, box = $("chair");
      box.hidden = !out;
      if (!out) return;
      const list = el("ul", "options");
      list.append(...out.options.map((o, i) => { const li = el("li"); li.append(el("b", "", (i ? "" : "추천 · ") + o.title), el("p", "", o.why), el("small", "", "첫 단계: " + o.next)); return li; }));
      box.replaceChildren(el("h2", "", "총괄 자비스의 결론"), el("p", "", out.conclusion), list);
      if (out.open) box.append(el("p", "fine", "아직 모르는 것: " + out.open));
    }
  }

  /* ---------- 비교 보드 ---------- */
  function compare() {
    past("compare");
    const job = current("compare"), box = $("compare-out");
    if (!changed("compare", job && [job.id, job.state, [...off]])) return;
    if (!job) return box.replaceChildren(el("p", "empty", "비교하고 싶은 것을 말하듯 적어 주세요. 쓸 곳을 함께 적으면 더 잘 골라요."));
    if (!job.out) {
      const p = el("p", job.state === "run" ? "wait" : "empty", job.state === "run" ? `“${job.text}” ${job.note}…` : `“${job.text}” · ${job.note}`);
      return box.replaceChildren(p, tools("compare", job));
    }
    const out = job.out, dim = (i) => off.has(i) ? " off" : "";
    const paintWho = (n, i) => { n.style.setProperty("--who", WHO[i]); return n; };
    const cards = el("div", "vs");
    cards.append(...out.items.map((item, i) => {
      const a = paintWho(el("article", "glass card" + dim(i)), i), list = el("ul");
      list.append(...item.pros.map((x) => el("li", "", x)), ...item.cons.map((x) => el("li", "con", x)));
      a.append(el("h3", "", item.name), el("p", "", item.summary), list);
      return a;
    }));
    const parts = [el("h2", "", out.title), cards];
    const end = el("article", "glass card answer");
    end.append(el("h2", "", "자비스의 의견"), document.createTextNode(out.verdict));
    parts.splice(1, 0, end);
    if (out.axes.length >= 3) parts.push(charts(out, dim, paintWho));
    const names = [...new Set(out.items.flatMap((i) => Object.keys(i.specs)))];
    if (names.length) {
      const wrap = el("article", "glass card scroll"), table = el("table", "specs"), head = el("tr"), thead = el("thead"), body = el("tbody");
      head.append(el("th", "", "항목"), ...out.items.map((i) => el("th", "", i.name)));
      thead.append(head);
      body.append(...names.map((n) => { const tr = el("tr"); tr.append(el("th", "", n), ...out.items.map((i) => el("td", "", i.specs[n] || "–"))); return tr; }));
      table.append(thead, body); wrap.append(table); parts.push(wrap);
    }
    const src = el("article", "glass card");
    src.append(el("h2", "", "읽은 페이지"), ...out.sources.map((s) => link(s.url, s.title, "src")), el("p", "fine", `${ago(job.at)} 조사 · 점수는 읽은 내용을 바탕으로 Claude 가 매긴 것이에요. 사기 전에 가격은 다시 확인해 주세요.`), tools("compare", job));
    box.replaceChildren(...parts, src);
  }
  function charts(out, dim, paintWho) {
    const wrap = el("div", "charts"), left = el("article", "glass card"), right = el("article", "glass card"), legend = el("div", "legend"), read = el("p", "read", "점에 마우스를 올리면 점수가 보여요");
    legend.append(...out.items.map((item, i) => {
      const b = paintWho(button("", undefined, () => { off.has(i) ? off.delete(i) : off.size < out.items.length - 1 && off.add(i); compare(); }), i);
      b.className = off.has(i) ? "off" : "";
      b.setAttribute("aria-pressed", !off.has(i));
      b.append(el("i"), el("span", "", item.name));
      return b;
    }));
    const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), n = out.axes.length, R = 112;
    const make = (tag, attrs, cls) => { const x = document.createElementNS(NS, tag); for (const k in attrs) x.setAttribute(k, attrs[k]); if (cls) x.setAttribute("class", cls); svg.append(x); return x; };
    const spot = (k, r) => { const a = -Math.PI / 2 + k * 2 * Math.PI / n; return [Math.cos(a) * r, Math.sin(a) * r]; };
    svg.setAttribute("viewBox", "-215 -140 430 285"); svg.setAttribute("class", "spider"); svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "기준별 점수 레이더 차트. 같은 값이 옆 막대그래프에 숫자로 있어요");
    for (const s of [.25, .5, .75, 1]) make("polygon", { points: out.axes.map((_, k) => spot(k, R * s).join()).join(" ") }, "grid");
    out.axes.forEach((name, k) => {
      const [x, y] = spot(k, R), [tx, ty] = spot(k, R + 16);
      make("line", { x1: 0, y1: 0, x2: x, y2: y }, "grid");
      make("text", { x: tx, y: ty + 4, "text-anchor": Math.abs(tx) < 8 ? "middle" : tx > 0 ? "start" : "end" }).textContent = name;
    });
    const shown = out.items.map((item, i) => [item, i]).filter(([, i]) => !off.has(i));
    for (const [item, i] of shown) paintWho(make("polygon", { points: out.axes.map((a, k) => spot(k, R * item.scores[a] / 10).join()).join(" ") }, "item"), i);
    for (const [item, i] of shown) out.axes.forEach((a, k) => { const [cx, cy] = spot(k, R * item.scores[a] / 10); paintWho(make("circle", { cx, cy, r: 5 }), i); });
    out.axes.forEach((a, k) => {                         // 축 하나를 통째로 잡아 모두의 점수를 보여 줌
      const [x, y] = spot(k, R * .8), hit = make("circle", { cx: x, cy: y, r: 34 }, "hit"), tell = () => { read.textContent = `${a} · ` + out.items.map((i) => `${i.name} ${i.scores[a]}`).join(" / "); };
      hit.addEventListener("pointerenter", tell); hit.addEventListener("click", tell);
    });
    left.append(el("h2", "", "한눈에"), legend, svg, read);
    right.append(el("h2", "", "기준별 점수 (10점 만점)"), ...out.axes.map((a) => {
      const row = el("div", "axis"), bars = el("div");
      bars.append(...shown.map(([item, i]) => { const p = paintWho(el("p"), i), bar = el("i"); p.title = item.name; bar.style.width = item.scores[a] * 10 + "%"; p.append(bar, el("span", "", String(item.scores[a]))); return p; }));
      row.append(el("span", "", a), bars);
      return row;
    }));
    wrap.append(left, right);
    return wrap;
  }

  /* ---------- 기록 ---------- */
  const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  async function pickDay(d) {
    date = d;
    try { dayRows = await post({ op: "day", date: d }); } catch (e) { return say(e, "읽지 못했어요"); }
    log();
  }
  /* 코딩·파일 작업처럼 남겨 둘 만한 일 (jarvis_works.py). 누르면 결과·바뀐 파일·실행한 명령이 펼쳐짐 */
  function works() {
    const list = state.works || [];
    if (!changed("works", list)) return;
    const open = new Set([...$("works").querySelectorAll("details[open]")].map((d) => d.dataset.id));
    $("works-sum").textContent = list.length ? `최근 ${list.length}개` : "";
    $("works").replaceChildren(...list.map((w) => {
      const d = el("details", w.state === "error" ? "fail" : ""), s = el("summary"), when = new Date(w.t * 1000);
      d.dataset.id = w.id; d.open = open.has(w.id);
      s.append(el("time", "", `${when.getMonth() + 1}/${when.getDate()} ${clock(w.t)}`), el("b", "", w.said), el("small", "", [w.kind, w.state === "error" ? "실패" : "", mins(w.sec)].filter(Boolean).join(" · ")));
      d.append(s, el("p", "", w.summary));
      const part = (title, rows) => { if (!rows.length) return; const ul = el("ul"); ul.append(...rows); d.append(el("h3", "", title), ul); };
      part("바뀐 파일", [...w.files.map((f) => el("li", "", f)), ...(w.more ? [el("li", "", `그 밖에 ${w.more}개`)] : [])]);
      part("실행한 명령", w.commands.map((c) => { const li = el("li", c.ok === false ? "bad" : "", c.what + (c.ok === false ? " (실패)" : "")); li.append(el("code", "", c.run)); return li; }));
      if (w.tokens) d.append(el("p", "fine", `토큰: 입력 ${w.tokens.in.toLocaleString()} · 출력 ${w.tokens.out.toLocaleString()}`));
      return d;
    }));
    if (!list.length) $("works").append(el("p", "fine", "자비스에게 코딩이나 파일 작업을 시키면 여기에 남아요. 검색과 대답은 남기지 않아요."));
  }

  function log() {
    works();
    if (!date) { date = today(); pickDay(date); }
    const most = Math.max(60, ...state.days.map((d) => d.min));
    $("box-on").setAttribute("aria-checked", state.timeline);
    if (changed("film", [state.days, date])) {
      $("film").replaceChildren(...state.days.map((d) => {
        const b = button("", undefined, () => pickDay(d.date)), fill = el("i"), when = new Date(d.date + "T00:00");
        fill.style.height = d.min / most * 100 + "%";
        b.setAttribute("role", "tab"); b.setAttribute("aria-selected", d.date === date);
        b.append(fill, el("span", "", d.date === today() ? "오늘" : "일월화수목금토"[when.getDay()] + "요일"), el("b", "", `${when.getMonth() + 1}/${when.getDate()}`), el("small", "", d.min ? mins(d.min * 60) : d.count ? `${d.count}건` : "–"));
        return b;
      }));
      $("film").querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    const job = state.jobs.recall[0], out = $("recall-out");
    if (changed("recall", job && [job.id, job.state])) {
      out.hidden = !job;
      if (job) {
        out.replaceChildren(el("small", "", `“${job.text}”`), job.state === "run" ? el("p", "wait", "그때의 기록을 되짚는 중이에요") : document.createTextNode(job.out ? job.out.answer : job.note));
        if (job.out) out.append(el("small", "", job.out.from === job.out.to ? job.out.from : `${job.out.from} ~ ${job.out.to}`));
        if (job.state !== "run") out.append(tools("recall", job));
        if (job.out && job.out.from === job.out.to && job.out.from !== date) pickDay(job.out.from);   // 되감기: 그날로 이동
      }
    }
    if (!dayRows) return;
    $("day-name").textContent = new Date(date + "T00:00").toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" });
    $("l-sum").textContent = state.timeline ? "내가 한 일을 필름처럼 되감아 봐요" : "블랙박스가 꺼져 있어 새로 적지 않아요";
    if (!changed("day", [date, filter, dayRows])) return;
    const kinds = [["main", "주요"], ["all", "모두"], ...Object.entries(KIND).filter(([k]) => dayRows.rows.some((r) => r.kind === k))];
    $("day-filter").replaceChildren(...kinds.map(([k, name]) => { const b = button("chip", name, () => { filter = k; log(); }); b.setAttribute("aria-pressed", k === filter); return b; }));
    const list = dayRows.rows.filter((r) => filter === "all" || (filter === "main" ? r.kind !== "app" || r.sec >= 180 : r.kind === filter)).reverse();
    $("timeline").replaceChildren(...list.map((r) => {
      const li = el("li", r.state === "막힘" ? "fail" : r.kind === "app" ? "" : "done"), p = el("p", "", (r.who ? r.who + ": " : "") + r.text);
      if (r.title) p.append(el("small", "", r.title));
      li.append(el("time", "", clock(r.t)), el("i"), p, el("small", "", r.kind === "app" ? mins(r.sec) : [KIND[r.kind], r.state].filter(Boolean).join(" · ")));
      return li;
    }));
    if (!list.length) $("timeline").append(el("li", "empty", "이 날의 기록이 없어요"));
    const top = dayRows.totals.length ? dayRows.totals[0][1] : 1;
    $("day-bars").replaceChildren(...dayRows.totals.map(([name, sec]) => {
      const d = el("div", "bar"), p = el("p"), track = el("div"), fill = el("i");
      fill.style.width = sec / top * 100 + "%";
      p.append(el("span", "", name), el("b", "", mins(sec))); track.append(fill); d.append(p, track);
      return d;
    }));
    if (!dayRows.totals.length) $("day-bars").append(el("p", "fine", "아직 없어요"));
  }
  $("box-on").addEventListener("click", () => post({ op: "timeline" }).then(poll, (e) => say(e, "바꾸지 못했어요")));
  $("day-copy").addEventListener("click", () => {
    if (!dayRows || !dayRows.rows.length) return toast("이 날의 기록이 없어요");
    copy(`${$("day-name").textContent}\n` + dayRows.rows.map((r) => `${clock(r.t)}  ${r.who ? r.who + ": " : ""}${r.text}${r.title ? " - " + r.title : ""} (${r.kind === "app" ? mins(r.sec) : [KIND[r.kind], r.state].filter(Boolean).join(", ")})`).join("\n"));
  });
  $("day-delete").addEventListener("click", async () => {
    if (!confirm(`${date} 의 블랙박스 기록을 지울까요? 되돌릴 수 없어요.`)) return;
    try { await post({ op: "dayDelete", date }); pickDay(date); toast("지웠어요"); } catch (e) { say(e, "지우지 못했어요"); }
  });

  /* ---------- 워룸 ---------- */
  let warTimer = 0, wasWar = null;
  const localTime = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  /* 화면 꺼짐 막기: PC 는 자비스가 막고, 폰·태블릿은 워룸을 보고 있는 동안 브라우저가 막음 (https 에서만 됨) */
  let lock = null, stay = false;
  async function keep(on) {
    stay = on;
    if (!on) { if (lock && lock.release) lock.release().catch(() => 0); lock = null; return; }
    if (lock || !navigator.wakeLock || document.hidden) return;
    lock = {};
    try {
      const got = lock = await navigator.wakeLock.request("screen");
      got.addEventListener("release", () => { if (lock === got) lock = null; });
      if (!stay) keep(false);
    } catch { lock = null; }
  }
  const span = (s) => { const m = Math.floor(s / 60), h = Math.floor(m / 60); return h ? `${h}시간 ${m % 60}분` : `${m}분`; };
  /* jarvis_lab.focused 와 같은 셈: 쉬는 시간과 마감 뒤를 뺀 집중 시간(초) */
  function focused(w, a, b) {
    const work = w.work * 60, cycle = (w.work + w.rest) * 60;
    const upto = (t) => { const s = Math.max(0, Math.min(t, w.until || t) - w.since); return Math.floor(s / cycle) * work + Math.min(s % cycle, work); };
    return Math.max(0, upto(b) - upto(a));
  }
  /* 지난 워룸의 결과. 메모는 할 일로 옮기거나 지움 */
  function result(w) {
    const last = w.last;
    $("war-last").hidden = w.on || !last;
    if (w.on || !last || !changed("war-last", [last, w.today, w.week])) return;
    const done = last.top.filter((t) => t.done).length, list = el("ul"), memos = el("ul", "war-memos");
    const nums = el("div", "war-nums");
    for (const [name, value] of [["집중한 시간", span(last.focus)], ["끝낸 일", `${done} / ${last.top.length}`], ["오늘 모두", span(w.today)], ["최근 7일", span(w.week)]]) { const d = el("div"); d.append(el("strong", "", value), el("span", "fine", name)); nums.append(d); }
    list.append(...last.top.map((t) => { const li = el("li", t.done ? "done" : ""); li.append(el("span", "", `${t.done ? "✓" : "·"} ${t.text}`), el("span", "fine", t.sec >= 60 ? span(t.sec) : "")); return li; }));
    memos.append(...last.memo.map((text, i) => {
      const li = el("li"), away = () => post({ op: "warMemoDel", i }).then(soon, (e) => say(e, "지우지 못했어요"));
      li.append(el("span", "", text), button("chip", "할 일로", async (e) => { e.currentTarget.disabled = true; if (await Todo.send({ op: "add", text }, "할 일에 넣었어요")) away(); else soon(); }), button("chip", "지우기", away));
      return li;
    }));
    $("war-last").replaceChildren(el("p", "fine", "지난 워룸"), el("h2", "", last.title), nums, list, memos);
  }
  let beat = "50";
  document.querySelectorAll("#war-beat button").forEach((b) => b.addEventListener("click", () => {
    beat = b.dataset.beat;
    document.querySelectorAll("#war-beat button").forEach((x) => x.setAttribute("aria-pressed", x === b));
  }));
  function war(w) {
    const before = wasWar;
    wasWar = w.on;                                        // go 가 다시 여기로 들어오므로 먼저 적어 둠
    if (before === false && w.on && screen !== "war") return go("war", true);            // 음성이나 다른 기기에서 켬
    if (before && !w.on) $("war-form").elements.until.value = "";                        // 다음 워룸의 시각은 새로 채움
    if (before === null && w.on && screen === "today") return go("war", true);           // 켜 둔 채 홈을 다시 엶
    const live = screen === "war" && w.on;
    document.body.classList.toggle("war-room", live);
    if (!live) document.body.classList.remove("war-break");
    keep(live && w.awake);
    clearInterval(warTimer);
    if (screen !== "war") return;
    result(w);
    if (before && !w.on) $("war-last").scrollIntoView({ block: "end" });                 // 방금 끝냈으면 결과부터 보임
    $("war-form").hidden = w.on;
    $("war-live").hidden = !w.on;
    if (!w.on) { if (!$("war-form").elements.until.value) prefill(); return; }
    $("war-title").textContent = w.title;
    $("war-quiet").setAttribute("aria-checked", w.quiet);
    $("war-awake").setAttribute("aria-checked", w.awake);
    if (changed("war-memos", w.memo)) $("war-memos").replaceChildren(...w.memo.map((text, i) => { const li = el("li"), b = button("chip", "×", () => post({ op: "warMemoDel", i }).then(soon)); b.setAttribute("aria-label", "메모 지우기: " + text); li.append(el("span", "", text), b); return li; }));
    if (changed("war-top", [w.top, w.now])) $("war-top").replaceChildren(...w.top.map((t, i) => {
      const li = el("li", i === w.now ? "now" : ""), pick = button("glass pick", undefined, () => post({ op: "warPick", i }).then(soon, (e) => say(e, "바꾸지 못했어요"))), b = button("glass", undefined, () => post({ op: "warDone", i }).then(soon, (e) => say(e, "바꾸지 못했어요")));
      b.setAttribute("role", "checkbox"); b.setAttribute("aria-checked", t.done);
      b.append(el("span", "check", t.done ? "✓" : ""), el("span", "", t.text));
      pick.setAttribute("aria-pressed", i === w.now); pick.disabled = t.done;
      pick.append(el("span", "", i === w.now ? "하는 중" : "지금 하기"), el("span", "fine time"));
      li.append(b, pick);
      return li;
    }));
    const tick = () => {
      const now = Date.now() / 1000 + offset, left = w.until ? w.until - now : now - w.since, s = Math.max(0, Math.floor(left)), over = !!w.until && left <= 0;
      const work = w.work * 60, cycle = work + w.rest * 60, run = Math.max(0, now - w.since) % cycle, rested = !over && run >= work;
      const p = (n) => String(n).padStart(2, "0"), days = Math.floor(s / 86400);
      $("war-time").textContent = (days ? `${days}일 ` : "") + `${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
      $("war-time").classList.toggle("near", !!w.until && left < 3600);
      const rest = over ? "시간이 다 됐어요. 수고했어요!" : rested ? `쉬는 시간이에요 · ${Math.ceil((cycle - run) / 60)}분 뒤 다시 시작` : `${Math.ceil((work - run) / 60)}분 더 집중하고 ${w.rest}분 쉬어요`;
      document.body.classList.toggle("war-break", rested);
      $("war-ring").style.strokeDashoffset = over ? 0 : 100 - (rested ? (run - work) / (cycle - work) : run / work) * 100;
      const sum = `지금까지 ${span(focused(w, w.since, now))} 집중`;
      if ($("war-sum").textContent !== sum) $("war-sum").textContent = sum;
      document.querySelectorAll("#war-top .time").forEach((e, i) => { const t = w.top[i], n = t.sec + (i === w.now ? focused(w, w.from, now) : 0), text = n >= 60 ? span(n) : ""; if (e.textContent !== text) e.textContent = text; });
      if ($("war-rest").textContent !== rest) $("war-rest").textContent = rest;
    };
    tick();
    warTimer = setInterval(tick, 500);
  }
  function prefill() {
    const f = $("war-form").elements, h = (n) => new Date(Date.now() + n * 3600000), at = (day, hour) => { const d = new Date(); d.setDate(d.getDate() + day); d.setHours(hour, 0, 0, 0); return d; };
    f.until.value = localTime(h(3));
    $("war-quick").replaceChildren(...[["1시간", h(1)], ["3시간", h(3)], ["오늘 자정", at(1, 0)], ["내일 아침 8시", at(1, 8)]].map(([name, d]) => button("chip", name, () => { f.until.value = localTime(d); })));
    const top = data ? Todo.merged(data).filter(([, k]) => ["today", "tomorrow", "late"].includes(k)).sort((a, b) => (a[1] === "late") - (b[1] === "late")).slice(0, 3) : [];
    ["a", "b", "c"].forEach((k, i) => { f[k].value = top[i] ? top[i][0].title.slice(0, 80) : ""; });
  }
  $("war-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    try { await post({ op: "warOn", title: f.title.value, until: new Date(f.until.value).getTime() / 1000, beat, top: [f.a.value, f.b.value, f.c.value] }); soon(); } catch (err) { say(err, "켜지 못했어요"); }
  });
  $("war-off").addEventListener("click", () => post({ op: "warOff" }).then(soon));
  $("war-quiet").addEventListener("click", () => post({ op: "warQuiet" }).then(soon));
  $("war-awake").addEventListener("click", () => post({ op: "warAwake" }).then(soon));
  document.querySelectorAll("#war-live [data-more]").forEach((b) => b.addEventListener("click", () => post({ op: "warMore", text: b.dataset.more }).then(() => { toast(`${b.dataset.more} 늘렸어요`); soon(); }, (e) => say(e, "늘리지 못했어요"))));
  $("war-memo").addEventListener("submit", async (e) => {
    e.preventDefault();
    const box = e.target.elements.text;
    try { await post({ op: "warMemo", text: box.value }); box.value = ""; soon(); } catch (err) { say(err, "적지 못했어요"); }
  });
  $("war-focus").addEventListener("click", () => post({ op: "focus" }).then(() => toast("홈 뒤에 설정 창을 열었어요. ‘방해 금지’를 켜 주세요"), (e) => say(e, "열지 못했어요")));

  /* ---------- 화면 이어받기 ---------- */
  let voiceOn = false, heard = 0;
  function handoff() {
    const l = state.link, near = l.on && !FAR && Date.now() / 1000 + offset - l.seen < 12;
    $("link-sum").textContent = FAR ? "PC 와 이어져 있어요" : near ? "다른 기기와 이어졌어요" : "밖에서도 자비스를 써요";
    $("link-text").textContent = FAR ? window.Remote ? "노트북이 켜져 있으면 어디서든 이어져요." : `${clock(l.until)} 까지 이어져요. 화면을 바꾸면 PC 도 따라가요.` : l.on ? `${clock(l.until)} 에 저절로 끊겨요` : "켜면 QR 코드가 나와요. 인터넷이 없어도 돼요.";
    $("link-url").textContent = l.on && !FAR ? l.url.split("#")[0] : "";
    $("link-go").textContent = FAR ? (voiceOn ? "대답 소리 끄기" : "대답을 소리로 듣기") : l.on ? "끊기" : "다른 기기로 넘기기";
    phoneWidget(state.widget);
    const c = $("qr");
    c.hidden = !l.qr;
    if (l.qr && changed("qr", l.qr)) {
      const n = l.qr.length, pad = 3, ctx = c.getContext("2d");
      c.width = c.height = n + pad * 2;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = "#000";
      l.qr.forEach((row, y) => [...row].forEach((v, x) => v === "1" && ctx.fillRect(x + pad, y + pad, 1, 1)));
    }
  }
  /* 폰에서 연결을 누르면 숫자를 보여 주고, 같을 때만 허용 */
  function phoneWidget(w) {
    const ask = !!(w && w.code), app = w && w.app;
    $("widget-card").hidden = !ask;
    if (ask) {
      $("widget-title").textContent = (w.kind === "app" ? "폰의 홈 앱" : "홈 화면 위젯") + "이 연결을 부탁했어요";
      $("widget-text").textContent = "폰에 보이는 숫자와 똑같나요? 하나라도 다르면 ‘아니요’를 누르세요.";
      $("widget-code").textContent = w.code;
    }
    $("widget-state").textContent = !w ? "준비하는 중" : w.error ? w.error : w.linked ? (w.seen ? `마지막 명령 ${ago(w.seen)}` : "연결됨") : "연결 안 됨";
    $("app-state").textContent = !app ? "" : app.error ? app.error : app.linked ? (app.seen ? `마지막 사용 ${ago(app.seen)}` : "연결됨") : "연결 안 됨 · 폰에서 자비스 앱을 열면 시작해요";
    $("widget-off").hidden = !(w && w.linked);
    $("app-off").hidden = !(app && app.linked);
    const r = data && data.status ? data.status.remote : { on: false };
    $("phone").setAttribute("aria-checked", r.on);
    $("phone-text").textContent = r.on ? "켜져 있어요. 폰 Claude 앱 → Code 탭 → ‘자비스 (집 PC)’ 를 열고 말하듯 시키세요. 할 일, 소식, 회의, 비교, 파일 찾기까지 할 수 있어요."
      : "꺼져 있어요. 켜면 같은 계정의 폰 Claude 앱에서 이 PC 의 자비스에게 일을 시킬 수 있어요.";
  }
  const widgetDo = (op) => api("/api/widget", { op }).then(poll, (e) => say(e, "하지 못했어요"));
  $("widget-go").addEventListener("click", () => widgetDo("widgetAllow"));
  $("widget-no").addEventListener("click", () => widgetDo("widgetDeny"));
  $("widget-off").addEventListener("click", () => confirm("위젯 연결을 끊을까요? 다시 쓰려면 새로 연결해야 해요.") && widgetDo("widgetOff"));
  $("app-off").addEventListener("click", () => confirm("폰의 홈 앱 연결을 끊을까요? 인터넷 연결도 함께 닫혀요.") && widgetDo("appOff"));
  $("widget-no").addEventListener("click", () => widgetDo("widgetDeny"));

  $("link-go").addEventListener("click", async () => {
    if (FAR) {
      voiceOn = !voiceOn;
      if (voiceOn) { heard = Date.now() / 1000; speechSynthesis.speak(new SpeechSynthesisUtterance("이어서 들려 드릴게요")); }
      return handoff();
    }
    const on = !(state && state.link.on);
    if (on && !confirm("같은 와이파이의 기기에서 이 PC 의 자비스를 쓸 수 있게 할까요?\n\nQR 을 찍은 기기는 할 일을 보고 자비스에게 명령할 수 있어요. 카페나 학교 와이파이에서는 켜지 마세요.")) return;
    try { await api("/api/share", { on }); soon(); poll(); } catch (e) { say(e, "바꾸지 못했어요"); }
  });
  function talk(list) {                                  // 다른 기기에서 새 대답을 소리로
    const m = voiceOn && list[list.length - 1];
    if (!m || m.who === "me" || m.t <= heard) return;
    heard = m.t;
    const u = new SpeechSynthesisUtterance(m.text.slice(0, 400));
    u.lang = "ko-KR";
    speechSynthesis.speak(u);
  }

  const hear = () => { voiceOn = true; heard = Date.now() / 1000; };      // 말로 시켰으면 대답도 소리로
  return { SCREENS, FAR, poll, war, news, talk, hear, open, search, items: ITEMS, KIN, kin };
})();
window.Lab = Lab;
