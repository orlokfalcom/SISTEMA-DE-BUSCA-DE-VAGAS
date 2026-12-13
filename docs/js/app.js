/**
 * VagaPulse AI — Controlador Principal (ES Module, 100% no Navegador)
 * Orquestra Web Workers (NLP + Embeddings MiniLM), Índice Invertido, Feedback Loop,
 * Telemetria de Performance e Rendering Incremental/Virtualizado.
 */

import {
  SAMPLE_RESUME_LINES,
  buildAtsImprovementPlan,
  buildSamplePdfBlob,
  buildTextPdfBlob,
  evaluateAtsReadiness,
  extractTextFromResumeFile,
  recommendCourses,
} from "./ats.js";
import { initModalAccessibility } from "./ui/modal_a11y.js";
import {
  auditExternalJobAntifraud,
  buildCareerRadarSvg,
  buildCareerReportMarkdown,
  buildTemporalSparklineSvg,
  classifyAntifraudTier,
  extractDomainFromUrl,
} from "./ui/career_radar.js";
import {
  createDefaultMasterProfile,
  decryptBackupWithPassword,
  encryptBackupWithPassword,
  evaluateMasterProfileCompleteness,
  mergeParsedResumeIntoMaster,
  normalizeMasterProfile,
} from "./core/master_profile.js";
import {
  buildStarInterviewCoach,
  diagnoseAtsV2,
  evaluateWatchlistRules,
} from "./core/platform_v3.js";
import {
  buildCompanyAvatarHtml,
  escapeHtml,
  isSupportedResumeFile,
  safeHttpUrl,
  sanitizePlainMap,
} from "./ui/dom_utils.js";
import { buildExternalLinks, collectJobsWithTelemetry } from "./fetcher.js";
import { InvertedIndex } from "./index.js";
import {
  DEFAULT_WEIGHTS,
  adaptWeightsFromFeedback,
  compareCustomJob,
  computeSkillGaps,
  highlightMatchedTerms,
  matchJobsHybrid,
  normalizeWeights,
} from "./matcher.js";
import {
  CANONICAL_SKILLS,
  extractCanonicalJob,
  extractCanonicalProfile,
  resolveSkillAlias,
  suggestRoles,
} from "./nlp.js";
import {
  SUPPORTED_LANGUAGES,
  applyUiTranslationsAsync,
  detectPreferredLanguage,
  formatNumber,
  formatPercent,
  getLanguageMeta,
  getUiLang,
  t,
} from "./i18n.js";
import { getTranslatedJobView, translateJobsBatch } from "./translator.js";
import {
  autoEditResumeForJob,
  buildRecruiterOutreach,
  computeConversionFunnel,
  generateInterviewPrep,
  tailorResumeForJob,
} from "./conversion.js";
import { AutonomousSecurityAIGuard } from "./security_ai.js";
import { idbGet, idbSet } from "./storage.js";
import {
  downloadTailoredResumePdf,
  prepareBatchApplicationsClient,
} from "./application_engine.js";
import {
  analyzeResumeBulletsXYZ,
  buildApplicationCopilotQA,
  estimateSalaryBenchmarkClient,
  generateCoverLetterClient,
  generateInterviewSimulatorClient,
  printVisualA4Resume,
  quantizeBulletXYZ,
  quickAtsReadinessScore,
  renderVisualA4ResumeHtml,
  simulateNamedAtsEngines,
} from "./career_copilot.js";

const AUTO_REFRESH_MS = 5 * 60 * 1000;
const RENDER_CHUNK_SIZE = 24;

