import assert from "node:assert/strict";
import {
  createDefaultMasterProfile,
  decryptBackupWithPassword,
  encryptBackupWithPassword,
  evaluateMasterProfileCompleteness,
  mergeParsedResumeIntoMaster,
} from "../js/core/master_profile.js";
import {
  buildMatchExplanation,
  buildStarInterviewCoach,
  diagnoseAtsV2,
  evaluateWatchlistRules,
} from "../js/core/platform_v3.js";
import {
  auditExternalJobAntifraud,
  buildCareerRadarSvg,
  buildCareerReportMarkdown,
  buildTemporalSparklineSvg,
} from "../js/ui/career_radar.js";

// 1. Master Profile merge + provenance + completeness
const base = createDefaultMasterProfile();
const merged = mergeParsedResumeIntoMaster(
  base,
  {
    seniority: "Sênior",
    country: "Brasil",
    email: "dev@empresa.com",
    linkedin: "linkedin.com/in/dev",
    skills: ["Python", "SQL", "Docker", "AWS", "FastAPI"],
    suggested_roles: ["Engenheiro Backend"],
    ats_audit: { score: 88, level: "Excelente" },
  },
  "Carlos Silva - Engenheiro Backend\nPython, SQL, Docker, AWS, FastAPI\n2021-2026: Otimizou APIs reduzindo latência em 38%."
);
assert.equal(merged.full_name, "Carlos Silva");
assert.equal(merged.skills_provenance.Python, "resume");
const comp = evaluateMasterProfileCompleteness(merged);
assert.ok(comp.completeness_score >= 80, `Expected >=80, got ${comp.completeness_score}`);

// 2. AES-256-GCM Password-Encrypted Backup Roundtrip + Wrong Password Rejection
const secretData = { masterProfile: merged, notes: { j1: "Entrevista quinta" } };
const encrypted = await encryptBackupWithPassword(secretData, "SenhaForte#2026");
assert.equal(encrypted.schema, "vagapulse_encrypted_backup_v3");
assert.ok(!encrypted.ciphertext.includes("Carlos"));
const decrypted = await decryptBackupWithPassword(encrypted, "SenhaForte#2026");
assert.equal(decrypted.masterProfile.full_name, "Carlos Silva");
await assert.rejects(() => decryptBackupWithPassword(encrypted, "SenhaErrada123"));

// 3. Watchlist 360° Alert Engine
const alerts = evaluateWatchlistRules(
  [
    { id: "1", title: "Senior Python Engineer", company: "Nubank", modality: "Remoto", match_score: 91, salary: "R$ 18.000", skills: ["Python"] },
    { id: "2", title: "Estágio Suporte", company: "XYZ", modality: "Presencial", match_score: 30, salary: "A combinar", skills: [] },
  ],
  [{ id: "r1", keyword: "Python", modality: "Remoto", min_score: 80, only_salary: true }]
);
assert.equal(alerts.length, 1);
assert.equal(alerts[0].matches_count, 1);

// 4. ATS Intelligence 2.0 + STAR Coach (Zero Hallucination) + Match Explanation
const ats2 = diagnoseAtsV2(
  "Carlos Silva\ndev@empresa.com | linkedin.com/in/dev\nRESUMO\nEXPERIENCIA 2021-2026 Desenvolveu APIs Python e AWS reduzindo custos em 35%.\nCOMPETENCIAS Python, AWS, Docker\nFORMACAO Computacao",
  "Requisitos: Python, AWS, Docker, Kubernetes"
);
assert.ok(ats2.overall_score >= 70);
assert.ok(ats2.matched_keywords.includes("Python"));
assert.ok(ats2.missing_keywords.includes("Kubernetes"));

const coach = buildStarInterviewCoach(merged, { jobTitle: "Backend Engineer", company: "Nubank", jobDescription: "Python, AWS, Kubernetes" });
assert.ok(coach.aligned_skills.includes("Python"));
assert.ok(coach.transparent_gaps.includes("Kubernetes"));
assert.ok(coach.star_stories.some((s) => s.star_template.R_resultado.includes("[informe")));

const expl = buildMatchExplanation({ matched_skills: ["Python"], missing_skills: ["Kubernetes"], salary: "A combinar", score_breakdown: { embedding: null } }, merged);
assert.equal(expl.evidence[0].source, "Extraída do currículo");
assert.ok(expl.limitations.length >= 2);

// 5. Trust Intelligence + Career Radar + Sparkline + Report MD
const risk = auditExternalJobAntifraud({ url: "http://bit.ly/vaga", text: "Pague via pix taxa de inscricao e envie foto do CPF no WhatsApp agora!" });
assert.equal(risk.tier.label, "Risco crítico");
assert.ok(buildCareerRadarSvg([{ label: "ATS", value: 88 }]).includes("<svg"));
assert.ok(buildTemporalSparklineSvg([{ label: "v1", ats: 70 }, { label: "v2", ats: 88 }]).includes("+18 pts"));
assert.ok(buildCareerReportMarkdown({ profile: { filename: "cv.pdf", ats_audit: { score: 88, level: "Excelente" } }, skills: ["Python"] }).includes("88/100"));

console.log("VAGAPULSE_V3_JS_SUITE_OK");
