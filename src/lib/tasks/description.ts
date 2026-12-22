/** Keep the full text in the description and suggest a short, editable title. */
export function moveToDescription(title: string, previous = "") {
  const beginning = Array.from(title.slice(0, 160)).slice(0, 80).join("");
  const end = beginning.lastIndexOf(" ");
  const text = (end >= 40 ? beginning.slice(0, end) : beginning).trimEnd() + "…";
  return { text, description: previous ? previous + "\n" + title : title };
}

/** The quick form accepts plain text. Rich descriptions elsewhere use editor HTML. */
export function descriptionHtml(value = "") {
  if (!value.trim()) return "";
  const escaped = value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return "<p>" + escaped.replace(/\r\n?|\n/g, "<br>") + "</p>";
}

// Leave room for a conversation link under the API's HTML size limit.
export const DESCRIPTION_HTML_LIMIT = 199_000;
