export const escapeHtml = (text: unknown): string =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Text as HTML, keeping its line breaks. */
export const textToHtml = (text: unknown): string => escapeHtml(text).replace(/\n/g, "<br>");
