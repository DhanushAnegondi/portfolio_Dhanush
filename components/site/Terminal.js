"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ASSISTANT_EVENT } from "@/components/site/labels";

// The hero terminal (owner decision 2026-11-16, DESIGN.md "Owner decisions"). Commands are ported
// from the design-system kit's terminal.jsx. Every answer is read from `data`, which
// lib/content.js builds from kb/ and content/; nothing is typed in here except command help text.
// The accent blue marks the prompt, cyan marks command names.

const COMMANDS = ["about", "ask", "clear", "contact", "echo", "experience", "help", "ls", "open", "projects", "skills", "sudo", "whoami"];
const SECTIONS = ["experience", "projects", "skills", "education", "contact"];
const HELP = [
  ["help", "list the commands"],
  ["whoami", "who this is"],
  ["about", "the short version"],
  ["experience", "the four roles"],
  ["projects", "what he built, and why"],
  ["skills", "what he has used in production"],
  ["contact", "email, GitHub, LinkedIn"],
  ["ls", "the sections of this page"],
  ["open <name>", "jump to a project or section"],
  ["ask <question>", "send a question to the AI assistant"],
  ["clear", "empty the screen"],
];

const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

function Cmd({ children }) {
  return <span className="text-cool">{children}</span>;
}

export default function Terminal({ data }) {
  const { profile, roles, projects, skills } = data;
  const inputId = useId();
  const logRef = useRef(null);
  const inputRef = useRef(null);
  const skip = useRef(false);
  const idRef = useRef(0);
  const [lines, setLines] = useState([]);
  const [bootText, setBootText] = useState(null); // text being typed during the intro, null when done
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const history = useRef({ items: [], at: 0 });

  const line = useCallback((kind, node) => ({ id: ++idRef.current, kind, node }), []);

  const whoami = useCallback(
    () => `${profile.name}, ${profile.title}, ${profile.location}`,
    [profile]
  );

  // Intro: type `whoami`, run it, then a hint. Skipped under reduced motion; a click skips it.
  useEffect(() => {
    let dead = false;
    skip.current = reduced();
    const wait = (ms) => (skip.current ? Promise.resolve() : sleep(ms));
    (async () => {
      setBootText("");
      await wait(600);
      for (const ch of "whoami") {
        if (skip.current || dead) break;
        setBootText((t) => (t ?? "") + ch);
        await wait(90);
      }
      await wait(260);
      if (dead) return;
      setBootText(null);
      setLines([
        line("cmd", "whoami"),
        line("out", whoami()),
        line("hint", <>Type <Cmd>help</Cmd> to see what this terminal can do.</>),
      ]);
    })();
    return () => {
      dead = true;
      setLines([]);
      setBootText(null);
    };
  }, [line, whoami]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, bootText]);

  const find = useCallback(
    (arg) => {
      const key = norm(arg);
      if (!key) return null;
      const project = projects.find((p) => norm(p.slug) === key || norm(p.title) === key) || projects.find((p) => norm(p.slug).startsWith(key) || norm(p.title).startsWith(key));
      if (project) return { id: `project-${project.slug}`, label: project.title };
      const section = SECTIONS.find((s) => s === key) || SECTIONS.find((s) => s.startsWith(key));
      return section ? { id: section, label: section } : null;
    },
    [projects]
  );

  function scrollTo(target) {
    const el = document.getElementById(target.id);
    if (!el) return;
    el.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
    el.dataset.found = "true";
    setTimeout(() => delete el.dataset.found, 1800);
  }

  function run(raw) {
    const text = raw.trim();
    const add = [line("cmd", text)];
    const out = (node) => add.push(line("out", node));
    const [c, ...args] = text.toLowerCase().split(/\s+/);
    const rest = text.slice(c.length).trim(); // original case, for echo and ask
    if (!c) return;

    switch (c) {
      case "help":
        out(
          <div className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] gap-x-3 gap-y-1">
            {HELP.map(([name, what]) => (
              <div key={name} className="contents">
                <Cmd>{name}</Cmd>
                <span className="text-muted-foreground">{what}</span>
              </div>
            ))}
          </div>
        );
        break;
      case "whoami":
        out(whoami());
        break;
      case "ls":
        out(<Cmd>{SECTIONS.join("  ")}</Cmd>);
        break;
      case "about":
        out(profile.about);
        if (profile.seeking) out(`Looking for ${profile.seeking}`);
        break;
      case "experience":
        roles.forEach((r) =>
          out(
            <div>
              <div className="text-ink">{r.company}</div>
              <div>{r.role}</div>
              <div className="text-muted-foreground">{r.dates}</div>
            </div>
          )
        );
        break;
      case "projects":
        projects.forEach((p) =>
          out(
            <div>
              <div className="text-ink">{p.title}</div>
              <div>{p.summary}</div>
            </div>
          )
        );
        out(<span className="text-muted-foreground">Type <Cmd>open</Cmd> and a project name to jump to its card.</span>);
        break;
      case "skills":
        skills.forEach((g) =>
          out(
            <div>
              <div className="text-ink">{g.title}</div>
              <div>{g.skills.join(", ")}</div>
            </div>
          )
        );
        break;
      case "contact":
        out(<a href={`mailto:${profile.email}`} className="[overflow-wrap:anywhere]">{profile.email}</a>);
        if (profile.github) out(<a href={profile.github} className="[overflow-wrap:anywhere]">{profile.github}</a>);
        if (profile.linkedin) out(<a href={profile.linkedin} className="[overflow-wrap:anywhere]">{profile.linkedin}</a>);
        break;
      case "open": {
        const target = find(args.join(" "));
        if (target) {
          out(`Scrolling to ${target.label}.`);
          scrollTo(target);
        } else {
          out(
            <span className="text-muted-foreground">
              {args.length ? `Nothing called "${args.join(" ")}".` : "Open what?"} Try{" "}
              {projects.map((p, i) => (
                <span key={p.slug}>
                  <Cmd>{p.slug}</Cmd>
                  {i < projects.length - 1 ? ", " : "."}
                </span>
              ))}
            </span>
          );
        }
        break;
      }
      case "ask":
        if (!rest) {
          out(<span className="text-muted-foreground">Usage: <Cmd>ask</Cmd> followed by your question.</span>);
        } else {
          out("Opening the assistant with your question.");
          window.dispatchEvent(new CustomEvent(ASSISTANT_EVENT, { detail: { question: rest } }));
        }
        break;
      case "sudo":
        out("Nice try. Data quality is enforced for everyone.");
        break;
      case "echo":
        out(rest);
        break;
      case "clear":
        setLines([]);
        return;
      default:
        out(<span className="text-muted-foreground">Command not found: {c}. Type <Cmd>help</Cmd>.</span>);
    }
    setLines((l) => [...l, ...add]);
  }

  function complete() {
    const v = value.trimStart();
    const [head, ...tail] = v.split(/\s+/);
    if (!v) return false;
    const pool = tail.length === 0 ? COMMANDS : head === "open" ? [...projects.map((p) => p.slug), ...SECTIONS] : [];
    const needle = (tail.length === 0 ? head : tail.join(" ")).toLowerCase();
    const hits = pool.filter((p) => p.startsWith(needle));
    if (!hits.length) return false;
    const prefix = tail.length === 0 ? "" : `${head} `;
    if (hits.length === 1) {
      setValue(`${prefix}${hits[0]} `);
      return true;
    }
    let common = hits[0];
    for (const h of hits) while (!h.startsWith(common)) common = common.slice(0, -1);
    if (common.length > needle.length) setValue(prefix + common);
    else setLines((l) => [...l, line("cmd", v), line("out", <Cmd>{hits.join("  ")}</Cmd>)]);
    return true;
  }

  function onKeyDown(e) {
    const h = history.current;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (h.at > 0) h.at -= 1;
      setValue(h.items[h.at] ?? "");
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      h.at = Math.min(h.items.length, h.at + 1);
      setValue(h.items[h.at] ?? "");
    } else if (e.key === "Tab" && !e.shiftKey && value.trim()) {
      if (complete()) e.preventDefault();
    }
  }

  function onSubmit(e) {
    e.preventDefault();
    const text = value.trim();
    setValue("");
    if (!text) return;
    history.current.items.push(text);
    history.current.at = history.current.items.length;
    run(text);
  }

  function focusInput(e) {
    if (e.target.closest("a")) return;
    skip.current = true;
    if (!window.getSelection()?.toString()) inputRef.current?.focus();
  }

  const row = "flex items-baseline gap-2";

  return (
    <div
      onClick={focusInput}
      className="min-w-0 overflow-hidden rounded-card border border-edge bg-paper-3/80 font-mono text-sm text-ink-2 backdrop-blur-md"
    >
      <div className="flex h-11 items-center gap-3 border-b border-rule px-4">
        <span className="flex gap-1.5" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-rule-2" />
          <span className="size-2.5 rounded-full bg-rule-2" />
          <span className="size-2.5 rounded-full bg-rule-2" />
        </span>
        <span className="text-muted-foreground">~/dhanush</span>
      </div>

      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Terminal output"
        tabIndex={0}
        className="h-[17rem] overflow-y-auto overscroll-contain px-4 py-3 [@media(min-width:60rem)]:h-[21rem]"
      >
        {lines.map((l) =>
          l.kind === "cmd" ? (
            <div key={l.id} className={`${row} mt-2 first:mt-0`}>
              <span className="text-signal" aria-hidden="true">$</span>
              <span className="min-w-0 text-ink [overflow-wrap:anywhere]">{l.node}</span>
            </div>
          ) : (
            <div key={l.id} className={`mt-1 min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] ${l.kind === "hint" ? "text-muted-foreground" : ""}`}>
              {l.node}
            </div>
          )
        )}
        {bootText !== null && (
          <div className={row} aria-hidden="true">
            <span className="text-signal">$</span>
            <span className="text-ink">
              {bootText}
              <span className="term-caret ml-px inline-block h-[1.1em] w-[0.55em] translate-y-[0.2em] bg-signal" />
            </span>
          </div>
        )}
      </div>

      <form onSubmit={onSubmit} className="flex min-h-11 items-center gap-2 border-t border-edge pl-4 pr-[4.5rem] [@media(min-width:40rem)]:pr-4">
        <label htmlFor={inputId} className="visually-hidden">
          Terminal command
        </label>
        <span className="text-signal" aria-hidden="true">$</span>
        <span className="relative flex min-h-11 min-w-0 flex-1 items-center">
          <input
            id={inputId}
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            type="text"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={400}
            enterKeyHint="send"
            className="h-11 w-full min-w-0 border-0 bg-transparent p-0 text-base text-ink [outline-offset:-2px] focus-visible:rounded-chip md:text-sm"
          />
          {!focused && !value && (
            <span className="term-caret pointer-events-none absolute left-0 h-[1.1em] w-[0.55em] bg-signal" aria-hidden="true" />
          )}
        </span>
      </form>
    </div>
  );
}