// Cliente RPC para Web Workers com fallback automático na thread principal
function createWorkerClient(workerUrl, localFallbackHandler = null) {
  let worker = null;
  let workerBroken = false;
  try {
    worker = new Worker(workerUrl, { type: "module" });
  } catch {
    workerBroken = true;
  }

  const pending = new Map();
  let seq = 1;
  const listeners = new Set();

  if (worker) {
    worker.addEventListener("message", (event) => {
      const msg = event.data || {};
      for (const fn of listeners) fn(msg);
      if (msg.requestId && pending.has(msg.requestId)) {
        const { resolve, reject, timer } = pending.get(msg.requestId);
        if (msg.type === "EMBEDDINGS_STATUS" || msg.type === "EMBEDDINGS_PROGRESS") return;
        clearTimeout(timer);
        pending.delete(msg.requestId);
        if (msg.type === "WORKER_ERROR") reject(new Error(msg.error || "Worker error"));
        else resolve(msg);
      }
    });

    worker.addEventListener("error", (err) => {
      workerBroken = true;
      const error = new Error(err?.message || "Web Worker falhou ao carregar");
      for (const { reject, timer } of pending.values()) {
        clearTimeout(timer);
        reject(error);
      }
      pending.clear();
    });
  }

  return {
    post(type, payload = {}) {
      if (workerBroken || !worker) {
        if (localFallbackHandler) return Promise.resolve(localFallbackHandler(type, payload));
        return Promise.reject(new Error("Worker indisponível"));
      }
      const requestId = seq++;
      return new Promise((resolve, reject) => {
        const timer = localFallbackHandler
          ? setTimeout(() => {
              if (!pending.has(requestId)) return;
              pending.delete(requestId);
              workerBroken = true;
              try {
                resolve(localFallbackHandler(type, payload));
              } catch (e) {
                reject(e);
              }
            }, 1500)
          : null;
        pending.set(requestId, { resolve, reject, timer });
        worker.postMessage({ type, requestId, payload });
      });
    },
    fire(type, payload = {}) {
      if (localFallbackHandler && (workerBroken || !worker)) {
        localFallbackHandler(type, payload);
        return;
      }
      if (worker) worker.postMessage({ type, payload });
    },
    onMessage(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

const fallbackIndex = new InvertedIndex();
let fallbackIndexedJobs = [];
const fallbackJobEmbeddings = new Map();
let fallbackCandidateEmbedding = null;

function runNlpFallback(type, payload = {}) {
  if (type === "PARSE_RESUME") {
    const profile = extractCanonicalProfile(payload.rawText, payload.filename, payload.pages);
    profile.ats_audit = evaluateAtsReadiness({
      rawText: payload.rawText,
      pages: profile.pages,
      wordCount: profile.word_count,
      skills: profile.skills,
      email: profile.email,
      phone: profile.phone,
      linkedin: profile.linkedin,
      github: profile.github,
    });
    return { type: "RESUME_PARSED", payload: { profile } };
  }
  if (type === "INDEX_JOBS") {
    fallbackIndexedJobs = (payload.jobs || []).map((j) => (j.canonical ? j : extractCanonicalJob(j)));
    fallbackIndex.build(fallbackIndexedJobs);
    return { type: "JOBS_INDEXED", payload: { indexedCount: fallbackIndex.size, indexTimeMs: 0 } };
  }
  if (type === "SET_EMBEDDINGS") {
    if (payload.candidateEmbedding) fallbackCandidateEmbedding = payload.candidateEmbedding;
    if (Array.isArray(payload.jobVectors)) {
      for (const item of payload.jobVectors) {
        if (item?.id && item?.vector) fallbackJobEmbeddings.set(String(item.id), item.vector);
      }
    }
    return { type: "EMBEDDINGS_STORED", payload: { count: fallbackJobEmbeddings.size } };
  }
  if (type === "CLEAR_CANDIDATE_EMBEDDING") {
    fallbackCandidateEmbedding = null;
    return { type: "CLEARED" };
  }
  if (type === "MATCH_JOBS") {
    const jobsSource = payload.jobs ? payload.jobs.map((j) => (j.canonical ? j : extractCanonicalJob(j))) : fallbackIndexedJobs;
    const useIndex = !payload.jobs && fallbackIndexedJobs.length > 0 ? fallbackIndex : null;
    const result = matchJobsHybrid({
      jobs: jobsSource,
      index: useIndex,
      candidateSkills: payload.candidateSkills || [],
      candidateText: payload.candidateText || "",
      candidateSeniority: payload.candidateSeniority || "Pleno",
      candidateYears: payload.candidateYears ?? null,
      candidateSector: payload.candidateSector || "",
      suggestedRoles: payload.suggestedRoles || [],
      userCountry: payload.userCountry || "Brasil",
      candidateEmbedding: fallbackCandidateEmbedding,
      jobEmbeddings: fallbackJobEmbeddings,
      weights: payload.weights,
      feedbackMap: payload.feedbackMap || {},
      filters: payload.filters || {},
    });
    return {
      type: "MATCH_RESULT",
      payload: {
        jobs: result.jobs,
        metrics: result.metrics,
        skillGaps: computeSkillGaps(result.jobs),
      },
    };
  }
  return { type: "NOOP" };
}

const nlpWorker = createWorkerClient(new URL("./workers/nlp.worker.js", import.meta.url), runNlpFallback);
let embeddingsWorker = null;
const securityGuard = new AutonomousSecurityAIGuard();

const state = {
  profile: null,
  resumeTextSnippet: "",
  skills: [],
  seniority: "Pleno",
  rawJobs: [],
  jobs: [],
  renderedCount: 0,
  skillGaps: [],
  courses: [],
  sources: {},
  fetchTelemetry: null,
  matchMetrics: null,
  externalLinks: [],
  tracker: {},
  trackerDates: {},
  trackerHistory: {},
  careerGoals: [],
  atsHistory: [],
  resumeVersions: [],
  recentSearches: [],
  masterProfile: createDefaultMasterProfile(),
  watchlistRules: [],
  crmSchedules: {},
  onlyWithSalary: false,
  feedbackMap: {}, // jobId -> { vote: 1|-1|0, clicked: bool }
  weights: { ...DEFAULT_WEIGHTS },
  activeJob: null,
  semanticStatus: "BM25 Léxico (Pronto)",
  viewMode: "grid",
  compareIds: [],
  applySelectedIds: [],
  batchPackets: [],
  batchActiveIdx: 0,
  batchSubmittedIds: new Set(),
  homeRawJobs: [],
  homeFilter: "all",
  jobNotes: {},
  savedSearches: [],
  vault: {},
  a4Accent: "#4f46e5",
};

// Elementos DOM
const skillSuggestions = document.getElementById("skillSuggestions");
function populateSkillSuggestionsIdle() {
  if (!skillSuggestions || skillSuggestions.childElementCount > 0) return;
  skillSuggestions.innerHTML = CANONICAL_SKILLS.map((s) => `<option value="${s.replaceAll('"', "&quot;")}"></option>`).join("");
}
if (typeof requestIdleCallback === "function") {
  requestIdleCallback(populateSkillSuggestionsIdle, { timeout: 1500 });
} else {
  setTimeout(populateSkillSuggestionsIdle, 250);
}

const dropzone = document.getElementById("dropzone");
const pdfInput = document.getElementById("pdfInput");
const chooseFileBtn = document.getElementById("chooseFileBtn");
const sampleBtn = document.getElementById("sampleBtn");
const downloadSampleBtn = document.getElementById("downloadSampleBtn");
const includeLiveCheck = document.getElementById("includeLiveCheck");
const deepSearchCheck = document.getElementById("deepSearchCheck");
const deepSearchBtn = document.getElementById("deepSearchBtn");
const statusBanner = document.getElementById("statusBanner");
const loader = document.getElementById("loader");
const uploadSection = document.getElementById("uploadSection");
const resultsSection = document.getElementById("resultsSection");
const newUploadBtn = document.getElementById("newUploadBtn");

const fileMeta = document.getElementById("fileMeta");
const atsScore = document.getElementById("atsScore");
const atsLevel = document.getElementById("atsLevel");
const atsBarFill = document.getElementById("atsBarFill");
const atsChecks = document.getElementById("atsChecks");
const senioritySelect = document.getElementById("senioritySelect");
const yearsValue = document.getElementById("yearsValue");
const rolesList = document.getElementById("rolesList");
const skillsList = document.getElementById("skillsList");
const skillsCount = document.getElementById("skillsCount");
const newSkillInput = document.getElementById("newSkillInput");
const addSkillBtn = document.getElementById("addSkillBtn");
const skillGapList = document.getElementById("skillGapList");
const coursesList = document.getElementById("coursesList");
const extraInfoList = document.getElementById("extraInfoList");
const externalLinks = document.getElementById("externalLinks");

const queryInput = document.getElementById("queryInput");
const modalityFilter = document.getElementById("modalityFilter");
const jobSeniorityFilter = document.getElementById("jobSeniorityFilter");
const languageFilter = document.getElementById("languageFilter");
const sectorFilter = document.getElementById("sectorFilter");
const locationFilter = document.getElementById("locationFilter");
const sourceFilter = document.getElementById("sourceFilter");
const minScoreFilter = document.getElementById("minScoreFilter");
const fraudFilter = document.getElementById("fraudFilter");
const recencyFilter = document.getElementById("recencyFilter");
const sortFilter = document.getElementById("sortFilter");
const trackerFilter = document.getElementById("trackerFilter");
const clearFiltersBtn = document.getElementById("clearFiltersBtn");
const resultsSummary = document.getElementById("resultsSummary");
const sourcesStrip = document.getElementById("sourcesStrip");
const telemetryBar = document.getElementById("telemetryBar");
const conversionFunnelBar = document.getElementById("conversionFunnelBar");
const jobsGrid = document.getElementById("jobsGrid");
const listSentinel = document.getElementById("listSentinel");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const homeLiveStatus = document.getElementById("homeLiveStatus");
const homeRefreshBtn = document.getElementById("homeRefreshBtn");
const homeLiveGrid = document.getElementById("homeLiveGrid");
const resultsLiveStatus = document.getElementById("resultsLiveStatus");
const autoRefreshCheck = document.getElementById("autoRefreshCheck");
const manualRefreshBtn = document.getElementById("manualRefreshBtn");
const resetWeightsBtn = document.getElementById("resetWeightsBtn");
const securityGuardBtn = document.getElementById("securityGuardBtn");
const uiLanguageSelect = document.getElementById("uiLanguageSelect");
const langPickerBtn = document.getElementById("langPickerBtn");
const langPickerPopover = document.getElementById("langPickerPopover");
const langSearchInput = document.getElementById("langSearchInput");
const langOptionsList = document.getElementById("langOptionsList");
const toastEl = document.getElementById("toast");

// Extreme 3.0 Elements
const execKpiStrip = document.getElementById("execKpiStrip");
const kanbanBoard = document.getElementById("kanbanBoard");
const compareDock = document.getElementById("compareDock");
const compareDockCount = document.getElementById("compareDockCount");
const compareDockChips = document.getElementById("compareDockChips");
const openCompareMatrixBtn = document.getElementById("openCompareMatrixBtn");
const clearCompareDockBtn = document.getElementById("clearCompareDockBtn");
const compareMatrixModal = document.getElementById("compareMatrixModal");
const closeCompareMatrixBtn = document.getElementById("closeCompareMatrixBtn");
const compareMatrixBody = document.getElementById("compareMatrixBody");

const weightTunerModal = document.getElementById("weightTunerModal");
const openWeightTunerBtn = document.getElementById("openWeightTunerBtn");
const closeWeightTunerBtn = document.getElementById("closeWeightTunerBtn");
const applyWeightsBtn = document.getElementById("applyWeightsBtn");
const weightResetModalBtn = document.getElementById("weightResetModalBtn");

const cmdPaletteBtn = document.getElementById("cmdPaletteBtn");
const cmdPaletteModal = document.getElementById("cmdPaletteModal");
const cmdPaletteInput = document.getElementById("cmdPaletteInput");
const cmdPaletteList = document.getElementById("cmdPaletteList");

const securityModal = document.getElementById("securityModal");
const closeSecurityModalBtn = document.getElementById("closeSecurityModalBtn");
const securityMetricsGrid = document.getElementById("securityMetricsGrid");
const securityIncidentsList = document.getElementById("securityIncidentsList");
const downloadSecurityAuditBtn = document.getElementById("downloadSecurityAuditBtn");

const themeToggleBtn = document.getElementById("themeToggleBtn");
const mobileMenuBtn = document.getElementById("mobileMenuBtn");
const topbarMeta = document.getElementById("topbarMeta");
const toggleAdvFiltersBtn = document.getElementById("toggleAdvFiltersBtn");
const advancedFiltersDrawer = document.getElementById("advancedFiltersDrawer");
const activeFilterCount = document.getElementById("activeFilterCount");

const pdfUploadPane = document.getElementById("pdfUploadPane");
const textUploadPane = document.getElementById("textUploadPane");
const pasteResumeInput = document.getElementById("pasteResumeInput");
const analyzePastedTextBtn = document.getElementById("analyzePastedTextBtn");
const fillSampleTextBtn = document.getElementById("fillSampleTextBtn");

const modalTailorPanel = document.getElementById("modalTailorPanel");
const modalCoverLetterPanel = document.getElementById("modalCoverLetterPanel");
const modalCopilotPanel = document.getElementById("modalCopilotPanel");
const modalOutreachPanel = document.getElementById("modalOutreachPanel");
const modalInterviewPanel = document.getElementById("modalInterviewPanel");
const modalFraudPanel = document.getElementById("modalFraudPanel");

// Career Studio 4.0 Elements
const excludeQueryInput = document.getElementById("excludeQueryInput");
const saveSearchBtn = document.getElementById("saveSearchBtn");
const savedSearchesRow = document.getElementById("savedSearchesRow");
const careerCopilotBtn = document.getElementById("careerCopilotBtn");
const careerCopilotModal = document.getElementById("careerCopilotModal");
const closeCareerCopilotBtn = document.getElementById("closeCareerCopilotBtn");
const a4TemplateSelect = document.getElementById("a4TemplateSelect");
const a4DensitySelect = document.getElementById("a4DensitySelect");
const a4SourceEditor = document.getElementById("a4SourceEditor");
const a4PreviewStage = document.getElementById("a4PreviewStage");
const a4LiveAtsBadge = document.getElementById("a4LiveAtsBadge");
const a4DownloadPdfBtn = document.getElementById("a4DownloadPdfBtn");
const a4PrintPdfBtn = document.getElementById("a4PrintPdfBtn");
const a4SyncToSearchBtn = document.getElementById("a4SyncToSearchBtn");
const exportWorkspaceBackupBtn = document.getElementById("exportWorkspaceBackupBtn");
const importWorkspaceBackupInput = document.getElementById("importWorkspaceBackupInput");
const refreshAppHistoryBtn = document.getElementById("refreshAppHistoryBtn");
const appHistoryList = document.getElementById("appHistoryList");
const xyzSingleInput = document.getElementById("xyzSingleInput");
const xyzLangSelect = document.getElementById("xyzLangSelect");
const xyzQuantizeBtn = document.getElementById("xyzQuantizeBtn");
const xyzAuditResumeBtn = document.getElementById("xyzAuditResumeBtn");
const xyzOutputList = document.getElementById("xyzOutputList");
const ats5JobDescInput = document.getElementById("ats5JobDescInput");
const runAts5MatrixBtn = document.getElementById("runAts5MatrixBtn");
const ats5OutputBox = document.getElementById("ats5OutputBox");
const salaryBenchOutput = document.getElementById("salaryBenchOutput");
const refreshSalaryBenchBtn = document.getElementById("refreshSalaryBenchBtn");
const saveVaultBtn = document.getElementById("saveVaultBtn");
const vaultQuickCopyBar = document.getElementById("vaultQuickCopyBar");

// Batch Application Runner Elements
const selectTopJobsBtn = document.getElementById("selectTopJobsBtn");
const applyBatchDock = document.getElementById("applyBatchDock");
const applyDockCount = document.getElementById("applyDockCount");
const applyDockChips = document.getElementById("applyDockChips");
const openBatchApplyBtn = document.getElementById("openBatchApplyBtn");
const clearApplyDockBtn = document.getElementById("clearApplyDockBtn");
const batchApplyModal = document.getElementById("batchApplyModal");
const closeBatchApplyBtn = document.getElementById("closeBatchApplyBtn");
const applyQueueSidebar = document.getElementById("applyQueueSidebar");
const applyWorkspace = document.getElementById("applyWorkspace");
const runnerProgressText = document.getElementById("runnerProgressText");
const runnerDownloadAllBtn = document.getElementById("runnerDownloadAllBtn");
const runnerPrevBtn = document.getElementById("runnerPrevBtn");
const runnerNextBtn = document.getElementById("runnerNextBtn");

// Frontend Craft Polish Elements
const scrollProgressBar = document.getElementById("scrollProgressBar");
const globalDropOverlay = document.getElementById("globalDropOverlay");
const backToTopBtn = document.getElementById("backToTopBtn");
const activeFiltersPills = document.getElementById("activeFiltersPills");
const profilePanel = document.getElementById("profilePanel");
const toggleProfileMobileBtn = document.getElementById("toggleProfileMobileBtn");
const toggleProfileMobileLabel = document.getElementById("toggleProfileMobileLabel");
const toggleSidebarDesktopBtn = document.getElementById("toggleSidebarDesktopBtn");
const expandSidebarDesktopBtn = document.getElementById("expandSidebarDesktopBtn");
const railAtsBadge = document.getElementById("railAtsBadge");
const mobileBottomNav = document.getElementById("mobileBottomNav");

// VagaPulse Elite Edition Elements
const eliteWorkspaceShell = document.getElementById("eliteWorkspaceShell");
const eliteNavSidebar = document.getElementById("eliteNavSidebar");
const toggleEliteNavBtn = document.getElementById("toggleEliteNavBtn");
const heroSearchForm = document.getElementById("heroSearchForm");
const heroSearchInput = document.getElementById("heroSearchInput");
const heroLocationInput = document.getElementById("heroLocationInput");
const heroKpiAts = document.getElementById("heroKpiAts");
const heroKpiJobs = document.getElementById("heroKpiJobs");
const heroKpiApplied = document.getElementById("heroKpiApplied");
const careerIntelTopBtn = document.getElementById("careerIntelTopBtn");
const careerIntelModal = document.getElementById("careerIntelModal");
const closeCareerIntelBtn = document.getElementById("closeCareerIntelBtn");
const careerRadarStage = document.getElementById("careerRadarStage");
const careerIntelMetrics = document.getElementById("careerIntelMetrics");
const careerIntelGaps = document.getElementById("careerIntelGaps");
const careerGoalsList = document.getElementById("careerGoalsList");
const careerGoalInput = document.getElementById("careerGoalInput");
const addCareerGoalBtn = document.getElementById("addCareerGoalBtn");
const careerIntelCourses = document.getElementById("careerIntelCourses");
const notificationsBtn = document.getElementById("notificationsBtn");
const notifBadgeDot = document.getElementById("notifBadgeDot");
const notificationsPopover = document.getElementById("notificationsPopover");
const closeNotifBtn = document.getElementById("closeNotifBtn");
const notificationsList = document.getElementById("notificationsList");
const helpGuideBtn = document.getElementById("helpGuideBtn");
const helpGuideModal = document.getElementById("helpGuideModal");
const closeHelpGuideBtn = document.getElementById("closeHelpGuideBtn");
const recentSearchesBar = document.getElementById("recentSearchesBar");
const atsVersionsStrip = document.getElementById("atsVersionsStrip");
const careerEvolutionStage = document.getElementById("careerEvolutionStage");
const exportCareerReportBtn = document.getElementById("exportCareerReportBtn");
const fraudAuditUrlInput = document.getElementById("fraudAuditUrlInput");
const fraudAuditCompanyInput = document.getElementById("fraudAuditCompanyInput");
const fraudAuditTextInput = document.getElementById("fraudAuditTextInput");
const runFraudAuditBtn = document.getElementById("runFraudAuditBtn");
const fraudAuditOutput = document.getElementById("fraudAuditOutput");
const masterProfileStats = document.getElementById("masterProfileStats");
const mpFullNameInput = document.getElementById("mpFullNameInput");
const mpHeadlineInput = document.getElementById("mpHeadlineInput");
const mpEmailInput = document.getElementById("mpEmailInput");
const mpLinkedinInput = document.getElementById("mpLinkedinInput");
const mpExperiencesInput = document.getElementById("mpExperiencesInput");
const mpConsentStorage = document.getElementById("mpConsentStorage");
const mpConsentMatching = document.getElementById("mpConsentMatching");
const mpConsentCopilot = document.getElementById("mpConsentCopilot");
const saveMasterProfileBtn = document.getElementById("saveMasterProfileBtn");
const exportEncryptedBackupBtn = document.getElementById("exportEncryptedBackupBtn");
const eraseLgpdMasterBtn = document.getElementById("eraseLgpdMasterBtn");
const wlKeywordInput = document.getElementById("wlKeywordInput");
const wlModalitySelect = document.getElementById("wlModalitySelect");
const wlMinScoreInput = document.getElementById("wlMinScoreInput");
const addWatchlistRuleBtn = document.getElementById("addWatchlistRuleBtn");
const watchlistRulesList = document.getElementById("watchlistRulesList");
const watchlistMatchesBox = document.getElementById("watchlistMatchesBox");
const starJobTitleInput = document.getElementById("starJobTitleInput");
const starCompanyInput = document.getElementById("starCompanyInput");
const starJobDescInput = document.getElementById("starJobDescInput");
const runStarAndAts2Btn = document.getElementById("runStarAndAts2Btn");
const ats2DiagnosisOutput = document.getElementById("ats2DiagnosisOutput");
const starCoachOutput = document.getElementById("starCoachOutput");

// Job Modal
const jobModal = document.getElementById("jobModal");
const closeModalBtn = document.getElementById("closeModalBtn");
const modalSource = document.getElementById("modalSource");
const modalTitle = document.getElementById("modalTitle");
const modalCompany = document.getElementById("modalCompany");
const modalMeta = document.getElementById("modalMeta");
const modalReason = document.getElementById("modalReason");
const modalBreakdown = document.getElementById("modalBreakdown");
const modalDescription = document.getElementById("modalDescription");
const modalMatchedSkills = document.getElementById("modalMatchedSkills");
const modalMissingSkills = document.getElementById("modalMissingSkills");
const modalPitch = document.getElementById("modalPitch");
const copyPitchBtn = document.getElementById("copyPitchBtn");
const modalConversionKit = document.getElementById("modalConversionKit");
const modalStatusSelect = document.getElementById("modalStatusSelect");
const modalAdaptApplyBtn = document.getElementById("modalAdaptApplyBtn");
const modalApplyBtn = document.getElementById("modalApplyBtn");

// Compare Modal
const openCompareBtn = document.getElementById("openCompareBtn");
const compareModal = document.getElementById("compareModal");
const closeCompareBtn = document.getElementById("closeCompareBtn");
const compareTitleInput = document.getElementById("compareTitleInput");
const compareDescInput = document.getElementById("compareDescInput");
const runCompareBtn = document.getElementById("runCompareBtn");
const compareResult = document.getElementById("compareResult");

// Improve ATS Editor Modal
const openImproveBtn = document.getElementById("openImproveBtn");
const openImproveTopBtn = document.getElementById("openImproveTopBtn");
const improveModal = document.getElementById("improveModal");
const closeImproveBtn = document.getElementById("closeImproveBtn");
const improveBody = document.getElementById("improveBody");
const atsResumeEditor = document.getElementById("atsResumeEditor");
const editorLiveScore = document.getElementById("editorLiveScore");
const editorWordCount = document.getElementById("editorWordCount");
const editorSyncStatus = document.getElementById("editorSyncStatus");
const editorAutoFixBtn = document.getElementById("editorAutoFixBtn");
const editorLoadTemplateBtn = document.getElementById("editorLoadTemplateBtn");
const editorCopyBtn = document.getElementById("editorCopyBtn");
const editorPrintPdfBtn = document.getElementById("editorPrintPdfBtn");
const editorDownloadPdfBtn = document.getElementById("editorDownloadPdfBtn");
const editorDownloadTxtBtn = document.getElementById("editorDownloadTxtBtn");
const applyEditedResumeBtn = document.getElementById("applyEditedResumeBtn");

let toastTimer = null;
let autoRefreshInterval = null;
let latestAtsPlan = null;
let editorDebounce = null;
let searchDebounce = null;
let listObserver = null;

function showError(msg) {
  statusBanner.textContent = msg;
  statusBanner.className = "status-banner error";
}

function clearError() {
  statusBanner.textContent = "";
  statusBanner.className = "status-banner hidden";
}

function setLoading(isLoading) {
  loader.classList.toggle("hidden", !isLoading);
}

function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2800);
}

function normalizeKanbanStage(stage) {
  if (stage === "Proposta") return "Aprovado";
  return stage || "";
}

async function initPersistedState() {
  const [tracker, trackerDates, trackerHistory, careerGoals, atsHistory, resumeVersions, recentSearches, masterProfileRaw, watchlistRules, crmSchedules, feedbackMap, weights, jobNotes, savedSearches, vault] = await Promise.all([
    idbGet("tracker", null),
    idbGet("tracker_dates", {}),
    idbGet("tracker_history", {}),
    idbGet("career_goals", []),
    idbGet("ats_history", []),
    idbGet("resume_versions", []),
    idbGet("recent_searches", []),
    idbGet("master_profile_v3", null),
    idbGet("watchlist_rules", []),
    idbGet("crm_schedules", {}),
    idbGet("feedback", {}),
    idbGet("weights", null),
    idbGet("job_notes", {}),
    idbGet("saved_searches", []),
    idbGet("copilot_vault", {}),
  ]);
  if (tracker) {
    state.tracker = tracker;
  } else {
    try {
      state.tracker = JSON.parse(localStorage.getItem("vagamatch_tracker") || "{}");
    } catch {
      state.tracker = {};
    }
  }
  for (const [k, v] of Object.entries(state.tracker)) {
    state.tracker[k] = normalizeKanbanStage(v);
  }
  state.trackerDates = trackerDates || {};
  state.trackerHistory = trackerHistory || {};
  state.careerGoals = Array.isArray(careerGoals) ? careerGoals : [];
  state.atsHistory = Array.isArray(atsHistory) ? atsHistory : [];
  state.resumeVersions = Array.isArray(resumeVersions) ? resumeVersions : [];
  state.recentSearches = Array.isArray(recentSearches) ? recentSearches : [];
  state.masterProfile = normalizeMasterProfile(masterProfileRaw || createDefaultMasterProfile());
  state.watchlistRules = Array.isArray(watchlistRules) ? watchlistRules : [];
  state.crmSchedules = crmSchedules && typeof crmSchedules === "object" ? crmSchedules : {};
  state.feedbackMap = feedbackMap || {};
  state.weights = normalizeWeights(weights || DEFAULT_WEIGHTS);
  state.jobNotes = jobNotes || {};
  state.savedSearches = Array.isArray(savedSearches) ? savedSearches : [];
  state.vault = vault || {};
  renderSavedSearches();
  renderRecentSearchesBar();
}

function setJobStatus(jobId, status) {
  const normalized = normalizeKanbanStage(status);
  const prev = normalizeKanbanStage(state.tracker[jobId] || "");
  if (!normalized) {
    delete state.tracker[jobId];
    delete state.trackerDates[jobId];
  } else {
    state.tracker[jobId] = normalized;
    state.trackerDates[jobId] = Date.now();
    if (prev !== normalized) {
      const list = Array.isArray(state.trackerHistory[jobId]) ? state.trackerHistory[jobId] : [];
      list.unshift({ from: prev || "Novo", to: normalized, at: Date.now() });
      state.trackerHistory[jobId] = list.slice(0, 12);
      idbSet("tracker_history", state.trackerHistory);
    }
  }
  idbSet("tracker", state.tracker);
  idbSet("tracker_dates", state.trackerDates);
  renderConversionFunnel();
  renderJobs({ resetScroll: false });
  updateHeroLiveMetrics();
  refreshNotificationsBadge();
}

function getCurrentFilters() {
  return {
    query: queryInput ? queryInput.value.trim() : "",
    modality: modalityFilter ? modalityFilter.value : "",
    jobSeniority: jobSeniorityFilter ? jobSeniorityFilter.value : "",
    language: languageFilter ? languageFilter.value : "",
    sector: sectorFilter ? sectorFilter.value : "",
    location: locationFilter ? locationFilter.value.trim() : "",
    minScore: Number((minScoreFilter && minScoreFilter.value) || 0),
    fraudMode: (fraudFilter && fraudFilter.value) || "hide_scam",
    recency: (recencyFilter && recencyFilter.value) || "",
    sortBy: (sortFilter && sortFilter.value) || "match",
  };
}

/**
 * Lazy-load do Web Worker de Embeddings (Transformers.js MiniLM) apenas quando o currículo é analisado.
 */
function triggerLazyEmbeddings(candidateText, jobs) {
  if (!candidateText || !jobs.length) return;
  if (!embeddingsWorker) {
    embeddingsWorker = createWorkerClient(new URL("./workers/embeddings.worker.js", import.meta.url));
    embeddingsWorker.onMessage((msg) => {
      if (msg.type === "EMBEDDINGS_STATUS") {
        state.semanticStatus =
          msg.status === "loading_model"
            ? "⏳ Carregando MiniLM (WebAssembly)..."
            : `⏳ Gerando embeddings (${msg.total} vagas)...`;
        renderTelemetry();
      } else if (msg.type === "EMBEDDINGS_PROGRESS") {
        state.semanticStatus = `⏳ Embeddings: ${msg.completed}/${msg.total}`;
        renderTelemetry();
      } else if (msg.type === "EMBEDDINGS_FALLBACK") {
        state.semanticStatus = "BM25 Léxico (Fallback Offline)";
        renderTelemetry();
      }
    });
  }

  embeddingsWorker
    .post("COMPUTE_EMBEDDINGS", {
      candidateText: candidateText.slice(0, 1400),
      jobs: jobs.slice(0, 120).map((j) => ({
        id: j.id,
        title: j.title,
        skills: j.skills,
        description: j.description,
      })),
    })
    .then(async (res) => {
      if (res.type === "EMBEDDINGS_READY" && res.payload) {
        await nlpWorker.post("SET_EMBEDDINGS", res.payload);
        state.semanticStatus = `🧠 ${res.payload.model} + BM25`;
        await runMatchInWorker();
      }
    })
    .catch(() => {
      state.semanticStatus = "BM25 Léxico (Fallback)";
      renderTelemetry();
    });
}

async function runMatchInWorker() {
  const roles = suggestRoles(state.skills, state.resumeTextSnippet);
  if (state.profile) {
    state.profile.suggested_roles = roles;
    renderRoles();
  }

  const resp = await nlpWorker.post("MATCH_JOBS", {
    candidateSkills: state.skills,
    candidateText: state.resumeTextSnippet,
    candidateSeniority: state.seniority,
    candidateYears: (state.profile && state.profile.estimated_years) ?? null,
    candidateSector: (state.profile && state.profile.sector) || "",
    suggestedRoles: roles,
    userCountry: (state.profile && state.profile.country) || "Brasil",
    weights: state.weights,
    feedbackMap: state.feedbackMap,
    filters: getCurrentFilters(),
  });

  state.jobs = resp.payload.jobs || [];
  state.matchMetrics = resp.payload.metrics || null;
  state.skillGaps = resp.payload.skillGaps || [];
  state.courses = recommendCourses(state.skillGaps, state.skills, roles);
  state.externalLinks = buildExternalLinks(state.skills, roles, (state.profile && state.profile.country) || "Brasil");

  renderSkillGaps();
  renderCourses();
  renderExternalLinks();
  renderTelemetry();
  renderJobs({ resetScroll: true });
}

async function analyzeUpload({ file = null, useSample = false, rawTextOverride = null }) {
  clearError();
  setLoading(true);
  try {
    let rawText = "";
    let pages = 1;
    let filename = "curriculo_exemplo_mariana_silva.pdf";

    if (typeof rawTextOverride === "string" && rawTextOverride.trim()) {
      const textVerdict = securityGuard.inspectValue("Currículo Colado", rawTextOverride);
      if (textVerdict.blocked) {
        throw new Error(t("errSecurityBlocked"));
      }
      rawText = rawTextOverride.trim();
      pages = Math.max(1, Math.min(5, Math.round(rawText.split(/\s+/).length / 420) || 1));
      filename = "curriculo_colado.txt";
    } else if (useSample) {
      const { SAMPLE_RESUME_LINES } = await import("./ats.js");
      rawText = SAMPLE_RESUME_LINES.join("\n");
    } else if (file) {
      if (!isSupportedResumeFile(file)) {
        throw new Error("Formato inválido. Envie um currículo em .PDF ou .DOCX.");
      }
      const headerSlice = await file.slice(0, 8).text();
      const fileVerdict = securityGuard.inspectUploadedFile(file.name, headerSlice);
      if (fileVerdict.blocked) {
        throw new Error(t("errSecurityBlocked"));
      }
      filename = file.name;
      const extracted = await extractTextFromResumeFile(file);
      rawText = extracted.rawText;
      pages = extracted.pages;
    }

    // Parsing canônico em Web Worker
    const parsedResp = await nlpWorker.post("PARSE_RESUME", { rawText, filename, pages });
    const profile = parsedResp.payload.profile;

    state.profile = profile;
    state.resumeTextSnippet = rawText.slice(0, 15000);
    state.skills = [...profile.skills];
    state.seniority = profile.seniority;
    nlpWorker.fire("CLEAR_CANDIDATE_EMBEDDING");

    await runFetchAndMatchPipeline(false, { fastFirstPaint: true });
    renderProfile();
    state.masterProfile = mergeParsedResumeIntoMaster(state.masterProfile, profile, state.resumeTextSnippet);
    if (state.masterProfile.lgpd_consent?.storage !== false) {
      idbSet("master_profile_v3", state.masterProfile);
    }
    recordAtsVersionSnapshot({
      ats: profile?.ats_audit?.score ?? 0,
      text: state.resumeTextSnippet,
      skillsCount: state.skills.length,
      label: filename.slice(0, 14),
    });

    uploadSection.classList.add("hidden");
    resultsSection.classList.remove("hidden");

    // Lazy-load do modelo MiniLM apenas após análise do currículo
    triggerLazyEmbeddings(state.resumeTextSnippet, state.rawJobs);
  } catch (err) {
    showError(err.message || "Erro ao analisar o currículo PDF.");
  } finally {
    setLoading(false);
  }
}

async function runFetchAndMatchPipeline(forceRefresh = false, { fastFirstPaint = false } = {}) {
  const prevIds = new Set(state.jobs.map((j) => j.id));
  if (forceRefresh && resultsLiveStatus) {
    resultsLiveStatus.textContent = "🔄 Atualizando vagas ao vivo...";
  }
  const roles = suggestRoles(state.skills, state.resumeTextSnippet);
  const forceLive = sourceFilter.value === "live" || includeLiveCheck.checked;

  // Se fastFirstPaint=true e inclui vagas ao vivo, carrega a base local imediatamente e sincroniza APIs ao vivo em seguida
  if (fastFirstPaint && forceLive && sourceFilter.value !== "live") {
    const localRes = await collectJobsWithTelemetry({
      sourceFilter: "local",
      includeLive: false,
      deepSearch: false,
    });
    state.rawJobs = localRes.jobs;
    state.sources = localRes.sources;
    state.fetchTelemetry = localRes.telemetry;
    await nlpWorker.post("INDEX_JOBS", { jobs: localRes.jobs });
    await runMatchInWorker();
    if (resultsLiveStatus) {
      resultsLiveStatus.textContent = "🔄 Sincronizando vagas ao vivo globais...";
    }
    // Dispara busca completa ao vivo sem travar a tela de resultados
    runFetchAndMatchPipeline(forceRefresh, { fastFirstPaint: false }).catch(() => {
      if (resultsLiveStatus) resultsLiveStatus.textContent = "⚠️ Base local ativa (APIs externas indisponíveis)";
    });
    return;
  }

  const { jobs, sources, telemetry } = await collectJobsWithTelemetry({
    sourceFilter: sourceFilter.value,
    primarySkill: state.skills[0] || "",
    includeLive: forceLive,
    deepSearch: Boolean(deepSearchCheck && deepSearchCheck.checked),
    skills: state.skills,
    suggestedRoles: roles,
    forceRefresh,
  });

  state.rawJobs = jobs;
  state.sources = sources;
  state.fetchTelemetry = telemetry;

  // Indexação invertida em Web Worker
  await nlpWorker.post("INDEX_JOBS", { jobs });
  await runMatchInWorker();

  if (resultsLiveStatus) {
    resultsLiveStatus.textContent = `🟢 Atualizado às ${new Date().toLocaleTimeString("pt-BR")}`;
  }
  if (forceRefresh && prevIds.size > 0) {
    const newCount = state.jobs.filter((j) => !prevIds.has(j.id)).length;
    showToast(newCount > 0 ? `🔄 +${newCount} nova(s) vaga(s) carregada(s)!` : "🟢 Vagas atualizadas com sucesso!");
  }
}

function triggerResearch({ immediate = false, refetch = false, forceRefresh = false } = {}) {
  clearTimeout(searchDebounce);
  const exec = () => {
    if (refetch) {
      runFetchAndMatchPipeline(forceRefresh);
    } else {
      runMatchInWorker();
    }
  };
  if (immediate) exec();
  else searchDebounce = setTimeout(exec, 180);
}

function renderHomeFilteredCards() {
  if (!homeLiveGrid) return;
  const lang = getUiLang();
  const filter = state.homeFilter || "all";
  let list = state.homeRawJobs || [];
  if (filter === "remote") {
    list = list.filter((j) => /remot/i.test(`${j.modality || ""} ${j.location || ""}`));
  } else if (filter === "brazil") {
    list = list.filter((j) => /brasil|brazil|s[aã]o paulo|rio de janeiro|curitiba|bh|belo horizonte|base brasil|github br/i.test(`${j.location || ""} ${j.source || ""}`));
  } else if (filter === "tech") {
    list = list.filter((j) => /python|react|node|ia|ai|cloud|devops|data|dados|security|seguran|engineer|dev/i.test(`${j.title || ""} ${(j.skills || []).join(" ")}`));
  }
  const subset = list.slice(0, 6);
  if (!subset.length) {
    homeLiveGrid.innerHTML = `<div class="empty-state" style="padding:24px;">Nenhuma oportunidade nesta categoria no momento.</div>`;
    return;
  }
  homeLiveGrid.innerHTML = subset
    .map((raw) => {
      const j = getTranslatedJobView(raw, lang);
      return `
        <a class="mini-job-card" href="${escapeHtml(safeHttpUrl(j.url))}" target="_blank" rel="noopener noreferrer">
          <div class="company-head-row">
            ${buildCompanyAvatarHtml(j.company, true)}
            <div style="min-width:0;flex:1;">
              <span class="source-tag">${escapeHtml(j.source)}</span>
              <strong style="display:block;">${escapeHtml(j.title)}</strong>
            </div>
          </div>
          <span class="mini-job-meta">${escapeHtml(j.company)} · ${escapeHtml(j.location)} · ${escapeHtml(j.modality)}</span>
          ${j.salary && j.salary !== "A combinar" ? `<span class="mini-job-meta tabular-num" style="color:var(--success);font-weight:600;">${escapeHtml(j.salary)}</span>` : ""}
        </a>`;
    })
    .join("");
}

async function loadHomeLiveJobs(forceRefresh = false) {
  if (!homeLiveGrid) return;
  if (homeLiveStatus) homeLiveStatus.textContent = "🔄 Carregando vagas ao vivo...";

  try {
    if (!forceRefresh && !state.homeRawJobs.length) {
      const localOnly = await collectJobsWithTelemetry({ sourceFilter: "local", includeLive: false, deepSearch: false });
      if (localOnly.jobs.length) {
        state.homeRawJobs = localOnly.jobs;
        renderHomeFilteredCards();
        if (homeLiveStatus) homeLiveStatus.textContent = `⚡ ${localOnly.jobs.length} vagas locais · Sincronizando ao vivo...`;
      }
    }

    const { jobs } = await collectJobsWithTelemetry({
      sourceFilter: "all",
      primarySkill: "",
      includeLive: true,
      deepSearch: false,
      forceRefresh,
    });
    state.homeRawJobs = jobs;
    const ts = new Date().toLocaleTimeString("pt-BR");
    if (homeLiveStatus) homeLiveStatus.textContent = `🟢 ${jobs.length} vagas · ${ts}`;
    renderHomeFilteredCards();
    updateHeroLiveMetrics();
    refreshNotificationsBadge();
    translateJobsBatch(jobs.slice(0, 6), getUiLang(), { includeDescription: false, limit: 6 }).then((changed) => {
      if (changed > 0) renderHomeFilteredCards();
    });
    if (forceRefresh) showToast("🟢 Vagas recentes atualizadas!");
  } catch {
    if (homeLiveStatus && !state.homeRawJobs.length) {
      homeLiveStatus.textContent = "⚠️ Indisponível no momento";
    }
  }
}

function startAutoRefreshLoop() {
  clearInterval(autoRefreshInterval);
  autoRefreshInterval = setInterval(() => {
    if (document.hidden) return;
    if (autoRefreshCheck && !autoRefreshCheck.checked) return;
    if (!resultsSection.classList.contains("hidden") && state.profile) {
      triggerResearch({ immediate: true, refetch: true, forceRefresh: true });
    } else {
      loadHomeLiveJobs(true);
    }
  }, AUTO_REFRESH_MS);
}

function renderProfile() {
  const p = state.profile;
  if (!p) return;

  const contacts = [p.email, p.phone, p.linkedin, p.github].filter(Boolean);
  fileMeta.innerHTML = `
    <strong>${escapeHtml(p.filename)}</strong><br/>
    ${p.pages} página(s) · ${p.word_count} palavras · Setor: ${escapeHtml(p.sector || "Geral")}
    ${contacts.length ? `<br/>${contacts.map(escapeHtml).join(" · ")}` : ""}
  `;

  const ats = p.ats_audit || { score: 0, level: "—", checks: [] };
  atsScore.textContent = `${ats.score}`;
  atsLevel.textContent = ats.level;
  atsBarFill.style.width = `${ats.score}%`;
  atsChecks.innerHTML = (ats.checks || [])
    .map((c) => {
      const icon = c.status === "ok" ? "✅" : c.status === "warn" ? "⚠️" : "❌";
      return `<li><span>${icon}</span><div><strong>${escapeHtml(c.label)}</strong><span class="tip">${escapeHtml(c.tip)}</span></div></li>`;
    })
    .join("");

  if (senioritySelect) {
    senioritySelect.value = state.seniority;
  }
  yearsValue.textContent = p.estimated_years ? `~${p.estimated_years} ano(s)` : "Não informado";

  renderRoles();
  renderSkills();

  const extras = [...(p.languages || []), ...(p.education || [])];
  extraInfoList.innerHTML = extras.length
    ? extras.map((item) => `<span class="pill missing">${escapeHtml(item)}</span>`).join("")
    : `<span class="pill missing">Não especificado no PDF</span>`;
}

function renderRoles() {
  const roles = (state.profile && state.profile.suggested_roles) || [];
  rolesList.innerHTML = roles.map((r) => `<span class="pill role">${escapeHtml(r)}</span>`).join("");
}

function renderSkills() {
  skillsCount.textContent = String(state.skills.length);
  if (!state.skills.length) {
    skillsList.innerHTML = `<span class="pill missing">Nenhuma skill detectada — adicione abaixo</span>`;
    return;
  }
  skillsList.innerHTML = state.skills
    .map(
      (skill) => `
      <span class="pill">
        ${escapeHtml(skill)}
        <button type="button" class="pill-remove" data-remove-skill="${escapeHtml(skill)}" title="Remover">×</button>
      </span>`
    )
    .join("");
}

function renderSkillGaps() {
  if (!state.skillGaps.length) {
    skillGapList.innerHTML = `<span class="helper-text">Excelente! Você já cobre as principais skills das top vagas.</span>`;
    return;
  }
  skillGapList.innerHTML = state.skillGaps
    .map(
      (g) => `
      <button type="button" class="gap-item" style="--gap-pct:${Math.min(100, Number(g.demand_pct) || 0)}%;" data-add-gap="${escapeHtml(g.skill)}" title="Clique para declarar que domina esta skill">
        <span>+ Eu domino ${escapeHtml(g.skill)}</span>
        <span class="gap-pct">${g.demand_pct}%</span>
      </button>`
    )
    .join("");
}

function renderCourses() {
  if (!coursesList) return;
  if (!state.courses.length) {
    coursesList.innerHTML = `<span class="helper-text">Nenhuma recomendação adicional no momento.</span>`;
    return;
  }
  coursesList.innerHTML = state.courses
    .map(
      (c) => `
      <a class="course-card" href="${escapeHtml(safeHttpUrl(c.url))}" target="_blank" rel="noopener noreferrer">
        <div class="course-top">
          <span class="course-skill-tag">${escapeHtml(c.target_skill)}</span>
          <span class="course-cost-tag">${escapeHtml(c.cost || "Gratuito")}</span>
        </div>
        <strong class="course-title">${escapeHtml(c.title)}</strong>
        <span class="course-provider">${escapeHtml(c.provider)} ↗</span>
        <p class="course-why">${escapeHtml(c.why || "")}</p>
      </a>`
    )
    .join("");
}

function renderExternalLinks() {
  externalLinks.innerHTML = state.externalLinks
    .map(
      (link) => `
      <a class="external-link-card" href="${escapeHtml(safeHttpUrl(link.url))}" target="_blank" rel="noopener noreferrer">
        <span>${escapeHtml(link.portal)}</span>
        <span>↗</span>
      </a>`
    )
    .join("");
}

function renderConversionFunnel() {
  if (!conversionFunnelBar) return;
  const lang = getUiLang();
  const f = computeConversionFunnel(state.tracker, state.trackerDates);
  const followUpText = f.followUpDueCount > 0 ? `${formatNumber(f.followUpDueCount, lang)} pendente(s) (≥5d)` : "OK";
  conversionFunnelBar.innerHTML = `
    <div class="telemetry-grid">
      <div class="telemetry-pill"><span>☆</span><strong>${formatNumber(f.saved, lang)}</strong></div>
      <div class="telemetry-pill"><span>📨</span><strong>${formatNumber(f.applied, lang)}</strong></div>
      <div class="telemetry-pill"><span>💬</span><strong>${formatNumber(f.interview + f.offer, lang)}</strong></div>
      <div class="telemetry-pill"><span>📈</span><strong>${formatPercent(f.conversionRate, lang, true)}</strong></div>
      <div class="telemetry-pill"><span>⏰ Follow-up</span><strong style="color:${f.followUpDueCount > 0 ? "#fbbf24" : "#86efac"};">${followUpText}</strong></div>
    </div>
  `;
}

function renderTelemetry() {
  renderConversionFunnel();
  if (!telemetryBar) return;
  const ft = state.fetchTelemetry;
  const mm = state.matchMetrics;
  if (!mm) {
    telemetryBar.innerHTML = "";
    return;
  }
  const q = mm.quality || {};
  const latBadges = ft && ft.apiLatencies
    ? Object.entries(ft.apiLatencies)
        .map(([src, info]) => `${escapeHtml(src)}: ${info.cached ? "cache" : `${info.latencyMs}ms`}`)
        .join(" · ")
    : "—";

  const w = mm.weights || DEFAULT_WEIGHTS;
  const weightsSummary = `Exata ${(w.exactSkills * 100).toFixed(0)}% · Grafo ${(w.relatedSkills * 100).toFixed(0)}% · Semântica ${(w.semantic * 100).toFixed(0)}% · Sen ${(w.seniority * 100).toFixed(0)}%`;

  telemetryBar.innerHTML = `
    <div class="telemetry-grid">
      <div class="telemetry-pill"><span>⚡ Busca/Índice</span><strong>${mm.searchTimeMs} ms</strong></div>
      <div class="telemetry-pill"><span>📚 Indexadas</span><strong>${mm.indexedCount}</strong></div>
      <div class="telemetry-pill"><span>🧹 Deduplicação</span><strong>${ft ? `${ft.duplicatesRemoved} (${ft.dedupRate}%)` : "0"}</strong></div>
      <div class="telemetry-pill"><span>🛡️ Falsas Filtradas</span><strong>${mm.filteredFakeCount ?? 0}</strong></div>
      <div class="telemetry-pill"><span>🎯 Precision@10</span><strong>${q.precisionAtK ?? 0}% ${q.isUserMeasured ? "(real)" : "(est.)"}</strong></div>
      <div class="telemetry-pill"><span>🤖 Semântica</span><strong>${escapeHtml(state.semanticStatus)}</strong></div>
    </div>
    <div class="telemetry-sub">
      <span><strong>Latência APIs:</strong> ${latBadges}</span>
      <span><strong>Pesos Ativos:</strong> ${weightsSummary}</span>
    </div>
  `;
}

function getFilteredJobs() {
  let list = state.jobs;
  const tFilter = trackerFilter.value;
  if (tFilter === "any_tracked") list = list.filter((j) => Boolean(state.tracker[j.id]));
  else if (tFilter) list = list.filter((j) => normalizeKanbanStage(state.tracker[j.id]) === normalizeKanbanStage(tFilter));

  if (state.onlyWithSalary) {
    list = list.filter((j) => {
      const s = String(j.salary || "").trim();
      return (Number(j.salary_numeric || 0) > 0) || (s.length > 0 && !/^a combinar$/i.test(s) && !/^n[aã]o informado$/i.test(s));
    });
  }

  const exclRaw = excludeQueryInput ? excludeQueryInput.value.trim() : "";
  if (exclRaw) {
    const terms = exclRaw
      .split(/[,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length >= 2);
    if (terms.length) {
      list = list.filter((j) => {
        const hay = `${j.title || ""} ${j.company || ""} ${j.modality || ""} ${j.location || ""} ${j.seniority || ""} ${(j.skills || []).join(" ")} ${j.description || ""}`.toLowerCase();
        return !terms.some((term) => hay.includes(term));
      });
    }
  }
  return list;
}

function buildRadialGaugeHtml(score, bandCss = "score-mid", label = "") {
  const pct = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  const r = 21;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct / 100);
  return `
    <div class="radial-gauge" title="Compatibilidade: ${pct}%">
      <svg viewBox="0 0 52 52" aria-hidden="true">
        <circle class="radial-gauge-track" cx="26" cy="26" r="${r}"></circle>
        <circle class="radial-gauge-fill ${escapeHtml(bandCss)}" cx="26" cy="26" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"></circle>
      </svg>
      <div class="radial-gauge-text">
        <strong>${pct}%</strong>
        ${label ? `<small>${escapeHtml(label)}</small>` : ""}
      </div>
    </div>`;
}

function renderExecKpis() {
  if (!execKpiStrip) return;
  const visible = getFilteredJobs();
  const highCount = visible.filter((j) => Number(j.match_score || 0) >= 80).length;
  const midCount = visible.filter((j) => Number(j.match_score || 0) >= 55 && Number(j.match_score || 0) < 80).length;
  const lowCount = Math.max(0, visible.length - highCount - midCount);
  const totalSafe = Math.max(visible.length, 1);
  const highPct = Math.round((highCount / totalSafe) * 100);
  const midPct = Math.round((midCount / totalSafe) * 100);
  const lowPct = Math.max(0, 100 - highPct - midPct);
  const freshCount = visible.filter((j) => j.isFresh48h).length;
  const remoteCount = visible.filter((j) => /remot/i.test(j.modality || "")).length;
  const remotePct = visible.length ? Math.round((remoteCount / visible.length) * 100) : 0;

  const salaries = visible.map((j) => Number(j.salary_numeric || 0)).filter((v) => v > 0);
  const topSal = salaries.length ? Math.max(...salaries) : 0;
  const topSalFormatted = topSal > 0 ? (topSal >= 1000 ? `${Math.round(topSal / 1000)}k` : String(topSal)) : "A combinar";

  const atsVal = state.profile?.ats_audit?.score ?? 0;
  const atsLvl = state.profile?.ats_audit?.level || "—";
  const atsBand = atsVal >= 85 ? "score-high" : atsVal >= 65 ? "score-mid" : "score-low";
  if (railAtsBadge) railAtsBadge.textContent = `${atsVal}`;

  const funnel = computeConversionFunnel(state.tracker, state.trackerDates);
  const prec = state.matchMetrics?.quality?.precisionAtK ?? 0;

  execKpiStrip.innerHTML = `
    <div class="exec-kpi-card">
      <div class="exec-kpi-meta" style="flex:1;">
        <span class="exec-kpi-label">Oportunidades</span>
        <strong class="exec-kpi-value">${visible.length}</strong>
        <span class="exec-kpi-sub">${highCount} alta aderência · ${freshCount} recentes</span>
        <div class="exec-dist-bar" title="Distribuição: ${highCount} Alta · ${midCount} Média · ${lowCount} Baixa">
          <span class="exec-dist-seg seg-high" style="width:${highPct}%"></span>
          <span class="exec-dist-seg seg-mid" style="width:${midPct}%"></span>
          <span class="exec-dist-seg seg-low" style="width:${lowPct}%"></span>
        </div>
      </div>
      <div class="exec-kpi-icon"><svg class="ui-icon" viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg></div>
    </div>
    <div class="exec-kpi-card" id="kpiAtsCardBtn" style="cursor:pointer;" title="Abrir Editor ATS">
      <div class="exec-kpi-meta">
        <span class="exec-kpi-label">Prontidão ATS</span>
        <strong class="exec-kpi-value">${atsVal}/100</strong>
        <span class="exec-kpi-sub">${escapeHtml(atsLvl)} · editar currículo</span>
      </div>
      ${buildRadialGaugeHtml(atsVal, atsBand)}
    </div>
    <div class="exec-kpi-card">
      <div class="exec-kpi-meta">
        <span class="exec-kpi-label">Trabalho Remoto</span>
        <strong class="exec-kpi-value">${remotePct}%</strong>
        <span class="exec-kpi-sub">Teto detectado: ${escapeHtml(topSalFormatted)}</span>
      </div>
      <div class="exec-kpi-icon"><svg class="ui-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg></div>
    </div>
    <div class="exec-kpi-card">
      <div class="exec-kpi-meta">
        <span class="exec-kpi-label">Conversão</span>
        <strong class="exec-kpi-value">${funnel.conversionRate}%</strong>
        <span class="exec-kpi-sub">Precision@10: ${prec}% · ${Object.keys(state.tracker).length} rastreadas</span>
      </div>
      <div class="exec-kpi-icon"><svg class="ui-icon" viewBox="0 0 24 24"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg></div>
    </div>
  `;
  const kpiAtsBtn = document.getElementById("kpiAtsCardBtn");
  if (kpiAtsBtn) kpiAtsBtn.addEventListener("click", openImproveModal);
}

function buildJobCardHtml(rawJob) {
  const job = getTranslatedJobView(rawJob, getUiLang());
  const currentStatus = normalizeKanbanStage(state.tracker[job.id] || "");
  const isBookmarked = Boolean(currentStatus);
  const isCompared = state.compareIds.includes(job.id);
  const isApplySelected = state.applySelectedIds.includes(job.id);
  const fb = state.feedbackMap[job.id] || {};
  const band = job.score_band || { label: "Média", css: "score-mid" };
  const matchedHtml = (job.matched_skills || []).slice(0, 4).map((s) => `<span class="pill matched">✓ ${escapeHtml(s)}</span>`).join("");
  const relatedHtml = (job.related_matches || [])
    .slice(0, 2)
    .map((r) => `<span class="pill related" title="Via ${escapeHtml(r.via)} (hop ${r.hop})">≈ ${escapeHtml(r.skill)}</span>`)
    .join("");
  const missingHtml = (job.missing_skills || [])
    .slice(0, 3)
    .map(
      (s) =>
        `<button type="button" class="pill missing master-skill-btn" data-master-skill="${escapeHtml(s)}" title="Clique se você domina esta skill">+ ${escapeHtml(s)}</button>`
    )
    .join("");

  const bandCls = band.css === "score-high" ? "band-high" : band.css === "score-low" ? "band-low" : "band-mid";
  return `
    <article class="job-card ${bandCls} ${isCompared ? "is-compared" : ""} ${isApplySelected ? "is-apply-selected" : ""}" data-job-id="${escapeHtml(job.id)}">
      <div class="job-card-top">
        <div class="job-card-head-left">
          <div class="company-head-row">
            ${buildCompanyAvatarHtml(job.company)}
            <div style="min-width:0;flex:1;">
              <span class="source-tag">${escapeHtml(job.source)} · ${escapeHtml((job.jobLanguage || "pt").toUpperCase())}</span>
              <h3 class="job-title"><button type="button" class="job-title-btn" data-detail-id="${escapeHtml(job.id)}">${escapeHtml(job.title)}</button></h3>
              <div class="job-company">${escapeHtml(job.company)}</div>
            </div>
          </div>
        </div>
        <div class="job-card-head-right">
          ${buildRadialGaugeHtml(job.match_score, band.css, band.label.slice(0, 5))}
          <div class="card-quick-tools">
            <button type="button" class="apply-select-pill ${isApplySelected ? "selected" : ""}" data-select-apply-id="${escapeHtml(job.id)}" title="Selecionar vaga para adaptar currículo e candidatar">
              ${isApplySelected ? "Selecionada ✓" : "Selecionar"}
            </button>
            <button type="button" class="mini-action-btn ${isBookmarked ? "bookmarked" : ""}" data-bookmark-id="${escapeHtml(job.id)}" title="${isBookmarked ? "Remover dos salvos" : "Salvar vaga"}">
              <svg class="ui-icon ui-icon-sm" viewBox="0 0 24 24" ${isBookmarked ? 'style="fill:currentColor;"' : ""}><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
            </button>
            <button type="button" class="mini-action-btn ${isCompared ? "active" : ""}" data-compare-id="${escapeHtml(job.id)}" title="Comparar lado a lado (até 3)">
              <svg class="ui-icon ui-icon-sm" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="18" rx="1"/><rect x="14" y="3" width="7" height="18" rx="1"/></svg>
            </button>
          </div>
        </div>
      </div>
      <div class="job-meta-tags">
        ${job.application_priority === "Alta Prioridade" ? `<span class="priority-pill prio-high-fit">Alta prioridade${job.interview_likelihood ? ` · ${job.interview_likelihood}% entrevista` : ""}</span>` : job.interview_likelihood >= 60 ? `<span class="priority-pill prio-mid-fit">${job.interview_likelihood}% entrevista</span>` : ""}
        ${job.isFresh48h ? `<span class="tag-fresh">Recente 48h</span>` : ""}
        ${job.isDirectAts ? `<span class="tag-direct">Canal direto</span>` : ""}
        ${job.geo_label ? `<span>${escapeHtml(job.geo_label)}</span>` : ""}
        ${job.authenticity && job.authenticity.isSuspicious ? `<span class="tag-warn" title="${escapeHtml((job.authenticity.signals || []).map((s) => s.description || s).join(" · "))}">Atenção (${job.authenticity.riskScore}%)</span>` : ""}
        ${job.authenticity?.ghostJob?.isGhost ? `<span class="tag-ghost" title="${escapeHtml((job.authenticity.ghostJob.signals || []).join(" · "))}">${escapeHtml(job.authenticity.ghostJob.status)}</span>` : ""}
        <span>${escapeHtml(job.location)}</span>
        <span>${escapeHtml(job.modality)}</span>
        <span>${escapeHtml(job.seniority)}</span>
        <span>${escapeHtml(job.sector || "Geral")}</span>
        ${job.salary && job.salary !== "A combinar" ? `<span class="tabular-num">${escapeHtml(job.salary)}</span>` : ""}
      </div>
      <p class="job-reason">${escapeHtml(job.match_reason)}</p>
      <div class="pill-list">${matchedHtml}${relatedHtml}${missingHtml}</div>
      <div class="job-card-footer">
        <div class="fb-group">
          <button type="button" class="btn-fb ${fb.vote === 1 ? "active-up" : ""}" data-fb-vote="1" data-fb-id="${escapeHtml(job.id)}" title="Boa recomendação"><svg class="ui-icon ui-icon-sm" viewBox="0 0 24 24"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg></button>
          <button type="button" class="btn-fb ${fb.vote === -1 ? "active-down" : ""}" data-fb-vote="-1" data-fb-id="${escapeHtml(job.id)}" title="Pouco relevante"><svg class="ui-icon ui-icon-sm" viewBox="0 0 24 24"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg></button>
          <select class="select-input status-mini-select" data-status-id="${escapeHtml(job.id)}">
            <option value="" ${currentStatus === "" ? "selected" : ""}>${escapeHtml(t("cardTrackDefault"))}</option>
            <option value="Salva" ${currentStatus === "Salva" ? "selected" : ""}>Salva</option>
            <option value="Candidatada" ${currentStatus === "Candidatada" ? "selected" : ""}>Candidatada</option>
            <option value="Em análise" ${currentStatus === "Em análise" ? "selected" : ""}>Em análise</option>
            <option value="Entrevista" ${currentStatus === "Entrevista" ? "selected" : ""}>Entrevista</option>
            <option value="Teste técnico" ${currentStatus === "Teste técnico" ? "selected" : ""}>Teste técnico</option>
            <option value="Aprovado" ${currentStatus === "Aprovado" ? "selected" : ""}>Aprovado</option>
            <option value="Reprovado" ${currentStatus === "Reprovado" ? "selected" : ""}>Reprovado</option>
          </select>
        </div>
        <div class="card-actions-right">
          <button type="button" class="btn btn-secondary btn-small" data-detail-id="${escapeHtml(job.id)}">${escapeHtml(t("cardDetailsBtn"))}</button>
          <a class="btn btn-primary btn-small" data-apply-id="${escapeHtml(job.id)}" href="${escapeHtml(safeHttpUrl(job.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(t("cardApplyBtn"))}</a>
        </div>
      </div>
    </article>`;
}

function renderKanban() {
  if (!kanbanBoard) return;
  const stages = [
    { key: "Salva", label: "Salvas", next: "Candidatada", nextLabel: "Candidatar →" },
    { key: "Candidatada", label: "Enviadas", next: "Em análise", nextLabel: "Análise →" },
    { key: "Em análise", label: "Em análise", next: "Entrevista", nextLabel: "Entrevista →" },
    { key: "Entrevista", label: "Entrevistas", next: "Teste técnico", nextLabel: "Teste →" },
    { key: "Teste técnico", label: "Teste técnico", next: "Aprovado", nextLabel: "Aprovar →" },
    { key: "Aprovado", label: "Aprovado", next: null, nextLabel: null },
    { key: "Reprovado", label: "Reprovado", next: null, nextLabel: null },
  ];
  const allJobsMap = new Map(state.jobs.map((j) => [j.id, j]));
  const now = Date.now();
  const stageCounts = stages.map((st) => Object.entries(state.tracker).filter(([id, v]) => normalizeKanbanStage(v) === st.key && allJobsMap.has(id)).length);

  const funnelHeader = `
    <div class="kanban-funnel-bar">
      <span><strong>Kanban Elite (7 etapas)</strong> · Arraste cartões entre colunas, acompanhe datas, lembretes e histórico</span>
      <div class="studio-toolbar-row">
        <span class="tabular-num">${stageCounts[0]} salvas · ${stageCounts[1]} enviadas · ${stageCounts[2]} análise · ${stageCounts[3]} entrevistas · ${stageCounts[4]} testes · ${stageCounts[5]} aprovadas</span>
        <button type="button" class="btn btn-secondary btn-xs" id="exportKanbanCsvBtn">Exportar Kanban (.CSV)</button>
      </div>
    </div>`;

  kanbanBoard.innerHTML =
    funnelHeader +
    stages
    .map((st) => {
      const colJobs = Object.entries(state.tracker)
        .filter(([, v]) => normalizeKanbanStage(v) === st.key)
        .map(([id]) => allJobsMap.get(id))
        .filter(Boolean);

      const cardsHtml = colJobs.length
        ? colJobs
            .map((j) => {
              const dt = state.trackerDates[j.id];
              const daysAgo = dt ? Math.floor((now - dt) / 86400000) : 0;
              const dateLabel = dt ? new Date(dt).toLocaleDateString("pt-BR") : "Hoje";
              const hist = Array.isArray(state.trackerHistory[j.id]) ? state.trackerHistory[j.id] : [];
              const followUpDue = (st.key === "Candidatada" || st.key === "Em análise") && daysAgo >= 5;
              const band = j.score_band || { css: "score-mid" };
              return `
                <div class="kanban-card" draggable="true" data-drag-job-id="${escapeHtml(j.id)}">
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                    <span class="kanban-card-title">${escapeHtml(j.title)}</span>
                    <span class="score-badge ${band.css}" style="min-width:44px;padding:2px 6px;font-size:0.72rem;">${j.match_score}%</span>
                  </div>
                  <div class="kanban-card-sub">${escapeHtml(j.company)} · ${escapeHtml(j.modality)}</div>
                  <div class="hint" style="font-size:0.68rem;">Atualizado: ${escapeHtml(dateLabel)}${hist.length ? ` · ${hist.length} mov.` : ""}</div>
                  ${state.jobNotes[j.id] ? `<div class="hint" style="font-size:0.71rem;color:var(--accent);">${escapeHtml(state.jobNotes[j.id].slice(0, 72))}</div>` : ""}
                  ${followUpDue ? `<span class="tag-warn" style="font-size:0.68rem;padding:2px 7px;border-radius:6px;align-self:flex-start;">Lembrete follow-up (${daysAgo}d)</span>` : ""}
                  <select class="kanban-stage-select" data-kanban-stage-sel="${escapeHtml(j.id)}" aria-label="Mover etapa da vaga">
                    ${stages.map((opt) => `<option value="${opt.key}" ${opt.key === st.key ? "selected" : ""}>${opt.label}</option>`).join("")}
                  </select>
                  <div class="kanban-card-actions">
                    <button type="button" class="btn btn-secondary btn-xs" data-detail-id="${escapeHtml(j.id)}">Detalhes</button>
                    <a class="btn btn-ghost btn-xs" href="${escapeHtml(safeHttpUrl(j.url))}" target="_blank" rel="noopener noreferrer" title="Abrir vaga">↗</a>
                    ${st.next ? `<button type="button" class="btn btn-primary btn-xs" data-kanban-move="${escapeHtml(j.id)}" data-kanban-stage="${st.next}">${st.nextLabel}</button>` : ""}
                    <button type="button" class="btn btn-ghost btn-xs" data-kanban-move="${escapeHtml(j.id)}" data-kanban-stage="" title="Remover do Kanban">✕</button>
                  </div>
                </div>`;
            })
            .join("")
        : `<div class="kanban-empty">Sem vagas em "${st.label}". Arraste um cartão aqui.</div>`;

      return `
        <div class="kanban-col" data-stage="${st.key}">
          <div class="kanban-col-header">
            <span class="kanban-col-title">${st.label}</span>
            <span class="kanban-col-count">${colJobs.length}</span>
          </div>
          ${cardsHtml}
        </div>`;
    })
    .join("");
}

function renderCompareDock() {
  if (!compareDock || !compareDockChips || !compareDockCount) return;
  const jobsMap = new Map(state.jobs.map((j) => [j.id, j]));
  state.compareIds = state.compareIds.filter((id) => jobsMap.has(id));
  compareDockCount.textContent = String(state.compareIds.length);
  if (!state.compareIds.length) {
    compareDock.classList.add("hidden");
    return;
  }
  compareDock.classList.remove("hidden");
  compareDockChips.innerHTML = state.compareIds
    .map((id) => {
      const j = jobsMap.get(id);
      return `<span class="pill role">${escapeHtml(j.company)} (${j.match_score}%) <button type="button" class="pill-remove" data-remove-compare="${escapeHtml(id)}">×</button></span>`;
    })
    .join("");
}

function toggleCompareJob(jobId) {
  const idx = state.compareIds.indexOf(jobId);
  if (idx >= 0) {
    state.compareIds.splice(idx, 1);
  } else {
    if (state.compareIds.length >= 3) {
      showToast("⚠️ Limite de 3 vagas para comparação simultânea.");
      return;
    }
    state.compareIds.push(jobId);
  }
  renderCompareDock();
  renderJobs({ resetScroll: false });
}

function openCompareMatrixModal() {
  if (!compareMatrixModal || !compareMatrixBody) return;
  const jobsMap = new Map(state.jobs.map((j) => [j.id, j]));
  const selected = state.compareIds.map((id) => jobsMap.get(id)).filter(Boolean);
  if (selected.length < 2) {
    showToast("Selecione pelo menos 2 vagas (botão ⚖️) para comparar lado a lado.");
    return;
  }
  const bestScore = Math.max(...selected.map((j) => Number(j.match_score || 0)));
  compareMatrixBody.innerHTML = selected
    .map((j) => {
      const isWinner = Number(j.match_score || 0) === bestScore;
      const band = j.score_band || { label: "Média", css: "score-mid" };
      const safety = j.authenticity ? Math.max(0, 100 - Number(j.authenticity.riskScore || 0)) : 95;
      return `
        <div class="compare-col-card ${isWinner ? "winner" : ""}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div>
              ${isWinner ? `<span class="pill matched" style="margin-bottom:6px;">🏆 Melhor Match</span><br/>` : ""}
              <strong style="font-size:0.96rem;color:var(--text-strong);">${escapeHtml(j.title)}</strong>
              <div class="hint">${escapeHtml(j.company)} · ${escapeHtml(j.source)}</div>
            </div>
            ${buildRadialGaugeHtml(j.match_score, band.css)}
          </div>
          <div class="compare-metric-row"><span>Modalidade</span><strong>${escapeHtml(j.modality)}</strong></div>
          <div class="compare-metric-row"><span>Localização</span><strong>${escapeHtml(j.location)}</strong></div>
          <div class="compare-metric-row"><span>Senioridade</span><strong>${escapeHtml(j.seniority)}</strong></div>
          <div class="compare-metric-row"><span>Salário</span><strong>${escapeHtml(j.salary || "A combinar")}</strong></div>
          <div class="compare-metric-row"><span>Segurança Antifraude</span><strong>${safety}/100</strong></div>
          <div>
            <span class="meta-label">Skills Compatíveis (${(j.matched_skills || []).length})</span>
            <div class="pill-list">${(j.matched_skills || []).slice(0, 6).map((s) => `<span class="pill matched">✓ ${escapeHtml(s)}</span>`).join("") || `<span class="hint">—</span>`}</div>
          </div>
          <div>
            <span class="meta-label">Lacunas (${(j.missing_skills || []).length})</span>
            <div class="pill-list">${(j.missing_skills || []).slice(0, 5).map((s) => `<span class="pill missing">${escapeHtml(s)}</span>`).join("") || `<span class="pill matched">Zero lacunas!</span>`}</div>
          </div>
          <div class="studio-toolbar-row" style="margin-top:auto;">
            <a href="${escapeHtml(safeHttpUrl(j.url))}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-small" style="flex:1;">Candidatar-se ↗</a>
          </div>
        </div>`;
    })
    .join("");
  compareMatrixModal.classList.remove("hidden");
}

function syncListSentinel(totalVisible) {
  if (!listSentinel) return;
  const remaining = totalVisible - state.renderedCount;
  if (remaining > 0) {
    listSentinel.classList.remove("hidden");
    listSentinel.innerHTML = `<button type="button" class="btn btn-secondary btn-small" id="loadMoreBtn">Carregar mais vagas (${remaining} restantes)</button>`;
  } else {
    listSentinel.classList.add("hidden");
  }
}

function appendNextChunk() {
  const visibleJobs = getFilteredJobs();
  if (state.renderedCount >= visibleJobs.length) {
    syncListSentinel(visibleJobs.length);
    return;
  }
  const slice = visibleJobs.slice(state.renderedCount, state.renderedCount + RENDER_CHUNK_SIZE);
  jobsGrid.insertAdjacentHTML("beforeend", slice.map(buildJobCardHtml).join(""));
  state.renderedCount += slice.length;
  syncListSentinel(visibleJobs.length);
}

function renderJobs({ resetScroll = true } = {}) {
  renderExecKpis();
  renderKanban();
  renderCompareDock();
  renderApplyBatchDock();
  syncQuickFilterChips();
  updateActiveFilterBadge();
  renderActiveFilterPills();
  updateHeroLiveMetrics();
  refreshNotificationsBadge();
  const visibleJobs = getFilteredJobs();
  const liveTotal =
    (state.sources.remotive || 0) +
    (state.sources.arbeitnow || 0) +
    (state.sources.jobicy || 0) +
    (state.sources.remoteok || 0) +
    (state.sources.himalayas || 0) +
    (state.sources.workingnomads || 0) +
    (state.sources.themuse || 0) +
    (state.sources.ats_direct || 0) +
    (state.sources.github_br || 0);
  const trackedCount = Object.keys(state.tracker).length;
  const modeLabel = state.sources.deep_search ? "Busca Global" : "APIs Ao Vivo";

  resultsSummary.innerHTML = `
    <span>Exibindo <strong>${visibleJobs.length}</strong> vaga(s) · Rastreadas: <strong>${trackedCount}</strong></span>
    <span>Base Brasil: ${state.sources.local_br || 0} · ${modeLabel}: ${liveTotal}</span>
  `;

  if (sourcesStrip) {
    const sourceLabels = [
      ["Base Brasil", state.sources.local_br],
      ["Remotive", state.sources.remotive],
      ["Jobicy", state.sources.jobicy],
      ["Arbeitnow", state.sources.arbeitnow],
      ["RemoteOK", state.sources.remoteok],
      ["Himalayas", state.sources.himalayas],
      ["Working Nomads", state.sources.workingnomads],
      ["The Muse", state.sources.themuse],
      ["ATS Direto", state.sources.ats_direct],
      ["GitHub BR", state.sources.github_br],
    ].filter(([, count]) => Number(count || 0) > 0);
    sourcesStrip.innerHTML = sourceLabels
      .map(([label, count]) => `<span class="source-chip">${escapeHtml(label)}: <strong>${count}</strong></span>`)
      .join("");
  }

  if (!visibleJobs.length) {
    jobsGrid.innerHTML = `
      <div class="empty-state">
        <p>Nenhuma vaga encontrada com os filtros atuais.</p>
        <p style="margin-top:6px;font-size:0.85rem;">Tente reduzir o match mínimo, limpar filtros ou adicionar habilidades.</p>
      </div>`;
    if (listSentinel) listSentinel.classList.add("hidden");
    return;
  }

  if (resetScroll) {
    jobsGrid.innerHTML = "";
    state.renderedCount = 0;
  } else {
    // Re-renderiza o mesmo volume já exibido para refletir status/feedbacks
    const targetCount = Math.max(state.renderedCount, RENDER_CHUNK_SIZE);
    jobsGrid.innerHTML = "";
    state.renderedCount = 0;
    const slice = visibleJobs.slice(0, targetCount);
    jobsGrid.insertAdjacentHTML("beforeend", slice.map(buildJobCardHtml).join(""));
    state.renderedCount = slice.length;
    syncListSentinel(visibleJobs.length);
  }
  if (state.renderedCount === 0) appendNextChunk();

  // Traduz automaticamente em segundo plano as vagas importadas em outro idioma
  translateJobsBatch(visibleJobs.slice(0, Math.max(state.renderedCount, 12)), getUiLang(), {
    includeDescription: false,
    limit: 12,
  }).then((changed) => {
    if (changed > 0 && state.jobs.length) {
      const latestVisible = getFilteredJobs();
      if (latestVisible.length) {
        const targetCount = Math.max(state.renderedCount, RENDER_CHUNK_SIZE);
        jobsGrid.innerHTML = latestVisible.slice(0, targetCount).map(buildJobCardHtml).join("");
      }
    }
  });

  if (listSentinel && !listObserver && typeof IntersectionObserver !== "undefined") {
    listObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) appendNextChunk();
      },
      { rootMargin: "220px" }
    );
    listObserver.observe(listSentinel);
  }
}

