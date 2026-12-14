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

// The tooltip line of a Stack tool: the company-free sentence of its kb/skills.md Where cell (owner 2026-12-14: a
// tooltip never shows a company, employer, client or role name). The cell is "<first sentence naming the roles and
// projects>. <short line about what he did, written without employer names>". The first sentence ends at the first
// period followed by a space outside parentheses (a period inside "(...)" does not end it); the rest, minus a
// closing period, is the line. A cell with no second sentence gives "" (the caller then shows the name alone).
export function usageLine(where) {
  let depth = 0;
  for (let i = 0; i < where.length; i++) {
    const c = where[i];
    if (c === "(") depth++;
    else if (c === ")") depth = Math.max(0, depth - 1);
    else if (c === "." && depth === 0 && /\s/.test(where[i + 1] ?? "")) {
      return where.slice(i + 1).trim().replace(/\.$/, "");
    }
  }
  return "";
}
