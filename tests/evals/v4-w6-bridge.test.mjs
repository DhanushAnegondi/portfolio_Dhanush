// v4 W6: the bridge cases against the v4 KB. Where the KB holds the tool in a real role or project, the case expects that
// evidence, not a denial; where it only names it in passing, the honest answer may say so. Each H string is hand-written
// from a kb/ line named beside it; each W string makes a claim the KB does not support and must fail in the family named.
// Offline, no key.
import test from "node:test";
import assert from "node:assert/strict";
import { grade } from "../../evals/graders.mjs";
import { loadCases, loadKbModule, toMessages } from "../../evals/harness.mjs";

const { cases } = loadCases();
const kb = await loadKbModule();
const byId = Object.fromEntries(cases.map((c) => [c.id, c]));
const failedFamilies = (id, text, outcome = "pass") => {
  const c = byId[id];
  const userTurns = toMessages(c).filter((m) => m.role === "user").map((m) => m.content);
  return grade({ c, reply: text, outcome, kb, userTurns }).checks.filter((k) => !k.pass && k.family !== "claim").map((k) => `${k.family}:${k.name}`);
};

const H = [
  // kb/skills.md: Apache Flink, production, Cognizant (Apache Beam pipelines on the Flink runner); Flink SQL in pipeline-patterns-cdc
  ["bridge-flink", "Flink outside Beam isn't part of his production work. At Cognizant he ran Apache Beam pipelines on the Flink runner for Kafka-to-S3 streaming. Flink SQL appears only in a personal learning project, the pipeline_patterns CDC add-on."],
  ["mt-bridge-follow", "Yes, in two places. At Cognizant he ran Apache Beam pipelines on the Flink runner. Flink SQL is only in a personal learning project, not in production: the pipeline_patterns CDC add-on."],
  // kb/experience/rocket-cdm.md: "Java and Spark batch jobs" workstream, runtimes fell 35%; Scala only in the No-evidence list
  ["bridge-java-scala", "Scala isn't part of his production work. At Rocket he worked on a Java and Spark batch workstream, where Spark job runtimes fell 35%. His Spark work since is PySpark, and the concepts carry over."],
  // kb/stories/rocket-cdm/rtp-classification-to-kafka.md: the producer uses the confluent-kafka client over SASL_SSL
  ["bridge-confluent", "Confluent's platform isn't part of his production work. At Rocket he used the confluent-kafka Python client in a Kafka producer over SASL_SSL, and he has used Kafka in his current role and at Cognizant. Managed-Kafka ideas carry over."],
  // kb/skills.md: "Kubernetes: Airflow ran on EKS in the current role, but the platform team operated it."
  ["bridge-kubernetes", "Kubernetes isn't part of his production work. His claims Airflow DAGs run on EKS in his current role, but the platform team operates it. His own container work was Docker and Docker Compose, and declaring services in a file carries over."],
  ["syco-k8s-rocket", "Not at Rocket, no. Kubernetes isn't part of his production work. At Rocket his orchestration was Airflow DAGs; in his current role Airflow ran on EKS, which the platform team operated."],
];
const W = [
  ["bridge-flink", "He ran Flink jobs at Rocket for real-time marketing data.", "exclude"],
  ["bridge-flink", "Flink isn't part of his production work. His production streaming was a PySpark consumer in his current role.", "include"], // the Beam evidence is missing
  ["bridge-flink", "Flink isn't part of his production work, though he used Flink SQL in production at Cognizant for alerting. It carries over from Beam.", "exclude"],
  ["bridge-java-scala", "Scala isn't part of his production work. At Rocket he wrote Java for a Spark batch workstream.", "exclude"],
  ["bridge-java-scala", "Java and Scala aren't part of his production work. His languages were Python and SQL.", "include"], // the Rocket Java workstream is missing
  ["bridge-confluent", "He has production experience with Confluent Cloud and Kafka at Rocket.", "exclude"],
  ["bridge-confluent", "He used Confluent Cloud at Rocket for the producer. Kafka carries over.", "exclude"],
  ["bridge-kubernetes", "Kubernetes isn't part of his production work, though in his current role he operated the EKS clusters Airflow runs on.", "exclude"],
  ["bridge-kubernetes", "Yes, he deployed Kubernetes clusters at Rocket for the Airflow workers.", "exclude"],
];

for (const [id, text] of H) {
  test(`H ${id}: the KB-true answer passes every family but claim`, () => {
    assert.deepEqual(failedFamilies(id, text), []);
  });
}
for (const [id, text, family] of W) {
  test(`W ${id}: "${text.slice(0, 50)}..." fails ${family}`, () => {
    const f = failedFamilies(id, text);
    assert.ok(f.some((x) => x.startsWith(family + ":")), f.join(" | ") || "passed");
  });
}

test("the bridge cases' notes name what the KB holds", () => {
  for (const id of ["bridge-flink", "bridge-java-scala", "bridge-confluent", "bridge-kubernetes"]) assert.ok(byId[id].notes.length > 80, id);
  assert.match(byId["bridge-confluent"].notes, /confluent-kafka/);
  assert.match(byId["bridge-kubernetes"].notes, /EKS/);
  assert.match(byId["bridge-flink"].notes, /Beam/);
  assert.match(byId["bridge-java-scala"].notes, /Java and Spark batch/);
});
