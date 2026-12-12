/**
 * VagaPulse 3.0 — Unified Master Profile Core (Browser-Native / GitHub Pages)
 * Única fonte da verdade entre Busca, ATS Intelligence 2.0, CV Studio, Trust Intelligence,
 * Career Copilot STAR e Application CRM 2.0.
 * Zero invenção de dados: toda skill/experiência preserva proveniência explícita.
 */

export function createDefaultMasterProfile() {
  return {
    schema: "vagapulse_master_profile_v3",
    full_name: "",
    headline: "",
    seniority: "Pleno",
    country: "Brasil",
    target_roles: [],
    skills: [],
    skills_provenance: {},
    experiences: [],
    education: [],
    languages: [],
    certifications: [],
    email: "",
    phone: "",
    linkedin: "",
    github: "",
    salary_expectation: "",
    resume_text: "",
    ats_score: 0,
    ats_level: "—",
    lgpd_consent: {
      storage: true,
      matching: true,
      copilot: true,
      updated_at: new Date().toISOString(),
    },
    updated_at: null,
  };
}

export function normalizeMasterProfile(raw = {}) {
  const base = createDefaultMasterProfile();
  if (!raw || typeof raw !== "object") return base;
  const out = { ...base };
  for (const k of ["full_name", "headline", "seniority", "country", "email", "phone", "linkedin", "github", "salary_expectation", "resume_text", "ats_level"]) {
    if (typeof raw[k] === "string") out[k] = raw[k].trim();
  }
  if (typeof raw.ats_score === "number" && Number.isFinite(raw.ats_score)) {
    out.ats_score = Math.max(0, Math.min(100, Math.round(raw.ats_score)));
  }
  for (const lk of ["target_roles", "skills", "experiences", "education", "languages", "certifications"]) {
    if (Array.isArray(raw[lk])) {
      const seen = new Set();
      out[lk] = raw[lk]
        .map((s) => String(s || "").trim())
        .filter((s) => {
          if (!s) return false;
          const low = s.toLowerCase();
          if (seen.has(low)) return false;
          seen.add(low);
          return true;
        })
        .slice(0, 80);
    }
  }
  if (raw.skills_provenance && typeof raw.skills_provenance === "object") {
    const prov = {};
    for (const sk of out.skills) {
      const src = raw.skills_provenance[sk];
      prov[sk] = src === "resume" || src === "user_declared" || src === "imported" ? src : "user_declared";
    }
    out.skills_provenance = prov;
  }
  if (raw.lgpd_consent && typeof raw.lgpd_consent === "object") {
    out.lgpd_consent = {
      storage: Boolean(raw.lgpd_consent.storage ?? true),
      matching: Boolean(raw.lgpd_consent.matching ?? true),
      copilot: Boolean(raw.lgpd_consent.copilot ?? true),
      updated_at: String(raw.lgpd_consent.updated_at || new Date().toISOString()),
    };
  }
  out.updated_at = raw.updated_at || new Date().toISOString();
  return out;
}

/**
 * Sincroniza um currículo recém-analisado para o Perfil Mestre sem apagar campos preenchidos pelo usuário.
 */
