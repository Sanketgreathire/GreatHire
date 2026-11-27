
export const cleanJobDescription = (value) => {
  if (!value) {
    return "Job description is not available.";
  }

  if (typeof value !== "string") {
    value =
      value.description ||
      value.snippet ||
      value.text ||
      value.content ||
      String(value);
  }

  let text = value.replace(/<br\s*\/?>/gi, "\n");

  text = text.replace(
    /<\/(p|div|li|h[1-6])\s*>/gi,
    "\n"
  );

  // Remove HTML tags and decode HTML entities.
  const parser = new DOMParser();
  const doc = parser.parseFromString(text, "text/html");

  text = doc.body.textContent || "";

  // Clean unwanted spaces and formatting.
  text = text
    .replace(/\u00a0/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n/g, "\n\n")
    .trim();

  // Remove dots only at the beginning and end.
  text = text.replace(/^\s*\.{3,}|\.{3,}\s*$/g, "").trim();

  return text || "Job description is not available.";
};
