// V16: logos for the Stack grid. Pure ESM, no JSX, no Next imports (node --test imports it).
// Each kb/skills.md skill name maps to one simple-icons mark or to a text tile (no mark). Icons show in their
// brand colour at rest (O1-C): brandColours() gives one colour per theme, the brand where it reaches
// MIN_CONTRAST on that theme's page ground (--bg), else null (the caller uses that theme's --fg role). A skill whose brand
// is not in simple-icons (dbt, Oracle, Debezium, Redpanda, Apache Iceberg, Delta Lake, Power BI in 16.40), or
// whose nearest mark is a different company's (Delta Lake is not the airline), stays a text tile.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  siApacheairflow, siApacheflink, siApachekafka, siApachespark, siClaude, siClickhouse, siD3, siDatabricks,
  siDocker, siDuckdb, siGithubactions, siGitlab, siGooglebigquery, siLinux, siMetabase,
  siPostgresql, siPrometheus, siPython, siScikitlearn, siSnowflake, siStreamlit, siTerraform, siTrino,
} from "simple-icons";
import { contrastRatio, parseColor } from "./design/contrast.js";

// 2:1: the mark sits beside its name, so this is a shape-visibility floor, not a text-contrast claim (DESIGN.md Colour rules).
export const MIN_CONTRAST = 2;

// One mark per row of kb/skills.md, keyed by the row's own skill name. A row that names several tools
// shows the mark of the first one that has one.
const ICONS = {
  "Python": siPython,
  "Linux and shell": siLinux,
  "PySpark (batch)": siApachespark,
  "Spark Structured Streaming": siApachespark,
  "Databricks": siDatabricks,
  "Snowflake": siSnowflake,
  "PostgreSQL": siPostgresql,
  "BigQuery": siGooglebigquery,
  "DuckDB": siDuckdb,
  "Apache Iceberg, Trino": siTrino,
  "Apache Airflow": siApacheairflow,
  "Apache Kafka": siApachekafka,
  "Apache Flink": siApacheflink,
  "ClickHouse": siClickhouse,
  "Terraform": siTerraform,
  "Docker and Docker Compose": siDocker,
  "GitLab CI/CD": siGitlab,
  "GitHub Actions": siGithubactions,
  "Prometheus, Grafana": siPrometheus,
  "D3.js, Observable HQ": siD3,
  "Metabase": siMetabase,
  "Streamlit": siStreamlit,
  "Machine learning (scikit-learn, LightGBM, XGBoost, SHAP, MLflow)": siScikitlearn,
  "Claude API, tool-calling agents (LangGraph)": siClaude,
};

// { kind: "icon", title, hex, path } (24x24 viewBox, hex without "#") or { kind: "text" }.
export function logoFor(name) {
  const i = Object.hasOwn(ICONS, name) ? ICONS[name] : null;
  return i ? { kind: "icon", title: i.title, hex: i.hex, path: i.path } : { kind: "text" };
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// Hex of --bg and --surface in the light then the dark block of app/(v3)/v3.css: the grounds an icon can sit
// on (rest on bg, hover on surface).
export function readGrounds(root = ROOT) {
  const css = readFileSync(join(root, "app/(v3)/v3.css"), "utf8").replace(/\r\n/g, "\n");
  const role = (re, name) => css.match(re)[1].match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))[1];
  const light = /:root,\s*\[data-theme="light"\]\s*\{([^}]*)\}/;
  const dark = /\n\[data-theme="dark"\]\s*\{([^}]*)\}/;
  return [role(light, "bg"), role(light, "surface"), role(dark, "bg"), role(dark, "surface")];
}

// { light, dark }: each "#RRGGBB" when the brand reaches MIN_CONTRAST on that theme's --bg, else null (use that
// theme's --fg role). `grounds` is readGrounds(): [light bg, light surface, dark bg, dark surface]; the surface is
// not tested.
export function brandColours(hex, grounds) {
  const c = parseColor(`#${hex}`);
  const ok = (bg) => (contrastRatio(c, parseColor(bg)) >= MIN_CONTRAST ? `#${hex}` : null);
  return { light: ok(grounds[0]), dark: ok(grounds[2]) };
}

// The "where used" label: the role and project names in a kb/skills.md Where cell, nothing else (DESIGN.md
// Stack grid). The cell's own parentheticals, numbers, negations ("Not authored at IU") and prose ("In the current role he
// built ...") are dropped: only the first sentence is read, parentheses are removed, and what is left is
// scanned for the names the kb legend defines. Roles: Current, Rocket, IU, Cognizant. The current role is
// confidential (O1), so it is shown as "Current role", never by employer or client name. Projects: the work card's
// title (content/work/<slug>.md); rag-learning has no card, so it keeps its slug. "pipeline-patterns" is the
// kb's short form of pipeline-patterns-cdc. Phrases that name no role or project ("all projects",
// "Docker-based projects") add nothing. Order of first mention, each name once.
const ROLES = { Current: "Current role", Rocket: "Rocket", IU: "Indiana University", Cognizant: "Cognizant" };
const NAME_RE = /\b(Current|IU|Rocket|Cognizant)\b|\b(streaming-platform|ride-lab|pipeline-patterns(?:-cdc)?|weatherwise|f1-prediction-pipeline|rag-learning)\b/g;

let titles = null;
function projectTitle(slug, root = ROOT) {
  if (!titles) titles = new Map();
  if (!titles.has(slug)) {
    let t = slug;
    try {
      const m = readFileSync(join(root, "content/work", `${slug}.md`), "utf8").match(/^title:\s*(.+?)\s*$/m);
      if (m) t = m[1];
    } catch { /* no work card for this project: the slug is its name */ }
    titles.set(slug, t);
  }
  return titles.get(slug);
}

export function expandWhere(where) {
  const first = where.replace(/\([^)]*\)/g, "").split(/\.(?:\s|$)/)[0];
  const out = [];
  for (const m of first.matchAll(NAME_RE)) {
    const slug = m[2] === "pipeline-patterns" ? "pipeline-patterns-cdc" : m[2];
    const name = m[1] ? ROLES[m[1]] : projectTitle(slug);
    if (!out.includes(name)) out.push(name);
  }
  return out.join(", ");
}