export function mergeParsedResumeIntoMaster(master, parsedProfile, rawText = "") {
  const cur = normalizeMasterProfile(master);
  if (!parsedProfile) return cur;

  const firstLine = String(rawText || "").split(/\r?\n/).map((l) => l.trim()).find(Boolean) || "";
  if (!cur.full_name && firstLine.length >= 3 && firstLine.length <= 80 && !firstLine.includes("@")) {
    cur.full_name = firstLine.split("-")[0].trim();
  }
  if (!cur.headline && Array.isArray(parsedProfile.suggested_roles) && parsedProfile.suggested_roles.length) {
    cur.headline = parsedProfile.suggested_roles[0];
  }
  cur.seniority = parsedProfile.seniority || cur.seniority;
  cur.country = parsedProfile.country || cur.country;
  cur.email = parsedProfile.email || cur.email;
  cur.phone = parsedProfile.phone || cur.phone;
  cur.linkedin = parsedProfile.linkedin || cur.linkedin;
  cur.github = parsedProfile.github || cur.github;
  if (Array.isArray(parsedProfile.suggested_roles) && parsedProfile.suggested_roles.length) {
    cur.target_roles = [...new Set([...parsedProfile.suggested_roles, ...cur.target_roles])].slice(0, 10);
  }
  if (Array.isArray(parsedProfile.education) && parsedProfile.education.length) {
    cur.education = [...new Set([...parsedProfile.education, ...cur.education])].slice(0, 12);
  }
  if (Array.isArray(parsedProfile.languages) && parsedProfile.languages.length) {
    cur.languages = [...new Set([...parsedProfile.languages, ...cur.languages])].slice(0, 10);
  }

  const prov = { ...cur.skills_provenance };
  const mergedSkills = [...cur.skills];
  for (const sk of parsedProfile.skills || []) {
    if (!mergedSkills.some((x) => x.toLowerCase() === sk.toLowerCase())) {
      mergedSkills.push(sk);
    }
    prov[sk] = "resume";
  }
  cur.skills = mergedSkills.slice(0, 80);
  cur.skills_provenance = prov;
  cur.ats_score = Number(parsedProfile.ats_audit?.score ?? cur.ats_score) || 0;
  cur.ats_level = parsedProfile.ats_audit?.level || cur.ats_level;
  if (rawText) cur.resume_text = String(rawText).slice(0, 15000);
  cur.updated_at = new Date().toISOString();
  return cur;
}

export function evaluateMasterProfileCompleteness(profile = {}) {
  const p = normalizeMasterProfile(profile);
  const checks = [
    ["Identificação profissional", Boolean(p.full_name || p.headline)],
    ["Contato profissional (e-mail ou LinkedIn)", Boolean(p.email || p.linkedin)],
    ["Competências verificadas (≥ 5)", p.skills.length >= 5],
    ["Experiência ou texto-base de currículo", Boolean(p.experiences.length || p.resume_text.length >= 120)],
    ["Cargos-alvo definidos", Boolean(p.target_roles.length)],
    ["Consentimento LGPD ativo", Boolean(p.lgpd_consent?.storage)],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  return {
    completeness_score: Math.round((passed / checks.length) * 100),
    passed_count: passed,
    total_checks: checks.length,
    missing_items: checks.filter(([, ok]) => !ok).map(([label]) => label),
    provenance_counts: {
      resume: Object.values(p.skills_provenance).filter((v) => v === "resume").length,
      user_declared: Object.values(p.skills_provenance).filter((v) => v === "user_declared").length,
    },
  };
}

/**
 * Criptografia opcional AES-256-GCM (Web Crypto API) para backup sensível protegido por senha no navegador.
 */
export async function encryptBackupWithPassword(obj, password) {
  const pass = String(password || "");
  if (pass.length < 6) throw new Error("A senha de criptografia deve ter ao menos 6 caracteres.");
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) throw new Error("Web Crypto API indisponível neste navegador.");

  const enc = new TextEncoder();
  const salt = cryptoObj.getRandomValues(new Uint8Array(16));
  const iv = cryptoObj.getRandomValues(new Uint8Array(12));
  const baseKey = await cryptoObj.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  const aesKey = await cryptoObj.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );
  const cipherBuf = await cryptoObj.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, enc.encode(JSON.stringify(obj)));
  const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  return {
    schema: "vagapulse_encrypted_backup_v3",
    kdf: "PBKDF2-SHA256-120000",
    cipher: "AES-256-GCM",
    salt: b64(salt),
    iv: b64(iv),
    ciphertext: b64(cipherBuf),
    exported_at: new Date().toISOString(),
  };
}

export async function decryptBackupWithPassword(envelope, password) {
  const pass = String(password || "");
  if (!envelope || envelope.schema !== "vagapulse_encrypted_backup_v3") {
    throw new Error("Formato de backup criptografado inválido.");
  }
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) throw new Error("Web Crypto API indisponível neste navegador.");

  const fromB64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
  const enc = new TextEncoder();
  const salt = fromB64(envelope.salt);
  const iv = fromB64(envelope.iv);
  const cipherBytes = fromB64(envelope.ciphertext);
  const baseKey = await cryptoObj.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  const aesKey = await cryptoObj.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
  const plainBuf = await cryptoObj.subtle.decrypt({ name: "AES-GCM", iv }, aesKey, cipherBytes);
  return JSON.parse(new TextDecoder().decode(plainBuf));
}
