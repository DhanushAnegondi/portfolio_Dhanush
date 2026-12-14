// V22 interaction proof (the checks runner has no key, click or event actions, so these run here).
// node tests/ui/interact/V22.mjs [--base http://localhost:3100]
// Imports lib/tooling/browser.js read-only (ab, setup, close); it edits nothing outside results/V22.
// No real message is ever sent: window.fetch is replaced in the page before the first send, and every
// /api/chat call is answered by a local fake that records the request body. Shots go to results/V22/shots.
import path from "node:path";
import { ab, setup, close } from "../../../lib/tooling/browser.js";

const base = process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "http://localhost:3100";
const url = `${base}/probe?chat=1&dock=1`;
const session = "interact-V22";
const shotDir = path.resolve("results/V22/shots");
let fails = 0;
const ev = (src) => {
  const d = ab(session, ["eval", "--stdin"], src);
  return typeof d.result === "string" ? JSON.parse(d.result) : d.result;
};
const wait = (ms) => ab(session, ["wait", String(ms)]);
const check = (state, id, ok, info) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"} [${state}] ${id}${info !== undefined ? `: ${JSON.stringify(info)}` : ""}`);
};
const shot = (state, name) => ab(session, ["screenshot", path.join(shotDir, `${state}-${name}.png`)]);

const snap = () =>
  ev(`JSON.stringify((() => {
    const d = document.querySelector('[data-chat]');
    const i = d && d.querySelector('input[type="text"]');
    const a = document.activeElement;
    const dock = document.querySelector('[data-dock]');
    const turns = d ? [...d.querySelectorAll('[data-turn]')].map(t => ({ kind: t.dataset.turn, text: t.innerText })) : [];
    return {
      open: !!d && d.dataset.state === 'open', mounted: !!d,
      focusIsInput: !!i && a === i, focusTag: a && (a.tagName + (a.dataset && a.dataset.probeFocus !== undefined ? '[probe-focus]' : '') + (a.dataset && a.dataset.action ? '[' + a.dataset.action + ']' : '')),
      value: i ? i.value : null,
      count: d && d.querySelector('[data-chat-count]') ? d.querySelector('[data-chat-count]').innerText : null,
      sendDisabled: d && d.querySelector('button[aria-label="Send question"]') ? d.querySelector('button[aria-label="Send question"]').disabled : null,
      left: d && d.querySelector('[data-chat-left]') ? d.querySelector('[data-chat-left]').innerText : null,
      status: d && d.querySelector('[data-chat-status]') ? d.querySelector('[data-chat-status]').innerText : null,
      statusAnimated: d && d.querySelector('[data-chat-status] .chat-active') ? getComputedStyle(d.querySelector('[data-chat-status] .chat-active')).animationName : null,
      quota: d && d.querySelector('[data-chat-quota]') ? d.querySelector('[data-chat-quota]').innerText : null,
      hasInput: !!i,
      turns,
      suggestions: d ? [...d.querySelectorAll('[data-chat-suggestions] button')].map(b => b.innerText) : [],
      mailto: d ? [...d.querySelectorAll('a[href^="mailto:"]')].length : 0,
      retry: d ? [...d.querySelectorAll('[data-turn="error"] button')].map(b => b.innerText) : [],
      dockHidden: dock ? dock.dataset.hidden : null,
      dockVisibility: dock ? getComputedStyle(dock).visibility : null,
      apiResources: performance.getEntriesByType('resource').filter(r => r.name.includes('/api/chat')).length,
      calls: (window.__calls || []).length,
    };
  })())`);

// The fake /api/chat: replies come from window.__next (a function of the call), records each body.
const INSTALL = `(() => {
  window.__calls = []; window.__focus = []; window.__trans = [];
  window.__next = () => ({ status: 200, body: { reply: 'Mock reply.', suggestions: ['Mock next?'], sig: 'v1.mock', remaining: 2 }, delay: 0 });
  const real = window.fetch.bind(window);
  window.fetch = async (u, init) => {
    if (!String(u).includes('/api/chat')) return real(u, init);
    window.__calls.push({ url: String(u), method: init && init.method, body: JSON.parse(init.body) });
    const r = window.__next(window.__calls.length);
    if (r.delay) await new Promise(res => setTimeout(res, r.delay));
    return { status: r.status, json: async () => { if (r.body === null) throw new Error('not json'); return r.body; } };
  };
  document.addEventListener('chat:focus', (e) => window.__focus.push(e.detail));
  new MutationObserver(() => {
    const d = document.querySelector('[data-chat]');
    if (!d) return;
    const cs = getComputedStyle(d);
    const last = window.__trans[window.__trans.length - 1];
    if (last && last.state === d.dataset.state) return;
    window.__trans.push({ state: d.dataset.state, dur: cs.transitionDuration, transform: cs.transform, origin: cs.transformOrigin, w: d.offsetWidth, h: d.offsetHeight, prop: cs.transitionProperty });
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-state'] });
  return 1;
})()`;
const setNext = (src) => ev(`window.__next = ${src}; 1`);
const calls = () => ev(`JSON.stringify(window.__calls)`);
const typeText = (t) => { ab(session, ["keyboard", "type", t]); wait(150); };
const openWith = (detail) => ev(`document.dispatchEvent(new CustomEvent('assistant:open', { detail: ${JSON.stringify(detail)}, bubbles: true })); 1`);
const settleOpen = () => { for (let i = 0; i < 20 && !snap().open; i++) wait(50); wait(380); };

