// js/html.js — escape text for the few places that still build markup strings.
// Prefer textContent; use this only when a template literal is the simpler tool.
export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
