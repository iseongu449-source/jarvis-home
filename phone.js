"use strict";
/* 폰 앱에서만 쓰는 부분: PC 와 짝짓기, PC 의 지금 주소 찾기, 폰 마이크로 말하기. app.js 보다 먼저 읽힘.
   암호 함수(Box)는 위젯과 같은 코드 (crypto.js, build_phone.py 가 widget.js 에서 뽑아 만듦). */
window.Remote = (() => {
  const MAIL = "https://ntfy.sh/", $ = (id) => document.getElementById(id);
  const get = (k) => { try { return JSON.parse(localStorage.getItem("jarvis-" + k)); } catch (e) { return null; } };
  const set = (k, v) => localStorage.setItem("jarvis-" + k, JSON.stringify(v));
  const found = location.hash.match(/^#(jv[0-9a-f]{28})\.([0-9a-f]{64})$/);
  if (found) {
    const old = get("pc");
    if (!old || old.room !== found[1] || old.key !== found[2]) { set("pc", { room: found[1], key: found[2] }); localStorage.removeItem("jarvis-key"); }
  }
  if (location.hash) history.replaceState(null, "", location.pathname);
  const pc = get("pc");
  const App = window.JarvisApp;                          // 자비스 안드로이드 앱 안에서 열렸을 때만 있음
  const share = () => { if (App && remote.key) App.link(JSON.stringify({ room: pc.room, key: remote.key })); };      // 홈 화면 위젯도 같은 열쇠로 읽게
  const remote = { base: "", key: get("key") || "", start, find, listen };
  let begin = null, finding = null;

  function show(title, text, code, label, run) {
    $("gate").hidden = false;
    $("gate-title").textContent = title;
    $("gate-text").textContent = text;
    $("gate-code").textContent = code || "";
    $("gate-go").hidden = !label;
    $("gate-go").textContent = label || "";
    $("gate-go").onclick = run || null;
  }

  function pair() {                                      // 이 폰만의 열쇠 쌍. 비밀 쪽은 폰 밖으로 나가지 않음
    let mine = get("pair");
    if (!mine) {
      const secret = crypto.getRandomValues(new Uint8Array(32));
      mine = { secret: Box.hex(secret), open: Box.hex(Box.x25519(secret, Uint8Array.of(9, ...new Array(31).fill(0)))) };
      set("pair", mine);
    }
    const open = Box.unhex(mine.open), theirs = Box.unhex(pc.key);
    return { open, key: Box.hex(Box.sha(Box.utf8("jarvis-app-1"), Box.x25519(Box.unhex(mine.secret), theirs), open, theirs)),
      code: String(BigInt("0x" + Box.hex(Box.sha(Box.utf8("code"), open, theirs).slice(0, 8))) % 10n ** 12n).padStart(12, "0").replace(/(.{4})(?=.)/g, "$1 ") };
  }

  async function address(key) {
    const open = (text) => text.trim().split(".").map((part) => Box.unseal(Box.unhex(key), "home", part)).find(Boolean) || null;      // 이은 기기마다 한 조각씩
    const mail = async () => { const line = (await (await fetch(`${MAIL}${pc.room}-home/json?poll=1&since=latest`, { signal: AbortSignal.timeout(10000) })).text()).trim().split("\n").pop(); return line ? open(String(JSON.parse(line).message)) : null; };
    const note = async () => { const r = await fetch(`./home.txt?t=${Math.floor(Date.now() / 20000)}`, { cache: "no-store", signal: AbortSignal.timeout(10000) }); return r.ok ? open(await r.text()) : null; };      // ntfy 가 막혔을 때 노트북이 남기는 곳
    const got = (await Promise.all([mail().catch(() => null), note().catch(() => null)])).filter(Boolean).sort((a, b) => b.t - a.t)[0];
    return got && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(got.url) ? got.url : "";
  }

  async function waiting() {
    const r = await fetch(`${MAIL}${pc.room}-pair/json?poll=1&since=latest`, { signal: AbortSignal.timeout(10000) });
    const line = (await r.text()).trim().split("\n").pop(), got = line ? JSON.parse(JSON.parse(line).message) : {};
    return Date.now() / 1000 - got.t < 43200 && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(got.url) ? got.url : "";
  }

  /* PC 를 다시 켜면 주소가 바뀌므로, 연결이 안 되면 다시 찾음 */
  function find() {
    finding = finding || address(remote.key).then((url) => { if (url) remote.base = url; return !!url; }, () => false).finally(() => { setTimeout(() => { finding = null; }, 5000); });
    return finding;
  }

  async function ask() {
    const me = pair();
    show("노트북과 연결", "노트북을 찾는 중이에요. 노트북 화면에 숫자가 저절로 떠요.", me.code, "다시 시작", ask);
    const until = Date.now() + 360000;
    let told = "";
    clearInterval(ask.timer);
    ask.timer = setInterval(async () => {
      if (Date.now() > until) { clearInterval(ask.timer); $("gate-text").textContent = "시간이 지났어요. 노트북이 켜져 있는지 보고 다시 시작을 눌러 주세요."; return; }
      const url = await address(me.key).catch(() => "");
      if (remote.key) return;
      if (!url) {                                        // 아직 허용 전: 노트북이 기다리는 주소를 찾아 이 폰의 공개 열쇠를 전함
        const at = await waiting().catch(() => "");
        if (at && at !== told) await fetch(at + "/api/pair", { method: "POST", body: JSON.stringify({ key: Box.to64(me.open) }) }).then((r) => { if (r.ok) { told = at; $("gate-text").textContent = "노트북에 숫자가 떴어요. 똑같으면 노트북에서 허용을 누르세요."; } }, () => {});
        return;
      }
      clearInterval(ask.timer);
      remote.key = me.key; remote.base = url;
      set("key", me.key);
      share();
      $("gate").hidden = true;
      begin();
    }, 4000);
  }

  async function start(run) {
    begin = run;
    if (!pc) return show("자비스 홈", "폰 위젯의 큰 글씨나 ‘홈 열기’를 눌러 한 번 열어 주세요.");
    if (!remote.key) return ask();
    share();
    if ($("gate").hidden) show("자비스 홈", "노트북을 찾는 중이에요…");
    clearTimeout(start.again);
    if (!await find()) {
      show("노트북을 찾는 중이에요", "노트북이 켜지면 저절로 이어져요. 방금 켰다면 1분쯤 걸려요.", "", "지금 찾기", () => start(run));
      start.again = setTimeout(() => start(run), 12000);
      const again = document.createElement("button");
      again.className = "link"; again.textContent = "새로 연결하기";
      again.onclick = () => { clearTimeout(start.again); localStorage.removeItem("jarvis-key"); remote.key = ""; ask(); };
      $("gate-text").append(document.createElement("br"), again);
      return;
    }
    $("gate").hidden = true;
    run();
  }

  /* 말하기: PC 가 아니라 이 폰의 마이크로 듣고 글로 보냄 */
  function listen(done, fail) {
    if (App) {
      window.JarvisHeard = (text) => (text ? done(text) : fail("말씀이 들리지 않았어요"));
      return App.listen();
    }
    const Ear = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ear) return fail("이 브라우저는 말하기를 지원하지 않아요. 키보드의 마이크를 써 주세요");
    const ear = new Ear();
    ear.lang = "ko-KR";
    ear.onresult = (e) => done(e.results[0][0].transcript);
    ear.onerror = (e) => fail(e.error === "not-allowed" ? "마이크를 허용해 주세요" : "말씀이 들리지 않았어요");
    ear.start();
  }

  /* 앱처럼: 설치했으면 주소창이 없음. 아직이면 설치를 권하고, 화면을 처음 누를 때 전체 화면으로 (브라우저가 누른 뒤에만 허락함) */
  const installed = () => !!App || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
  if (!installed()) {
    document.addEventListener("click", () => {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
    }, { once: true });
    addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      if (get("later") > Date.now()) return;
      $("install").hidden = false;
      $("install-go").onclick = async () => { $("install").hidden = true; e.prompt(); };
      $("install-no").onclick = () => { $("install").hidden = true; set("later", Date.now() + 7 * 86400000); };
    });
    addEventListener("appinstalled", () => { $("install").hidden = true; });
  }

  /* 화면 코드가 고쳐졌으면 앱으로 돌아왔을 때와 10분마다 새것으로. 글을 적는 중이면 다음에 */
  const stamp = (text) => (text.match(/app\.js\?v=(\w+)/) || [])[1];
  async function renew() {
    if (document.hidden || [...document.querySelectorAll("input, textarea")].some((x) => x === document.activeElement || (x.id === "text" && x.value))) return;
    try {
      const now = stamp(await (await fetch("./index.html", { cache: "no-store" })).text()), mine = stamp(document.querySelector('script[src*="app.js"]').src.split("/").pop());
      if (now && mine && now !== mine) location.reload();
    } catch (e) { /* 인터넷이 없음: 다음에 */ }
  }
  document.addEventListener("visibilitychange", () => setTimeout(renew, 1500));
  setInterval(renew, 600000);

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
  return remote;
})();