function renderBreakdownHtml(bd) {
  if (!bd) return "";
  const items = [
    ["Skills Exatas", bd.exactSkills ?? bd.skills ?? 0],
    ["Grafo Relacionado", bd.relatedSkills ?? 0],
    [bd.embedding !== null && bd.embedding !== undefined ? "Semântica (MiniLM+BM25)" : "Semântica (BM25)", bd.semantic ?? 0],
    ["Senioridade", bd.seniority ?? 0],
    ["Cargo & Setor", bd.roleSector ?? bd.role ?? 0],
    ["Filtros & Geo", bd.filtersPassed ? `OK (+${bd.geoBonus || 0})` : "Bloqueado"],
  ];
  return items
    .map(([label, val]) => {
      const numeric = typeof val === "number" ? val : 100;
      const display = typeof val === "number" ? `${val}%` : val;
      return `
        <div class="breakdown-item">
          <div class="breakdown-top"><span>${label}</span><strong>${display}</strong></div>
          <div class="ats-bar-track" style="margin-bottom:0">
            <div class="ats-bar-fill" style="width:${numeric}%"></div>
          </div>
        </div>`;
    })
    .join("");
}

function recordClick(jobId) {
  const cur = state.feedbackMap[jobId] || { vote: 0, clicked: false };
  state.feedbackMap[jobId] = { ...cur, clicked: true };
  idbSet("feedback", state.feedbackMap);
}

async function handleVote(jobId, voteValue) {
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return;
  const prev = state.feedbackMap[jobId] || { vote: 0, clicked: false };
  const newVote = prev.vote === voteValue ? 0 : voteValue;
  state.feedbackMap[jobId] = { ...prev, vote: newVote };
  if (newVote !== 0) {
    state.weights = adaptWeightsFromFeedback(state.weights, job.score_breakdown, newVote);
    await idbSet("weights", state.weights);
  }
  await idbSet("feedback", state.feedbackMap);
  await runMatchInWorker();
  showToast(newVote === 1 ? "👍 Feedback registrado! Pesos ajustados." : newVote === -1 ? "👎 Feedback registrado! Ranking recalibrado." : "Feedback removido");
}

function declareMasteredSkill(skillName) {
  const canonical = resolveSkillAlias(skillName);
  if (!canonical) return;
  if (!state.skills.some((s) => s.toLowerCase() === canonical.toLowerCase())) {
    state.skills.push(canonical);
    if (state.masterProfile) {
      if (!state.masterProfile.skills.some((s) => s.toLowerCase() === canonical.toLowerCase())) {
        state.masterProfile.skills.push(canonical);
      }
      state.masterProfile.skills_provenance = { ...(state.masterProfile.skills_provenance || {}), [canonical]: "user_declared" };
      if (state.masterProfile.lgpd_consent?.storage !== false) {
        idbSet("master_profile_v3", state.masterProfile);
      }
    }
    renderSkills();
    runMatchInWorker();
    showToast(`✅ Skill "${canonical}" adicionada ao seu perfil!`);
  }
}

