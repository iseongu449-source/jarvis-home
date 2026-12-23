"use strict";
/* 자비스의 손: 말로 시킨 대로 홈을 스스로 조작함 (누르기, 적기, 고르기, 내리기, 뒤로, 모습 바꾸기).
   할 일은 음성 프로그램이 만들어 state.view.do 로 보냄. 이 PC 의 홈에서만 움직이고, 지우기·권한·연결 허용은 말로 누르지 않음(사람이 직접). */
const Hand = (() => {
  const NEVER = /삭제|지우|지워|비우|초기화|영구|허용|권한|승인|똑같아요|연결 ?끊|로그아웃|끄기$|종료|다시 켜|되돌리기|등록|복원|되살리|옮기기$|정리하기|청소/, flat = (s) => String(s).toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), trail = [];
  const root = () => document.querySelector("dialog[open]") || $(screen);
  const shown = (e) => e.offsetParent !== null && !e.disabled && !e.closest("[hidden]"), label = (e) => (e.getAttribute("aria-label") || (e.id && (document.querySelector(`label[for="${e.id}"]`) || {}).textContent) || e.placeholder || (e.matches("select") ? "" : e.innerText) || e.title || "").replace(/\s+/g, " ").trim();
  const all = (what) => [root(), document.querySelector(".rail")].flatMap((r) => [...r.querySelectorAll(what)]).filter(shown), PRESS = "button, a[href], summary, [role=switch], [role=checkbox], input[type=checkbox]", WRITE = "input:not([type]), input[type=text], input[type=search], input[type=date], textarea";
  const guarded = (e) => NEVER.test(label(e)) || e.closest("#permit-list, #link, .gate, #gate") !== null;
  /* 부른 이름과 가장 비슷한 것. 비슷하지 않으면 null */
  function find(list, name) {
    const q = flat(name).replace(/(버튼|단추|칸|메뉴|카드)$/, ""); if (!q) return null; let best = null, top = 0;
    for (const e of list) { const n = flat(label(e)); if (!n) continue; const s = n === q ? 10 : n.startsWith(q) ? 6 + q.length / n.length : n.includes(q) ? 4 + q.length / n.length : q.length > 2 && n.length > 1 && q.includes(n) ? 2 + n.length / q.length : 0; if (s > top) { top = s; best = e; } }
    return best;
  }
  async function reach(e) { e.scrollIntoView({ block: "nearest", behavior: "smooth" }); await wait(260); const r = e.getBoundingClientRect(); Nerve.reach(r.left + r.width / 2, r.top + r.height / 2); e.classList.add("handed"); await wait(520); e.classList.remove("handed"); }
  const DO = {
    async press(s) {
      const box = all("select").find((e) => [...e.options].some((o) => flat(o.textContent).includes(flat(s.text)))); const e = find(all(PRESS), s.text);
      if (!e && box) { await reach(box); box.value = [...box.options].find((o) => flat(o.textContent).includes(flat(s.text))).value; box.dispatchEvent(new Event("change", { bubbles: true })); return; }
      if (!e) return `‘${s.text}’ 을(를) 이 화면에서 찾지 못했어요`; if (guarded(e)) return `‘${label(e).slice(0, 24)}’ 은(는) 안전을 위해 직접 눌러 주세요`;
      await reach(e); e.click();
    },
    async type(s) {
      const list = all(WRITE), e = s.where ? find(list, s.where) || list[0] : list.find((x) => x === document.activeElement) || list[0]; if (!e) return "적을 칸이 없어요"; if (e.closest("#permit-list, #link, .gate")) return "이 칸은 직접 적어 주세요";
      await reach(e); e.focus(); e.value = String(s.text).slice(0, e.maxLength > 0 ? e.maxLength : 2000); e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true }));
      if (!s.send || e.id === "text") return; await wait(250); const go_ = [...(e.form || e.closest(".card, .glass") || root()).querySelectorAll("button.talk, button[type=submit]")].find(shown);
      if (go_ && guarded(go_)) return `‘${label(go_)}’ 은(는) 직접 눌러 주세요`; if (go_) { await reach(go_); go_.click(); } else if (e.form) e.form.requestSubmit();
    },
    async scroll(s) {
      const r = root(), box = [r, ...r.querySelectorAll("*")].filter((e) => e.scrollHeight > e.clientHeight + 30 && /auto|scroll/.test(getComputedStyle(e).overflowY) && shown(e)).sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0]; if (!box) return "더 내려갈 곳이 없어요";
      box.scrollTo({ top: s.to === "top" ? 0 : s.to === "bottom" ? box.scrollHeight : box.scrollTop + box.clientHeight * (s.to === "up" ? -.75 : .75), behavior: "smooth" });
    },
    async look(s) { const q = flat(s.text), one = CORES.find(([id, name]) => id === s.text || flat(name).includes(q) || q.includes(flat(name))); if (!one) return `‘${s.text}’ 모습은 없어요`; if (screen !== "voice") { go("voice"); await wait(700); } if (core && core.setLook(one[0])) { drawLooks(); core.shock(innerWidth / 2, innerHeight / 2); } },
    async back() { const d = document.querySelector("dialog[open]"); if (d) return void d.close(); trail.pop(); go(trail.pop() || "today"); },
    async open(s) { const i = Lab.search(s.text)[0]; if (!i) return `‘${s.text}’ 기능을 찾지 못했어요`; if (NEVER.test(i[1].name)) return "그 기능은 직접 열어 주세요"; i[1].run(); },
  };
  let busy = Promise.resolve();
  function run(steps) {
    if (Lab.FAR || window.Remote || !Array.isArray(steps)) return;      // 폰이나 다른 기기의 화면은 움직이지 않음
    busy = busy.then(async () => { for (const s of steps.slice(0, 6)) { if (!s || !DO[s.op]) continue; const no = await DO[s.op](s); if (no) return toast(no); await wait(450); } }).catch((e) => Report.send(e.message, e.stack));
    return busy;
  }
  /* 자비스가 무엇을 누를 수 있는지 알도록, 말을 듣기 시작할 때 지금 화면의 이름들만 이 PC 안에 알려 줌 */
  function tell() {
    if (Lab.FAR || window.Remote) return; const names = (what, n) => [...new Set(all(what).filter((e) => !guarded(e)).map((e) => label(e).slice(0, 40)).filter(Boolean))].slice(0, n);
    api("/api/seen", { screen, press: names(PRESS, 60), write: names(WRITE, 12) }).catch(() => {});
  }
  const moved = (name) => { if (trail[trail.length - 1] !== name) trail.push(name); if (trail.length > 20) trail.shift(); };
  return { run, tell, moved, find: (name) => { const e = find(all(PRESS), name); return e && label(e); } };
})();
