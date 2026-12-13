// The example résumé in JSON Resume format. Alex Example is a fictional person: the
// employers, school, projects and contact details are invented placeholders
// (example.com is reserved for documentation, 555-01xx numbers for fiction).
// The certification names are real credentials, listed only as examples.

import { SCHEMA_URL } from "./resume-model.js";

export const EXAMPLE_NAME = "Alex Example";

export const EXAMPLE_RESUME = Object.freeze({
  $schema: SCHEMA_URL,
  basics: {
    name: EXAMPLE_NAME,
    label: "Data engineer · Analytics & cloud",
    email: "alex@example.com",
    phone: "+1 202-555-0100",
    url: "https://example.com/alex",
    summary:
      "Data engineer with eight years in IT and data: from service desk to building reliable pipelines, warehouses and dashboards that teams use every day. Comfortable owning a data platform end to end, from ingestion and modelling to cost control, access management and documentation. Looking for a senior role where data quality and security are treated as product features.",
    location: { city: "Sample City", region: "Remote-friendly" },
    profiles: [
      { network: "GitHub", username: "alex-example", url: "https://example.com/github/alex-example" },
      { network: "LinkedIn", username: "alex-example", url: "https://example.com/linkedin/alex-example" },
    ],
  },
  work: [
    {
      name: "Acme Retail Group (fictional)",
      position: "Senior Data Engineer",
      location: "Sample City · hybrid",
      startDate: "2022-03",
      summary: "Lead engineer of a four-person data platform team serving finance, supply chain and marketing analysts.",
      highlights: [
        "Rebuilt the nightly batch load as incremental SQL models with tests; runtime fell from 6 hours to 40 minutes and missed morning reports dropped to zero.",
        "Added automated data-quality checks to 120 business-critical tables; incidents reported by analysts fell by 60% within a year.",
        "Cut cloud warehouse spend by 28% through partitioning, clustering and a monthly query-cost review.",
        "Introduced role-based access and column masking for personal data, closing three internal audit findings.",
      ],
    },
    {
      name: "Example Logistics Ltd (fictional)",
      position: "Analytics Engineer",
      location: "Sample City",
      startDate: "2019-06",
      endDate: "2022-02",
      summary: "Moved from ad-hoc reporting to a modelled warehouse and self-service dashboards.",
      highlights: [
        "Built a delivery-delay dashboard used daily by 40 dispatchers; on-time deliveries rose from 91% to 95% in two quarters.",
        "Automated 14 weekly spreadsheet reports with scheduled Python jobs, saving about 10 analyst hours per week.",
        "Wrote the team's SQL style guide and review checklist; adopted by three other teams.",
      ],
    },
    {
      name: "Sample City Council (fictional)",
      position: "IT Support Specialist",
      location: "Sample City",
      startDate: "2017-08",
      endDate: "2019-05",
      highlights: [
        "Resolved around 25 tickets a day with a 94% first-contact resolution rate.",
        "Rolled out multi-factor authentication to 300 staff accounts with a step-by-step guide and drop-in sessions.",
      ],
    },
  ],
  projects: [
    {
      name: "Home energy dashboard (personal project)",
      description: "Loads smart-meter CSV exports into DuckDB and publishes a static dashboard of daily and seasonal usage.",
      highlights: ["Processes five years of half-hourly readings in under ten seconds on a laptop."],
      keywords: ["Python", "DuckDB", "SQL"],
      url: "https://example.com/alex/energy",
    },
    {
      name: "Data-quality checklist (open-source template)",
      description: "A checklist and example tests for freshness, completeness and uniqueness that teams can copy into their pipelines.",
      keywords: ["SQL", "Documentation"],
      url: "https://example.com/alex/dq-checklist",
    },
  ],
  education: [
    {
      institution: "Example University of Technology (fictional)",
      area: "Computer Science",
      studyType: "BSc",
      startDate: "2014",
      endDate: "2017",
      courses: ["Databases", "Statistics", "Computer networks"],
    },
  ],
  certificates: [
    { name: "AWS Certified Data Engineer – Associate", issuer: "Amazon Web Services", date: "2024-06" },
    { name: "Microsoft Certified: Fabric Data Engineer Associate", issuer: "Microsoft", date: "2025-03" },
    { name: "CompTIA Security+", issuer: "CompTIA", date: "2024-02" },
  ],
  skills: [
    { name: "Data engineering", keywords: ["SQL", "ELT pipelines", "Apache Spark", "Apache Airflow", "dbt", "Data modelling", "Data-quality testing"] },
    { name: "Analytics", keywords: ["Power BI", "Tableau", "A/B test analysis", "KPI design", "Statistics"] },
    { name: "Cloud", keywords: ["AWS", "Microsoft Azure", "Terraform", "Docker", "Cost optimisation"] },
    { name: "Programming", keywords: ["Python", "SQL", "Bash", "Git", "CI/CD"] },
    { name: "Security basics", keywords: ["Least-privilege access", "MFA rollout", "Data masking", "GDPR awareness", "Incident reporting"] },
  ],
  languages: [
    { language: "English", fluency: "Native" },
    { language: "German", fluency: "Professional working proficiency (B2)" },
    { language: "Spanish", fluency: "Elementary (A2)" },
  ],
});