async function openJobModal(jobId) {
  const rawJob = state.jobs.find((j) => j.id === jobId);
  if (!rawJob) return;
  state.activeJob = rawJob;
  recordClick(jobId);

  const renderModalContent = (sourceJob) => {
    const job = getTranslatedJobView(sourceJob, getUiLang());
    const band = job.score_band || { label: t("bandMid") };
    modalSource.textContent = `${job.source} · ${job.match_score}% (${band.label})`;
    modalTitle.textContent = job.title;
    modalCompany.textContent = job.company;
    modalMeta.innerHTML = `
      ${job.geo_label ? `<span>${escapeHtml(job.geo_label)}</span>` : ""}
      <span>📍 ${escapeHtml(job.location)}</span>
      <span>💼 ${escapeHtml(job.modality)}</span>
      <span>🎯 ${escapeHtml(job.seniority)}</span>
      <span>🏷️ ${escapeHtml(job.sector || "Geral")}</span>
      <span>💰 ${escapeHtml(job.salary || "A combinar")}</span>
    `;
    modalReason.textContent = job.match_reason;
    const auth = job.authenticity;
    modalBreakdown.innerHTML = renderBreakdownHtml(job.score_breakdown);
    if (modalFraudPanel) {
      const tier = classifyAntifraudTier(auth, job);
      const domain = extractDomainFromUrl(job.url);
      if (auth) {
        const trustScore = Math.max(0, Math.min(100, 100 - Number(auth.riskScore || 0)));
        const signalsHtml = (auth.signals || []).length
          ? auth.signals
              .map(
                (s) => `
              <div class="fraud-signal-item">
                <span class="prio-badge ${s.severity === "ALTA" || s.severity === "CRÍTICA" ? "prio-high" : "prio-mid"}">${escapeHtml(s.severity || "ALERTA")}</span>
                <div>
                  <strong>${escapeHtml(s.description || s)}</strong>
                  ${s.evidence ? `<div class="hint">Evidência: ${escapeHtml(s.evidence)}</div>` : ""}
                </div>
              </div>`
              )
              .join("")
          : `<div class="fraud-signal-item" style="border-color:rgba(16,214,160,0.3);">
               <svg class="ui-icon" style="color:var(--success);" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>
               <div><strong>Sem sinais críticos de fraude</strong><div class="hint">Nenhum pedido de pagamento, engenharia social ou inconsistência grave detectada nos dados públicos analisados.</div></div>
             </div>`;
        modalFraudPanel.innerHTML = `
          <div class="emp-panel">
            <div class="fraud-hero-card">
              <div>
                <span class="fraud-verdict-badge ${tier.css}">${escapeHtml(tier.label)}</span>
                <h4 style="margin-top:8px;color:var(--text-strong);">Auditoria Antifraude &amp; Autenticidade</h4>
                <p class="hint">${escapeHtml(tier.summary)}</p>
              </div>
              ${buildRadialGaugeHtml(trustScore, tier.gaugeCss, "CONFIANÇA")}
            </div>
            <div class="fraud-pillars-grid">
              <div class="fraud-pillar-card"><span>Classificação</span><strong>${escapeHtml(tier.label)}</strong></div>
              <div class="fraud-pillar-card"><span>Domínio Detectado</span><strong>${escapeHtml(domain)}</strong></div>
              <div class="fraud-pillar-card"><span>Índice de Risco</span><strong class="tabular-num">${auth.riskScore}/100 (${auth.confidence}% conf.)</strong></div>
              <div class="fraud-pillar-card"><span>Sinal Ghost Job</span><strong>${escapeHtml(auth.ghostJob?.status || "Vaga Ativa")}</strong></div>
            </div>
            <div class="emp-panel">${signalsHtml}</div>
            ${(auth.recommendations || []).length ? `<div class="status-callout"><strong>Recomendações de segurança:</strong> ${escapeHtml(auth.recommendations.join(" "))}</div>` : ""}
            <p class="hint" style="font-size:0.75rem;">Nota metodológica: esta classificação analisa apenas indícios objetivos na publicação e nunca acusa empresas sem evidências comprovadas.</p>
          </div>`;
      } else {
        modalFraudPanel.innerHTML = `
          <div class="emp-panel">
            <div class="fraud-hero-card">
              <div>
                <span class="fraud-verdict-badge ${tier.css}">${escapeHtml(tier.label)}</span>
                <h4 style="margin-top:8px;color:var(--text-strong);">Auditoria Antifraude</h4>
                <p class="hint">${escapeHtml(tier.summary)}</p>
              </div>
            </div>
            <div class="fraud-pillars-grid">
              <div class="fraud-pillar-card"><span>Domínio</span><strong>${escapeHtml(domain)}</strong></div>
              <div class="fraud-pillar-card"><span>Status</span><strong>${escapeHtml(tier.label)}</strong></div>
            </div>
          </div>`;
      }
    }
    modalDescription.innerHTML = highlightMatchedTerms(
      job.description || "Descrição não informada.",
      job.highlight_terms || []
    );
  };

  // Reseta aba do modal para Visão Geral
  document.querySelectorAll("[data-job-tab]").forEach((b) => {
    const isAct = b.dataset.jobTab === "overview";
    b.classList.toggle("active", isAct);
    b.setAttribute("aria-selected", String(isAct));
  });
  document.querySelectorAll("[data-job-panel]").forEach((p) => p.classList.toggle("hidden", p.dataset.jobPanel !== "overview"));

  renderModalContent(rawJob);
  const matchedHtml = (rawJob.matched_skills || []).map((s) => `<span class="pill matched">✓ ${escapeHtml(s)}</span>`).join("");
  const relatedHtml = (rawJob.related_matches || [])
    .map((r) => `<span class="pill related">≈ ${escapeHtml(r.skill)} (via ${escapeHtml(r.via)}, hop ${r.hop})</span>`)
    .join("");
  modalMatchedSkills.innerHTML = matchedHtml + relatedHtml || `<span class="pill missing">Nenhuma skill direta em comum</span>`;

  modalMissingSkills.innerHTML = (rawJob.missing_skills || []).length
    ? rawJob.missing_skills
        .map((s) => `<button type="button" class="pill missing master-skill-btn" data-master-skill="${escapeHtml(s)}">+ ${escapeHtml(s)}</button>`)
        .join("")
    : `<span class="pill matched">Você cobre todas as skills listadas!</span>`;

  modalPitch.textContent = rawJob.pitch_suggestion || "";
  copyPitchBtn.textContent = t("copyPitchBtn");
  modalStatusSelect.value = normalizeKanbanStage(state.tracker[rawJob.id] || "");
  modalApplyBtn.href = safeHttpUrl(rawJob.url);

  if (modalTailorPanel || modalConversionKit) {
    const baseResume = (state.resumeTextSnippet || "").trim() || SAMPLE_RESUME_LINES.join("\n");
    const autoTailored = autoEditResumeForJob(baseResume, rawJob, state.skills, state.seniority);
    const outreach = buildRecruiterOutreach(rawJob, state.seniority);
    const prep = generateInterviewPrep(rawJob);
    const safeSlug = `${rawJob.company || "empresa"}_${rawJob.title || "vaga"}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 48) || "vaga";

    if (modalTailorPanel) {
      modalTailorPanel.innerHTML = `
        <div class="pitch-box">
          <h4>✨ Ajuste Automático do Currículo para Esta Vaga</h4>
          <p class="hint">O currículo foi editado automaticamente priorizando as competências de <strong>${escapeHtml(rawJob.title)}</strong> (${escapeHtml(rawJob.company)}). Revise, aplique ou exporte abaixo.</p>
          <textarea id="modalAutoResumePreview" class="resume-editor-textarea" style="min-height:220px;" spellcheck="true">${escapeHtml(autoTailored.editedResumeText)}</textarea>
          <div class="studio-toolbar-row">
            <button type="button" class="btn btn-primary btn-small" id="applyAutoTailoredBtn">✨ Aplicar no Meu Currículo</button>
            <button type="button" class="btn btn-secondary btn-small" id="downloadTailoredPdfBtn">⬇ PDF</button>
            <button type="button" class="btn btn-secondary btn-small" id="downloadTailoredTxtBtn">⬇ TXT</button>
            <button type="button" class="btn btn-secondary btn-small" id="copyTailoredBtn">📋 Copiar</button>
            <button type="button" class="btn btn-secondary btn-small" id="applyTailoredToEditorBtn">📝 Abrir no Editor ATS</button>
            <button type="button" class="btn btn-secondary btn-small" id="openJobInEmployabilityBtn">🧠 Skills Gap &amp; Versão</button>
          </div>
        </div>`;
    }
    if (modalOutreachPanel) {
      const copilot = buildApplicationCopilotQA({
        jobTitle: rawJob.title,
        company: rawJob.company,
        seniority: state.seniority,
        skills: rawJob.matched_skills?.length ? rawJob.matched_skills : state.skills,
      });
      modalOutreachPanel.innerHTML = `
        <div class="pitch-box">
          <h4>🤝 Abordagem Direta ao Recrutador (Nota ≤ 300 chars)</h4>
          <p>${escapeHtml(outreach.connectionNote)}</p>
          <div class="studio-toolbar-row">
            <a href="${escapeHtml(outreach.linkedinPeopleUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-small">🔎 Buscar Recrutador ↗</a>
            <button type="button" class="btn btn-secondary btn-small" id="copyOutreachBtn">📋 Copiar Nota</button>
          </div>
        </div>
        <div class="pitch-box">
          <h4>🧭 Caminhos Quentes &amp; Indicação (Warm Path Referral)</h4>
          <p>${escapeHtml(copilot.referral_template)}</p>
          <div class="studio-toolbar-row">
            ${copilot.warm_paths.map((wp) => `<a href="${escapeHtml(wp.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-xs">${escapeHtml(wp.label)} ↗</a>`).join("")}
            <button type="button" class="btn btn-primary btn-xs" id="copyReferralTplBtn">📋 Copiar Pedido de Indicação</button>
          </div>
        </div>`;
      document.getElementById("copyReferralTplBtn")?.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(copilot.referral_template); showToast("🤝 Mensagem de indicação copiada!"); } catch {}
      });
    }

    if (modalCoverLetterPanel) {
      const candidateName = (state.resumeTextSnippet.split(/\r?\n/)[0] || "Profissional").split("-")[0].trim().slice(0, 60);
      const renderCoverLetterBox = () => {
        const tone = document.getElementById("clToneSel")?.value || "executivo";
        const length = document.getElementById("clLenSel")?.value || "media";
        const lang = document.getElementById("clLangSel")?.value || (rawJob.jobLanguage === "en" ? "en" : "pt");
        const cl = generateCoverLetterClient({
          candidateName,
          seniority: state.seniority,
          skills: rawJob.matched_skills?.length ? rawJob.matched_skills : state.skills,
          jobTitle: rawJob.title,
          company: rawJob.company,
          jobDescription: rawJob.description || "",
          tone,
          length,
          lang,
        });
        const ta = document.getElementById("modalCoverLetterText");
        if (ta) ta.value = cl.cover_letter;
      };
      const initCl = generateCoverLetterClient({
        candidateName,
        seniority: state.seniority,
        skills: rawJob.matched_skills?.length ? rawJob.matched_skills : state.skills,
        jobTitle: rawJob.title,
        company: rawJob.company,
        jobDescription: rawJob.description || "",
        lang: rawJob.jobLanguage === "en" ? "en" : "pt",
      });
      modalCoverLetterPanel.innerHTML = `
        <div class="pitch-box">
          <h4>✉️ Carta de Apresentação Coesa (Kickresume / Teal Benchmark)</h4>
          <div class="studio-toolbar-row">
            <select id="clToneSel" class="select-input">
              <option value="executivo">Tom: Executivo</option>
              <option value="tecnico">Tom: Técnico &amp; Direto</option>
              <option value="entusiasmado">Tom: Entusiasmado / Startup</option>
              <option value="formal">Tom: Formal Corporativo</option>
            </select>
            <select id="clLenSel" class="select-input">
              <option value="curta">Extensão: Curta</option>
              <option value="media" selected>Extensão: Média</option>
              <option value="completa">Extensão: Completa</option>
            </select>
            <select id="clLangSel" class="select-input">
              <option value="pt" ${rawJob.jobLanguage !== "en" ? "selected" : ""}>🇧🇷 Português</option>
              <option value="en" ${rawJob.jobLanguage === "en" ? "selected" : ""}>🇺🇸 English</option>
              <option value="es">🇪🇸 Español</option>
            </select>
          </div>
          <textarea id="modalCoverLetterText" class="resume-editor-textarea" style="min-height:220px;">${escapeHtml(initCl.cover_letter)}</textarea>
          <div class="studio-toolbar-row">
            <button type="button" class="btn btn-primary btn-small" id="copyCoverLetterBtn">📋 Copiar Carta</button>
            <button type="button" class="btn btn-secondary btn-small" id="dlCoverLetterTxtBtn">⬇ Baixar .TXT</button>
          </div>
        </div>`;
      ["clToneSel", "clLenSel", "clLangSel"].forEach((id) => document.getElementById(id)?.addEventListener("change", renderCoverLetterBox));
      document.getElementById("copyCoverLetterBtn")?.addEventListener("click", async () => {
        const v = document.getElementById("modalCoverLetterText")?.value || "";
        try { await navigator.clipboard.writeText(v); showToast("✉️ Carta de apresentação copiada!"); } catch {}
      });
      document.getElementById("dlCoverLetterTxtBtn")?.addEventListener("click", () => {
        const v = document.getElementById("modalCoverLetterText")?.value || "";
        const blob = new Blob([v], { type: "text/plain;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `carta_${safeSlug}.txt`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
    }

    if (modalCopilotPanel) {
      const salBench = estimateSalaryBenchmarkClient({
        role: rawJob.title,
        seniority: state.seniority,
        skills: state.skills,
        marketSalaries: state.jobs.map((j) => Number(j.salary_numeric || 0)),
      });
      const copilot = buildApplicationCopilotQA({
        jobTitle: rawJob.title,
        company: rawJob.company,
        seniority: state.seniority,
        skills: rawJob.matched_skills?.length ? rawJob.matched_skills : state.skills,
        salaryScript: state.vault?.salaryExpect || salBench.negotiation_script,
      });
      const savedNote = state.jobNotes[rawJob.id] || "";
      const moveHistory = Array.isArray(state.trackerHistory[rawJob.id]) ? state.trackerHistory[rawJob.id] : [];
      const historyHtml = moveHistory.length
        ? `<div class="pitch-box" style="margin-top:8px;">
             <strong>🕒 Histórico de Movimentações no Kanban</strong>
             <div class="kanban-timeline-list">
               ${moveHistory.slice(0, 6).map((h) => `<div class="kanban-timeline-row"><span>${escapeHtml(h.from)} → <strong>${escapeHtml(h.to)}</strong></span><span class="hint">${new Date(h.at).toLocaleString("pt-BR")}</span></div>`).join("")}
             </div>
           </div>`
        : "";
      modalCopilotPanel.innerHTML = `
        <div class="crm-notes-box">
          <div class="studio-toolbar-row" style="justify-content:space-between;">
            <strong>📝 Notas CRM desta Vaga (Salvas no Kanban)</strong>
            <button type="button" class="btn btn-primary btn-xs" id="saveJobNoteBtn">💾 Salvar Nota</button>
          </div>
          <textarea id="modalJobNoteInput" class="textarea-input" rows="2" placeholder="Ex: Entrevista técnica dia 15 às 14h com Ana · Budget R$ 13k · Perguntar sobre stack de dados...">${escapeHtml(savedNote)}</textarea>
        </div>
        ${historyHtml}
        <h4>⚡ Respostas Prontas para Formulários (Simplify-Style — 1 Clique)</h4>
        ${copilot.qa_bank
          .map(
            (qa, i) => `
          <div class="qa-card">
            <div class="qa-card-head">
              <strong>${escapeHtml(qa.question)}</strong>
              <button type="button" class="btn btn-secondary btn-xs" data-copy-qa="${i}">📋 Copiar</button>
            </div>
            <p>${escapeHtml(qa.answer)}</p>
          </div>`
          )
          .join("")}`;
      document.getElementById("saveJobNoteBtn")?.addEventListener("click", async () => {
        const noteVal = document.getElementById("modalJobNoteInput")?.value?.trim() || "";
        if (noteVal) state.jobNotes[rawJob.id] = noteVal;
        else delete state.jobNotes[rawJob.id];
        await idbSet("job_notes", state.jobNotes);
        renderKanban();
        showToast("📝 Nota CRM salva para esta vaga!");
      });
      modalCopilotPanel.querySelectorAll("[data-copy-qa]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const idx = Number(btn.getAttribute("data-copy-qa"));
          const ans = copilot.qa_bank[idx]?.answer || "";
          try { await navigator.clipboard.writeText(ans); btn.textContent = "✓ Copiado"; setTimeout(() => { btn.textContent = "📋 Copiar"; }, 1400); } catch {}
        });
      });
    }
    if (modalInterviewPanel) {
      const sim = generateInterviewSimulatorClient({
        jobTitle: rawJob.title,
        company: rawJob.company,
        seniority: state.seniority,
        matchedSkills: rawJob.matched_skills || state.skills,
        missingSkills: rawJob.missing_skills || [],
      });
      modalInterviewPanel.innerHTML = `
        <div class="emp-panel">
          <div class="pitch-box">
            <strong>Simulador de entrevista para ${escapeHtml(rawJob.title)} (${escapeHtml(rawJob.company)})</strong>
            <p class="hint">Roteiro técnico, comportamental (STAR) e defesa de lacunas adaptado ao seu perfil.</p>
          </div>
          ${sim.questions
            .map(
              (q) => `
            <div class="interview-q-card">
              <span class="interview-cat">${escapeHtml(q.category)}</span>
              <strong>${escapeHtml(q.question)}</strong>
              <p><strong>Como responder:</strong> ${escapeHtml(q.how_to_answer)}</p>
            </div>`
            )
            .join("")}
          <div class="studio-grid-2">
            <div class="pitch-box">
              <strong>Perguntas inteligentes para fazer ao entrevistador</strong>
              <ul class="adapt-list">${sim.smart_questions_to_ask.map((s) => `<li><span class="adapt-dot"></span><span>${escapeHtml(s)}</span></li>`).join("")}</ul>
            </div>
            <div class="pitch-box">
              <strong>Armadilhas a evitar nesta vaga</strong>
              <ul class="adapt-list">${sim.red_flags_to_avoid.map((s) => `<li><span class="adapt-dot" style="background:var(--warning);"></span><span>${escapeHtml(s)}</span></li>`).join("")}</ul>
            </div>
          </div>
        </div>`;
    }
    const previewEl = document.getElementById("modalAutoResumePreview");
    const getEditedText = () => (previewEl ? previewEl.value : autoTailored.editedResumeText);
    const triggerDownload = (blob, filename) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const copyTailoredBtn = document.getElementById("copyTailoredBtn");
    if (copyTailoredBtn) {
      copyTailoredBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(getEditedText());
          copyTailoredBtn.textContent = "✓ Copiado!";
        } catch {
          showToast("Selecione e copie o texto acima");
        }
      });
    }
    const downloadTailoredPdfBtn = document.getElementById("downloadTailoredPdfBtn");
    if (downloadTailoredPdfBtn) {
      downloadTailoredPdfBtn.addEventListener("click", () => {
        const blob = buildTextPdfBlob(getEditedText());
        triggerDownload(blob, `curriculo_${safeSlug}.pdf`);
        showToast("📄 Currículo ajustado baixado em PDF!");
      });
    }
    const downloadTailoredTxtBtn = document.getElementById("downloadTailoredTxtBtn");
    if (downloadTailoredTxtBtn) {
      downloadTailoredTxtBtn.addEventListener("click", () => {
        const blob = new Blob([getEditedText()], { type: "text/plain;charset=utf-8;" });
        triggerDownload(blob, `curriculo_${safeSlug}.txt`);
        showToast("📄 Currículo ajustado baixado em TXT!");
      });
    }
    const applyAutoTailoredBtn = document.getElementById("applyAutoTailoredBtn");
    if (applyAutoTailoredBtn) {
      applyAutoTailoredBtn.addEventListener("click", async () => {
        const edited = getEditedText().trim();
        if (!edited) return;
        state.resumeTextSnippet = edited;
        if (atsResumeEditor) {
          atsResumeEditor.value = edited;
          updateEditorStats(edited);
        }
        if (state.profile) {
          state.profile.raw_text_snippet = edited;
        }
        applyAutoTailoredBtn.textContent = "✓ Aplicado!";
        showToast("✅ Currículo ajustado automaticamente para esta vaga!");
      });
    }
    const applyTailoredBtn = document.getElementById("applyTailoredToEditorBtn");
    if (applyTailoredBtn) {
      applyTailoredBtn.addEventListener("click", () => {
        const edited = getEditedText();
        closeModal();
        openImproveModal();
        if (atsResumeEditor) {
          atsResumeEditor.value = edited;
          updateEditorStats(atsResumeEditor.value);
          refreshImprovePlan(atsResumeEditor.value, true);
        }
      });
    }
    const openEmpJobBtn = document.getElementById("openJobInEmployabilityBtn");
    if (openEmpJobBtn) {
      openEmpJobBtn.addEventListener("click", () => {
        closeModal();
        window.dispatchEvent(
          new CustomEvent("vagapulse:open-employability-for-job", {
            detail: {
              company: rawJob.company || "",
              title: rawJob.title || "",
              description: rawJob.description || "",
              skills: state.skills || [],
              resumeText: state.resumeTextSnippet || "",
              email: state.profile?.email || "",
            },
          })
        );
      });
    }
    const copyOutreachBtn = document.getElementById("copyOutreachBtn");
    if (copyOutreachBtn) {
      copyOutreachBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(outreach.connectionNote);
          copyOutreachBtn.textContent = "✓ Copiado!";
        } catch {
          showToast("Selecione e copie a nota acima");
        }
      });
    }
  }

  jobModal.classList.remove("hidden");

  translateJobsBatch([rawJob], getUiLang(), { includeDescription: true, limit: 1 }).then((changed) => {
    if (changed > 0 && state.activeJob && state.activeJob.id === rawJob.id) {
      renderModalContent(rawJob);
    }
  });
}

function closeModal() {
  jobModal.classList.add("hidden");
  state.activeJob = null;
}

function exportJobsCsv() {
  const rows = getFilteredJobs();
  if (!rows.length) return;
  const headers = ["Titulo", "Empresa", "Match%", "Faixa", "Modalidade", "Senioridade", "Setor", "Idioma", "Salario", "Status", "Fonte", "URL"];
  const csvLines = [headers.join(";")];
  for (const j of rows) {
    csvLines.push(
      [
        j.title,
        j.company,
        j.match_score,
        (j.score_band && j.score_band.label) || "",
        j.modality,
        j.seniority,
        j.sector || "",
        j.jobLanguage || "",
        j.salary || "",
        state.tracker[j.id] || "",
        j.source,
        j.url,
      ]
        .map((v) => `"${String(v).replaceAll('"', '""')}"`)
        .join(";")
    );
  }
  const blob = new Blob(["\uFEFF" + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "vagapulse_ai_vagas.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function runCustomComparison() {
  const desc = compareDescInput.value.trim();
  if (desc.length < 20) {
    compareResult.classList.remove("hidden");
    compareResult.innerHTML = `<span style="color:#fca5a5;">Cole uma descrição de vaga com pelo menos 20 caracteres.</span>`;
    return;
  }
  const c = compareCustomJob({
    jobTitle: compareTitleInput.value.trim() || "Vaga Personalizada",
    jobDescription: desc,
    candidateSkills: state.skills,
    candidateText: state.resumeTextSnippet,
    candidateSeniority: state.seniority,
    candidateYears: (state.profile && state.profile.estimated_years) ?? null,
    candidateSector: (state.profile && state.profile.sector) || "",
    suggestedRoles: (state.profile && state.profile.suggested_roles) || [],
    userCountry: (state.profile && state.profile.country) || "Brasil",
  });

  const band = c.score_band || { label: "Média", css: "score-mid" };
  const compareMatchedHtml = (c.matched_skills || []).map((s) => `<span class="pill matched">✓ ${escapeHtml(s)}</span>`).join("");
  const compareRelatedHtml = (c.related_skills || []).map((s) => `<span class="pill related">≈ ${escapeHtml(s)}</span>`).join("");
  const compareMissingHtml = (c.missing_skills || []).length
    ? c.missing_skills.map((s) => `<span class="pill missing">${escapeHtml(s)}</span>`).join("")
    : '<span class="pill matched">Nenhuma lacuna detectada!</span>';
  const compareTipsHtml = (c.optimization_tips || []).map((t) => `<li><span>💡</span><span>${escapeHtml(t)}</span></li>`).join("");

  const mandatoryHtml = (c.mandatory_skills || []).length
    ? c.mandatory_skills.map((s) => `<span class="pill role">${escapeHtml(s)}</span>`).join("")
    : `<span class="hint">—</span>`;
  const niceHtml = (c.nice_to_have_skills || []).length
    ? c.nice_to_have_skills.map((s) => `<span class="pill">${escapeHtml(s)}</span>`).join("")
    : `<span class="hint">Nenhum diferencial separado detectado</span>`;

  compareResult.classList.remove("hidden");
  compareResult.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <div>
        <strong>${escapeHtml(c.title)}</strong>
        ${c.interview_likelihood ? `<div class="hint">Probabilidade estimada de entrevista: <strong>${c.interview_likelihood}%</strong> · ${escapeHtml(c.application_priority || "")}</div>` : ""}
      </div>
      <span class="score-badge ${band.css}">${c.match_score}% (${band.label})</span>
    </div>
    <div class="breakdown-grid">${renderBreakdownHtml(c.score_breakdown)}</div>
    <div class="studio-grid-2">
      <div><span class="meta-label">Requisitos principais</span><div class="pill-list">${mandatoryHtml}</div></div>
      <div><span class="meta-label">Diferenciais detectados</span><div class="pill-list">${niceHtml}</div></div>
    </div>
    <div>
      <span class="meta-label">Skills Compatíveis &amp; Relacionadas</span>
      <div class="pill-list">${compareMatchedHtml}${compareRelatedHtml}</div>
    </div>
    <div>
      <span class="meta-label">Skills Faltantes</span>
      <div class="pill-list">${compareMissingHtml}</div>
    </div>
    <div>
      <span class="meta-label">Dicas de Otimização ATS</span>
      <ul class="ats-checks" style="margin-top:6px;">${compareTipsHtml}</ul>
    </div>
    <div class="studio-toolbar-row" style="margin-top:8px;">
      <button type="button" class="btn btn-primary btn-small" id="adaptCustomJobBtn">Adaptar currículo e gerar pacote para esta vaga</button>
    </div>
  `;
  document.getElementById("adaptCustomJobBtn")?.addEventListener("click", () => {
    compareModal.classList.add("hidden");
    openBatchApplyRunnerForJobs([{
      id: `custom-${Date.now()}`,
      title: compareTitleInput.value.trim() || "Vaga Personalizada",
      company: "Vaga Colada",
      description: desc,
      skills: c.mandatory_skills?.length ? [...c.mandatory_skills, ...(c.nice_to_have_skills || [])] : [...(c.matched_skills || []), ...(c.missing_skills || [])],
      url: "",
    }]);
  });
}

function updateEditorStats(text) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean).length;
  if (editorWordCount) editorWordCount.textContent = `${words} palavra(s) · ${String(text || "").length} caracteres`;
}

async function refreshImprovePlan(text, reparse = true) {
  if (!state.profile) return;
  let parsed = state.profile;
  if (reparse) {
    const res = await nlpWorker.post("PARSE_RESUME", {
      rawText: text,
      filename: state.profile.filename,
      pages: state.profile.pages,
    });
    parsed = res.payload.profile;
  }
  const plan = buildAtsImprovementPlan({
    rawText: text,
    pages: parsed.pages,
    wordCount: parsed.word_count,
    skills: reparse ? parsed.skills : state.skills,
    suggestedRoles: parsed.suggested_roles || [],
    seniority: state.seniority,
    email: parsed.email,
    phone: parsed.phone,
    linkedin: parsed.linkedin,
    github: parsed.github,
    skillGaps: state.skillGaps || [],
  });
  plan.detected_skills = parsed.skills || state.skills;
  latestAtsPlan = plan;

  if (editorLiveScore) {
    editorLiveScore.textContent = `ATS: ${plan.current_score}/100 (${plan.current_level}) ➜ Meta: ${plan.projected_score}/100`;
    editorLiveScore.className =
      "editor-score-pill " + (plan.current_score >= 85 ? "score-high" : plan.current_score >= 65 ? "score-mid" : "score-low");
  }

  const prioClass = (p) => (p === "Alta" ? "prio-high" : p === "Média" ? "prio-mid" : "prio-low");
  const modsHtml = (plan.modifications || [])
    .map((m, idx) => {
      const foundHtml = (m.found_items || []).length
        ? `<div class="pill-list" style="margin:6px 0;">${m.found_items
            .map((it) => `<button type="button" class="pill missing jump-item" data-jump-text="${escapeHtml(it)}">🔍 ${escapeHtml(it)}</button>`)
            .join("")}</div>`
        : "";
      return `
        <div class="mod-card">
          <div class="mod-card-header">
            <strong>${idx + 1}. ${escapeHtml(m.category)}</strong>
            <span class="prio-badge ${prioClass(m.priority)}">Prioridade ${escapeHtml(m.priority)} · +${m.impact_points} pts</span>
          </div>
          <p class="mod-issue">${escapeHtml(m.issue)}</p>
          ${foundHtml}
          <p class="mod-action"><strong>O que fazer:</strong> ${escapeHtml(m.action)}</p>
          <div class="before-after-grid">
            <div class="ba-box ba-before"><span class="meta-label">❌ Antes</span><p>${escapeHtml(m.before_example)}</p></div>
            <div class="ba-box ba-after"><span class="meta-label">✅ Depois (ATS)</span><p>${escapeHtml(m.after_example)}</p></div>
          </div>
        </div>`;
    })
    .join("");

  improveBody.innerHTML = `
    <div class="improve-summary">
      <div><span class="meta-label">Score ATS Atual</span><div class="improve-score-val">${plan.current_score}/100 <small>(${escapeHtml(plan.current_level)})</small></div></div>
      <div class="improve-arrow">➜</div>
      <div><span class="meta-label">Projetado</span><div class="improve-score-val projected">${plan.projected_score}/100</div></div>
      <div><span class="meta-label">Melhorias</span><div class="improve-score-val">${plan.total_modifications}</div></div>
    </div>
    <h4>Melhorias Necessárias para Atender ATS</h4>
    <div class="mod-list">${modsHtml}</div>
  `;
  if (editorSyncStatus) editorSyncStatus.textContent = "Diagnóstico ATS atualizado em tempo real";
}

function openImproveModal() {
  if (!state.profile || !state.resumeTextSnippet) {
    showToast("Analise ou cole seu currículo primeiro para abrir o Editor ATS.");
    return;
  }
  improveModal.classList.remove("hidden");
  if (atsResumeEditor) {
    atsResumeEditor.value = state.resumeTextSnippet;
    updateEditorStats(atsResumeEditor.value);
  }
  renderAtsVersionsStrip();
  refreshImprovePlan(state.resumeTextSnippet, false);
}

function applyQuickAutoFixes() {
  if (!atsResumeEditor) return;
  let txt = atsResumeEditor.value;
  txt = txt.replace(/\[(\d{2})(\d{5})(\d{4})\b/g, "($1) $2-$3");
  txt = txt.replace(/\b(\d{2})(\d{5})(\d{4})\b/g, "($1) $2-$3");
  txt = txt.replace(/([•\*\-])\s*[•\*\-]\s+/g, "$1 ");
  txt = txt.replace(/[ \t]{2,}/g, " ");
  atsResumeEditor.value = txt;
  updateEditorStats(txt);
  refreshImprovePlan(txt, true);
}

function printResumeAsPdf() {
  if (!atsResumeEditor) return;
  const content = escapeHtml(atsResumeEditor.value).replaceAll("\n", "<br/>");
  const win = window.open("", "_blank", "width=850,height=950");
  if (!win) {
    showToast("Permita pop-ups no navegador para salvar o currículo em PDF.");
    return;
  }
  try { win.opener = null; } catch {}
  win.document.write(
    `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Currículo Otimizado ATS</title>` +
      `<style>body{font-family:Arial,Helvetica,sans-serif;max-width:780px;margin:32px auto;padding:0 24px;line-height:1.5;color:#111827;font-size:13px;}@media print{body{margin:0;}}</style>` +
      `</head><body><div>${content}</div><script>window.onload=function(){window.print();};</script></body></html>`
  );
  win.document.close();
}

// Eventos de Upload e Interface
chooseFileBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  pdfInput.click();
});
if (sampleBtn) {
  sampleBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    analyzeUpload({ useSample: true });
  });
}
if (downloadSampleBtn) {
  downloadSampleBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const blob = buildSamplePdfBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "curriculo_exemplo_mariana_silva.pdf";
    a.click();
    URL.revokeObjectURL(url);
  });
}
dropzone.addEventListener("click", (e) => {
  if (e.target.closest("button") || e.target.closest("a") || e.target.closest("label")) return;
  pdfInput.click();
});
dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    pdfInput.click();
  }
});
pdfInput.addEventListener("change", () => {
  const file = pdfInput.files && pdfInput.files[0];
  if (file) analyzeUpload({ file });
});
dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("dragover");
});
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  e.stopPropagation();
  dropzone.classList.remove("dragover");
  globalDragDepth = 0;
  globalDropOverlay?.classList.add("hidden");
  const file = e.dataTransfer?.files?.[0];
  if (file && isSupportedResumeFile(file)) analyzeUpload({ file });
  else if (file) showToast("Envie um arquivo em formato .PDF ou .DOCX para análise.");
});

newUploadBtn.addEventListener("click", () => {
  resultsSection.classList.add("hidden");
  uploadSection.classList.remove("hidden");
  pdfInput.value = "";
  queryInput.value = "";
  if (excludeQueryInput) excludeQueryInput.value = "";
  modalityFilter.value = "";
  jobSeniorityFilter.value = "";
  if (languageFilter) languageFilter.value = "";
  if (sectorFilter) sectorFilter.value = "";
  if (locationFilter) locationFilter.value = "";
  sourceFilter.value = "all";
  minScoreFilter.value = "0";
  if (fraudFilter) fraudFilter.value = "hide_scam";
  if (recencyFilter) recencyFilter.value = "";
  sortFilter.value = "match";
  trackerFilter.value = "";
  compareTitleInput.value = "";
  compareDescInput.value = "";
  compareResult.innerHTML = "";
  compareResult.classList.add("hidden");
  state.compareIds = [];
  state.applySelectedIds = [];
  state.batchPackets = [];
  renderCompareDock();
  renderApplyBatchDock();
  clearError();
});

skillsList.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-remove-skill]");
  if (!btn) return;
  const skill = btn.getAttribute("data-remove-skill");
  state.skills = state.skills.filter((s) => s !== skill);
  renderSkills();
  triggerResearch({ immediate: true, refetch: false });
});

skillGapList.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-add-gap]");
  if (!btn) return;
  declareMasteredSkill(btn.getAttribute("data-add-gap"));
});

function addSkillFromInput() {
  const value = newSkillInput.value.trim();
  if (!value) return;
  declareMasteredSkill(value);
  newSkillInput.value = "";
}
addSkillBtn.addEventListener("click", addSkillFromInput);
newSkillInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addSkillFromInput();
  }
});

senioritySelect.addEventListener("change", () => {
  state.seniority = senioritySelect.value;
  triggerResearch({ immediate: true, refetch: false });
});

// Filtros duros + Índice invertido sub-10ms (sem refetch desnecessário)
queryInput.addEventListener("input", () => {
  const verdict = securityGuard.inspectValue("Busca Textual", queryInput.value);
  if (verdict.blocked) {
    showToast("🛡️ Entrada suspeita bloqueada e registrada no documento de segurança.");
    queryInput.value = "";
    return;
  }
  triggerResearch({ immediate: false, refetch: false });
});
modalityFilter.addEventListener("change", () => triggerResearch({ immediate: true, refetch: false }));
jobSeniorityFilter.addEventListener("change", () => triggerResearch({ immediate: true, refetch: false }));
if (languageFilter) languageFilter.addEventListener("change", () => triggerResearch({ immediate: true, refetch: false }));
if (sectorFilter) sectorFilter.addEventListener("change", () => triggerResearch({ immediate: true, refetch: false }));
if (locationFilter) locationFilter.addEventListener("input", () => triggerResearch({ immediate: false, refetch: false }));
minScoreFilter.addEventListener("change", () => triggerResearch({ immediate: true, refetch: false }));
if (fraudFilter) fraudFilter.addEventListener("change", () => triggerResearch({ immediate: true, refetch: false }));
if (recencyFilter) recencyFilter.addEventListener("change", () => triggerResearch({ immediate: true, refetch: false }));
sortFilter.addEventListener("change", () => triggerResearch({ immediate: true, refetch: false }));
sourceFilter.addEventListener("change", () => triggerResearch({ immediate: true, refetch: true }));
trackerFilter.addEventListener("change", () => renderJobs({ resetScroll: true }));

if (clearFiltersBtn) {
  clearFiltersBtn.addEventListener("click", () => {
    queryInput.value = "";
    modalityFilter.value = "";
    jobSeniorityFilter.value = "";
    if (languageFilter) languageFilter.value = "";
    if (sectorFilter) sectorFilter.value = "";
    if (locationFilter) locationFilter.value = "";
    sourceFilter.value = "all";
    minScoreFilter.value = "0";
    if (fraudFilter) fraudFilter.value = "hide_scam";
    if (recencyFilter) recencyFilter.value = "";
    if (excludeQueryInput) excludeQueryInput.value = "";
    sortFilter.value = "match";
    trackerFilter.value = "";
    state.onlyWithSalary = false;
    triggerResearch({ immediate: true, refetch: false });
    showToast("Filtros limpos");
  });
}

if (resetWeightsBtn) {
  resetWeightsBtn.addEventListener("click", async () => {
    state.weights = { ...DEFAULT_WEIGHTS };
    await idbSet("weights", state.weights);
    await runMatchInWorker();
    showToast("Pesos do ranking restaurados ao padrão");
  });
}

exportCsvBtn.addEventListener("click", () => {
  exportJobsCsv();
  showToast("Exportação CSV iniciada");
});

if (deepSearchBtn) {
  deepSearchBtn.addEventListener("click", () => {
    if (includeLiveCheck) includeLiveCheck.checked = true;
    if (deepSearchCheck) deepSearchCheck.checked = true;
    if (sourceFilter.value === "local") sourceFilter.value = "all";
    showToast("Executando Busca Profunda na internet...");
    triggerResearch({ immediate: true, refetch: true, forceRefresh: true });
  });
}

