import type { Schemas } from "@/lib/api/types";

export type CreditRole = Schemas["CreditRoleKey"];
export type Degree = Schemas["Degree"];

export const creditRoles: Record<CreditRole, { label: string; definition: string }> = {
  conceptualization: {
    label: "Conceptualization",
    definition: "Ideas; formulating research goals and aims.",
  },
  data_curation: {
    label: "Data curation",
    definition: "Managing, cleaning and maintaining research data.",
  },
  formal_analysis: {
    label: "Formal analysis",
    definition: "Applying statistical or computational techniques to data.",
  },
  funding_acquisition: {
    label: "Funding acquisition",
    definition: "Securing the financial support for the project.",
  },
  investigation: {
    label: "Investigation",
    definition: "Conducting the research, collecting data or evidence.",
  },
  methodology: { label: "Methodology", definition: "Designing the methods and models." },
  project_administration: {
    label: "Project administration",
    definition: "Managing and coordinating research activity.",
  },
  resources: {
    label: "Resources",
    definition: "Providing materials, instruments, samples or tools.",
  },
  software: { label: "Software", definition: "Programming and developing software or code." },
  supervision: { label: "Supervision", definition: "Oversight and mentorship of the research." },
  validation: { label: "Validation", definition: "Verifying that results are reproducible." },
  visualization: {
    label: "Visualization",
    definition: "Preparing figures and visual presentation of data.",
  },
  writing_original_draft: {
    label: "Writing: original draft",
    definition: "Writing the first draft of the work.",
  },
  writing_review_editing: {
    label: "Writing: review & editing",
    definition: "Critical review, commentary and revision.",
  },
};

export const creditRoleKeys = Object.keys(creditRoles) as [CreditRole, ...CreditRole[]];

export const degreeLabels: Record<Degree, string> = {
  lead: "Lead",
  equal: "Equal",
  supporting: "Supporting",
};

export const degreeKeys = Object.keys(degreeLabels) as [Degree, ...Degree[]];

export function roleLabel(role: CreditRole) {
  return creditRoles[role]?.label ?? role;
}
