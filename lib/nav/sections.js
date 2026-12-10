// Section list in D09 order: Hero, Experience, Projects, Stack, Contact, Now. Ids are the anchors
// (PLAN s3); labels are the dock and palette text.
export const SECTIONS = Object.freeze([
  Object.freeze({ id: "top", label: "Home" }),
  Object.freeze({ id: "experience", label: "Experience" }),
  Object.freeze({ id: "projects", label: "Projects" }),
  Object.freeze({ id: "stack", label: "Stack" }),
  Object.freeze({ id: "contact", label: "Contact" }),
  Object.freeze({ id: "now", label: "Now" }),
]);

export const SECTION_IDS = Object.freeze(SECTIONS.map((s) => s.id));