jobsGrid.addEventListener("click", (e) => {
  const detailBtn = e.target.closest("[data-detail-id]");
  if (detailBtn) {
    openJobModal(detailBtn.getAttribute("data-detail-id"));
    return;
  }
  const bookmarkBtn = e.target.closest("[data-bookmark-id]");
  if (bookmarkBtn) {
    const id = bookmarkBtn.getAttribute("data-bookmark-id");
    setJobStatus(id, state.tracker[id] ? "" : "Salva");
    showToast(state.tracker[id] ? "★ Vaga salva no pipeline!" : "Removida dos salvos");
    return;
  }
  const compareBtn = e.target.closest("[data-compare-id]");
  if (compareBtn) {
    toggleCompareJob(compareBtn.getAttribute("data-compare-id"));
    return;
  }
  const selApplyBtn = e.target.closest("[data-select-apply-id]");
  if (selApplyBtn) {
    toggleSelectApplyJob(selApplyBtn.getAttribute("data-select-apply-id"));
    return;
  }
  const fbBtn = e.target.closest("[data-fb-vote]");
  if (fbBtn) {
    handleVote(fbBtn.getAttribute("data-fb-id"), Number(fbBtn.getAttribute("data-fb-vote")));
    return;
  }
  const masterBtn = e.target.closest("[data-master-skill]");
  if (masterBtn) {
    declareMasteredSkill(masterBtn.getAttribute("data-master-skill"));
    return;
  }
  const applyLink = e.target.closest("[data-apply-id]");
  if (applyLink) {
    const id = applyLink.getAttribute("data-apply-id");
    const targetJob = state.jobs.find((j) => j.id === id);
    if (targetJob && Number(targetJob.authenticity?.riskScore || 0) >= 45) {
      const ok = window.confirm(`Alerta Trust Intelligence (Risco ${targetJob.authenticity.riskScore}/100): esta vaga apresentou indícios relevantes de risco. Deseja realmente abrir o link externo?`);
      if (!ok) {
        e.preventDefault();
        return;
      }
    }
    recordClick(id);
  }
});

jobsGrid.addEventListener("change", (e) => {
  const sel = e.target.closest("[data-status-id]");
  if (sel) setJobStatus(sel.getAttribute("data-status-id"), sel.value);
});

if (listSentinel) {
  listSentinel.addEventListener("click", (e) => {
    if (e.target.closest("#loadMoreBtn")) appendNextChunk();
  });
}

closeModalBtn.addEventListener("click", closeModal);
jobModal.addEventListener("click", (e) => {
  if (e.target === jobModal) closeModal();
});
modalStatusSelect.addEventListener("change", () => {
  if (state.activeJob) setJobStatus(state.activeJob.id, modalStatusSelect.value);
});
if (modalAdaptApplyBtn) {
  modalAdaptApplyBtn.addEventListener("click", () => {
    if (!state.activeJob) return;
    const job = state.activeJob;
    closeModal();
    openBatchApplyRunnerForJobs([job]);
  });
}
if (modalApplyBtn) {
  modalApplyBtn.addEventListener("click", (e) => {
    const job = state.activeJob;
    if (job && Number(job.authenticity?.riskScore || 0) >= 45) {
      const ok = window.confirm(`Alerta Trust Intelligence (Risco ${job.authenticity.riskScore}/100): esta vaga apresentou indícios relevantes de risco. Deseja realmente abrir o link externo?`);
      if (!ok) e.preventDefault();
    }
  });
}
modalMissingSkills.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-master-skill]");
  if (btn) declareMasteredSkill(btn.getAttribute("data-master-skill"));
});
copyPitchBtn.addEventListener("click", async () => {
  if (!modalPitch.textContent) return;
  try {
    await navigator.clipboard.writeText(modalPitch.textContent);
    copyPitchBtn.textContent = "✓ Copiado!";
  } catch {
    copyPitchBtn.textContent = "Selecione e copie o texto";
  }
});

openCompareBtn.addEventListener("click", () => compareModal.classList.remove("hidden"));
closeCompareBtn.addEventListener("click", () => compareModal.classList.add("hidden"));
compareModal.addEventListener("click", (e) => {
  if (e.target === compareModal) compareModal.classList.add("hidden");
});
runCompareBtn.addEventListener("click", runCustomComparison);

if (openImproveBtn) openImproveBtn.addEventListener("click", openImproveModal);
if (openImproveTopBtn) openImproveTopBtn.addEventListener("click", openImproveModal);
if (closeImproveBtn) closeImproveBtn.addEventListener("click", () => improveModal.classList.add("hidden"));
if (improveModal) {
  improveModal.addEventListener("click", (e) => {
    if (e.target === improveModal) improveModal.classList.add("hidden");
  });
}
if (atsResumeEditor) {
  atsResumeEditor.addEventListener("input", () => {
    const txt = atsResumeEditor.value;
    updateEditorStats(txt);
    clearTimeout(editorDebounce);
    editorDebounce = setTimeout(() => {
      if (txt.trim().length >= 30) refreshImprovePlan(txt, true);
    }, 280);
  });
}
if (editorAutoFixBtn) {
  editorAutoFixBtn.addEventListener("click", () => {
    applyQuickAutoFixes();
    showToast("Correções automáticas aplicadas!");
  });
}
if (improveBody) {
  improveBody.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-jump-text]");
    if (!btn || !atsResumeEditor) return;
    const needle = btn.getAttribute("data-jump-text") || "";
    const pos = atsResumeEditor.value.toLowerCase().indexOf(needle.toLowerCase());
    if (pos >= 0) {
      atsResumeEditor.focus();
      atsResumeEditor.setSelectionRange(pos, pos + needle.length);
      showToast("Trecho selecionado no editor");
    } else {
      showToast("Trecho já corrigido ou não encontrado literalmente");
    }
  });
}
if (editorLoadTemplateBtn) {
  editorLoadTemplateBtn.addEventListener("click", () => {
    if (!latestAtsPlan || !latestAtsPlan.ats_template || !atsResumeEditor) return;
    atsResumeEditor.value = latestAtsPlan.ats_template;
    updateEditorStats(atsResumeEditor.value);
    refreshImprovePlan(atsResumeEditor.value, true);
  });
}
if (editorCopyBtn) {
  editorCopyBtn.addEventListener("click", async () => {
    if (!atsResumeEditor) return;
    try {
      await navigator.clipboard.writeText(atsResumeEditor.value);
      editorCopyBtn.textContent = "✓ Copiado!";
      setTimeout(() => {
        editorCopyBtn.textContent = "📋 Copiar";
      }, 1800);
    } catch {
      editorCopyBtn.textContent = "Ctrl+C no texto";
    }
  });
}
if (editorPrintPdfBtn) editorPrintPdfBtn.addEventListener("click", printResumeAsPdf);
if (editorDownloadPdfBtn) {
  editorDownloadPdfBtn.addEventListener("click", () => {
    if (!atsResumeEditor) return;
    const blob = buildTextPdfBlob(atsResumeEditor.value);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "curriculo_otimizado_ats.pdf";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
if (editorDownloadTxtBtn) {
  editorDownloadTxtBtn.addEventListener("click", () => {
    if (!atsResumeEditor) return;
    const blob = new Blob([atsResumeEditor.value], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "curriculo_otimizado_ats.txt";
    a.click();
    URL.revokeObjectURL(url);
  });
}
if (applyEditedResumeBtn) {
  applyEditedResumeBtn.addEventListener("click", async () => {
    if (!atsResumeEditor || !state.profile) return;
    const editedText = atsResumeEditor.value.trim();
    if (!editedText) return;
    state.resumeTextSnippet = editedText;
    if (latestAtsPlan) {
      if (Array.isArray(latestAtsPlan.detected_skills) && latestAtsPlan.detected_skills.length) {
        state.skills = [...latestAtsPlan.detected_skills];
        renderSkills();
      }
      state.profile.ats_audit.score = latestAtsPlan.current_score;
      state.profile.ats_audit.level = latestAtsPlan.current_level;
      atsScore.textContent = `${latestAtsPlan.current_score}`;
      atsLevel.textContent = latestAtsPlan.current_level;
      atsBarFill.style.width = `${latestAtsPlan.current_score}%`;
      recordAtsVersionSnapshot({
        ats: latestAtsPlan.current_score,
        text: editedText,
        skillsCount: state.skills.length,
        label: `Edição v${state.atsHistory.length + 1}`,
      });
    }
    improveModal.classList.add("hidden");
    await runMatchInWorker();
    triggerLazyEmbeddings(state.resumeTextSnippet, state.rawJobs);
    showToast("Currículo editado aplicado à busca de vagas!");
  });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!jobModal.classList.contains("hidden")) closeModal();
    if (!compareModal.classList.contains("hidden")) compareModal.classList.add("hidden");
    if (improveModal && !improveModal.classList.contains("hidden")) improveModal.classList.add("hidden");
    const liMod = document.getElementById("linkedinCvModal");
    if (liMod && !liMod.classList.contains("hidden")) liMod.classList.add("hidden");
    const empMod = document.getElementById("employabilityModal");
    if (empMod && !empMod.classList.contains("hidden")) empMod.classList.add("hidden");
    if (careerIntelModal && !careerIntelModal.classList.contains("hidden")) careerIntelModal.classList.add("hidden");
    if (helpGuideModal && !helpGuideModal.classList.contains("hidden")) helpGuideModal.classList.add("hidden");
    if (notificationsPopover && !notificationsPopover.classList.contains("hidden")) {
      notificationsPopover.classList.add("hidden");
      notificationsBtn?.setAttribute("aria-expanded", "false");
    }
  }
});

window.addEventListener("vagapulse:apply-resume-text", async (ev) => {
  const text = String(ev?.detail?.text || "").trim();
  if (!text) return;
  state.resumeTextSnippet = text;
  if (atsResumeEditor) {
    atsResumeEditor.value = text;
    updateEditorStats(text);
  }
  const detected = extractCanonicalProfile(text, "curriculo_otimizado.pdf", 1);
  if (Array.isArray(detected.skills) && detected.skills.length) {
    state.skills = [...new Set(detected.skills)];
    renderSkills();
  }
  if (state.rawJobs && state.rawJobs.length) {
    await runMatchInWorker();
  }
  showToast("✅ Currículo aplicado à busca de vagas!");
});

if (homeRefreshBtn) homeRefreshBtn.addEventListener("click", () => loadHomeLiveJobs(true));
if (manualRefreshBtn) manualRefreshBtn.addEventListener("click", () => triggerResearch({ immediate: true, refetch: true, forceRefresh: true }));
if (autoRefreshCheck) {
  autoRefreshCheck.addEventListener("change", () => {
    showToast(autoRefreshCheck.checked ? "🟢 Auto-atualização ativada (a cada 5 min)" : "⏸ Auto-atualização pausada");
  });
}

function updateSecurityGuardBadge(stats) {
  if (!securityGuardBtn) return;
  const total = stats?.total || 0;
  const label = total > 0 ? t("guardAlerts", { n: total }) : t("guardActiveZero");
  securityGuardBtn.innerHTML = `<svg class="ui-icon" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg><span>${escapeHtml(label)}</span>`;
}

securityGuard.onChange(updateSecurityGuardBadge);
function openSecurityCommandCenter() {
  if (!securityModal || !securityMetricsGrid || !securityIncidentsList) {
    securityGuard.downloadSecurityDocument();
    showToast("📄 Documento de auditoria de segurança baixado!");
    return;
  }
  const stats = securityGuard.getStats();
  securityMetricsGrid.innerHTML = `
    <div class="metric-tile"><span>Status Motor</span><strong style="color:var(--success);">Ativo</strong></div>
    <div class="metric-tile"><span>Eventos Auditados</span><strong>${stats.total}</strong></div>
    <div class="metric-tile"><span>Ameaças Bloqueadas</span><strong style="color:${stats.blocked > 0 ? "var(--danger)" : "var(--success)"};">${stats.blocked}</strong></div>
    <div class="metric-tile"><span>Cobertura</span><strong>OWASP + MITRE</strong></div>
  `;
  const incidents = (stats.incidents || []).slice(-12).reverse();
  securityIncidentsList.innerHTML = incidents.length
    ? incidents
        .map(
          (inc) => `
          <div class="sec-incident-row">
            <div>
              <strong>${escapeHtml(inc.categories ? inc.categories.join(", ") : inc.category || "Evento")}</strong>
              <div class="hint">${escapeHtml(inc.source || "UI")} · ${escapeHtml(inc.timestamp || "")}</div>
            </div>
            <span class="prio-badge ${inc.severity === "CRÍTICA" || inc.severity === "ALTA" ? "prio-high" : "prio-mid"}">${escapeHtml(inc.severity || "INFO")} (${inc.riskScore ?? 0})</span>
          </div>`
        )
        .join("")
    : `<div class="empty-state" style="padding:20px;">✅ Nenhuma tentativa de invasão ou entrada maliciosa detectada nesta sessão.</div>`;
  securityModal.classList.remove("hidden");
}

if (securityGuardBtn) {
  securityGuardBtn.addEventListener("click", openSecurityCommandCenter);
}
if (closeSecurityModalBtn && securityModal) {
  closeSecurityModalBtn.addEventListener("click", () => securityModal.classList.add("hidden"));
  securityModal.addEventListener("click", (e) => {
    if (e.target === securityModal) securityModal.classList.add("hidden");
  });
}
if (downloadSecurityAuditBtn) {
  downloadSecurityAuditBtn.addEventListener("click", () => {
    securityGuard.downloadSecurityDocument();
    showToast("📄 Documento de auditoria de segurança (.MD) baixado!");
  });
}

// =========================================================================
// Extreme 3.0 Controllers: Theme, Mobile Drawer, Upload Tabs, Smart Filters,
// Kanban, Compare Matrix, Weight Tuner, Job Modal Tabs, Command Palette
// =========================================================================
const SUN_SVG = `<svg class="ui-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
const MOON_SVG = `<svg class="ui-icon" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;

function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try { localStorage.setItem("vagapulse_theme", next); } catch { /* ignore */ }
  if (themeToggleBtn) themeToggleBtn.innerHTML = next === "light" ? MOON_SVG : SUN_SVG;
}
try {
  applyTheme(localStorage.getItem("vagapulse_theme") || "dark");
} catch {
  applyTheme("dark");
}
if (themeToggleBtn) {
  themeToggleBtn.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") || "dark";
    applyTheme(cur === "light" ? "dark" : "light");
  });
}

if (mobileMenuBtn && topbarMeta) {
  mobileMenuBtn.addEventListener("click", () => {
    const open = topbarMeta.classList.toggle("open");
    mobileMenuBtn.setAttribute("aria-expanded", String(open));
  });
}

// Upload Mode Tabs (PDF vs Paste Text)
document.querySelectorAll("[data-upload-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const mode = btn.dataset.uploadMode;
    document.querySelectorAll("[data-upload-mode]").forEach((b) => {
      const isAct = b === btn;
      b.classList.toggle("active", isAct);
      b.setAttribute("aria-selected", String(isAct));
    });
    if (pdfUploadPane) pdfUploadPane.classList.toggle("hidden", mode !== "pdf");
    if (textUploadPane) textUploadPane.classList.toggle("hidden", mode !== "text");
  });
});

if (fillSampleTextBtn && pasteResumeInput) {
  fillSampleTextBtn.addEventListener("click", () => {
    pasteResumeInput.value = SAMPLE_RESUME_LINES.join("\n");
    showToast("✨ Currículo de exemplo preenchido!");
  });
}

if (analyzePastedTextBtn && pasteResumeInput) {
  analyzePastedTextBtn.addEventListener("click", () => {
    const txt = pasteResumeInput.value.trim();
    if (txt.length < 25) {
      showError("Cole pelo menos 25 caracteres do seu currículo para análise ATS.");
      return;
    }
    analyzeUpload({ rawTextOverride: txt });
  });
}

// Home Live Feed Quick Filter Chips
document.querySelectorAll("[data-home-filter]").forEach((chip) => {
  chip.addEventListener("click", () => {
    state.homeFilter = chip.dataset.homeFilter || "all";
    document.querySelectorAll("[data-home-filter]").forEach((c) => c.classList.toggle("active", c === chip));
    renderHomeFilteredCards();
  });
});

// Job Detail Modal Tabs
document.querySelectorAll("[data-job-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.jobTab;
    document.querySelectorAll("[data-job-tab]").forEach((b) => {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-selected", String(b === btn));
    });
    document.querySelectorAll("[data-job-panel]").forEach((p) => p.classList.toggle("hidden", p.dataset.jobPanel !== target));
  });
});

// Smart Filter Studio: Advanced Drawer + Active Badge + Quick Chips
function updateActiveFilterBadge() {
  if (!activeFilterCount) return;
  let count = 0;
  if (modalityFilter?.value) count++;
  if (jobSeniorityFilter?.value) count++;
  if (languageFilter?.value) count++;
  if (sectorFilter?.value) count++;
  if (locationFilter?.value.trim()) count++;
  if (sourceFilter?.value && sourceFilter.value !== "all") count++;
  if (minScoreFilter?.value && minScoreFilter.value !== "0") count++;
  if (fraudFilter?.value && fraudFilter.value !== "hide_scam") count++;
  if (recencyFilter?.value) count++;
  if (trackerFilter?.value) count++;
  if (excludeQueryInput?.value.trim()) count++;
  if (state.onlyWithSalary) count++;
  activeFilterCount.textContent = String(count);
  activeFilterCount.classList.toggle("hidden", count === 0);
}

function syncQuickFilterChips() {
  const map = {
    fresh48h: recencyFilter?.value === "48h",
    remote: modalityFilter?.value === "Remoto",
    highMatch: minScoreFilter?.value === "80",
    hasSalary: Boolean(state.onlyWithSalary),
    verified: fraudFilter?.value === "verified_only",
    tracked: trackerFilter?.value === "any_tracked",
  };
  document.querySelectorAll("[data-quick-chip]").forEach((chip) => {
    chip.classList.toggle("active", Boolean(map[chip.dataset.quickChip]));
  });
}

if (toggleAdvFiltersBtn && advancedFiltersDrawer) {
  toggleAdvFiltersBtn.addEventListener("click", () => {
    const hidden = advancedFiltersDrawer.classList.toggle("hidden");
    toggleAdvFiltersBtn.setAttribute("aria-expanded", String(!hidden));
  });
}

document.querySelectorAll("[data-quick-chip]").forEach((chip) => {
  chip.addEventListener("click", () => {
    const key = chip.dataset.quickChip;
    if (key === "fresh48h" && recencyFilter) recencyFilter.value = recencyFilter.value === "48h" ? "" : "48h";
    if (key === "remote" && modalityFilter) modalityFilter.value = modalityFilter.value === "Remoto" ? "" : "Remoto";
    if (key === "highMatch" && minScoreFilter) minScoreFilter.value = minScoreFilter.value === "80" ? "0" : "80";
    if (key === "hasSalary") {
      state.onlyWithSalary = !state.onlyWithSalary;
      renderJobs({ resetScroll: true });
      return;
    }
    if (key === "verified" && fraudFilter) fraudFilter.value = fraudFilter.value === "verified_only" ? "hide_scam" : "verified_only";
    if (key === "tracked" && trackerFilter) {
      trackerFilter.value = trackerFilter.value === "any_tracked" ? "" : "any_tracked";
      renderJobs({ resetScroll: true });
      return;
    }
    triggerResearch({ immediate: true, refetch: false });
  });
});

// View Switcher (Grid vs List vs Kanban)
function setViewMode(mode) {
  state.viewMode = mode === "kanban" ? "kanban" : mode === "list" ? "list" : "grid";
  document.querySelectorAll("[data-view-mode]").forEach((b) => b.classList.toggle("active", b.dataset.viewMode === state.viewMode));
  const isKanban = state.viewMode === "kanban";
  if (jobsGrid) {
    jobsGrid.classList.toggle("hidden", isKanban);
    jobsGrid.classList.toggle("view-list", state.viewMode === "list");
  }
  if (listSentinel) {
    if (isKanban) listSentinel.classList.add("hidden");
    else syncListSentinel(getFilteredJobs().length);
  }
  if (kanbanBoard) kanbanBoard.classList.toggle("hidden", !isKanban);
  if (isKanban) renderKanban();
}
document.querySelectorAll("[data-view-mode]").forEach((btn) => {
  btn.addEventListener("click", () => setViewMode(btn.dataset.viewMode));
});

if (kanbanBoard) {
  let draggedJobId = null;
  kanbanBoard.addEventListener("click", (e) => {
    if (e.target.closest("#exportKanbanCsvBtn")) { exportKanbanCsv(); return; }
    const det = e.target.closest("[data-detail-id]");
    if (det) { openJobModal(det.getAttribute("data-detail-id")); return; }
    const mv = e.target.closest("[data-kanban-move]");
    if (mv) {
      setJobStatus(mv.getAttribute("data-kanban-move"), mv.getAttribute("data-kanban-stage"));
      showToast("Pipeline Kanban atualizado.");
    }
  });
  kanbanBoard.addEventListener("change", (e) => {
    const sel = e.target.closest("[data-kanban-stage-sel]");
    if (sel) {
      setJobStatus(sel.getAttribute("data-kanban-stage-sel"), sel.value);
      showToast(`Vaga movida para "${sel.value}".`);
    }
  });
  kanbanBoard.addEventListener("dragstart", (e) => {
    const card = e.target.closest("[data-drag-job-id]");
    if (!card) return;
    draggedJobId = card.getAttribute("data-drag-job-id");
    card.classList.add("is-dragging");
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", draggedJobId);
    }
  });
  kanbanBoard.addEventListener("dragend", (e) => {
    e.target.closest?.(".kanban-card")?.classList.remove("is-dragging");
    kanbanBoard.querySelectorAll(".kanban-col.drag-target").forEach((c) => c.classList.remove("drag-target"));
    draggedJobId = null;
  });
  kanbanBoard.addEventListener("dragover", (e) => {
    const col = e.target.closest(".kanban-col[data-stage]");
    if (!col || !draggedJobId) return;
    e.preventDefault();
    col.classList.add("drag-target");
  });
  kanbanBoard.addEventListener("dragleave", (e) => {
    const col = e.target.closest(".kanban-col[data-stage]");
    if (col && !col.contains(e.relatedTarget)) col.classList.remove("drag-target");
  });
  kanbanBoard.addEventListener("drop", (e) => {
    const col = e.target.closest(".kanban-col[data-stage]");
    if (!col) return;
    e.preventDefault();
    col.classList.remove("drag-target");
    const jobId = draggedJobId || e.dataTransfer?.getData("text/plain");
    const stage = col.getAttribute("data-stage");
    if (jobId && stage) {
      setJobStatus(jobId, stage);
      showToast(`Vaga movida para "${stage}".`);
    }
    draggedJobId = null;
  });
}

// Compare Dock & Matrix Events
if (compareDockChips) {
  compareDockChips.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-remove-compare]");
    if (rm) toggleCompareJob(rm.getAttribute("data-remove-compare"));
  });
}
if (openCompareMatrixBtn) openCompareMatrixBtn.addEventListener("click", openCompareMatrixModal);
if (clearCompareDockBtn) {
  clearCompareDockBtn.addEventListener("click", () => {
    state.compareIds = [];
    renderCompareDock();
    renderJobs({ resetScroll: false });
  });
}
if (closeCompareMatrixBtn && compareMatrixModal) {
  closeCompareMatrixBtn.addEventListener("click", () => compareMatrixModal.classList.add("hidden"));
  compareMatrixModal.addEventListener("click", (e) => {
    if (e.target === compareMatrixModal) compareMatrixModal.classList.add("hidden");
  });
}

// Interactive Weight Tuner Modal
const weightSliders = [
  ["exactSkills", "wExactSlider", "wExactVal"],
  ["relatedSkills", "wRelatedSlider", "wRelatedVal"],
  ["semantic", "wSemanticSlider", "wSemanticVal"],
  ["seniority", "wSenioritySlider", "wSeniorityVal"],
  ["roleSector", "wRoleSlider", "wRoleVal"],
];
function syncWeightSlidersFromState(w = state.weights) {
  for (const [k, sId, vId] of weightSliders) {
    const s = document.getElementById(sId);
    const v = document.getElementById(vId);
    const pct = Math.round((w[k] || 0.1) * 100);
    if (s) s.value = String(pct);
    if (v) v.textContent = `${pct}%`;
  }
}
for (const [, sId, vId] of weightSliders) {
  const s = document.getElementById(sId);
  const v = document.getElementById(vId);
  if (s && v) s.addEventListener("input", () => { v.textContent = `${s.value}%`; });
}
const WEIGHT_PRESETS = {
  balanced: { ...DEFAULT_WEIGHTS },
  skills: { exactSkills: 0.56, relatedSkills: 0.16, semantic: 0.12, seniority: 0.08, roleSector: 0.08 },
  semantic: { exactSkills: 0.28, relatedSkills: 0.14, semantic: 0.38, seniority: 0.10, roleSector: 0.10 },
  seniority: { exactSkills: 0.32, relatedSkills: 0.10, semantic: 0.14, seniority: 0.24, roleSector: 0.20 },
};
document.querySelectorAll("[data-weight-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const preset = WEIGHT_PRESETS[btn.dataset.weightPreset];
    if (preset) syncWeightSlidersFromState(preset);
  });
});
if (openWeightTunerBtn && weightTunerModal) {
  openWeightTunerBtn.addEventListener("click", () => {
    syncWeightSlidersFromState(state.weights);
    weightTunerModal.classList.remove("hidden");
  });
}
if (closeWeightTunerBtn && weightTunerModal) {
  closeWeightTunerBtn.addEventListener("click", () => weightTunerModal.classList.add("hidden"));
  weightTunerModal.addEventListener("click", (e) => {
    if (e.target === weightTunerModal) weightTunerModal.classList.add("hidden");
  });
}
if (weightResetModalBtn) {
  weightResetModalBtn.addEventListener("click", () => syncWeightSlidersFromState(DEFAULT_WEIGHTS));
}
if (applyWeightsBtn) {
  applyWeightsBtn.addEventListener("click", async () => {
    const raw = {};
    for (const [k, sId] of weightSliders) {
      raw[k] = Number(document.getElementById(sId)?.value || 10) / 100;
    }
    state.weights = normalizeWeights(raw);
    await idbSet("weights", state.weights);
    if (weightTunerModal) weightTunerModal.classList.add("hidden");
    await runMatchInWorker();
    showToast("🎛️ Pesos calibrados e vagas re-ranqueadas!");
  });
}

// Command Palette (Ctrl+K)
const COMMANDS = [
  { id: "batch_apply_top5", icon: "00", label: "Selecionar Top 5 vagas e adaptar currículos para candidatura", cat: "Candidatura", run: () => { selectTopJobsForApply(5); openBatchApplyRunner(); } },
  { id: "studio_a4", icon: "01", label: "Estúdio Visual A4 de Currículo", cat: "Currículo", run: () => openCareerStudio("a4") },
  { id: "studio_xyz", icon: "02", label: "Otimizar tópicos com Fórmula Google XYZ", cat: "Currículo", run: () => openCareerStudio("xyz") },
  { id: "studio_ats5", icon: "03", label: "Simular 5 motores ATS (Workday, Greenhouse, Gupy, Lever, Taleo)", cat: "ATS", run: () => openCareerStudio("ats5") },
  { id: "studio_salary", icon: "04", label: "Referência salarial e cofre rápido", cat: "Carreira", run: () => openCareerStudio("salary") },
  { id: "sample", icon: "05", label: "Testar agora com currículo de exemplo", cat: "Início", run: () => analyzeUpload({ useSample: true }) },
  { id: "paste", icon: "06", label: "Colar texto do currículo", cat: "Início", run: () => { uploadSection?.classList.remove("hidden"); resultsSection?.classList.add("hidden"); document.querySelector('[data-upload-mode="text"]')?.click(); pasteResumeInput?.focus(); } },
  { id: "ats", icon: "07", label: "Abrir Editor de Currículo ATS", cat: "ATS", run: () => openImproveModal() },
  { id: "emp", icon: "08", label: "Abrir Painel de Empregabilidade", cat: "Carreira", run: () => document.getElementById("employabilityBtn")?.click() },
  { id: "cv", icon: "09", label: "Abrir LinkedIn e CV Builder", cat: "Currículo", run: () => document.getElementById("linkedinCvBtn")?.click() },
  { id: "compare_custom", icon: "10", label: "Comparar currículo com vaga colada", cat: "ATS", run: () => compareModal?.classList.remove("hidden") },
  { id: "weights", icon: "11", label: "Calibrar pesos do ranking", cat: "Busca", run: () => openWeightTunerBtn?.click() },
  { id: "kanban", icon: "12", label: "Visualizar em Pipeline Kanban", cat: "Visão", run: () => setViewMode("kanban") },
  { id: "grid", icon: "13", label: "Visualizar em Grade de vagas", cat: "Visão", run: () => setViewMode("grid") },
  { id: "list", icon: "13b", label: "Visualizar em Lista compacta", cat: "Visão", run: () => setViewMode("list") },
  { id: "deep", icon: "14", label: "Executar busca profunda", cat: "Busca", run: () => deepSearchBtn?.click() },
  { id: "csv", icon: "15", label: "Exportar vagas filtradas (.CSV)", cat: "Exportar", run: () => exportCsvBtn?.click() },
  { id: "sec", icon: "16", label: "Abrir Central de Segurança", cat: "Segurança", run: () => openSecurityCommandCenter() },
  { id: "history", icon: "17", label: "Ver histórico de candidaturas e backup", cat: "Carreira", run: () => openCareerStudio("salary") },
  { id: "backup", icon: "18", label: "Exportar backup completo (.JSON)", cat: "Dados", run: () => exportWorkspaceBackup() },
  { id: "career_radar", icon: "19", label: "Abrir Radar de Empregabilidade (Career Intelligence)", cat: "Inteligência", run: () => openCareerIntelModal() },
  { id: "help_guide", icon: "20", label: "Ajuda, Metodologia ATS e Privacidade LGPD", cat: "Ajuda", run: () => helpGuideModal?.classList.remove("hidden") },
  { id: "theme", icon: "21", label: "Alternar tema claro / escuro", cat: "Tema", run: () => themeToggleBtn?.click() },
];
let cmdActiveIdx = 0;
let cmdFiltered = COMMANDS;

