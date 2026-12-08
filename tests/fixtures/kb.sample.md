<!-- TEST FIXTURE. Every person, employer, project and number below is fictional and exists only
     to exercise the chat backend offline. It makes no claim about the real site owner. The layout
     mimics the compiled KB: "=== FILE: kb/experience/..." sections with a "# Employer (dates)" heading
     and an "Employer:" line. -->

=== FILE: kb/profile.md ===
# profile
name: Sam Sample
contact: email is listed in the contact section of the page (fixture value: sam@example.test)
education: M.S. Data Science, Example State University, 2019-2021

=== FILE: kb/experience/fabrikam.md ===
# Fabrikam Analytics (Jan 2021 to Mar 2024)
- Employer: Fabrikam Analytics.
role: Senior Data Engineer, Fabrikam Analytics, Jan 2021 - Mar 2024
- Built a Kafka streaming pipeline that handled 18,500 events per second (fixture run F-1, 2023-06-01).
- Cut batch report latency from 42 minutes to 6 minutes (fixture run F-2, 2023-09-14).
- Owned the Airflow scheduling layer for 120 DAGs.
- Worked in a 5-person platform pod.

=== FILE: kb/experience/contoso.md ===
# Contoso Retail Systems (Jun 2018 to Dec 2020)
- Employer: Contoso Retail Systems.
role: Data Engineer, Contoso Retail Systems, Jun 2018 - Dec 2020
- Loaded nightly warehouse tables with Spark and SQL.
- Reduced nightly load time by 35% (fixture run C-1).

=== FILE: kb/projects/stream-lab.md ===
# projects/stream-lab
kind: learning project
- stream-lab is a personal learning project that runs Flink jobs over a replayed Kafka topic.

=== FILE: kb/skills.md ===
# skills
- Kafka: production (Fabrikam Analytics)
- Spark: production (Contoso Retail Systems)
- Airflow: production (Fabrikam Analytics)
- SQL: production (both roles)
- Python: production (both roles)
- Flink: learning (project stream-lab)
