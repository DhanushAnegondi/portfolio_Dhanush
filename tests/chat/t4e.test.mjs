// T4e: honest tool, platform and cloud denials ("He hasn't used Azure; his cloud work is on AWS.") must pass the
// claim check against the real KB. The exemption covers exactly the span of the denied object(s): a second,
// non-denied mention of the same name, or a positive claim elsewhere in the sentence, still takes the ordinary
// check. Visitor-typed words are never evidence.
import test from "node:test";
import assert from "node:assert/strict";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { KB_TEXT as REAL_KB } from "../../lib/kb.generated.js";

const real = (a, users = []) => claimCheck(a, REAL_KB, users);
const show = (s, r) => `${s} -> ${JSON.stringify(r.violations.map((v) => `${v.type}:${v.value}`))}`;
const WITH_USER = ["Does he know Azure, Confluent, Google Cloud, GCP or Kubernetes? He ran Azure Data Factory at Rocket, right?"];

export const MUST_PASS = [
  // the three reproduced by the lead
  "He hasn't used Azure; his cloud work is on AWS.",
  "He has not worked with Confluent; his Kafka experience is with Apache Kafka.",
  "He has no Google Cloud experience; his cloud work is AWS.",
  // lists exempt each listed name
  "He hasn't used Azure or GCP; his cloud work is AWS.",
  "He hasn't used Azure, GCP or Confluent; his cloud work is AWS.",
  "He has never worked with Azure and GCP; his cloud work is AWS.",
  // other shapes
  "He does not have hands-on Kubernetes experience.",
  "He doesn't have hands-on Azure experience; his cloud work is AWS.",
  "Confluent isn't part of his production work; he ran Apache Kafka at Rocket.",
  "Azure wasn't part of his production work; his cloud work is AWS.",
  "Azure, GCP and Confluent aren't part of his production work.",
  "He has no production Azure experience; his cloud work is AWS.",
  "He has no Google Cloud production experience; his cloud work is AWS.",
  "He has no Azure in his production work; his cloud work is AWS.",
  "There is no Confluent in his work history; his Kafka work is Apache Kafka.",
  "He never actually touched GCP; his cloud work is AWS.",
  "He has never previously deployed on Azure; his cloud work is AWS.",
  "He hadn't operated Confluent; he ran Apache Kafka at Rocket.",
  "He didn't use Google Cloud; his cloud work is AWS.",
  "He has no hands-on Azure background.",
  // cycle 2: more honest shapes
  "Kubernetes is not something he has used in production.",
  "He has not worked on Azure.",
  "Azure is not part of his production work, and neither is GCP.",
  "Spark concepts carry over to the JVM APIs.",
  "He is employed by Talanton Technologies and works as a consultant on the Liberty Mutual engagement as a Senior Data Engineer.",
  "He hasn't used Azure, Kubernetes or Terraform in production.",
  "He does not have Azure, Google or Amazon experience; his cloud work is AWS.",
  // cycle 3: a short qualifier after the denied object; his own titles are never names or employers
  "He has not used Google Cloud as a platform in production. At Rocket he ran AWS pipelines.",
  "He has not used Azure as a tool in production; his cloud work is AWS.",
  "He hasn't used GCP professionally; his cloud work is AWS.",
  "He is a Senior Data Engineer employed by Talanton Technologies and works as a consultant on the Liberty Mutual engagement; the employer is Talanton.",
  "He is a Data Engineer employed by Rocket Companies in Core Digital Media.",
  // pre-existing honest shapes that must keep passing
  "He has not used Kubernetes in production.",
  "Kubernetes isn't part of his production work.",
];

export const MUST_FAIL = [
  "He hasn't used Azure; at Rocket he deployed on Azure.",
  "He has no Azure certification but ran Azure Data Factory at Rocket.",
  "He never used Confluent, then moved everything to Confluent Cloud at Talanton.",
  "He has not just used Kubernetes, he ran it in production.",
  // widened-exemption probes: the denial covers its own names only
  "He hasn't used Azure; he built Azure pipelines at Rocket.",
  "He hasn't used Azure or GCP; at Rocket he ran GCP pipelines.",
  "He has no Google Cloud experience; at Rocket he built on Google Cloud.",
  "He has no Google Cloud experience, but he worked at Google.",
  "He hasn't used Azure, yet he deployed Confluent at Rocket.",
  "Confluent isn't part of his production work; he ran Confluent Cloud at Talanton.",
  "He has no Azure in his production work, but he ran Azure at Talanton.",
  "He never used GCP; he led GCP migrations at Rocket.",
  "He doesn't have hands-on Azure experience, though he built Azure Synapse pipelines.",
  "He hasn't used Azure; he was an Azure engineer at Rocket.",
  "He hasn't used Azure and he reduced Azure costs by 45%.",
  // cycle 2: a list never swallows the subject of a new clause, and a name repeated later takes the ordinary check
  "He hasn't used Azure, and Kubernetes powered the Liberty Mutual platform.",
  "He hasn't used Azure, Kubernetes or Terraform, and Redshift served his Cognizant reports.",
  "He hasn't used Azure, and Google hired him before Rocket.",
  "He does not have Azure, Google or Amazon experience, yet he led the Amazon team at Rocket.",
  "He never used Redshift, and Hadoop is what ran his Cognizant jobs.",
  "He did not use Pulsar, and Pulsar topics fed the Liberty Mutual platform.",
  "He has not used Azure as a platform, and he built Azure pipelines at Rocket.",
  "He is a Netflix engineer employed by Talanton Technologies.",
  "He was a Fabrikam Data Engineer employed by Talanton Technologies.",
  "He was a Meta data engineer employed by Rocket Companies.",
  "He has never used Confluent. At Talanton he moved everything to Confluent Cloud.",
  "He deployed Azure, Kubernetes isn't part of his production work.",
  // a denial scoped to one employer, or followed by a pronoun claim, is not a plain denial
  "Azure isn't part of his production work at Fabrikam Analytics.",
  "Azure isn't part of his production work at Rocket Companies.",
  "He hasn't used Azure; he ran it at Rocket.",
  "Azure isn't part of his production work. He has used it at Rocket Companies.",
];

for (const s of MUST_PASS) {
  test(`T4e passes: ${s}`, () => {
    for (const users of [[], WITH_USER]) {
      const r = real(s, users);
      assert.equal(r.ok, true, show(s, r));
    }
  });
}
for (const s of MUST_FAIL) {
  test(`T4e flags: ${s}`, () => {
    for (const users of [[], WITH_USER]) {
      const r = real(s, users);
      assert.equal(r.ok, false, show(s, r));
    }
  });
}