function renderCmdList(query = "") {
  if (!cmdPaletteList) return;
  const q = query.trim().toLowerCase();
  cmdFiltered = COMMANDS.filter((c) => !q || c.label.toLowerCase().includes(q) || c.cat.toLowerCase().includes(q));
  cmdActiveIdx = 0;
  cmdPaletteList.innerHTML = cmdFiltered.length
    ? cmdFiltered
        .map(
          (c, i) => `
          <button type="button" class="cmd-item ${i === 0 ? "active" : ""}" data-cmd-idx="${i}">
            <span class="cmd-item-left"><span class="kbd-badge">${escapeHtml(c.icon)}</span><span>${escapeHtml(c.label)}</span></span>
            <span class="cmd-item-cat">${escapeHtml(c.cat)}</span>
          </button>`
        )
        .join("")
    : `<div class="empty-state" style="padding:20px;">Nenhum comando encontrado.</div>`;
}

function openCmdPalette() {
  if (!cmdPaletteModal) return;
  cmdPaletteModal.classList.remove("hidden");
  if (cmdPaletteInput) {
    cmdPaletteInput.value = "";
    renderCmdList("");
    setTimeout(() => cmdPaletteInput.focus(), 20);
  }
}

function runCmdIndex(idx) {
  const item = cmdFiltered[idx];
  if (!item) return;
  cmdPaletteModal?.classList.add("hidden");
  item.run();
}

if (cmdPaletteBtn) cmdPaletteBtn.addEventListener("click", openCmdPalette);
if (cmdPaletteModal) {
  cmdPaletteModal.addEventListener("click", (e) => {
    if (e.target === cmdPaletteModal) cmdPaletteModal.classList.add("hidden");
  });
}
if (cmdPaletteInput) {
  cmdPaletteInput.addEventListener("input", () => renderCmdList(cmdPaletteInput.value));
  cmdPaletteInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      cmdActiveIdx = Math.min(cmdFiltered.length - 1, cmdActiveIdx + 1);
      cmdPaletteList.querySelectorAll(".cmd-item").forEach((el, i) => el.classList.toggle("active", i === cmdActiveIdx));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      cmdActiveIdx = Math.max(0, cmdActiveIdx - 1);
      cmdPaletteList.querySelectorAll(".cmd-item").forEach((el, i) => el.classList.toggle("active", i === cmdActiveIdx));
    } else if (e.key === "Enter") {
      e.preventDefault();
      runCmdIndex(cmdActiveIdx);
    }
  });
}
if (cmdPaletteList) {
  cmdPaletteList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cmd-idx]");
    if (btn) runCmdIndex(Number(btn.getAttribute("data-cmd-idx")));
  });
}

document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    if (cmdPaletteModal && !cmdPaletteModal.classList.contains("hidden")) cmdPaletteModal.classList.add("hidden");
    else openCmdPalette();
    return;
  }
  if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) {
    if (queryInput && resultsSection && !resultsSection.classList.contains("hidden")) {
      e.preventDefault();
      queryInput.focus();
    }
  }
  if (
    !e.ctrlKey && !e.metaKey && !e.altKey &&
    !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "") &&
    resultsSection && !resultsSection.classList.contains("hidden") &&
    !document.querySelector(".modal-overlay:not(.hidden)")
  ) {
    if (e.key === "1") setViewMode("grid");
    else if (e.key === "2") setViewMode("list");
    else if (e.key === "3") setViewMode("kanban");
  }
  if (e.key === "Escape") {
    cmdPaletteModal?.classList.add("hidden");
    securityModal?.classList.add("hidden");
    weightTunerModal?.classList.add("hidden");
    compareMatrixModal?.classList.add("hidden");
    careerCopilotModal?.classList.add("hidden");
    batchApplyModal?.classList.add("hidden");
  }
});

// =========================================================================
// Smart Batch Application Runner — Adaptação de Currículo & Candidatura em Lote
// =========================================================================
function renderApplyBatchDock() {
  if (!applyBatchDock || !applyDockCount || !applyDockChips) return;
  const jobsMap = new Map(state.jobs.map((j) => [j.id, j]));
  state.applySelectedIds = state.applySelectedIds.filter((id) => jobsMap.has(id));
  applyDockCount.textContent = String(state.applySelectedIds.length);
  if (!state.applySelectedIds.length) {
    applyBatchDock.classList.add("hidden");
    return;
  }
  applyBatchDock.classList.remove("hidden");
  applyDockChips.innerHTML = state.applySelectedIds
    .slice(0, 5)
    .map((id) => {
      const j = jobsMap.get(id);
      return `<span class="pill role">${escapeHtml(j.company)} <button type="button" class="pill-remove" data-remove-apply-sel="${escapeHtml(id)}">×</button></span>`;
    })
    .join("") + (state.applySelectedIds.length > 5 ? `<span class="pill">+${state.applySelectedIds.length - 5}</span>` : "");
}

function toggleSelectApplyJob(jobId) {
  const idx = state.applySelectedIds.indexOf(jobId);
  if (idx >= 0) {
    state.applySelectedIds.splice(idx, 1);
  } else {
    if (state.applySelectedIds.length >= 15) {
      showToast("Limite de 15 vagas por lote de candidatura.");
      return;
    }
    state.applySelectedIds.push(jobId);
  }
  renderApplyBatchDock();
  renderJobs({ resetScroll: false });
}

function selectTopJobsForApply(limit = 5) {
  const visible = getFilteredJobs().slice(0, limit);
  if (!visible.length) {
    showToast("Analise um currículo e carregue vagas antes de selecionar.");
    return;
  }
  state.applySelectedIds = visible.map((j) => j.id);
  renderApplyBatchDock();
  renderJobs({ resetScroll: false });
  showToast(`${visible.length} vaga(s) mais compatível(is) selecionada(s) para candidatura.`);
}

function renderBatchQueueSidebar() {
  if (!applyQueueSidebar) return;
  const packets = state.batchPackets || [];
  const submittedCount = packets.filter((p) => state.batchSubmittedIds.has(p.job_id)).length;
  if (runnerProgressText) runnerProgressText.textContent = `${submittedCount} de ${packets.length} enviada(s)`;

  applyQueueSidebar.innerHTML = packets
    .map((p, idx) => {
      const isActive = idx === state.batchActiveIdx;
      const isDone = state.batchSubmittedIds.has(p.job_id);
      return `
        <button type="button" class="apply-queue-item ${isActive ? "active" : ""} ${isDone ? "done" : ""}" data-runner-idx="${idx}">
          <span class="apply-queue-title">${idx + 1}. ${escapeHtml(p.title)}</span>
          <div class="apply-queue-meta">
            <span>${escapeHtml(p.company)}</span>
            <span class="tabular-num" style="color:${isDone ? "var(--success)" : "var(--accent)"};">${isDone ? "Enviada ✓" : `${p.ats_coverage_before}%→${p.ats_coverage_after}%`}</span>
          </div>
        </button>`;
    })
    .join("");
}

function renderBatchActiveWorkspace() {
  if (!applyWorkspace) return;
  const p = state.batchPackets[state.batchActiveIdx];
  if (!p) {
    applyWorkspace.innerHTML = `<div class="empty-state">Nenhuma vaga selecionada no lote.</div>`;
    return;
  }
  const isDone = state.batchSubmittedIds.has(p.job_id);
  const mailtoHref = p.contact_email
    ? `mailto:${encodeURIComponent(p.contact_email)}?subject=${encodeURIComponent(`Candidatura: ${p.title}`)}&body=${encodeURIComponent(p.cover_letter)}`
    : "";

  applyWorkspace.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
      <div>
        <span class="source-tag">${escapeHtml(p.company)} · ${p.language === "en" ? "English" : "Português"} · ${isDone ? "Candidatura registrada" : "Pronta para envio"}</span>
        <h3 style="font-size:1.12rem;color:var(--text-strong);">${escapeHtml(p.title)}</h3>
      </div>
      <div class="studio-toolbar-row">
        <button type="button" class="btn btn-secondary btn-small" id="runnerDlPdfBtn">PDF</button>
        <button type="button" class="btn btn-secondary btn-small" id="runnerDlTxtBtn">Pacote .TXT</button>
        ${mailtoHref ? `<a href="${escapeHtml(mailtoHref)}" class="btn btn-secondary btn-small" id="runnerMailtoBtn">Enviar e-mail</a>` : ""}
        <button type="button" class="btn btn-primary btn-small" id="runnerExecuteApplyBtn">
          ${isDone ? "Abrir vaga novamente ↗" : "Baixar PDF, copiar carta e candidatar-se ↗"}
        </button>
      </div>
    </div>

    <div class="apply-checklist">
      <label><input type="checkbox" checked /> Currículo adaptado com skills da vaga</label>
      <label><input type="checkbox" checked /> Carta de apresentação personalizada</label>
      <label><input type="checkbox" /> Revisar respostas rápidas antes do envio</label>
    </div>

    <div class="ats-gain-strip">
      <div class="metric-tile"><span>ATS antes</span><strong>${p.ats_coverage_before}%</strong></div>
      <div class="metric-tile"><span>ATS adaptado</span><strong style="color:var(--success);">${p.ats_coverage_after}% (+${p.ats_gain}%)</strong></div>
      <div class="metric-tile"><span>Skills atendidas</span><strong>${p.matched_skills.length}</strong></div>
      <div class="metric-tile"><span>Lacunas transparentes</span><strong>${p.missing_skills.length}</strong></div>
    </div>

    <div class="pitch-box">
      <strong>Adaptações aplicadas automaticamente ao seu currículo</strong>
      <ul class="adapt-list">
        ${p.adaptations.map((a) => `<li><span class="adapt-dot"></span><span>${escapeHtml(a)}</span></li>`).join("")}
      </ul>
      ${p.missing_skills.length ? `<div class="pill-list">${p.missing_skills.map((s) => `<span class="pill missing">Lacuna: ${escapeHtml(s)}</span>`).join("")}</div>` : ""}
    </div>

    <div class="studio-grid-2">
      <div>
        <div class="studio-toolbar-row" style="justify-content:space-between;margin-bottom:6px;">
          <span class="meta-label">Currículo adaptado para ${escapeHtml(p.company)}</span>
          <button type="button" class="btn btn-ghost btn-xs" id="runnerCopyCvBtn">Copiar currículo</button>
        </div>
        <textarea id="runnerResumeText" class="resume-editor-textarea" style="min-height:240px;">${escapeHtml(p.tailored_resume_text)}</textarea>
      </div>
      <div>
        <div class="studio-toolbar-row" style="justify-content:space-between;margin-bottom:6px;">
          <span class="meta-label">Carta de apresentação adaptada</span>
          <button type="button" class="btn btn-ghost btn-xs" id="runnerCopyClBtn">Copiar carta</button>
        </div>
        <textarea id="runnerCoverText" class="resume-editor-textarea" style="min-height:240px;">${escapeHtml(p.cover_letter)}</textarea>
      </div>
    </div>

    <div>
      <span class="meta-label">Respostas rápidas para o formulário da vaga</span>
      <div class="emp-panel" style="margin-top:8px;">
        ${p.qa_bank
          .map(
            (qa, i) => `
          <div class="qa-card">
            <div class="qa-card-head">
              <strong>${escapeHtml(qa.question)}</strong>
              <button type="button" class="btn btn-secondary btn-xs" data-runner-copy-qa="${i}">Copiar</button>
            </div>
            <p>${escapeHtml(qa.answer)}</p>
          </div>`
          )
          .join("")}
      </div>
    </div>
  `;

  const syncPacketEdits = () => {
    const cvTa = document.getElementById("runnerResumeText");
    const clTa = document.getElementById("runnerCoverText");
    if (cvTa) p.tailored_resume_text = cvTa.value;
    if (clTa) p.cover_letter = clTa.value;
  };
  document.getElementById("runnerResumeText")?.addEventListener("input", syncPacketEdits);
  document.getElementById("runnerCoverText")?.addEventListener("input", syncPacketEdits);

  document.getElementById("runnerCopyCvBtn")?.addEventListener("click", async () => {
    syncPacketEdits();
    try { await navigator.clipboard.writeText(p.tailored_resume_text); showToast("Currículo adaptado copiado."); } catch {}
  });
  document.getElementById("runnerCopyClBtn")?.addEventListener("click", async () => {
    syncPacketEdits();
    try { await navigator.clipboard.writeText(p.cover_letter); showToast("Carta de apresentação copiada."); } catch {}
  });
  document.getElementById("runnerDlPdfBtn")?.addEventListener("click", () => {
    syncPacketEdits();
    downloadTailoredResumePdf(p);
    showToast(`PDF ${p.filename_slug}.pdf baixado.`);
  });
  document.getElementById("runnerDlTxtBtn")?.addEventListener("click", () => {
    syncPacketEdits();
    const packTxt = [
      `=== PACOTE DE CANDIDATURA — ${p.title} (${p.company}) ===`,
      `URL: ${p.url || "N/A"}`,
      `ATS: ${p.ats_coverage_before}% -> ${p.ats_coverage_after}%`,
      "",
      "--- CURRICULO ADAPTADO ---",
      p.tailored_resume_text,
      "",
      "--- CARTA DE APRESENTACAO ---",
      p.cover_letter,
      "",
      "--- RESPOSTAS RAPIDAS ---",
      ...(p.qa_bank || []).map((q) => `P: ${q.question}\nR: ${q.answer}\n`),
    ].join("\n");
    const blob = new Blob([packTxt], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${p.filename_slug || "pacote_candidatura"}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Pacote completo .TXT exportado.");
  });
  document.getElementById("runnerExecuteApplyBtn")?.addEventListener("click", async () => {
    syncPacketEdits();
    downloadTailoredResumePdf(p);
    try { await navigator.clipboard.writeText(p.cover_letter); } catch {}
    const targetUrl = safeHttpUrl(p.url);
    if (targetUrl !== "#") window.open(targetUrl, "_blank", "noopener,noreferrer");
    state.batchSubmittedIds.add(p.job_id);
    if (state.jobs.some((j) => j.id === p.job_id)) {
      setJobStatus(p.job_id, "Candidatada");
    }
    const hist = await idbGet("applications_history", []);
    hist.unshift({
      packet_id: p.packet_id,
      job_id: p.job_id,
      title: p.title,
      company: p.company,
      ats_before: p.ats_coverage_before,
      ats_after: p.ats_coverage_after,
      submitted_at: new Date().toISOString(),
    });
    await idbSet("applications_history", hist.slice(0, 60));
    renderBatchQueueSidebar();
    renderBatchActiveWorkspace();
    showToast(`Candidatura preparada para ${p.company}: PDF baixado, carta copiada e status atualizado para Candidatada.`);
  });
  applyWorkspace.querySelectorAll("[data-runner-copy-qa]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const qa = p.qa_bank[Number(btn.getAttribute("data-runner-copy-qa"))];
      if (!qa) return;
      try { await navigator.clipboard.writeText(qa.answer); btn.textContent = "Copiado"; setTimeout(() => { btn.textContent = "Copiar"; }, 1400); } catch {}
    });
  });
}

function openBatchApplyRunnerForJobs(selectedJobs) {
  if (!batchApplyModal) return;
  if (!selectedJobs || !selectedJobs.length) {
    showToast("Selecione pelo menos 1 vaga nos cartões ou clique em 'Selecionar Top 5'.");
    return;
  }
  const baseResume = (state.resumeTextSnippet || "").trim() || SAMPLE_RESUME_LINES.join("\n");
  const batch = prepareBatchApplicationsClient({
    resumeText: baseResume,
    candidateSkills: state.skills,
    candidateSeniority: state.seniority,
    jobs: selectedJobs,
    salaryExpectation: state.vault?.salaryExpect || "",
  });
  state.batchPackets = batch.packets;
  state.batchActiveIdx = 0;
  renderBatchQueueSidebar();
  renderBatchActiveWorkspace();
  batchApplyModal.classList.remove("hidden");
}

function openBatchApplyRunner() {
  const jobsMap = new Map(state.jobs.map((j) => [j.id, j]));
  const selectedJobs = state.applySelectedIds.map((id) => jobsMap.get(id)).filter(Boolean);
  openBatchApplyRunnerForJobs(selectedJobs);
}

if (selectTopJobsBtn) selectTopJobsBtn.addEventListener("click", () => selectTopJobsForApply(5));
if (openBatchApplyBtn) openBatchApplyBtn.addEventListener("click", openBatchApplyRunner);
if (clearApplyDockBtn) {
  clearApplyDockBtn.addEventListener("click", () => {
    state.applySelectedIds = [];
    renderApplyBatchDock();
    renderJobs({ resetScroll: false });
  });
}
if (applyDockChips) {
  applyDockChips.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-remove-apply-sel]");
    if (rm) toggleSelectApplyJob(rm.getAttribute("data-remove-apply-sel"));
  });
}
if (closeBatchApplyBtn && batchApplyModal) {
  closeBatchApplyBtn.addEventListener("click", () => batchApplyModal.classList.add("hidden"));
  batchApplyModal.addEventListener("click", (e) => { if (e.target === batchApplyModal) batchApplyModal.classList.add("hidden"); });
}
if (applyQueueSidebar) {
  applyQueueSidebar.addEventListener("click", (e) => {
    const item = e.target.closest("[data-runner-idx]");
    if (!item) return;
    state.batchActiveIdx = Number(item.getAttribute("data-runner-idx"));
    renderBatchQueueSidebar();
    renderBatchActiveWorkspace();
  });
}
if (runnerPrevBtn) {
  runnerPrevBtn.addEventListener("click", () => {
    if (state.batchActiveIdx > 0) {
      state.batchActiveIdx--;
      renderBatchQueueSidebar();
      renderBatchActiveWorkspace();
    }
  });
}
if (runnerNextBtn) {
  runnerNextBtn.addEventListener("click", () => {
    if (state.batchActiveIdx < state.batchPackets.length - 1) {
      state.batchActiveIdx++;
      renderBatchQueueSidebar();
      renderBatchActiveWorkspace();
    }
  });
}
if (runnerDownloadAllBtn) {
  runnerDownloadAllBtn.addEventListener("click", () => {
    state.batchPackets.forEach((p, idx) => {
      setTimeout(() => downloadTailoredResumePdf(p), idx * 240);
    });
    showToast(`Baixando ${state.batchPackets.length} currículo(s) adaptado(s) em PDF.`);
  });
}

// =========================================================================
// Frontend Craft Polish: Active Filter Pills, Scroll Progress, Back-to-Top,
// Mobile Profile Collapse & Global Drag-Anywhere PDF Drop Overlay
// =========================================================================
function renderActiveFilterPills() {
  if (!activeFiltersPills) return;
  const chips = [];
  if (queryInput?.value.trim()) chips.push({ key: "query", label: `Busca: ${queryInput.value.trim()}` });
  if (excludeQueryInput?.value.trim()) chips.push({ key: "exclude", label: `Excluir: ${excludeQueryInput.value.trim()}` });
  if (modalityFilter?.value) chips.push({ key: "modality", label: modalityFilter.value });
  if (jobSeniorityFilter?.value) chips.push({ key: "seniority", label: jobSeniorityFilter.value });
  if (languageFilter?.value) chips.push({ key: "language", label: `Idioma: ${languageFilter.value.toUpperCase()}` });
  if (sectorFilter?.value) chips.push({ key: "sector", label: sectorFilter.value });
  if (locationFilter?.value.trim()) chips.push({ key: "location", label: `Local: ${locationFilter.value.trim()}` });
  if (sourceFilter?.value && sourceFilter.value !== "all") chips.push({ key: "source", label: `Fonte: ${sourceFilter.value}` });
  if (minScoreFilter?.value && minScoreFilter.value !== "0") chips.push({ key: "minScore", label: `Match ≥ ${minScoreFilter.value}%` });
  if (recencyFilter?.value) chips.push({ key: "recency", label: `Publicadas: ${recencyFilter.value}` });
  if (fraudFilter?.value && fraudFilter.value !== "hide_scam") chips.push({ key: "fraud", label: fraudFilter.value === "verified_only" ? "Somente verificadas" : "Todas (incl. suspeitas)" });
  if (trackerFilter?.value) chips.push({ key: "tracker", label: trackerFilter.value === "any_tracked" ? "Rastreadas" : `Status: ${trackerFilter.value}` });
  if (state.onlyWithSalary) chips.push({ key: "hasSalary", label: "Com faixa salarial" });

  if (!chips.length) {
    activeFiltersPills.classList.add("hidden");
    activeFiltersPills.innerHTML = "";
    return;
  }
  activeFiltersPills.classList.remove("hidden");
  activeFiltersPills.innerHTML = chips
    .map((c) => `<span class="active-filter-chip">${escapeHtml(c.label)} <button type="button" data-clear-chip="${c.key}" aria-label="Remover filtro">×</button></span>`)
    .join("");
}

if (activeFiltersPills) {
  activeFiltersPills.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-clear-chip]");
    if (!btn) return;
    const k = btn.getAttribute("data-clear-chip");
    if (k === "query" && queryInput) queryInput.value = "";
    if (k === "exclude" && excludeQueryInput) { excludeQueryInput.value = ""; renderJobs({ resetScroll: true }); return; }
    if (k === "modality" && modalityFilter) modalityFilter.value = "";
    if (k === "seniority" && jobSeniorityFilter) jobSeniorityFilter.value = "";
    if (k === "language" && languageFilter) languageFilter.value = "";
    if (k === "sector" && sectorFilter) sectorFilter.value = "";
    if (k === "location" && locationFilter) locationFilter.value = "";
    if (k === "source" && sourceFilter) { sourceFilter.value = "all"; triggerResearch({ immediate: true, refetch: true }); return; }
    if (k === "minScore" && minScoreFilter) minScoreFilter.value = "0";
    if (k === "recency" && recencyFilter) recencyFilter.value = "";
    if (k === "fraud" && fraudFilter) fraudFilter.value = "hide_scam";
    if (k === "tracker" && trackerFilter) { trackerFilter.value = ""; renderJobs({ resetScroll: true }); return; }
    if (k === "hasSalary") { state.onlyWithSalary = false; renderJobs({ resetScroll: true }); return; }
    triggerResearch({ immediate: true, refetch: false });
  });
}

if (toggleProfileMobileBtn && profilePanel) {
  toggleProfileMobileBtn.addEventListener("click", () => {
    const collapsed = profilePanel.classList.toggle("mobile-collapsed");
    toggleProfileMobileBtn.setAttribute("aria-expanded", String(!collapsed));
    if (toggleProfileMobileLabel) toggleProfileMobileLabel.textContent = collapsed ? "Mostrar" : "Ocultar";
  });
}

// Sidebar Inteligente Recolhível (Desktop)
function setDesktopSidebarCollapsed(collapsed) {
  if (!resultsSection) return;
  resultsSection.classList.toggle("sidebar-collapsed", Boolean(collapsed));
  try { localStorage.setItem("vagapulse_sidebar_collapsed", collapsed ? "1" : "0"); } catch {}
}
try {
  if (localStorage.getItem("vagapulse_sidebar_collapsed") === "1") setDesktopSidebarCollapsed(true);
} catch {}
if (toggleSidebarDesktopBtn) toggleSidebarDesktopBtn.addEventListener("click", () => setDesktopSidebarCollapsed(true));
if (expandSidebarDesktopBtn) expandSidebarDesktopBtn.addEventListener("click", () => setDesktopSidebarCollapsed(false));

// Mobile Bottom Navigation Bar
if (mobileBottomNav) {
  mobileBottomNav.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-mobile-nav]");
    if (!btn) return;
    const target = btn.getAttribute("data-mobile-nav");
    mobileBottomNav.querySelectorAll(".mobile-nav-item").forEach((b) => b.classList.toggle("active", b === btn));
    if (target === "studio") { openCareerStudio("a4"); return; }
    if (target === "apply") {
      if (!state.applySelectedIds.length && state.jobs.length) selectTopJobsForApply(5);
      openBatchApplyRunner();
      return;
    }
    if (target === "kanban") {
      if (resultsSection && !resultsSection.classList.contains("hidden")) {
        setViewMode("kanban");
        kanbanBoard?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        showToast("Analise um currículo para acessar o Kanban.");
      }
      return;
    }
    if (target === "profile") {
      if (resultsSection && !resultsSection.classList.contains("hidden")) {
        profilePanel?.classList.remove("mobile-collapsed");
        profilePanel?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        uploadSection?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }
    if (target === "jobs") {
      if (resultsSection && !resultsSection.classList.contains("hidden")) {
        if (state.viewMode === "kanban") setViewMode("grid");
        jobsGrid?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        document.getElementById("liveFeedSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  });
}

// 60fps Scroll Progress & Back-to-Top Pill
let scrollTicking = false;
window.addEventListener("scroll", () => {
  if (scrollTicking) return;
  scrollTicking = true;
  requestAnimationFrame(() => {
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    if (scrollProgressBar) scrollProgressBar.style.width = `${Math.min(100, (scrollTop / maxScroll) * 100)}%`;
    if (backToTopBtn) backToTopBtn.classList.toggle("hidden", scrollTop < 380);
    scrollTicking = false;
  });
}, { passive: true });

if (backToTopBtn) {
  backToTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
}

// Global Drag-Anywhere PDF Drop Overlay
let globalDragDepth = 0;
window.addEventListener("dragenter", (e) => {
  if (!e.dataTransfer?.types?.includes("Files")) return;
  globalDragDepth++;
  globalDropOverlay?.classList.remove("hidden");
});
window.addEventListener("dragover", (e) => {
  if (!e.dataTransfer?.types?.includes("Files")) return;
  e.preventDefault();
});
window.addEventListener("dragleave", () => {
  globalDragDepth = Math.max(0, globalDragDepth - 1);
  if (globalDragDepth === 0) globalDropOverlay?.classList.add("hidden");
});
window.addEventListener("drop", (e) => {
  if (!e.dataTransfer?.files?.length) return;
  e.preventDefault();
  globalDragDepth = 0;
  globalDropOverlay?.classList.add("hidden");
  const file = e.dataTransfer.files[0];
  if (file && isSupportedResumeFile(file)) {
    analyzeUpload({ file });
  } else if (file) {
    showToast("Envie um arquivo em formato .PDF ou .DOCX para análise.");
  }
});

// =========================================================================
// VagaPulse AI 4.0 — Career Studio (Visual A4, XYZ Quantizer, 5 ATS, Salary & Vault)
// + Negative Exclusion Filter & Saved Searches
// =========================================================================
function renderSavedSearches() {
  if (!savedSearchesRow) return;
  if (!state.savedSearches.length) {
    savedSearchesRow.classList.add("hidden");
    return;
  }
  savedSearchesRow.classList.remove("hidden");
  savedSearchesRow.innerHTML =
    `<span class="meta-label" style="margin-inline-end:4px;">Buscas Salvas:</span>` +
    state.savedSearches
      .map(
        (s, idx) => `
      <span class="pill role">
        <button type="button" class="btn-link" style="font-size:0.74rem;color:inherit;" data-apply-saved="${idx}">${escapeHtml(s.label)}</button>
        <button type="button" class="pill-remove" data-del-saved="${idx}" title="Remover busca salva">×</button>
      </span>`
      )
      .join("");
}

if (excludeQueryInput) {
  excludeQueryInput.addEventListener("input", () => renderJobs({ resetScroll: true }));
}

if (saveSearchBtn) {
  saveSearchBtn.addEventListener("click", async () => {
    const parts = [
      queryInput?.value.trim(),
      modalityFilter?.value,
      minScoreFilter?.value && minScoreFilter.value !== "0" ? `≥${minScoreFilter.value}%` : "",
      excludeQueryInput?.value.trim() ? `-${excludeQueryInput.value.trim()}` : "",
    ].filter(Boolean);
    const label = parts.join(" · ") || `Busca #${state.savedSearches.length + 1}`;
    const snap = {
      label,
      query: queryInput?.value || "",
      exclude: excludeQueryInput?.value || "",
      modality: modalityFilter?.value || "",
      jobSeniority: jobSeniorityFilter?.value || "",
      minScore: minScoreFilter?.value || "0",
      recency: recencyFilter?.value || "",
      fraud: fraudFilter?.value || "hide_scam",
    };
    state.savedSearches.unshift(snap);
    state.savedSearches = state.savedSearches.slice(0, 8);
    await idbSet("saved_searches", state.savedSearches);
    renderSavedSearches();
    showToast(`💾 Busca "${label}" salva!`);
  });
}

if (savedSearchesRow) {
  savedSearchesRow.addEventListener("click", async (e) => {
    const applyBtn = e.target.closest("[data-apply-saved]");
    if (applyBtn) {
      const s = state.savedSearches[Number(applyBtn.getAttribute("data-apply-saved"))];
      if (!s) return;
      if (queryInput) queryInput.value = s.query || "";
      if (excludeQueryInput) excludeQueryInput.value = s.exclude || "";
      if (modalityFilter) modalityFilter.value = s.modality || "";
      if (jobSeniorityFilter) jobSeniorityFilter.value = s.jobSeniority || "";
      if (minScoreFilter) minScoreFilter.value = s.minScore || "0";
      if (recencyFilter) recencyFilter.value = s.recency || "";
      if (fraudFilter) fraudFilter.value = s.fraud || "hide_scam";
      triggerResearch({ immediate: true, refetch: false });
      showToast(`🔎 Busca "${s.label}" aplicada!`);
      return;
    }
    const delBtn = e.target.closest("[data-del-saved]");
    if (delBtn) {
      state.savedSearches.splice(Number(delBtn.getAttribute("data-del-saved")), 1);
      await idbSet("saved_searches", state.savedSearches);
      renderSavedSearches();
    }
  });
}

function updateA4Preview() {
  if (!a4PreviewStage || !a4SourceEditor) return;
  const txt = a4SourceEditor.value;
  a4PreviewStage.innerHTML = renderVisualA4ResumeHtml(txt, {
    template: a4TemplateSelect?.value || "executive_modern",
    accent: state.a4Accent || "#4f46e5",
    density: a4DensitySelect?.value || "balanced",
  });
  if (a4LiveAtsBadge) {
    const score = txt.trim().length >= 20 ? quickAtsReadinessScore(txt) : 0;
    a4LiveAtsBadge.textContent = `ATS: ${score}/100`;
    a4LiveAtsBadge.className = "editor-score-pill " + (score >= 80 ? "score-high" : score >= 62 ? "score-mid" : "score-low");
  }
}

