// agent-browser driver (D33). Impure: spawns the agent-browser binary directly (shell:false, argument
// array), so no argument is ever parsed by cmd.exe or sh.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { collectorSource, AXE_RUN_SOURCE, SETTLE_SOURCE, themeSource } from "./collector.js";

const require = createRequire(import.meta.url);
const TIMEOUT_MS = 120000;

// Pure: the argv handed to the binary.
export const buildArgs = (session, args) => ["--session", session, "--json", ...args.map(String)];

// The real executable behind the PATH shim. On Windows `agent-browser.cmd` only forwards to
// node_modules/agent-browser/bin/agent-browser-win32-x64.exe; call that exe, never the .cmd.
let binCache;
export function resolveBin() {
  if (binCache) return binCache;
  if (process.env.AGENT_BROWSER_BIN) return (binCache = { cmd: process.env.AGENT_BROWSER_BIN, pre: [] });
  if (process.platform === "win32") {
    for (const dir of (process.env.PATH || "").split(path.delimiter).filter(Boolean)) {
      if (!fs.existsSync(path.join(dir, "agent-browser.cmd"))) continue;
      const exe = path.join(dir, "node_modules", "agent-browser", "bin", `agent-browser-win32-${process.arch}.exe`);
      if (fs.existsSync(exe)) return (binCache = { cmd: exe, pre: [] });
    }
    throw new Error("agent-browser executable not found next to its PATH shim; set AGENT_BROWSER_BIN");
  }
  return (binCache = { cmd: "agent-browser", pre: [] });
}

export function ab(session, args, input, opts = {}) {
  const bin = opts.bin || resolveBin();
  const timeout = opts.timeout || TIMEOUT_MS;
  const r = spawnSync(bin.cmd, [...bin.pre, ...buildArgs(session, args)], {
    shell: false,
    input,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout,
    killSignal: "SIGKILL",
  });
  if (r.error && r.error.code === "ETIMEDOUT") throw new Error(`agent-browser ${args.slice(0, 3).join(" ")} timed out after ${timeout} ms`);
  if (r.error) throw new Error(`agent-browser ${args.slice(0, 3).join(" ")} could not run: ${r.error.message}`);
  let j = null;
  try { j = JSON.parse(r.stdout.trim().split("\n").pop()); } catch { /* non-JSON output */ }
  if (!j || j.success === false) {
    throw new Error(`agent-browser ${args.slice(0, 3).join(" ")} failed: ${(j && j.error) || r.stderr || r.stdout}`);
  }
  return j.data;
}

const evalJs = (session, src) => {
  const d = ab(session, ["eval", "--stdin"], src);
  return typeof d.result === "string" ? JSON.parse(d.result) : d.result;
};

// Opens the page at a viewport, theme and motion preference. The first open of a fresh session can
// abort (net::ERR_ABORTED) while Chrome starts, so it retries once.
export function setup(session, { url, viewport, theme, motion }) {
  try { ab(session, ["open", url]); } catch { ab(session, ["open", url]); }
  ab(session, ["set", "viewport", String(viewport[0]), String(viewport[1])]);
  ab(session, ["set", "media", theme, ...(motion === "reduced" ? ["reduced-motion"] : [])]);
  evalJs(session, themeSource(theme));
  ab(session, ["open", url]); // reload so the boot script and media queries run under the new setup
  ab(session, ["wait", "--load", "load"]);
  ab(session, ["wait", "400"]);
}

export function capture(session, { url, viewport, theme, motion, probes, axe }) {
  setup(session, { url, viewport, theme, motion });
  evalJs(session, SETTLE_SOURCE);
  const state = evalJs(session, collectorSource(probes));
  state.axe = null;
  if (axe) {
    const src = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
    ab(session, ["eval", "--stdin"], src);
    state.axe = { violations: evalJs(session, AXE_RUN_SOURCE) };
  }
  return state;
}

export function screenshot(session, plan, url, outPath) {
  setup(session, { url, viewport: plan.viewport, theme: plan.theme, motion: plan.motion });
  if (plan.action) ab(session, [plan.action.type, plan.action.selector]);
  ab(session, ["wait", "300"]);
  ab(session, ["screenshot", outPath]);
}

export const close = (session) => { try { ab(session, ["close"]); } catch { /* already closed */ } };
