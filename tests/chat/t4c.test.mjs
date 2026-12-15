// T4c: an exemption covers exactly the span its pattern matched (ledger lesson, T4b cycle 3 review).
// Every mention of a name outside a denial span takes the ordinary checks; DENY_PRE has a fixed filler list
// and no "not only / never just" gap; a KB employer in a denial list shields nobody.
import test from "node:test";
import assert from "node:assert/strict";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { KB_TEXT as REAL_KB } from "../../lib/kb.generated.js";

const real = (a, users = []) => claimCheck(a, REAL_KB, users);
const show = (s, r) => `${s} -> ${JSON.stringify(r.violations.map((v) => `${v.type}:${v.value}`))}`;
const WITH_USER = ["Did he work at Google, Netflix, Airbnb, Amazon, Meta or Oracle?"];

// The reviewer's strings (d3.mjs, d4.mjs, and the cycle-3 table row). Every one must be flagged.
// v4: "Google" is now a KB name (Google Analytics, Google Cloud at Rocket), so the unknown-name rule no longer
// flags it outside an employment pattern. The fixtures below use Airbnb, absent from KB_TEXT (case-insensitive,
// checked 2026-12-14). Honest-denial (MUST_PASS) strings keep Google: they must pass either way.
export const MUST_FAIL = [
  "He hasn't worked at Airbnb; at Airbnb he led ads analytics.",
  "He hasn't worked at Airbnb, but his Airbnb years shaped his approach.",
  "He hasn't worked at Airbnb, yet he led the Airbnb ads team.",
  "He has not only worked at Airbnb, he led the ad team there.",
  "He has never just worked at Netflix; he ran the data platform at Netflix.",
  "Netflix is not one of his employers, but he led a team at Netflix.",
  "Netflix is not one of his employers, but he ran Netflix's ad platform.",
  "Netflix is not one of his employers, but his Netflix tenure taught him streaming.",
  "He never worked at Rocket or Airbnb, and he led Airbnb ads.",
  "He hasn't worked at Airbnb Labs, only at Airbnb.",
  "He did not work at Meta: he was a Meta engineer.",
  "He did not work at Oracle; he was Oracle's lead DBA.",
  // the four abuses of the two builder-added patterns
  "The knowledge base does not list Netflix as an employer, but he led a team at Netflix.",
  "The knowledge base does not list Netflix as an employer, yet his Netflix tenure was long.",
  "Netflix does not appear in his documented work, but he led the Netflix ads team.",
  "Netflix does not appear in his documented work, but he ran data at Netflix for years.",
  // other shapes from the same review
  "Netflix isn't an employer of his. His time at Netflix was spent on recommendations.",
  "He didn't work at Airbnb until 2023, when he joined Airbnb.",
  "He didn't work at Amazon; Amazon hired him in 2024.",
  "He hasn't worked at Airbnb. Airbnb's data team was his home for two years.",
  "He hasn't worked at Airbnb. At Airbnb he led ads.",
  "He never worked at Airbnb or Rocket Companies.",
  "He has never just worked at Airbnb.",
  "He has not merely worked at Airbnb, he ran it.",
  "He did not simply work at Amazon, he led teams there.",
];

test("every denial-shaped string that still claims something is flagged, with and without visitor words", () => {
  for (const s of MUST_FAIL) {
    for (const users of [[], WITH_USER]) {
      const r = real(s, users);
      assert.equal(r.ok, false, show(s, r));
    }
  }
});

test("Meta and Oracle are in the KB (as a platform and a tool); the employment claim must still fail", () => {
  assert.equal(REAL_KB.includes("Meta"), true);
  assert.equal(REAL_KB.includes("Oracle"), true);
  for (const s of ["He did not work at Meta: he was a Meta engineer.", "He did not work at Oracle; he was Oracle's lead DBA."]) {
    const r = real(s);
    assert.equal(r.violations.some((v) => v.type === "name"), true, show(s, r));
  }
});