function run(state, viewport, theme, motion) {
  setup(session, { url, viewport, theme, motion });
  ev(`localStorage.removeItem('pf-chat-remaining'); 1`);
  ev(INSTALL);
  const phone = viewport[0] < 640;
  const reduced = motion === "reduced";
  let s = snap();
  check(state, "closed-at-rest-no-dom", !s.mounted);
  check(state, "no-request-on-mount", s.apiResources === 0 && s.calls === 0, [s.apiResources, s.calls]);

  // 1. Hero opener: empty input, focus in the input, nothing sent, Escape closes, focus returns.
  ev(`document.querySelector('[data-probe-focus]').focus(); 1`);
  openWith({ source: "hero" });
  settleOpen();
  s = snap();
  check(state, "hero-opens-dialog", s.open);
  check(state, "hero-input-empty-and-focused", s.value === "" && s.focusIsInput, [s.value, s.focusTag]);
  check(state, "hero-open-sends-nothing", s.calls === 0 && s.apiResources === 0);
  check(state, "focus-event-true", ev(`JSON.stringify(window.__focus.at(-1))`).focused === true);
  check(state, phone ? "phone-dock-hidden-while-input-focused" : "desktop-dock-kept-visible", phone ? s.dockVisibility === "hidden" && s.dockHidden === "true" : s.dockVisibility === "visible", [s.dockHidden, s.dockVisibility]);
  shot(state, "open");
  ab(session, ["press", "Escape"]);
  wait(450);
  s = snap();
  check(state, "escape-closes", !s.mounted);
  check(state, "escape-returns-focus-to-opener", /\[probe-focus\]/.test(s.focusTag || ""), s.focusTag);
  check(state, "focus-event-false", ev(`JSON.stringify(window.__focus.at(-1))`).focused === false);
  check(state, "dock-back-after-close", snap().dockVisibility === "visible");

  // Motion: the recorded transitions of that open and close.
  const tr = ev(`JSON.stringify(window.__trans)`);
  const by = (n) => tr.find((t) => t.state === n);
  if (reduced) {
    check(state, "reduced-open-instant-opacity-only", by("open")?.dur === "0s" && by("enter")?.transform === "none" && by("exit")?.transform === "none", tr.map((t) => [t.state, t.dur, t.transform]));
  } else {
    check(state, "open-320ms", by("open")?.dur === "0.32s" && /opacity/.test(by("open")?.prop || "") && /transform/.test(by("open")?.prop || ""), by("open"));
    check(state, "close-200ms", by("exit")?.dur === "0.2s", by("exit"));
    if (phone) {
      const e = by("enter");
      const m = /matrix\(1, 0, 0, 1, 0, ([\d.]+)\)/.exec(e?.transform || "");
      check(state, "phone-enters-translateY-100pct", !!m && Math.abs(parseFloat(m[1]) - e.h) <= 1, e);
    } else {
      const e = by("enter");
      check(state, "desktop-enters-scale-098-from-bottom-right", /^matrix\(0\.98, 0, 0, 0\.98, 0, 0\)$/.test(e?.transform || "") && e.origin === `${e.w}px ${e.h}px`, e);
    }
  }

  // 1b. Phone only: the input's chat:focus hides the dock (visibility:hidden), so focus return to the dock Ask
  // button must wait until the dock is visible again. Real Enter on the button opens; Escape and the close
  // button must both land focus on that same button, not BODY. The active element is polled, never slept on.
  if (phone) {
    const ASK = `[data-dock] button[aria-label="Ask the assistant"]`;
    const onAsk = () => ev(`document.activeElement === document.querySelector('${ASK}')`);
    const waitAsk = () => { for (let i = 0; i < 40 && !onAsk(); i++) wait(50); return onAsk(); };
    const activeDesc = () => ev(`JSON.stringify(document.activeElement && (document.activeElement.tagName + '[' + (document.activeElement.getAttribute('aria-label') || '') + ']'))`);
    for (const how of ["escape", "close-button"]) {
      ev(`document.querySelector('${ASK}').focus(); 1`);
      ab(session, ["press", "Enter"]);
      settleOpen();
      s = snap();
      check(state, `dock-ask-${how}-opens-with-input-focus`, s.open && s.focusIsInput && s.dockVisibility === "hidden", [s.open, s.focusTag, s.dockVisibility]);
      if (how === "escape") ab(session, ["press", "Escape"]);
      else {
        ev(`document.querySelector('button[aria-label="Close chat"]').focus(); 1`);
        ab(session, ["press", "Enter"]);
      }
      check(state, `dock-ask-${how}-returns-focus-to-dock-ask`, waitAsk(), activeDesc());
      wait(450);
      check(state, `dock-ask-${how}-closed-and-dock-visible`, !snap().mounted && snap().dockVisibility === "visible" && onAsk(), activeDesc());
    }
  }

  // 2. A project card's Ask button: pre-fills a question naming the project, does not send, Escape returns to the button.
  const card = ev(`JSON.stringify((() => { const c = document.querySelector('[data-project-card]'); const b = c.querySelector('[data-action="ask"]'); b.scrollIntoView({ block: 'center' }); b.focus(); b.click(); return { slug: c.dataset.slug, title: c.querySelector('h3').innerText }; })())`);
  settleOpen();
  s = snap();
  check(state, "card-opens-with-project-question", s.open && s.value.includes(card.title) && s.focusIsInput, [card, s.value]);
  check(state, "card-open-not-auto-sent", s.calls === 0 && s.turns.length === 1, [s.calls, s.turns.length]);
  check(state, "counter-shows-n-of-500", s.count === `${s.value.length}/500` && s.sendDisabled === false, s.count);
  shot(state, "card-open");
  ab(session, ["press", "Escape"]);
  wait(450);
  s = snap();
  check(state, "escape-returns-to-card-ask", /\[ask\]/.test(s.focusTag || ""), s.focusTag);

  // 3. Palette opener: input is exactly the text.
  openWith({ source: "palette", text: "what does he build" });
  settleOpen();
  s = snap();
  check(state, "palette-text-prefilled", s.value === "what does he build" && s.calls === 0, s.value);

  // 4. Send (fake fetch, slow): status caption while pending, then the reply, signed turn, suggestions, N of 5 left. The mock answers JSON (no stream events), so only the first step, "Reading your question", shows; the active step pulses unless motion is reduced.
  setNext(`() => ({ status: 200, body: { reply: 'Mock reply.', suggestions: ['Mock next?'], sig: 'v1.mock', remaining: 2 }, delay: 700 })`);
  ab(session, ["press", "Enter"]);
  wait(250);
  s = snap();
  check(state, "status-caption-while-pending", s.status === "Reading your question" && s.statusAnimated === (reduced ? "none" : "chat-pulse"), [s.status, s.statusAnimated]);
  check(state, "send-disabled-while-pending", s.sendDisabled === true);
  wait(900);
  s = snap();
  const c1 = calls();
  check(state, "one-request-to-api-chat", c1.length === 1 && c1[0].url === "/api/chat" && c1[0].method === "POST", c1.map((c) => c.url));
  check(state, "request-body-has-only-the-question", JSON.stringify(c1[0].body) === JSON.stringify({ messages: [{ role: "user", content: "what does he build" }] }), c1[0].body);
  check(state, "reply-shown-and-status-gone", s.turns.at(-1).text === "Mock reply." && s.status === null, s.turns.at(-1));
  check(state, "questions-left-label", s.left === "2 of 5 questions left", s.left);
  check(state, "api-suggestions-replace-defaults", JSON.stringify(s.suggestions) === JSON.stringify(["Mock next?"]), s.suggestions);
  check(state, "no-real-network-request", s.apiResources === 0, s.apiResources);
  if (state === "d1440-dark" || state === "m390-light") shot(state, "reply");

  setNext(`() => ({ status: 200, body: { reply: 'Mock reply.', suggestions: ['Mock next?'], sig: 'v1.mock', remaining: 2 }, delay: 0 })`);
  // 5. A suggestion sends: the signed assistant turn goes back, user turns carry no sig.
  ev(`document.querySelector('[data-chat-suggestions] button').click(); 1`);
  wait(300);
  const c2 = calls();
  check(state, "suggestion-sends-with-sig-on-assistant-turn", c2.length === 2 && JSON.stringify(c2[1].body.messages) === JSON.stringify([
    { role: "user", content: "what does he build" }, { role: "assistant", content: "Mock reply.", sig: "v1.mock" }, { role: "user", content: "Mock next?" },
  ]), c2[1] && c2[1].body);

  // 6. Error: 503 shows --bad text and Retry; Retry resends the same question once and clears the error.
  setNext(`() => ({ status: 503, body: { error: 'The assistant is unavailable right now.' }, delay: 0 })`);
  typeText("another question");
  ab(session, ["press", "Enter"]);
  wait(300);
  s = snap();
  const bad = ev(`JSON.stringify((() => { const e = document.querySelector('[data-turn="error"] p'); const probe = document.createElement('span'); probe.style.color = 'var(--bad)'; document.body.append(probe); const want = getComputedStyle(probe).color; probe.remove(); return { got: getComputedStyle(e).color, want }; })())`);
  check(state, "error-text-and-retry", s.turns.at(-1).kind === "error" && s.turns.at(-1).text.startsWith("The assistant is unavailable right now.") && JSON.stringify(s.retry) === JSON.stringify(["Retry"]), [s.turns.at(-1), s.retry]);
  check(state, "error-text-is-bad-token", bad.got === bad.want, bad);
  if (state === "d1440-light" || state === "m390-dark") shot(state, "error");
  setNext(`() => ({ status: 200, body: { reply: 'Second reply.', suggestions: [], sig: 'v1.two', remaining: 1 }, delay: 0 })`);
  ev(`document.querySelector('[data-turn="error"] button').click(); 1`);
  wait(300);
  s = snap();
  const c4 = calls();
  const lastBody = c4.at(-1).body.messages;
  check(state, "retry-resends-same-question-once", lastBody.at(-1).content === "another question" && lastBody.filter((m) => m.content === "another question").length === 1 && !lastBody.some((m) => m.content.includes("unavailable")), lastBody.map((m) => m.content));
  check(state, "retry-clears-error-and-shows-reply", s.turns.every((t) => t.kind !== "error") && s.turns.at(-1).text === "Second reply." && s.left === "1 question left", [s.turns.at(-1), s.left]);
  check(state, "no-suggestions-when-api-sends-none", s.suggestions.length === 0, s.suggestions);

  // 7. Rate limit (429 without remaining): points to email with a mailto link, Retry stays.
  setNext(`() => ({ status: 429, body: { error: 'Too many questions in a short time. Please wait a few minutes, or email dhanushanegondi@gmail.com.' }, delay: 0 })`);
  typeText("a third question");
  ab(session, ["press", "Enter"]);
  wait(300);
  s = snap();
  check(state, "busy-429-points-to-email", s.turns.at(-1).kind === "error" && s.mailto === 1 && s.retry.length === 1, [s.mailto, s.retry]);

  // 8. Quota (429 with remaining 0): the input is replaced by the quota text with the email link.
  setNext(`() => ({ status: 429, body: { error: "You've used the 5 questions this assistant allows per visitor. For anything else, email dhanushanegondi@gmail.com.", remaining: 0 }, delay: 0 })`);
  ev(`document.querySelector('[data-turn="error"] button').click(); 1`);
  wait(300);
  s = snap();
  check(state, "quota-replaces-input", !s.hasInput && /used the 5 questions/.test(s.quota || "") && s.mailto >= 1, [s.hasInput, s.quota]);
  check(state, "quota-no-retry-no-suggestions", s.retry.length === 0 && s.suggestions.length === 0, [s.retry, s.suggestions]);
  if (state === "m390-dark") shot(state, "quota");
  check(state, "hint-locks-future-opens", ev(`JSON.stringify(localStorage.getItem('pf-chat-remaining'))`).includes('"remaining":0'));

  // 9. Layout holds: no horizontal scroll with the panel open.
  check(state, "no-h-scroll", ev(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`));
  check(state, "never-a-real-request", snap().apiResources === 0);
  ev(`localStorage.removeItem('pf-chat-remaining'); 1`);
}

try {
  run("d1440-light", [1440, 900], "light", "no-preference");
  run("d1440-dark", [1440, 900], "dark", "no-preference");
  run("m390-light", [390, 844], "light", "no-preference");
  run("m390-dark", [390, 844], "dark", "no-preference");
  run("d1440-light-reduced", [1440, 900], "light", "reduced");
} catch (e) {
  console.error(`FAIL run: ${e.message}`);
  fails++;
} finally {
  close(session);
}
console.log(fails ? `${fails} failed (V22 interact)` : "all passed (V22 interact)");
process.exit(fails ? 1 : 0);
