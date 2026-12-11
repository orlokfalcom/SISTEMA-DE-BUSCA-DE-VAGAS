/**
 * VagaPulse — Utilitários Modulares de DOM, Segurança de URL e Sanitização
 */

export const AVATAR_PALETTE = [
  ["rgba(59,130,246,0.14)", "#60a5fa"],
  ["rgba(34,197,94,0.14)", "#4ade80"],
  ["rgba(245,158,11,0.14)", "#fbbf24"],
  ["rgba(168,85,247,0.14)", "#c084fc"],
  ["rgba(20,184,166,0.14)", "#2dd4bf"],
  ["rgba(244,63,94,0.14)", "#fb7185"],
];

export function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function safeHttpUrl(url) {
  const raw = String(url || "").trim();
  if (!raw) return "#";
  try {
    const base = typeof window !== "undefined" ? window.location.origin : "https://vagapulse.local";
    const parsed = new URL(raw, base);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
  } catch {}
  return "#";
}

export function sanitizePlainMap(obj, valueValidator) {
  const out = {};
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return out;
  for (const [k, v] of Object.entries(obj)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    if (valueValidator(v)) out[k] = v;
  }
  return out;
}

export function buildCompanyAvatarHtml(company, small = false) {
  const clean = String(company || "VP").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const initials = words.length >= 2 ? (words[0][0] + words[1][0]).toUpperCase() : clean.slice(0, 2).toUpperCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  const [bg, fg] = AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
  return `<span class="company-avatar ${small ? "company-avatar-sm" : ""}" style="--avatar-bg:${bg};--avatar-fg:${fg};" aria-hidden="true">${escapeHtml(initials)}</span>`;
}

export function isSupportedResumeFile(file) {
  const name = String(file?.name || "").toLowerCase();
  return name.endsWith(".pdf") || name.endsWith(".docx");
}
