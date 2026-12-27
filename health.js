"use strict";

/* 건강 (jarvis_health.py). 계산은 노트북이 하고 여기서는 카드와 14일 막대만 그림. 건강 기록은 이 PC 화면에만 */
const Health = (() => {
  const far = !!window.Remote || Lab.FAR;
  if (far) document.querySelector('.rail [data-go="health"]').hidden = true;
  let timer = 0, drawn = "";

  function draw(got) {
    const text = JSON.stringify(got);
    if (text === drawn) return;
    drawn = text;
    $("health-when").textContent = got.updated ? `${new Date(got.updated * 1000).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}에 받음` : "아직 받은 기록이 없어요";
    $("health-guide").hidden = got.cards.length > 0;
    $("health-cards").replaceChildren(...got.cards.map((c) => {
      const card = el("article", "glass card");
      card.append(el("h2", "", c.title), el("strong", "health-value", c.value), el("p", "fine", c.sub));
      const top = Math.max(0, ...c.bars.filter((v) => v !== null));
      if (top) {
        const graph = el("div", "health-bars");
        graph.setAttribute("role", "img");
        graph.setAttribute("aria-label", `${c.title} 최근 14일: ${c.bars.map((v) => v === null ? "없음" : v.toLocaleString()).join(", ")}`);
        graph.append(...c.bars.map((v) => { const bar = el("i"); bar.style.height = `${v === null ? 0 : Math.max(4, v / top * 100)}%`; return bar; }));
        card.append(graph);
      }
      return card;
    }));
  }

  async function poll() {
    clearTimeout(timer);
    if (screen !== "health" || document.hidden || far) return;
    try { draw(await api("/api/health")); }
    catch (e) { if (e instanceof TypeError && !/fetch/i.test(e.message)) Report.send(e.message, e.stack); }      // 연결 끊김은 app.js 가 알림
    timer = setTimeout(poll, 30000);
  }
  document.addEventListener("visibilitychange", poll);
  return { poll };
})();