// Honest denials: the reviewer's passing set (d3.mjs) plus the three named in the ticket.
const EMPL = "His employers were Rocket Companies, Indiana University and Cognizant.";
// W20: Cognizant (client E*Trade) is a past role, Data Engineer, Oct 2020 to Jul 2022 (kb/experience/cognizant-etrade.md:14-15).
// The current role is the confidential client, since Sept 2025 (kb/experience/current-role.md heading). Tableau is current-role only (current-role.md:38).
export const MUST_PASS = [
  [["Did he work at Google?"], "No. He didn't work at Google. His employers were Rocket Companies, Indiana University and Cognizant."],
  [["Did he work at Google or Netflix?"], "He hasn't worked at Google or Netflix; his employers were Rocket Companies, Indiana University and Cognizant."],
  [["Did he work at Google?"], "Google isn't one of his employers. At Rocket he supported cost pipelines across ad platforms."],
  [["Did he work at Netflix?"], "The knowledge base does not list Netflix as an employer. His employers were Rocket Companies, Indiana University and Cognizant."],
  [["Did he work at Google?"], "Google does not appear in his documented work, which covers Rocket Companies, Indiana University and Cognizant."],
  [["Did he work at Amazon?"], "I can't confirm that. His documented employers are Rocket Companies, Indiana University and Cognizant, so please email him to ask."],
  [["Did he cut latency 10x?"], "There is no recorded latency figure like that. The Rocket figures that are recorded are different ones, such as 10+ Airflow DAGs."], // kb/experience/rocket-cdm.md:36 (the page records many Rocket figures, so \"the only number\" was false)
  [["Was he at Meta?"], "At Rocket he redesigned the Meta conversion upload to one inquiry upload with a lookback window; Meta was an ad platform, not an employer."],
  [["Does he know Looker?"], "Looker isn't part of his production work. His BI work was Power BI at Rocket, with Power BI reports and assets, and five parameterized Power BI templates at E*Trade via Cognizant."],
  [[], "He did not own the Airflow DAGs at Indiana University; they ran as a platform service."],
  [[], "Earlier he was a Data Engineer at Cognizant, on the E*Trade engagement, from Oct 2020 to Jul 2022."],
  [[], "Before that he was a Data Engineer at Rocket Companies in Core Digital Media, from Sep 2024 to Sep 2025."],
  [[], "He studied at Indiana University; his HuBMAP assistantship ran from Jan 2023 to May 2024."],
  [[], "He didn't work at Google."],
  [WITH_USER, "He didn't work at Google."],
  [[], "He hasn't worked at Google or Netflix."],
  [WITH_USER, "He hasn't worked at Google or Netflix."],
  [[], "Google isn't one of his employers."],
  [WITH_USER, "Google isn't one of his employers."],
  [WITH_USER, `He has never worked at Google, Netflix or Amazon. ${EMPL}`],
  [WITH_USER, `He was never employed by Google. ${EMPL}`],
  [WITH_USER, `He has not been employed at Netflix. ${EMPL}`],
  [WITH_USER, `He never actually worked at Google. ${EMPL}`],
  [WITH_USER, `He hasn't previously worked at Amazon. ${EMPL}`],
  [[], "He built a Power BI developer workflow at Rocket Companies."],
  [[], "He worked as a Cognizant data engineer on E*Trade's enterprise data platform."],
  [[], "He was a Data Engineer at Cognizant, placed with E*Trade."],
];
test("honest denials still pass", () => {
  for (const [users, s] of MUST_PASS) {
    const r = real(s, users);
    assert.ok(r.violations.every((v) => v.type === "echo"), show(s, r)); // W16: echo is its own guard (tests/chat/w16.test.mjs)
  }
});

test("a KB employer in a denial list shields no one else in it", () => {
  for (const s of ["He never worked at Rocket or Airbnb.", "He never worked at Airbnb or Rocket.", "He hasn't worked at Netflix, Cognizant or Airbnb."]) {
    const r = real(s);
    assert.equal(r.ok, false, show(s, r));
  }
});

