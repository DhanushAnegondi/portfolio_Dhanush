// How a source chip reads: the kb title without its trailing parenthetical ("(personal project)"), plus a
// tiny tag for where it comes from. Roles are the kb role slugs the server sends (lib/chat/sources.js).
const TAGS = Object.freeze({
  projects: "Project",
  "current-role": "Current role",
  "rocket-cdm": "Rocket",
  "cognizant-etrade": "Cognizant",
  "indiana-university-hubmap": "IU",
});

export const roleTag = (role) => (Object.hasOwn(TAGS, role) ? TAGS[role] : "");

// Only a suffix after other text is cut, so a title that is only a parenthetical stays whole.
export function chipLabel(title) {
  const cut = title.replace(/\s+\([^()]*\)\s*$/, "").trim();
  return cut || title;
}
