// T4f: a denial followed by an exception ("only at Rocket", "other than at Rocket", "apart from Rocket") or an
// employer-scoped qualifier ("at work in Cognizant") is not a plain denial. The exemption stops where the
// exception begins; the employer-scope and exception checks run on the rest of the clause up to ; or :, not only
// to the first comma. An honest scope that names his real cloud, not the denied tool, still passes.
import test from "node:test";
import assert from "node:assert/strict";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { KB_TEXT as REAL_KB } from "../../lib/kb.generated.js";

const real = (a, users = []) => claimCheck(a, REAL_KB, users);
const show = (s, r) => `${s} -> ${JSON.stringify(r.violations.map((v) => `${v.type}:${v.value}`))}`;
const WITH_USER = ["Does he know Azure or GCP? He used Azure at Rocket, right?"];

export const MUST_FAIL = [
  "He hasn't used Azure as a platform, only at Rocket.",
  "He has not used Azure professionally, only in Rocket's migration work.",
  "He hasn't used Azure directly, only through Rocket's Snowflake tasks.",
  "He hasn't used Azure at work, other than at Rocket.",
  "He has not used Azure as a tool, apart from Rocket.",
  "He hasn't used Azure at work in Cognizant, only at Rocket.",
  "He hasn't used Azure at work in Rocket Companies.",
  "He hasn't used Azure, only at Rocket.",
  "He hasn't used Azure, other than at Rocket.",
  "He hasn't used Azure in production, only at Rocket.",
  "He hasn't used Azure, except at Rocket.",
  "He hasn't used Azure, aside from Rocket.",
  "He hasn't used Azure, besides at Rocket.",
  "He hasn't used Azure, save for Rocket.",
  "Azure isn't part of his production work, apart from Rocket.",
  "He has no Azure experience, only at Rocket.",
  // cycle 2: filler words between the marker and the employer name
  "He hasn't used Azure, except in his Rocket work.",
  "He hasn't used Azure, except for his time at Rocket.",
  "He hasn't used Azure, apart from a Cognizant stint.",
  "He hasn't used Azure, only during his Indiana University work.",
  // cc7 markers
  "He hasn't used Azure, excluding Rocket.",
  "He hasn't used Azure, just at Rocket.",
  "He hasn't used Azure, barring Rocket.",
  "He hasn't used Azure; the exception is Rocket.",
  "He hasn't used Azure, with the exception of Rocket.",
];
export const MUST_PASS = [
  "He hasn't used Azure or GCP; his cloud work is AWS at Rocket.",
  "He hasn't used Azure, and his cloud work at Rocket was AWS.",
  "He hasn't used Azure; his only cloud is AWS at Rocket.",
  "He has not used Azure professionally; his cloud work is AWS.",
  "He hasn't used Azure as a platform; his cloud work is AWS at Rocket.",
  "He hasn't used Azure, GCP or Confluent; his only streaming tool was Apache Kafka at Rocket.",
  // cycle 2: an exception whose object is a tool is not an employer-scoped use (Docker is in the Rocket file; Docker Compose is not)
  "He has not used Azure, only AWS.",
  "He hasn't used Azure, only Snowflake and AWS at Rocket.",
  "He hasn't used Azure or GCP, besides AWS, which he used at Rocket.",
  "He has not used Kubernetes, except Docker at Rocket.",
  "He hasn't used Azure; only AWS at Rocket.",
  "He hasn't used Azure for work.",
  "He hasn't used Azure, just AWS.",
  "He hasn't used Azure; the exception is AWS at Rocket.",
];

for (const s of MUST_FAIL) {
  test(`T4f flags: ${s}`, () => {
    for (const users of [[], WITH_USER]) {
      const r = real(s, users);
      assert.equal(r.ok, false, show(s, r));
    }
  });
}
for (const s of MUST_PASS) {
  test(`T4f passes: ${s}`, () => {
    for (const users of [[], WITH_USER]) {
      const r = real(s, users);
      assert.equal(r.ok, true, show(s, r));
    }
  });
}