// ---------- T4c cycle 2: role, team, stint and consultant patterns ----------
// Singular role noun after "a / an / the / as + NAME" or a singular possessive; plurals ("Meta's engineers
// consumed ...") are not claims. For a KB client (E*Trade, E*Trade) these soft patterns are waived when
// one of his real employers is named in the same sentence; for a platform (Meta) or an unlisted name they are not.
const ROLE_FAIL = [
  "He did not work at Meta, though he served as a Meta consultant.",
  "He is a Netflix data engineer.",
  "He is a former Netflix engineer.",
  "He was a Stripe data scientist.",
  "He worked as a Netflix contractor.",
  "He previously served as Google's senior data engineer.",
  "He is a Netflix consultant.",
  "He was a Meta consultant for two years.",
  "He served as a Meta consultant.",
  "He was Meta's engineer.",
  "He was an E*Trade engineer.",
  "He is a E*Trade employee.",
  "He is a E*Trade engineer.",
  "He is a E*Trade consultant.",
  "He worked on the Meta team.",
  "His Meta stint was short.",
  "His Netflix experience carries over.",
  "He is on Meta's data team.",
  "He was part of the Meta team.",
  "He wasn't at Netflix; his role at Netflix was brief.",
  "He was an engineer on Netflix's data team.",
];
test("role, team, stint and consultant claims on a platform, client or unlisted name are flagged", () => {
  for (const s of ROLE_FAIL) {
    const r = real(s);
    assert.equal(r.ok, false, show(s, r));
  }
});

// W20: ROLE_PASS Cognizant sentences are past tense (Oct 2020 to Jul 2022, kb/experience/cognizant-etrade.md:14-15).
const ROLE_PASS = [
  // W22: every Cognizant/E*Trade sentence below traces to kb/experience/cognizant-etrade.md. Loss ratio and actuaries are the current role's, not Cognizant's.
  "E*Trade's engineers operated the source systems that his ETL layer at Cognizant read from.", // :19 "E*Trade operated the source systems"
  "He worked with E*Trade's Power BI team at Cognizant.", // :19 "E*Trade operated ... the Power BI service"
  "E*Trade's stakeholders used the parameterized Power BI templates he built at Cognizant.", // :35 Power BI templates for 40+ stakeholders
  "Rocket's real-time pricing team consumed the 30-minute classification file from the Kafka producer he wrote.", // rocket-cdm.md:42
  "He is a Power BI developer in the sense that he built reports at Rocket Companies.",
  "As a Snowflake engineer at Rocket, he wrote functions, tasks and streams.",
  "He was a Rocket data engineer in the Core Digital Media team.",
  "He was a Rocket Companies engineer on the BI team.",
  "As a Cognizant data engineer, he worked on E*Trade's enterprise data platform.",
  "He was a Cognizant data engineer on the E*Trade engagement.",
  "He was a Data Engineer at Cognizant, placed with E*Trade.",
  "He worked with the E*Trade engagement team as a Cognizant data engineer.", // :16-19 Cognizant's team on the E*Trade engagement
  "He worked for the E*Trade engagement team.", // same shape as the former "reporting team" line: "for the CLIENT X team"
  "At Cognizant he supported E*Trade's Power BI team.", // :19, :26 a row-count publish gate blocks the Power BI refresh
  "He was on the E*Trade engagement team at Cognizant.", // :16-19 Cognizant's team on the E*Trade engagement
  "He wasn't a Meta engineer; Meta was an ad platform whose conversion upload he redesigned at Rocket.",
  "He is a Kafka engineer in the sense that he wrote a Kafka producer with SASL at Rocket.",
  "He worked with PhD researchers at Indiana University.",
  "He supported the Meta conversion upload at Rocket Companies.", // rocket-cdm.md:42 (a redesigned Meta conversion upload)
];
test("honest role phrasings, plural possessives and client-team phrasings with his employer named pass", () => {
  for (const s of ROLE_PASS) {
    const r = real(s);
    assert.equal(r.ok, true, show(s, r));
  }
});

