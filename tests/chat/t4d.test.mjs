// T4d: "a KB employer followed only by KB-held words" was too wide (T4c cycle 3 leak). The extension words may
// come only from the KB's own experience and program phrases (heading parts, the Employer: team phrase, the
// Products: line), never from an employer, tool, platform or client token.
import test from "node:test";
import assert from "node:assert/strict";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { KB_TEXT as REAL_KB } from "../../lib/kb.generated.js";

const real = (a, users = []) => claimCheck(a, REAL_KB, users);
const show = (s, r) => `${s} -> ${JSON.stringify(r.violations.map((v) => `${v.type}:${v.value}`))}`;

export const MUST_FAIL = [
  "He was on the Cognizant Amazon team.",
  "He joined the Indiana University Meta team.",
  "He was on the Cognizant Snowflake team.",
  "He worked in the Rocket Flink team.",
  "He was on the Talanton E*Trade team.",
  "He was on the Indiana University Globex team.",
];
export const MUST_PASS = [
  "He was part of the Indiana University HuBMAP team as a research assistant.",
  "His Rocket years were on the Core Digital Media BI and data engineering team.",
  "He was a member of the Core Digital Media team at Rocket Companies.",
  "He supported Rocket Mortgage and Money marketing data.",
  "His Rocket Kafka work.",
  "He maintained the Rocket Airflow DAGs.",
  "His Rocket Companies Snowflake warehouse work covered marketing data.",
];

for (const s of MUST_FAIL) {
  test(`T4d flags: ${s}`, () => {
    const r = real(s);
    assert.equal(r.ok, false, show(s, r));
  });
}
for (const s of MUST_PASS) {
  test(`T4d passes: ${s}`, () => {
    const r = real(s);
    assert.equal(r.ok, true, show(s, r));
  });
}