function renderXyzCards(items) {
  if (!xyzOutputList) return;
  if (!items.length) {
    xyzOutputList.innerHTML = `<div class="empty-state" style="padding:18px;">Nenhum tópico encontrado. Digite um tópico acima ou analise seu currículo primeiro.</div>`;
    return;
  }
  xyzOutputList.innerHTML = items
    .map(
      (it, idx) => `
    <div class="xyz-bullet-card">
      <div class="mod-card-header">
        <strong>Tópico #${idx + 1} · Impacto Atual: ${it.impact_score}/100</strong>
        <span class="prio-badge ${it.has_metric ? "prio-low" : "prio-high"}">${it.has_metric ? "✓ Quantificado" : "⚠️ Sem Métrica"}</span>
      </div>
      <div class="before-after-grid">
        <div class="ba-box ba-before"><span class="meta-label">❌ Original</span><p>${escapeHtml(it.original)}</p></div>
        <div class="ba-box ba-after"><span class="meta-label">⚡ Fórmula Google XYZ</span><p>${escapeHtml(it.xyz_version)}</p></div>
      </div>
      <div class="hint">${escapeHtml((it.issues || []).join(" · "))}</div>
      <div class="studio-toolbar-row">
        <button type="button" class="btn btn-secondary btn-xs" data-copy-xyz="${idx}">📋 Copiar XYZ</button>
        <button type="button" class="btn btn-primary btn-xs" data-apply-xyz="${idx}">✨ Aplicar no Currículo A4</button>
      </div>
    </div>`
    )
    .join("");
  xyzOutputList._lastItems = items;
}

function runAts5Simulation() {
  if (!ats5OutputBox) return;
  const txt = (a4SourceEditor?.value || state.resumeTextSnippet || SAMPLE_RESUME_LINES.join("\n")).trim();
  const jd = ats5JobDescInput?.value?.trim() || "";
  const sim = simulateNamedAtsEngines(txt, jd);
  ats5OutputBox.innerHTML = `
    <div class="status-callout">
      <strong>Média Corporativa Multi-ATS: ${sim.average_score}/100</strong>
      ${sim.matched_job_skills.length ? ` · Skills da vaga encontradas: <strong>${escapeHtml(sim.matched_job_skills.join(", "))}</strong>` : ""}
      ${sim.missing_job_skills.length ? ` · Lacunas na vaga: <span style="color:var(--warning);">${escapeHtml(sim.missing_job_skills.slice(0, 6).join(", "))}</span>` : ""}
    </div>
    <div class="ats-engine-grid">
      ${sim.engines
        .map((e) => {
          const css = e.score >= 80 ? "score-high" : e.score >= 62 ? "score-mid" : "score-low";
          return `
          <div class="ats-engine-card">
            <div class="ats-engine-card-top">
              <div>
                <strong>${escapeHtml(e.engine)}</strong>
                <div class="hint" style="font-size:0.7rem;">${escapeHtml(e.market)}</div>
              </div>
              ${buildRadialGaugeHtml(e.score, css)}
            </div>
            <span class="prio-badge ${e.score >= 80 ? "prio-low" : e.score >= 62 ? "prio-mid" : "prio-high"}" style="align-self:flex-start;">${escapeHtml(e.status)}</span>
            <ul class="ats-engine-checks">
              ${e.checks.map((c) => `<li>• ${escapeHtml(c)}</li>`).join("")}
            </ul>
          </div>`;
        })
        .join("")}
    </div>`;
}

function renderSalaryAndVault() {
  if (salaryBenchOutput) {
    const role = state.profile?.suggested_roles?.[0] || "Engenheiro de Software";
    const bench = estimateSalaryBenchmarkClient({
      role,
      seniority: state.seniority,
      skills: state.skills,
      marketSalaries: state.jobs.map((j) => Number(j.salary_numeric || 0)),
    });
    const fmt = (v) => `R$ ${Number(v).toLocaleString("pt-BR")}`;
    salaryBenchOutput.innerHTML = `
      <div class="salary-range-bar" style="margin-top:8px;">
        <div class="salary-tier"><span>P25 (Entrada)</span><strong>${fmt(bench.p25_monthly)}/mês</strong></div>
        <div class="salary-tier tier-median"><span>Mediana CLT</span><strong>${fmt(bench.median_monthly)}/mês</strong></div>
        <div class="salary-tier"><span>P75 (Topo)</span><strong>${fmt(bench.p75_monthly)}/mês</strong></div>
      </div>
      <div class="clt-pj-strip">
        <div class="metric-tile"><span>CLT Líquido Est.</span><strong>${fmt(bench.clt_net_monthly_est || Math.round(bench.median_monthly * 0.745))}/mês</strong></div>
        <div class="metric-tile"><span>Equivalente PJ</span><strong>${fmt(bench.pj_equivalent_monthly_est || Math.round(bench.median_monthly * 1.38))}/mês</strong></div>
        <div class="metric-tile"><span>Remoto Intl (USD)</span><strong>US$ ${bench.intl_remote_usd_annual_est.toLocaleString("en-US")}/ano</strong></div>
      </div>
      <div class="hint" style="margin-top:8px;">Prêmio Skills Alta Demanda: <strong>+${bench.premium_skills_bonus_pct}%</strong></div>
      <div class="status-callout" style="margin-top:8px;">
        <strong>Script de Negociação Pronto:</strong> ${escapeHtml(bench.negotiation_script)}
        <div style="margin-top:8px;"><button type="button" class="btn btn-secondary btn-xs" id="copySalaryScriptBtn">📋 Copiar Script Salarial</button></div>
      </div>`;
    document.getElementById("copySalaryScriptBtn")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(bench.negotiation_script); showToast("💰 Script de negociação copiado!"); } catch {}
    });
  }

  const fields = [
    ["vaultLinkedin", "linkedin", "🔗 LinkedIn"],
    ["vaultGithub", "github", "💻 GitHub / Portfólio"],
    ["vaultSalaryExpect", "salaryExpect", "💰 Pretensão"],
    ["vaultAvailability", "availability", "📅 Disponibilidade"],
  ];
  for (const [elId, key] of fields) {
    const el = document.getElementById(elId);
    if (el && (!el.value || renderSalaryAndVault._forceVaultSync)) {
      el.value = state.vault[key] || (key === "linkedin" ? state.profile?.linkedin || "" : key === "github" ? state.profile?.github || "" : "");
    }
  }
  renderSalaryAndVault._forceVaultSync = false;
  if (vaultQuickCopyBar) {
    vaultQuickCopyBar.innerHTML = fields
      .map(([elId, , lbl]) => `<button type="button" class="btn btn-secondary btn-xs" data-copy-vault-el="${elId}">Copiar ${lbl.replace(/^[^\w]+\s*/, "")}</button>`)
      .join("");
  }
  renderApplicationHistoryList();
}

async function renderApplicationHistoryList() {
  if (!appHistoryList) return;
  const hist = await idbGet("applications_history", []);
  if (!Array.isArray(hist) || !hist.length) {
    appHistoryList.innerHTML = `<div class="empty-state" style="padding:14px;">Nenhuma candidatura adaptada registrada ainda.</div>`;
    return;
  }
  appHistoryList.innerHTML = hist
    .slice(0, 15)
    .map(
      (h) => `
      <div class="sec-incident-row">
        <div>
          <strong>${escapeHtml(h.title || "Vaga")}</strong> — ${escapeHtml(h.company || "Empresa")}
          <div class="hint">${escapeHtml((h.submitted_at || "").slice(0, 16).replace("T", " "))}</div>
        </div>
        <span class="prio-badge prio-low tabular-num">ATS ${h.ats_before ?? 0}%→${h.ats_after ?? 0}%</span>
      </div>`
    )
    .join("");
}

async function exportWorkspaceBackup() {
  const hist = await idbGet("applications_history", []);
  const payload = {
    schema: "vagapulse_backup_v1",
    exported_at: new Date().toISOString(),
    tracker: state.tracker,
    trackerDates: state.trackerDates,
    jobNotes: state.jobNotes,
    savedSearches: state.savedSearches,
    vault: state.vault,
    weights: state.weights,
    trackerHistory: state.trackerHistory,
    careerGoals: state.careerGoals,
    atsHistory: state.atsHistory,
    applications_history: hist,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `vagapulse_backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Backup local (.JSON) exportado.");
}

if (exportWorkspaceBackupBtn) exportWorkspaceBackupBtn.addEventListener("click", exportWorkspaceBackup);
if (refreshAppHistoryBtn) refreshAppHistoryBtn.addEventListener("click", () => { renderApplicationHistoryList(); showToast("Histórico atualizado."); });
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target?.matches?.('label[role="button"][for]')) {
    e.preventDefault();
    const targetId = e.target.getAttribute("for");
    if (targetId) document.getElementById(targetId)?.click();
  }
});
if (importWorkspaceBackupInput) {
  importWorkspaceBackupInput.addEventListener("change", async () => {
    const file = importWorkspaceBackupInput.files?.[0];
    if (!file) return;
    try {
      let data = JSON.parse(await file.text());
      if (data && data.schema === "vagapulse_encrypted_backup_v3") {
        const pwd = window.prompt("Este backup está criptografado (AES-256-GCM). Digite a senha para descriptografar:");
        if (!pwd) return;
        data = await decryptBackupWithPassword(data, pwd);
      } else if (!data || data.schema !== "vagapulse_backup_v1") {
        throw new Error("Arquivo de backup inválido.");
      }
      if (data.masterProfile && typeof data.masterProfile === "object") {
        state.masterProfile = normalizeMasterProfile(data.masterProfile);
        await idbSet("master_profile_v3", state.masterProfile);
      }
      if (Array.isArray(data.watchlistRules)) {
        state.watchlistRules = data.watchlistRules.filter((r) => r && typeof r === "object" && typeof r.keyword === "string").slice(0, 12);
        await idbSet("watchlist_rules", state.watchlistRules);
      }
      if (data.crmSchedules && typeof data.crmSchedules === "object") {
        state.crmSchedules = sanitizePlainMap(data.crmSchedules, (v) => v && typeof v === "object");
        await idbSet("crm_schedules", state.crmSchedules);
      }
      if (data.tracker && typeof data.tracker === "object") {
        const cleaned = sanitizePlainMap(data.tracker, (v) => typeof v === "string");
        for (const [k, v] of Object.entries(cleaned)) cleaned[k] = normalizeKanbanStage(v);
        state.tracker = cleaned;
        await idbSet("tracker", state.tracker);
      }
      if (data.trackerDates && typeof data.trackerDates === "object") {
        state.trackerDates = sanitizePlainMap(data.trackerDates, (v) => typeof v === "number" && Number.isFinite(v));
        await idbSet("tracker_dates", state.trackerDates);
      }
      if (data.trackerHistory && typeof data.trackerHistory === "object") {
        state.trackerHistory = sanitizePlainMap(data.trackerHistory, (v) => Array.isArray(v));
        await idbSet("tracker_history", state.trackerHistory);
      }
      if (Array.isArray(data.careerGoals)) {
        state.careerGoals = data.careerGoals.filter((g) => g && typeof g === "object" && typeof g.text === "string").slice(0, 20);
        await idbSet("career_goals", state.careerGoals);
      }
      if (Array.isArray(data.atsHistory)) {
        state.atsHistory = data.atsHistory.filter((h) => h && typeof h === "object" && typeof h.ats === "number").slice(-12);
        await idbSet("ats_history", state.atsHistory);
      }
      if (data.jobNotes && typeof data.jobNotes === "object") {
        state.jobNotes = sanitizePlainMap(data.jobNotes, (v) => typeof v === "string");
        await idbSet("job_notes", state.jobNotes);
      }
      if (Array.isArray(data.savedSearches)) {
        state.savedSearches = data.savedSearches.filter((s) => s && typeof s === "object" && typeof s.label === "string").slice(0, 8);
        await idbSet("saved_searches", state.savedSearches);
        renderSavedSearches();
      }
      if (data.vault && typeof data.vault === "object") {
        state.vault = sanitizePlainMap(data.vault, (v) => typeof v === "string");
        await idbSet("copilot_vault", state.vault);
        renderSalaryAndVault._forceVaultSync = true;
      }
      if (data.weights && typeof data.weights === "object") {
        state.weights = normalizeWeights(sanitizePlainMap(data.weights, (v) => typeof v === "number" && Number.isFinite(v)));
        await idbSet("weights", state.weights);
      }
      if (Array.isArray(data.applications_history)) {
        const cleanHist = data.applications_history.filter((h) => h && typeof h === "object").slice(0, 60);
        await idbSet("applications_history", cleanHist);
      }
      renderSalaryAndVault();
      if (state.jobs.length) renderJobs({ resetScroll: false });
      showToast("Backup restaurado com sucesso.");
    } catch (err) {
      showToast(err.message || "Falha ao importar backup JSON.");
    } finally {
      importWorkspaceBackupInput.value = "";
    }
  });
}
if (a4DownloadPdfBtn) {
  a4DownloadPdfBtn.addEventListener("click", () => {
    const txt = (a4SourceEditor?.value || "").trim();
    if (txt.length < 20) { showToast("Preencha seu currículo antes de baixar o PDF."); return; }
    const blob = buildTextPdfBlob(txt, {
      template: a4TemplateSelect?.value || "executive_modern",
      accent: state.a4Accent || "#1d4ed8",
      density: a4DensitySelect?.value || "balanced",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `curriculo_vagapulse_${a4TemplateSelect?.value || "a4"}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("PDF A4 estilizado gerado e baixado.");
  });
}

function openCareerStudio(tab = "a4") {
  if (!careerCopilotModal) return;
  if (a4SourceEditor && !a4SourceEditor.value.trim()) {
    a4SourceEditor.value = (state.resumeTextSnippet || "").trim() || SAMPLE_RESUME_LINES.join("\n");
  }
  document.querySelectorAll("[data-studio-tab]").forEach((b) => {
    const isAct = b.dataset.studioTab === tab;
    b.classList.toggle("active", isAct);
    b.setAttribute("aria-selected", String(isAct));
  });
  document.querySelectorAll("[data-studio-panel]").forEach((p) => p.classList.toggle("hidden", p.dataset.studioPanel !== tab));
  careerCopilotModal.classList.remove("hidden");
  if (tab === "a4") updateA4Preview();
  if (tab === "ats5") runAts5Simulation();
  if (tab === "salary") renderSalaryAndVault();
  if (tab === "xyz" && xyzOutputList && !xyzOutputList.childElementCount) {
    renderXyzCards(analyzeResumeBulletsXYZ(a4SourceEditor?.value || state.resumeTextSnippet || SAMPLE_RESUME_LINES.join("\n"), xyzLangSelect?.value || "pt"));
  }
}

if (careerCopilotBtn) careerCopilotBtn.addEventListener("click", () => openCareerStudio("a4"));
if (closeCareerCopilotBtn && careerCopilotModal) {
  closeCareerCopilotBtn.addEventListener("click", () => careerCopilotModal.classList.add("hidden"));
  careerCopilotModal.addEventListener("click", (e) => {
    if (e.target === careerCopilotModal) careerCopilotModal.classList.add("hidden");
  });
}

document.querySelectorAll("[data-studio-tab]").forEach((btn) => {
  btn.addEventListener("click", () => openCareerStudio(btn.dataset.studioTab));
});

if (a4SourceEditor) a4SourceEditor.addEventListener("input", updateA4Preview);
if (a4TemplateSelect) a4TemplateSelect.addEventListener("change", updateA4Preview);
if (a4DensitySelect) a4DensitySelect.addEventListener("change", updateA4Preview);
document.querySelectorAll("[data-a4-color]").forEach((sw) => {
  sw.addEventListener("click", () => {
    state.a4Accent = sw.getAttribute("data-a4-color") || "#4f46e5";
    document.querySelectorAll("[data-a4-color]").forEach((b) => b.classList.toggle("active", b === sw));
    updateA4Preview();
  });
});
if (a4PrintPdfBtn) {
  a4PrintPdfBtn.addEventListener("click", () => {
    const ok = printVisualA4Resume(a4SourceEditor?.value || "", {
      template: a4TemplateSelect?.value || "executive_modern",
      accent: state.a4Accent,
      density: a4DensitySelect?.value || "balanced",
    });
    if (ok === false) showToast("Permita pop-ups no navegador para imprimir/salvar o currículo A4.");
  });
}
if (a4SyncToSearchBtn) {
  a4SyncToSearchBtn.addEventListener("click", () => {
    const text = a4SourceEditor?.value?.trim() || "";
    if (!text) return;
    window.dispatchEvent(new CustomEvent("vagapulse:apply-resume-text", { detail: { text } }));
    careerCopilotModal?.classList.add("hidden");
  });
}

if (xyzQuantizeBtn) {
  xyzQuantizeBtn.addEventListener("click", () => {
    const res = quantizeBulletXYZ(xyzSingleInput?.value || "", { lang: xyzLangSelect?.value || "pt" });
    renderXyzCards([res]);
  });
}
if (xyzAuditResumeBtn) {
  xyzAuditResumeBtn.addEventListener("click", () => {
    const txt = (a4SourceEditor?.value || state.resumeTextSnippet || SAMPLE_RESUME_LINES.join("\n")).trim();
    renderXyzCards(analyzeResumeBulletsXYZ(txt, xyzLangSelect?.value || "pt"));
  });
}
if (xyzOutputList) {
  xyzOutputList.addEventListener("click", async (e) => {
    const items = xyzOutputList._lastItems || [];
    const cp = e.target.closest("[data-copy-xyz]");
    if (cp) {
      const it = items[Number(cp.getAttribute("data-copy-xyz"))];
      if (it) { try { await navigator.clipboard.writeText(it.xyz_version); showToast("⚡ Tópico XYZ copiado!"); } catch {} }
      return;
    }
    const ap = e.target.closest("[data-apply-xyz]");
    if (ap) {
      const it = items[Number(ap.getAttribute("data-apply-xyz"))];
      if (it && a4SourceEditor) {
        if (!a4SourceEditor.value.trim()) a4SourceEditor.value = state.resumeTextSnippet || SAMPLE_RESUME_LINES.join("\n");
        if (a4SourceEditor.value.includes(it.original)) {
          a4SourceEditor.value = a4SourceEditor.value.replace(it.original, it.xyz_version.replace(/^•\s*/, ""));
        } else {
          a4SourceEditor.value += `\n${it.xyz_version}`;
        }
        updateA4Preview();
        showToast("✅ Tópico XYZ aplicado ao seu Currículo Visual A4!");
      }
    }
  });
}
if (runAts5MatrixBtn) runAts5MatrixBtn.addEventListener("click", runAts5Simulation);
if (refreshSalaryBenchBtn) refreshSalaryBenchBtn.addEventListener("click", renderSalaryAndVault);
if (saveVaultBtn) {
  saveVaultBtn.addEventListener("click", async () => {
    state.vault = {
      linkedin: document.getElementById("vaultLinkedin")?.value?.trim() || "",
      github: document.getElementById("vaultGithub")?.value?.trim() || "",
      salaryExpect: document.getElementById("vaultSalaryExpect")?.value?.trim() || "",
      availability: document.getElementById("vaultAvailability")?.value?.trim() || "",
    };
    await idbSet("copilot_vault", state.vault);
    showToast("🔐 Cofre Application Copilot salvo localmente!");
  });
}
if (vaultQuickCopyBar) {
  vaultQuickCopyBar.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-copy-vault-el]");
    if (!btn) return;
    const val = document.getElementById(btn.getAttribute("data-copy-vault-el"))?.value?.trim() || "";
    if (!val) { showToast("Preencha o campo acima primeiro."); return; }
    try { await navigator.clipboard.writeText(val); showToast("📋 Copiado para a área de transferência!"); } catch {}
  });
}

function renderLangOptions(filterText = "") {
  if (!langOptionsList) return;
  const q = filterText.trim().toLowerCase();
  const active = getUiLang();
  const filtered = SUPPORTED_LANGUAGES.filter(
    (l) => !q || l.label.toLowerCase().includes(q) || l.code.toLowerCase().includes(q)
  );
  langOptionsList.innerHTML = filtered
    .map(
      (l) => `
      <button type="button" role="option" aria-selected="${l.code === active}" class="lang-option-btn ${l.code === active ? "active" : ""}" data-lang-code="${escapeHtml(l.code)}">
        <span>${escapeHtml(l.label)}</span>
        <small style="opacity:0.65;">${escapeHtml(l.code)}</small>
      </button>`
    )
    .join("");
}

async function handleSelectLanguage(code) {
  const chosen = await applyUiTranslationsAsync(code);
  idbSet("ui_lang", chosen);
  if (uiLanguageSelect) uiLanguageSelect.value = chosen;
  if (langPickerBtn) langPickerBtn.textContent = `${getLanguageMeta(chosen).label} ▾`;
  renderLangOptions(langSearchInput ? langSearchInput.value : "");
  updateSecurityGuardBadge(securityGuard.getStats());
  loadHomeLiveJobs(false);
  if (state.profile) {
    renderTelemetry();
    renderJobs({ resetScroll: false });
  }
}

if (uiLanguageSelect) {
  uiLanguageSelect.innerHTML = SUPPORTED_LANGUAGES.map(
    (l) => `<option value="${escapeHtml(l.code)}">${escapeHtml(l.label)}</option>`
  ).join("");
  uiLanguageSelect.addEventListener("change", () => handleSelectLanguage(uiLanguageSelect.value));
}

if (languageFilter) {
  const allOpt = languageFilter.querySelector('option[value=""]');
  const allHtml = allOpt
    ? allOpt.outerHTML
    : `<option value="" data-i18n="allLanguages">${escapeHtml(t("allLanguages"))}</option>`;
  languageFilter.innerHTML =
    allHtml +
    SUPPORTED_LANGUAGES.map(
      (l) => `<option value="${escapeHtml(l.code)}">${escapeHtml(l.label)}</option>`
    ).join("");
}

if (langPickerBtn && langPickerPopover) {
  langPickerBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isHidden = langPickerPopover.classList.toggle("hidden");
    langPickerBtn.setAttribute("aria-expanded", String(!isHidden));
    if (!isHidden && langSearchInput) {
      renderLangOptions("");
      langSearchInput.value = "";
      langSearchInput.focus();
    }
  });
  if (langSearchInput) {
    langSearchInput.addEventListener("input", () => renderLangOptions(langSearchInput.value));
  }
  if (langOptionsList) {
    langOptionsList.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-lang-code]");
      if (!btn) return;
      langPickerPopover.classList.add("hidden");
      langPickerBtn.setAttribute("aria-expanded", "false");
      handleSelectLanguage(btn.getAttribute("data-lang-code"));
    });
  }
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#langPickerWrap")) {
      langPickerPopover.classList.add("hidden");
      langPickerBtn.setAttribute("aria-expanded", "false");
    }
  });
}

// =========================================================================
// VagaPulse Elite Edition — Hero KPIs, Smart Sidebar (10 itens),
// Career Intelligence Radar, Notificações Reais & Ajuda Metodológica
// =========================================================================
function updateHeroLiveMetrics() {
  if (heroKpiAts) {
    const score = state.profile?.ats_audit?.score;
    heroKpiAts.textContent = typeof score === "number" ? `${score}/100` : "—";
  }
  if (heroKpiJobs) {
    const count = state.jobs.length || state.homeRawJobs.length;
    heroKpiJobs.textContent = count > 0 ? String(count) : "—";
  }
  if (heroKpiApplied) {
    const appliedCount = Object.values(state.tracker || {}).filter((st) => {
      const s = normalizeKanbanStage(st);
      return s && s !== "Salva";
    }).length;
    heroKpiApplied.textContent = String(appliedCount);
  }
}

function setActiveEliteNav(key) {
  if (!eliteNavSidebar) return;
  eliteNavSidebar.querySelectorAll("[data-elite-nav]").forEach((btn) => {
    const active = btn.getAttribute("data-elite-nav") === key;
    btn.classList.toggle("active", active);
    if (active) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
}

function applyEliteSidebarState(collapsed) {
  if (!eliteWorkspaceShell) return;
  eliteWorkspaceShell.classList.toggle("nav-collapsed", Boolean(collapsed));
  try { localStorage.setItem("vagapulse_elite_nav_collapsed", collapsed ? "1" : "0"); } catch {}
}
try {
  if (localStorage.getItem("vagapulse_elite_nav_collapsed") === "1") applyEliteSidebarState(true);
} catch {}
if (toggleEliteNavBtn && eliteWorkspaceShell) {
  toggleEliteNavBtn.addEventListener("click", () => {
    applyEliteSidebarState(!eliteWorkspaceShell.classList.contains("nav-collapsed"));
  });
}

function recordAtsVersionSnapshot({ ats, text, skillsCount, label }) {
  const score = Math.max(0, Math.min(100, Math.round(Number(ats) || 0)));
  const cleanText = String(text || "").trim();
  const words = cleanText ? cleanText.split(/\s+/).length : 0;
  const nowLabel = label || `v${state.atsHistory.length + 1}`;
  const last = state.atsHistory[state.atsHistory.length - 1];
  if (last && last.ats === score && last.words === words && last.skillsCount === skillsCount) return;

  state.atsHistory.push({ label: nowLabel, ats: score, words, skillsCount: Number(skillsCount || 0), at: Date.now() });
  state.atsHistory = state.atsHistory.slice(-12);
  idbSet("ats_history", state.atsHistory);

  if (cleanText.length >= 30) {
    state.resumeVersions.unshift({
      id: `ver-${Date.now()}`,
      label: nowLabel,
      ats: score,
      words,
      text: cleanText.slice(0, 15000),
      at: Date.now(),
    });
    state.resumeVersions = state.resumeVersions.slice(0, 6);
    idbSet("resume_versions", state.resumeVersions);
  }
  renderAtsVersionsStrip();
}

function renderAtsVersionsStrip() {
  if (!atsVersionsStrip) return;
  if (!state.resumeVersions.length) {
    atsVersionsStrip.classList.add("hidden");
    atsVersionsStrip.innerHTML = "";
    return;
  }
  atsVersionsStrip.classList.remove("hidden");
  const baseScore = state.resumeVersions[state.resumeVersions.length - 1]?.ats ?? 0;
  atsVersionsStrip.innerHTML =
    `<span class="meta-label">Versões salvas:</span>` +
    state.resumeVersions
      .map((v, idx) => {
        const diff = v.ats - baseScore;
        const diffStr = idx < state.resumeVersions.length - 1 && diff !== 0 ? ` (${diff > 0 ? "+" : ""}${diff})` : "";
        return `<button type="button" class="ats-version-chip" data-restore-ver="${idx}" title="Restaurar versão salva em ${new Date(v.at).toLocaleString("pt-BR")}">${escapeHtml(v.label)} · ATS ${v.ats}${diffStr}</button>`;
      })
      .join("");
}

if (atsVersionsStrip) {
  atsVersionsStrip.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-restore-ver]");
    if (!btn || !atsResumeEditor) return;
    const v = state.resumeVersions[Number(btn.getAttribute("data-restore-ver"))];
    if (!v) return;
    atsResumeEditor.value = v.text;
    updateEditorStats(v.text);
    refreshImprovePlan(v.text, true);
    showToast(`Versão "${v.label}" (ATS ${v.ats}/100) carregada no editor.`);
  });
}

function renderRecentSearchesBar() {
  if (!recentSearchesBar) return;
  if (!state.recentSearches.length) {
    recentSearchesBar.classList.add("hidden");
    recentSearchesBar.innerHTML = "";
    return;
  }
  recentSearchesBar.classList.remove("hidden");
  recentSearchesBar.innerHTML =
    `<span>Recentes:</span>` +
    state.recentSearches
      .slice(0, 5)
      .map((s, idx) => `<button type="button" class="recent-search-chip" data-recent-search-idx="${idx}">${escapeHtml(s.label)}</button>`)
      .join("") +
    `<button type="button" class="btn-link" data-clear-recent-searches="1" style="font-size:0.72rem;">Limpar</button>`;
}

if (recentSearchesBar) {
  recentSearchesBar.addEventListener("click", (e) => {
    if (e.target.closest("[data-clear-recent-searches]")) {
      state.recentSearches = [];
      idbSet("recent_searches", []);
      renderRecentSearchesBar();
      return;
    }
    const chip = e.target.closest("[data-recent-search-idx]");
    if (!chip) return;
    const item = state.recentSearches[Number(chip.getAttribute("data-recent-search-idx"))];
    if (!item) return;
    if (heroSearchInput) heroSearchInput.value = item.q || "";
    if (heroLocationInput) heroLocationInput.value = item.loc || "";
    executeHeroSearch(item.q || "", item.loc || "");
  });
}

async function executeHeroSearch(qVal, locVal = "") {
  const q = String(qVal || "").trim();
  const loc = String(locVal || "").trim();
  if (q || loc) {
    const label = [q, loc].filter(Boolean).join(" · ");
    state.recentSearches = [{ q, loc, label, at: Date.now() }, ...state.recentSearches.filter((x) => x.label.toLowerCase() !== label.toLowerCase())].slice(0, 5);
    idbSet("recent_searches", state.recentSearches);
    renderRecentSearchesBar();
  }
  if (queryInput) queryInput.value = q;
  if (locationFilter) locationFilter.value = loc;
  if (!state.profile) {
    await analyzeUpload({ useSample: true });
    if (queryInput) queryInput.value = q;
    if (locationFilter) locationFilter.value = loc;
    if (q || loc) await triggerResearch({ immediate: true, refetch: false });
  } else {
    resultsSection?.classList.remove("hidden");
    uploadSection?.classList.add("hidden");
    await triggerResearch({ immediate: true, refetch: false });
  }
  setActiveEliteNav("jobs");
  jobsGrid?.scrollIntoView({ behavior: "smooth", block: "start" });
}

if (heroSearchForm) {
  heroSearchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    executeHeroSearch(heroSearchInput?.value || "", heroLocationInput?.value || "");
  });
}
document.querySelectorAll("[data-hero-quick]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const term = btn.getAttribute("data-hero-quick") || "";
    if (heroSearchInput) heroSearchInput.value = term;
    executeHeroSearch(term, heroLocationInput?.value || "");
  });
});