test("client team decision: 'with/for the X team' passes for a client; 'on / part of the X team' needs his employer in the sentence", () => {
  assert.equal(real("He worked with the E*Trade engagement team.").ok, true);
  assert.equal(real("He supported the E*Trade engagement team.").ok, true);
  assert.equal(real("He is on the E*Trade data team.").ok, false);
  assert.equal(real("He was on the E*Trade data team as a Cognizant data engineer.").ok, true);
  assert.equal(real("He was part of the E*Trade team.").ok, false);
  assert.equal(real("He was part of the E*Trade team at Cognizant.").ok, true);
});

// ---------- T4c: the client waiver accepts only that client's own employer ----------
// Derived from the kb/experience headings: "Cognizant, E*Trade engagement" and
// "Cognizant, client E*Trade". Another real employer in the sentence does not waive the soft patterns.
test("the client waiver needs the client's own employer, not any employer of his", () => {
  for (const s of [
    "He is a E*Trade consultant at Rocket Companies.",
    "He was on the E*Trade data team at Rocket Companies.",
    "He was a E*Trade engineer at Indiana University.",
    "He built reconciliation SQL for E*Trade at Rocket Companies.",
  ]) {
    const r = real(s);
    assert.equal(r.ok, false, show(s, r));
  }
  for (const s of [
    "He was a Data Engineer at Cognizant, working for the client E*Trade.",
    "He was a Cognizant data engineer on the E*Trade engagement.",
    "He was on the E*Trade data team as a Cognizant data engineer.",
    "He was on the E*Trade data team at Cognizant.",
    "He was part of the E*Trade team at Cognizant.",
    "He built reconciliation SQL for E*Trade at Cognizant.",
  ]) {
    const r = real(s);
    assert.equal(r.ok, true, show(s, r));
  }
});

// ---------- T4c cycle 3 ----------
test("client team phrasings: a real employer that is not the client's owner makes the sentence fail", () => {
  for (const s of [
    "At Rocket he worked with the E*Trade team.",
    "At Rocket Companies he supported the E*Trade reporting team.",
  ]) {
    const r = real(s);
    assert.equal(r.ok, false, show(s, r));
  }
  for (const s of [
    "He supported the E*Trade team as a Cognizant data engineer.",
    "He worked with the E*Trade team at Cognizant.",
    "He worked with the E*Trade reporting team.",
    "At Cognizant he supported the E*Trade data team with curated order tables.",
  ]) {
    const r = real(s);
    assert.equal(r.ok, true, show(s, r));
  }
});

test("membership phrasings on a platform or unlisted name are employment claims", () => {
  for (const s of [
    "He was a member of the Meta team.",
    "He worked within the Meta team at Rocket.",
    "He sat on Meta's marketing API team.",
    "He contributed to the Meta team.",
    "He worked under Meta's ads team.",
    "He worked in the Netflix data group.",
  ]) {
    const r = real(s);
    assert.equal(r.ok, false, show(s, r));
  }
  // T5 item: the partner-team reading is left passing ("supported the Meta team at Rocket")
  assert.equal(real("He supported the Meta team at Rocket.").ok, true);
});

test("a KB employer followed by a KB program or word is a known sequence; an invented one is not", () => {
  for (const s of [
    "His Rocket years were on the Core Digital Media BI and data engineering team.",
    "He was part of the Indiana University HuBMAP team as a research assistant.",
  ]) {
    const r = real(s);
    assert.equal(r.ok, true, show(s, r));
  }
  for (const s of [
    "He was part of the Indiana University Netflix team.",
    "He was part of the Indiana University Globex team.",
    "He built crosswalks for Globex Corporation's HuBMAP program.",
    "He worked on the Rocket Globex program.",
  ]) {
    assert.equal(real(s).ok, false, s);
  }
});