if (eliteNavSidebar) {
  eliteNavSidebar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-elite-nav]");
    if (!btn) return;
    const dest = btn.getAttribute("data-elite-nav");
    setActiveEliteNav(dest);

    if (dest === "dashboard") {
      if (state.profile) {
        resultsSection?.classList.remove("hidden");
        uploadSection?.classList.add("hidden");
        execKpiStrip?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        uploadSection?.classList.remove("hidden");
        resultsSection?.classList.add("hidden");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }
    if (dest === "jobs") {
      if (state.profile) {
        resultsSection?.classList.remove("hidden");
        uploadSection?.classList.add("hidden");
        if (state.viewMode === "kanban") setViewMode("grid");
        jobsGrid?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        document.getElementById("liveFeedSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }
    if (dest === "resume") { openCareerStudio("a4"); return; }
    if (dest === "ats") {
      if (state.profile) openImproveModal();
      else openCareerStudio("ats5");
      return;
    }
    if (dest === "antifraud") { openSecurityCommandCenter(); return; }
    if (dest === "kanban") {
      if (state.profile) {
        resultsSection?.classList.remove("hidden");
        uploadSection?.classList.add("hidden");
        setViewMode("kanban");
        kanbanBoard?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        showToast("Analise um currículo ou clique em 'Testar Exemplo' para gerenciar o Kanban.");
      }
      return;
    }
    if (dest === "learning") {
      if (state.profile && coursesList) {
        resultsSection?.classList.remove("hidden");
        uploadSection?.classList.add("hidden");
        setDesktopSidebarCollapsed(false);
        coursesList.scrollIntoView({ behavior: "smooth", block: "center" });
      } else {
        openCareerIntelModal();
      }
      return;
    }
    if (dest === "intelligence") { openCareerIntelModal(); return; }
    if (dest === "settings") { openWeightTunerBtn?.click(); return; }
    if (dest === "help") { helpGuideModal?.classList.remove("hidden"); }
  });
}

function renderCareerGoalsList() {
  if (!careerGoalsList) return;
  if (!state.careerGoals.length) {
    careerGoalsList.innerHTML = `<span class="hint">Nenhuma meta cadastrada. Defina um objetivo concreto acima para acompanhar seu plano.</span>`;
    return;
  }
  careerGoalsList.innerHTML = state.careerGoals
    .map(
      (g, idx) => `
      <div class="career-goal-row ${g.done ? "is-done" : ""}">
        <label>
          <input type="checkbox" data-goal-toggle="${idx}" ${g.done ? "checked" : ""} />
          <span>${escapeHtml(g.text)}</span>
        </label>
        <button type="button" class="btn btn-ghost btn-xs" data-goal-remove="${idx}" aria-label="Remover meta">✕</button>
      </div>`
    )
    .join("");
}

function openCareerIntelModal() {
  if (!careerIntelModal) return;
  const atsVal = Number(state.profile?.ats_audit?.score || 0);
  const skillsCoverage = Math.min(100, Math.round((state.skills.length / 12) * 100));
  const avgMatch = state.jobs.length
    ? Math.round(state.jobs.slice(0, 15).reduce((acc, j) => acc + Number(j.match_score || 0), 0) / Math.min(15, state.jobs.length))
    : 0;
  const highFitJobs = state.jobs.filter((j) => Number(j.match_score || 0) >= 75).length;
  const marketAlign = state.jobs.length ? Math.min(100, Math.round((highFitJobs / Math.max(1, state.jobs.length)) * 180)) : 0;
  const completenessParts = [
    state.profile?.email,
    state.profile?.phone,
    state.profile?.linkedin,
    state.profile?.github,
    state.skills.length >= 5,
    (state.profile?.word_count || 0) >= 150,
  ].filter(Boolean).length;
  const profileComplete = state.profile ? Math.round((completenessParts / 6) * 100) : 0;
  const trackedTotal = Object.keys(state.tracker || {}).length;
  const funnelScore = Math.min(100, trackedTotal * 15);

  const axes = [
    { label: "ATS", value: atsVal },
    { label: "Skills", value: skillsCoverage },
    { label: "Match Top 15", value: avgMatch },
    { label: "Mercado", value: marketAlign },
    { label: "Perfil", value: profileComplete },
    { label: "Pipeline", value: funnelScore },
  ];

  if (careerRadarStage) {
    careerRadarStage.innerHTML = buildCareerRadarSvg(axes);
  }
  if (careerEvolutionStage) {
    careerEvolutionStage.innerHTML = buildTemporalSparklineSvg(state.atsHistory);
  }
  if (careerIntelMetrics) {
    careerIntelMetrics.innerHTML = `
      <div class="metric-tile"><span>Score ATS Real</span><strong>${state.profile ? `${atsVal}/100` : "Sem CV"}</strong></div>
      <div class="metric-tile"><span>Competências Mapeadas</span><strong>${state.skills.length}</strong></div>
      <div class="metric-tile"><span>Match Médio (Top 15)</span><strong>${state.jobs.length ? `${avgMatch}%` : "—"}</strong></div>
      <div class="metric-tile"><span>Vagas no Kanban</span><strong>${trackedTotal}</strong></div>
    `;
  }
  if (careerIntelGaps) {
    careerIntelGaps.innerHTML = state.skillGaps.length
      ? state.skillGaps
          .slice(0, 8)
          .map(
            (g) => `
            <div class="career-goal-row">
              <span><strong>${escapeHtml(g.skill)}</strong> · <span class="hint">${g.demand_pct}% das vagas</span></span>
              <div class="studio-toolbar-row">
                <button type="button" class="btn btn-secondary btn-xs" data-radar-master="${escapeHtml(g.skill)}" title="Adicionar ao seu perfil">+ Domino</button>
                <button type="button" class="btn btn-ghost btn-xs" data-radar-goal="${escapeHtml(g.skill)}" title="Adicionar às metas">+ Meta</button>
              </div>
            </div>`
          )
          .join("")
      : `<span class="hint">${state.profile ? "Nenhuma lacuna crítica nas top vagas atuais." : "Analise um currículo para mapear lacunas reais do mercado."}</span>`;
  }
  if (careerIntelCourses) {
    const courses = state.courses.length ? state.courses : recommendCourses(state.skillGaps || [], state.skills || []);
    careerIntelCourses.innerHTML = courses.length
      ? courses
          .slice(0, 4)
          .map(
            (c) => `
            <a class="course-card" href="${escapeHtml(safeHttpUrl(c.url))}" target="_blank" rel="noopener noreferrer">
              <div class="course-top">
                <span class="course-skill-tag">${escapeHtml(c.target_skill)}</span>
                <span class="course-cost-tag">${escapeHtml(c.cost || "Gratuito")}</span>
              </div>
              <strong class="course-title">${escapeHtml(c.title)}</strong>
              <span class="course-provider">${escapeHtml(c.provider)} ↗</span>
            </a>`
          )
          .join("")
      : `<span class="hint">Recomendações aparecerão automaticamente ao detectar lacunas de competência.</span>`;
  }
  renderCareerGoalsList();
  careerIntelModal.classList.remove("hidden");
}

if (careerIntelTopBtn) careerIntelTopBtn.addEventListener("click", openCareerIntelModal);
if (careerIntelGaps) {
  careerIntelGaps.addEventListener("click", async (e) => {
    const masterBtn = e.target.closest("[data-radar-master]");
    if (masterBtn) {
      const sk = masterBtn.getAttribute("data-radar-master");
      if (sk) {
        declareMasteredSkill(sk);
        setTimeout(() => openCareerIntelModal(), 250);
      }
      return;
    }
    const goalBtn = e.target.closest("[data-radar-goal]");
    if (goalBtn) {
      const sk = goalBtn.getAttribute("data-radar-goal");
      if (sk) {
        state.careerGoals.unshift({ text: `Dominar ${sk} e incluir projetos práticos no currículo`, done: false, createdAt: Date.now() });
        state.careerGoals = state.careerGoals.slice(0, 20);
        idbSet("career_goals", state.careerGoals);
        renderCareerGoalsList();
        showToast(`Meta para "${sk}" adicionada ao plano!`);
      }
    }
  });
}

function exportKanbanCsv() {
  const jobsMap = new Map(state.jobs.map((j) => [j.id, j]));
  const rows = Object.entries(state.tracker || {})
    .map(([id, st]) => ({ id, stage: normalizeKanbanStage(st), job: jobsMap.get(id) }))
    .filter((r) => r.stage && r.job);
  if (!rows.length) {
    showToast("Nenhuma vaga no Kanban para exportar.");
    return;
  }
  const headers = ["Etapa", "Cargo", "Empresa", "Match%", "Modalidade", "UltimaAtualizacao", "Movimentacoes", "NotasCRM", "URL"];
  const lines = [headers.join(";")];
  for (const r of rows) {
    const dt = state.trackerDates[r.id] ? new Date(state.trackerDates[r.id]).toLocaleDateString("pt-BR") : "";
    const moves = Array.isArray(state.trackerHistory[r.id]) ? state.trackerHistory[r.id].length : 0;
    const vals = [r.stage, r.job.title, r.job.company, r.job.match_score, r.job.modality, dt, moves, state.jobNotes[r.id] || "", r.job.url || ""].map(
      (v) => `"${String(v).replaceAll('"', '""')}"`
    );
    lines.push(vals.join(";"));
  }
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `vagapulse_kanban_pipeline_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Pipeline Kanban (${rows.length} vagas) exportado em .CSV!`);
}

if (runFraudAuditBtn && fraudAuditOutput) {
  runFraudAuditBtn.addEventListener("click", () => {
    const res = auditExternalJobAntifraud({
      url: fraudAuditUrlInput?.value || "",
      company: fraudAuditCompanyInput?.value || "",
      text: fraudAuditTextInput?.value || "",
    });
    const trustScore = Math.max(0, 100 - res.riskScore);
    const sigHtml = res.signals.length
      ? res.signals
          .map(
            (s) => `
          <div class="fraud-signal-item">
            <span class="prio-badge ${s.severity === "CRÍTICA" || s.severity === "ALTA" ? "prio-high" : "prio-mid"}">${escapeHtml(s.severity)}</span>
            <div><strong>${escapeHtml(s.description)}</strong><div class="hint">Trecho detectado: "${escapeHtml(s.evidence)}"</div></div>
          </div>`
          )
          .join("")
      : `<div class="fraud-signal-item" style="border-color:rgba(16,214,160,0.3);"><div><strong>Sem sinais críticos identificados</strong><div class="hint">${escapeHtml(res.tier.summary)}</div></div></div>`;

    fraudAuditOutput.classList.remove("hidden");
    fraudAuditOutput.innerHTML = `
      <div class="fraud-hero-card">
        <div>
          <span class="fraud-verdict-badge ${res.tier.css}">${escapeHtml(res.tier.label)}</span>
          <h4 style="margin-top:6px;color:var(--text-strong);">Resultado da Auditoria Antifraude</h4>
          <p class="hint">${escapeHtml(res.tier.summary)}</p>
        </div>
        ${buildRadialGaugeHtml(trustScore, res.tier.gaugeCss, "CONFIANÇA")}
      </div>
      <div class="fraud-pillars-grid">
        <div class="fraud-pillar-card"><span>Classificação</span><strong>${escapeHtml(res.tier.label)}</strong></div>
        <div class="fraud-pillar-card"><span>Domínio</span><strong>${escapeHtml(res.domain)}</strong></div>
        <div class="fraud-pillar-card"><span>Risco</span><strong class="tabular-num">${res.riskScore}/100</strong></div>
        <div class="fraud-pillar-card"><span>Confiança</span><strong class="tabular-num">${res.confidence}%</strong></div>
      </div>
      ${sigHtml}
      <div class="status-callout"><strong>Recomendações:</strong> ${escapeHtml(res.recommendations.join(" "))}</div>`;
  });
}
if (exportCareerReportBtn) {
  exportCareerReportBtn.addEventListener("click", () => {
    const md = buildCareerReportMarkdown({
      profile: state.profile,
      skills: state.skills,
      skillGaps: state.skillGaps,
      jobs: state.jobs,
      tracker: state.tracker,
      goals: state.careerGoals,
      atsHistory: state.atsHistory,
    });
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vagapulse_relatorio_carreira_${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Relatório executivo de carreira (.MD) exportado!");
  });
}
if (closeCareerIntelBtn && careerIntelModal) {
  closeCareerIntelBtn.addEventListener("click", () => careerIntelModal.classList.add("hidden"));
  careerIntelModal.addEventListener("click", (e) => {
    if (e.target === careerIntelModal) careerIntelModal.classList.add("hidden");
  });
}
if (addCareerGoalBtn && careerGoalInput) {
  const addGoal = () => {
    const txt = careerGoalInput.value.trim();
    if (!txt) return;
    state.careerGoals.unshift({ text: txt.slice(0, 140), done: false, createdAt: Date.now() });
    state.careerGoals = state.careerGoals.slice(0, 20);
    careerGoalInput.value = "";
    idbSet("career_goals", state.careerGoals);
    renderCareerGoalsList();
  };
  addCareerGoalBtn.addEventListener("click", addGoal);
  careerGoalInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addGoal(); } });
}
if (careerGoalsList) {
  careerGoalsList.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-goal-remove]");
    if (rm) {
      state.careerGoals.splice(Number(rm.getAttribute("data-goal-remove")), 1);
      idbSet("career_goals", state.careerGoals);
      renderCareerGoalsList();
    }
  });
  careerGoalsList.addEventListener("change", (e) => {
    const cb = e.target.closest("[data-goal-toggle]");
    if (cb) {
      const idx = Number(cb.getAttribute("data-goal-toggle"));
      if (state.careerGoals[idx]) {
        state.careerGoals[idx].done = cb.checked;
        idbSet("career_goals", state.careerGoals);
        renderCareerGoalsList();
      }
    }
  });
}

  // VagaPulse 3.0 Hub Tabs, Master Profile, Watchlist 360° & STAR Copilot
  document.querySelectorAll("[data-v3-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-v3-tab");
      document.querySelectorAll("[data-v3-tab]").forEach((b) => {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-selected", String(b === btn));
      });
      document.querySelectorAll("[data-v3-panel]").forEach((p) => {
        p.classList.toggle("hidden", p.getAttribute("data-v3-panel") !== target);
      });
      if (target === "master") renderMasterProfileTab();
      if (target === "watchlist") renderWatchlistTab();
      if (target === "star") runStarAndAts2Panel();
    });
  });

  function renderMasterProfileTab() {
    const mp = state.masterProfile || createDefaultMasterProfile();
    const comp = evaluateMasterProfileCompleteness(mp);
    if (masterProfileStats) {
      masterProfileStats.innerHTML = `
        <div class="metric-tile"><span>Completude Perfil Mestre</span><strong>${comp.completeness_score}%</strong></div>
        <div class="metric-tile"><span>Skills do Currículo</span><strong>${comp.provenance_counts.resume}</strong></div>
        <div class="metric-tile"><span>Skills Declaradas</span><strong>${comp.provenance_counts.user_declared}</strong></div>
        <div class="metric-tile"><span>Consentimento LGPD</span><strong>${mp.lgpd_consent?.storage ? "Ativo ✓" : "Restrito"}</strong></div>`;
    }
    if (mpFullNameInput) mpFullNameInput.value = mp.full_name || "";
    if (mpHeadlineInput) mpHeadlineInput.value = mp.headline || "";
    if (mpEmailInput) mpEmailInput.value = mp.email || "";
    if (mpLinkedinInput) mpLinkedinInput.value = mp.linkedin || "";
    if (mpExperiencesInput) mpExperiencesInput.value = (mp.experiences || []).join("\n");
    if (mpConsentStorage) mpConsentStorage.checked = mp.lgpd_consent?.storage !== false;
    if (mpConsentMatching) mpConsentMatching.checked = mp.lgpd_consent?.matching !== false;
    if (mpConsentCopilot) mpConsentCopilot.checked = mp.lgpd_consent?.copilot !== false;
  }

  if (saveMasterProfileBtn) {
    saveMasterProfileBtn.addEventListener("click", async () => {
      const updated = normalizeMasterProfile({
        ...state.masterProfile,
        full_name: mpFullNameInput?.value || "",
        headline: mpHeadlineInput?.value || "",
        email: mpEmailInput?.value || "",
        linkedin: mpLinkedinInput?.value || "",
        experiences: (mpExperiencesInput?.value || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        skills: state.skills.length ? state.skills : state.masterProfile.skills,
        seniority: state.seniority,
        lgpd_consent: {
          storage: Boolean(mpConsentStorage?.checked),
          matching: Boolean(mpConsentMatching?.checked),
          copilot: Boolean(mpConsentCopilot?.checked),
          updated_at: new Date().toISOString(),
        },
      });
      state.masterProfile = updated;
      if (updated.lgpd_consent.storage) {
        await idbSet("master_profile_v3", updated);
        showToast("Perfil Mestre Unificado salvo com sucesso!");
      } else {
        showToast("Consentimento de armazenamento desativado — alterações mantidas apenas em memória.");
      }
      renderMasterProfileTab();
    });
  }

  if (exportEncryptedBackupBtn) {
    exportEncryptedBackupBtn.addEventListener("click", async () => {
      const pwd = window.prompt("Defina uma senha (mínimo 6 caracteres) para criptografar seu backup AES-256-GCM:");
      if (!pwd) return;
      try {
        const envelope = await encryptBackupWithPassword(
          {
            masterProfile: state.masterProfile,
            tracker: state.tracker,
            trackerDates: state.trackerDates,
            trackerHistory: state.trackerHistory,
            careerGoals: state.careerGoals,
            watchlistRules: state.watchlistRules,
            crmSchedules: state.crmSchedules,
          },
          pwd
        );
        const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: "application/json;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `vagapulse_backup_criptografado_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast("Backup criptografado AES-256-GCM exportado!");
      } catch (err) {
        showToast(err.message || "Falha ao criptografar backup.");
      }
    });
  }

  if (eraseLgpdMasterBtn) {
    eraseLgpdMasterBtn.addEventListener("click", async () => {
      const approved = window.confirm("Ação de alto impacto (LGPD): confirmar exclusão completa do Perfil Mestre, alertas, metas, notas e histórico local?");
      if (!approved) return;
      state.masterProfile = createDefaultMasterProfile();
      state.careerGoals = [];
      state.watchlistRules = [];
      state.crmSchedules = {};
      state.tracker = {};
      state.trackerDates = {};
      state.trackerHistory = {};
      state.jobNotes = {};
      state.atsHistory = [];
      state.resumeVersions = [];
      await Promise.all([
        idbSet("master_profile_v3", state.masterProfile),
        idbSet("career_goals", []),
        idbSet("watchlist_rules", []),
        idbSet("crm_schedules", {}),
        idbSet("tracker", {}),
        idbSet("tracker_dates", {}),
        idbSet("tracker_history", {}),
        idbSet("job_notes", {}),
        idbSet("ats_history", []),
        idbSet("resume_versions", []),
      ]);
      renderMasterProfileTab();
      renderCareerGoalsList();
      updateHeroLiveMetrics();
      refreshNotificationsBadge();
      if (state.jobs.length) renderJobs({ resetScroll: false });
      showToast("Exclusão LGPD concluída com aprovação humana.");
    });
  }

  function renderWatchlistTab() {
    if (watchlistRulesList) {
      watchlistRulesList.innerHTML = state.watchlistRules.length
        ? state.watchlistRules
            .map(
              (r, idx) => `
              <div class="career-goal-row">
                <span><strong>${escapeHtml(r.keyword)}</strong> · ${escapeHtml(r.modality || "Qualquer modalidade")} · Match ≥ ${Number(r.min_score || 0)}%</span>
                <button type="button" class="btn btn-ghost btn-xs" data-wl-remove="${idx}" aria-label="Remover alerta">✕</button>
              </div>`
            )
            .join("")
        : `<span class="hint">Nenhuma regra ativa. Crie um alerta acima para monitorar oportunidades 360°.</span>`;
    }
    if (watchlistMatchesBox) {
      const pool = state.jobs.length ? state.jobs : state.homeRawJobs;
      const alerts = evaluateWatchlistRules(pool, state.watchlistRules);
      watchlistMatchesBox.innerHTML = alerts.length
        ? alerts
            .map(
              (a) => `
              <div class="career-goal-row">
                <span><strong>${escapeHtml(a.keyword)}</strong>: ${a.matches_count} vaga(s) ativa(s) · Ex: ${escapeHtml(a.top_matches[0]?.title || "")} (${escapeHtml(a.top_matches[0]?.company || "")})</span>
                <span class="prio-badge prio-low">${a.matches_count}</span>
              </div>`
            )
            .join("")
        : `<span class="hint">Nenhuma correspondência nova nas vagas carregadas para suas regras atuais.</span>`;
    }
  }

  if (addWatchlistRuleBtn && wlKeywordInput) {
    addWatchlistRuleBtn.addEventListener("click", () => {
      const kw = wlKeywordInput.value.trim();
      if (!kw) { showToast("Informe uma palavra-chave ou skill para o alerta 360°."); return; }
      state.watchlistRules.unshift({
        id: `wl-${Date.now()}`,
        keyword: kw.slice(0, 80),
        modality: wlModalitySelect?.value || "",
        min_score: Math.max(0, Math.min(100, Number(wlMinScoreInput?.value || 0))),
      });
      state.watchlistRules = state.watchlistRules.slice(0, 12);
      wlKeywordInput.value = "";
      idbSet("watchlist_rules", state.watchlistRules);
      renderWatchlistTab();
      refreshNotificationsBadge();
      showToast(`Alerta 360° criado para "${kw}".`);
    });
  }
  if (watchlistRulesList) {
    watchlistRulesList.addEventListener("click", (e) => {
      const rm = e.target.closest("[data-wl-remove]");
      if (!rm) return;
      state.watchlistRules.splice(Number(rm.getAttribute("data-wl-remove")), 1);
      idbSet("watchlist_rules", state.watchlistRules);
      renderWatchlistTab();
      refreshNotificationsBadge();
    });
  }

  function runStarAndAts2Panel() {
    const baseText = (state.resumeTextSnippet || state.masterProfile?.resume_text || "").trim();
    const jobDesc = starJobDescInput?.value?.trim() || "";
    const ats2 = diagnoseAtsV2(baseText, jobDesc);
    if (ats2DiagnosisOutput) {
      ats2DiagnosisOutput.innerHTML = `
        <div class="pitch-box">
          <strong>ATS Intelligence 2.0 — Diagnóstico Estrutural, Semântico e de Evidências</strong>
          <div class="metric-tile-grid u-mt-6">
            <div class="metric-tile"><span>Score Global 2.0</span><strong>${ats2.overall_score}/100</strong></div>
            <div class="metric-tile"><span>Estrutura</span><strong>${ats2.structural_score}/100</strong></div>
            <div class="metric-tile"><span>Semântica</span><strong>${ats2.semantic_score}/100</strong></div>
            <div class="metric-tile"><span>Evidências Reais</span><strong>${ats2.evidence_score}/100</strong></div>
          </div>
          <ul class="adapt-list u-mt-6">${ats2.recommendations.map((r) => `<li><span class="adapt-dot"></span><span>${escapeHtml(r)}</span></li>`).join("")}</ul>
          <p class="hint u-mt-6"><strong>Limitação declarada:</strong> ${escapeHtml(ats2.limitations)}</p>
        </div>`;
    }
    const coach = buildStarInterviewCoach(
      { ...state.masterProfile, skills: state.skills.length ? state.skills : state.masterProfile.skills, seniority: state.seniority },
      { jobTitle: starJobTitleInput?.value || "", company: starCompanyInput?.value || "", jobDescription: jobDesc }
    );
    if (starCoachOutput) {
      starCoachOutput.innerHTML = `
        <div class="pitch-box">
          <strong>Copiloto STAR (${escapeHtml(coach.target_role)} · ${escapeHtml(coach.target_company)})</strong>
          <p class="hint">${escapeHtml(coach.zero_hallucination_notice)}</p>
          ${coach.star_stories
            .map(
              (st) => `
              <div class="interview-q-card u-mt-6">
                <span class="interview-cat">${escapeHtml(st.competency)}</span>
                <strong>${escapeHtml(st.prompt)}</strong>
                <p><strong>S:</strong> ${escapeHtml(st.star_template.S_situacao)}</p>
                <p><strong>T:</strong> ${escapeHtml(st.star_template.T_tarefa)}</p>
                <p><strong>A:</strong> ${escapeHtml(st.star_template.A_acao)}</p>
                <p><strong>R:</strong> ${escapeHtml(st.star_template.R_resultado)}</p>
              </div>`
            )
            .join("")}
          <p class="hint u-mt-6"><strong>Defesa de lacunas:</strong> ${escapeHtml(coach.gap_defense_strategy)}</p>
          ${coach.limitations.length ? `<p class="hint u-mt-6"><strong>Limitações:</strong> ${escapeHtml(coach.limitations.join(" "))}</p>` : ""}
        </div>`;
    }
  }
  if (runStarAndAts2Btn) runStarAndAts2Btn.addEventListener("click", runStarAndAts2Panel);

function buildRealNotifications() {
  const items = [];
  const now = Date.now();
  const jobsMap = new Map(state.jobs.map((j) => [j.id, j]));

  // Alertas reais da Watchlist 360°
  const wlPool = state.jobs.length ? state.jobs : state.homeRawJobs;
  for (const al of evaluateWatchlistRules(wlPool, state.watchlistRules)) {
    items.push({
      title: `Alerta 360°: ${al.keyword} (${al.matches_count} vaga${al.matches_count > 1 ? "s" : ""})`,
      detail: `Ex: ${al.top_matches[0]?.title || ""} · ${al.top_matches[0]?.company || ""}`,
      action: () => { openCareerIntelModal(); document.querySelector('[data-v3-tab="watchlist"]')?.click(); },
    });
  }

  for (const [id, rawStage] of Object.entries(state.tracker || {})) {
    const stage = normalizeKanbanStage(rawStage);
    const dt = state.trackerDates[id];
    const days = dt ? Math.floor((now - dt) / 86400000) : 0;
    if ((stage === "Candidatada" || stage === "Em análise") && days >= 5) {
      const j = jobsMap.get(id);
      items.push({
        title: `Lembrete de Follow-up (${days} dias)`,
        detail: `${j ? `${j.title} · ${j.company}` : `Vaga ${id}`} está em "${stage}" há ${days} dias.`,
        action: () => { if (state.profile) { setViewMode("kanban"); kanbanBoard?.scrollIntoView({ behavior: "smooth" }); } },
      });
    }
  }
  const atsVal = state.profile?.ats_audit?.score;
  if (typeof atsVal === "number" && atsVal < 75) {
    items.push({
      title: `Score ATS em ${atsVal}/100`,
      detail: "Abra o Editor ATS para aplicar melhorias prioritárias e aumentar sua conversão.",
      action: () => openImproveModal(),
    });
  }
  const suspiciousCount = state.jobs.filter((j) => j.authenticity?.isSuspicious).length;
  if (suspiciousCount > 0) {
    items.push({
      title: `Antifraude: ${suspiciousCount} vaga(s) em atenção`,
      detail: "O motor antifraude sinalizou vagas com inconsistências. Revise a aba Antifraude antes de se candidatar.",
      action: () => openSecurityCommandCenter(),
    });
  }
  const freshHigh = state.jobs.filter((j) => j.isFresh48h && Number(j.match_score || 0) >= 80).length;
  if (freshHigh > 0) {
    items.push({
      title: `${freshHigh} oportunidade(s) recente(s) com Match ≥ 80%`,
      detail: "Vagas publicadas nas últimas 48h com alta compatibilidade com o seu perfil.",
      action: () => { if (recencyFilter) recencyFilter.value = "48h"; triggerResearch({ immediate: true, refetch: false }); },
    });
  }
  return items;
}

function refreshNotificationsBadge() {
  const items = buildRealNotifications();
  if (notifBadgeDot) notifBadgeDot.classList.toggle("hidden", items.length === 0);
  if (notificationsList && notificationsPopover && !notificationsPopover.classList.contains("hidden")) {
    renderNotificationsList(items);
  }
}

function renderNotificationsList(items = buildRealNotifications()) {
  if (!notificationsList) return;
  if (!items.length) {
    notificationsList.innerHTML = `<div class="notif-empty">Tudo em dia! Nenhum alerta de follow-up, ATS ou antifraude pendente.</div>`;
    return;
  }
  notificationsList._items = items;
  notificationsList.innerHTML = items
    .map(
      (it, idx) => `
      <div class="notif-item" data-notif-idx="${idx}" style="cursor:pointer;">
        <strong>${escapeHtml(it.title)}</strong>
        <p>${escapeHtml(it.detail)}</p>
      </div>`
    )
    .join("");
}

if (notificationsBtn && notificationsPopover) {
  notificationsBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const hidden = notificationsPopover.classList.toggle("hidden");
    notificationsBtn.setAttribute("aria-expanded", String(!hidden));
    if (!hidden) renderNotificationsList();
  });
  if (closeNotifBtn) {
    closeNotifBtn.addEventListener("click", () => {
      notificationsPopover.classList.add("hidden");
      notificationsBtn.setAttribute("aria-expanded", "false");
    });
  }
  if (notificationsList) {
    notificationsList.addEventListener("click", (e) => {
      const card = e.target.closest("[data-notif-idx]");
      if (!card) return;
      const item = (notificationsList._items || [])[Number(card.getAttribute("data-notif-idx"))];
      notificationsPopover.classList.add("hidden");
      notificationsBtn.setAttribute("aria-expanded", "false");
      if (item && typeof item.action === "function") item.action();
    });
  }
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".notif-btn-wrap") && !notificationsPopover.classList.contains("hidden")) {
      notificationsPopover.classList.add("hidden");
      notificationsBtn.setAttribute("aria-expanded", "false");
    }
  });
}

if (helpGuideBtn && helpGuideModal) {
  helpGuideBtn.addEventListener("click", () => helpGuideModal.classList.remove("hidden"));
}
if (closeHelpGuideBtn && helpGuideModal) {
  closeHelpGuideBtn.addEventListener("click", () => helpGuideModal.classList.add("hidden"));
  helpGuideModal.addEventListener("click", (e) => {
    if (e.target === helpGuideModal) helpGuideModal.classList.add("hidden");
  });
}

// Inicialização em paralelo com detecção automática (Conta -> Local -> URL -> Browser -> PT)
const [, savedLangRaw] = await Promise.all([
  initPersistedState(),
  idbGet("ui_lang", null),
  securityGuard.init(),
]);
const initialLang = detectPreferredLanguage({ savedLang: savedLangRaw });
await applyUiTranslationsAsync(initialLang);
if (uiLanguageSelect) uiLanguageSelect.value = initialLang;
if (langPickerBtn) langPickerBtn.textContent = `${getLanguageMeta(initialLang).label} ▾`;
renderLangOptions("");
updateSecurityGuardBadge(securityGuard.getStats());
initModalAccessibility();
if (typeof navigator !== "undefined" && "serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
loadHomeLiveJobs(false);
updateHeroLiveMetrics();
refreshNotificationsBadge();
startAutoRefreshLoop();
