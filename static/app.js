(() => {
  function safeStorageJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function safeStorageSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }

  const state = {
    profile: null,
    resumeTextSnippet: "",
    skills: [],
    seniority: "Pleno",
    jobs: [],
    skillGaps: [],
    courses: [],
    sources: {},
    externalLinks: [],
    tracker: safeStorageJson("vagamatch_tracker", {}),
    trackerDates: safeStorageJson("vagamatch_tracker_dates", {}),
    trackerHistory: safeStorageJson("vagamatch_tracker_history", {}),
    careerGoals: safeStorageJson("vagamatch_career_goals", []),
    atsHistory: safeStorageJson("vagamatch_ats_history", []),
    resumeVersions: safeStorageJson("vagamatch_resume_versions", []),
    recentSearches: safeStorageJson("vagamatch_recent_searches", []),
    masterProfile: safeStorageJson("vagamatch_master_profile_v3", {}),
    watchlistRules: safeStorageJson("vagamatch_watchlist_rules", []),
    onlyWithSalary: false,
    activeJob: null,
    viewMode: "grid",
    compareIds: [],
    applySelectedIds: [],
    batchPackets: [],
    batchActiveIdx: 0,
    batchSubmittedIds: new Set(),
    homeRawJobs: [],
    homeFilter: "all",
    jobNotes: safeStorageJson("vagamatch_job_notes", {}),
    savedSearches: safeStorageJson("vagamatch_saved_searches", []),
    vault: safeStorageJson("vagamatch_copilot_vault", {}),
    a4Accent: "#4f46e5",
  };

  // Elements
  const dropzone = document.getElementById("dropzone");
  const pdfInput = document.getElementById("pdfInput");
  const chooseFileBtn = document.getElementById("chooseFileBtn");
  const sampleBtn = document.getElementById("sampleBtn");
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
  const sourceFilter = document.getElementById("sourceFilter");
  const minScoreFilter = document.getElementById("minScoreFilter");
  const sortFilter = document.getElementById("sortFilter");
  const trackerFilter = document.getElementById("trackerFilter");
  const clearFiltersBtn = document.getElementById("clearFiltersBtn");
  const resultsSummary = document.getElementById("resultsSummary");
  const sourcesStrip = document.getElementById("sourcesStrip");
  const jobsGrid = document.getElementById("jobsGrid");
  const exportCsvBtn = document.getElementById("exportCsvBtn");
  const homeLiveStatus = document.getElementById("homeLiveStatus");
  const homeRefreshBtn = document.getElementById("homeRefreshBtn");
  const homeLiveGrid = document.getElementById("homeLiveGrid");
  const resultsLiveStatus = document.getElementById("resultsLiveStatus");
  const autoRefreshCheck = document.getElementById("autoRefreshCheck");
  const manualRefreshBtn = document.getElementById("manualRefreshBtn");
  const toastEl = document.getElementById("toast");
  let toastTimer = null;
  let autoRefreshInterval = null;
  const AUTO_REFRESH_MS = 5 * 60 * 1000; // 5 minutos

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
  const editorDownloadTxtBtn = document.getElementById("editorDownloadTxtBtn");
  const applyEditedResumeBtn = document.getElementById("applyEditedResumeBtn");
  let latestAtsPlan = null;
  let editorDebounce = null;

  // Extreme 3.0 DOM Elements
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

  const cmdPaletteBtn = document.getElementById("cmdPaletteBtn");
  const cmdPaletteModal = document.getElementById("cmdPaletteModal");
  const cmdPaletteInput = document.getElementById("cmdPaletteInput");
  const cmdPaletteList = document.getElementById("cmdPaletteList");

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

  const AVATAR_PALETTE = [
    ["rgba(59,130,246,0.14)", "#60a5fa"],
    ["rgba(34,197,94,0.14)", "#4ade80"],
    ["rgba(245,158,11,0.14)", "#fbbf24"],
    ["rgba(168,85,247,0.14)", "#c084fc"],
    ["rgba(20,184,166,0.14)", "#2dd4bf"],
    ["rgba(244,63,94,0.14)", "#fb7185"],
  ];

  function buildCompanyAvatarHtml(company, small = false) {
    const clean = String(company || "VP").trim();
    const words = clean.split(/\s+/).filter(Boolean);
    const initials = words.length >= 2 ? (words[0][0] + words[1][0]).toUpperCase() : clean.slice(0, 2).toUpperCase();
    let hash = 0;
    for (let i = 0; i < clean.length; i++) hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
    const [bg, fg] = AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
    return `<span class="company-avatar ${small ? "company-avatar-sm" : ""}" style="--avatar-bg:${bg};--avatar-fg:${fg};" aria-hidden="true">${escapeHtml(initials)}</span>`;
  }

  const securityGuardBtn = document.getElementById("securityGuardBtn");
  const securityModal = document.getElementById("securityModal");
  const closeSecurityModalBtn = document.getElementById("closeSecurityModalBtn");
  const securityMetricsGrid = document.getElementById("securityMetricsGrid");
  const securityIncidentsList = document.getElementById("securityIncidentsList");
  const securityScaBox = document.getElementById("securityScaBox");
  const refreshSecurityBtn = document.getElementById("refreshSecurityBtn");
  const runScaScanBtn = document.getElementById("runScaScanBtn");

  const linkedinCvBtn = document.getElementById("linkedinCvBtn");
  const linkedinCvModal = document.getElementById("linkedinCvModal");
  const closeLinkedinCvBtn = document.getElementById("closeLinkedinCvBtn");

  const employabilityBtn = document.getElementById("employabilityBtn");
  const employabilityModal = document.getElementById("employabilityModal");
  const closeEmployabilityBtn = document.getElementById("closeEmployabilityBtn");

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
    toastTimer = setTimeout(() => {
      toastEl.classList.add("hidden");
    }, 2800);
  }

  function normalizeKanbanStage(stage) {
    if (stage === "Proposta") return "Aprovado";
    return stage || "";
  }
  for (const [k, v] of Object.entries(state.tracker)) {
    state.tracker[k] = normalizeKanbanStage(v);
  }

  function persistTracker() {
    safeStorageSet("vagamatch_tracker", state.tracker);
    safeStorageSet("vagamatch_tracker_dates", state.trackerDates);
    safeStorageSet("vagamatch_tracker_history", state.trackerHistory);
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
      }
    }
    persistTracker();
    renderJobs();
    updateHeroLiveMetrics();
    refreshNotificationsBadge();
  }

  function escapeHtml(str) {
    return String(str || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function safeHttpUrl(url) {
    const raw = String(url || "").trim();
    if (!raw) return "#";
    try {
      const parsed = new URL(raw, window.location.origin);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
    } catch {}
    return "#";
  }

  async function analyzeUpload({ file = null, useSample = false, rawTextOverride = null }) {
    clearError();
    setLoading(true);

    try {
      let resp;
      if (typeof rawTextOverride === "string" && rawTextOverride.trim()) {
        resp = await fetch("/api/analyze-text", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resume_text: rawTextOverride.trim(),
            include_live: includeLiveCheck.checked,
            deep_search: Boolean(deepSearchCheck && deepSearchCheck.checked),
          }),
        });
      } else {
        const formData = new FormData();
        if (useSample) {
          formData.append("use_sample", "true");
        } else if (file) {
          formData.append("file", file);
        }
        formData.append("include_live", includeLiveCheck.checked ? "true" : "false");
        formData.append("deep_search", deepSearchCheck && deepSearchCheck.checked ? "true" : "false");
        resp = await fetch("/api/analyze", {
          method: "POST",
          body: formData,
        });
      }
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Erro ao analisar o currículo.");
      }

      state.profile = data.profile;
      state.resumeTextSnippet = data.resume_text_snippet || "";
      state.skills = [...(data.profile.skills || [])];
      state.seniority = data.profile.seniority || "Pleno";
      state.jobs = data.jobs || [];
      state.skillGaps = data.skill_gaps || [];
      state.courses = data.recommended_courses || [];
      state.sources = data.sources || {};
      state.externalLinks = data.external_links || [];

      if (resultsLiveStatus) {
        const ts = data.updated_at || new Date().toLocaleTimeString("pt-BR");
        resultsLiveStatus.textContent = `🟢 Atualizado às ${ts}`;
      }

      renderProfile();
      fetch("/api/v3/master-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: data.profile?.email || "",
          phone: data.profile?.phone || "",
          linkedin: data.profile?.linkedin || "",
          github: data.profile?.github || "",
          skills: state.skills,
          provenance_source: "resume",
          seniority: state.seniority,
          target_roles: data.profile?.suggested_roles || [],
          ats_score: data.profile?.ats_audit?.score ?? 0,
          ats_level: data.profile?.ats_audit?.level || "—",
          resume_text: state.resumeTextSnippet,
        }),
      }).catch(() => {});
      recordAtsVersionSnapshot({
        ats: data.profile?.ats_audit?.score ?? 0,
        text: state.resumeTextSnippet,
        skillsCount: state.skills.length,
        label: (data.profile?.filename || "Currículo").slice(0, 14),
      });
      renderSkillGaps();
      renderCourses();
      renderExternalLinks();
      renderJobs();

      uploadSection.classList.add("hidden");
      resultsSection.classList.remove("hidden");
    } catch (err) {
      showError(err.message || "Falha de comunicação com o servidor.");
    } finally {
      setLoading(false);
    }
  }

  let searchDebounce = null;
  function triggerResearch(immediate = false, forceRefresh = false) {
    clearTimeout(searchDebounce);
    const run = async () => {
      if (!forceRefresh) {
        resultsSummary.innerHTML = `<span>Atualizando vagas e recalculando compatibilidade...</span>`;
      } else if (resultsLiveStatus) {
        resultsLiveStatus.textContent = "🔄 Atualizando vagas ao vivo...";
      }
      const prevIds = new Set(state.jobs.map((j) => j.id));
      try {
        const forceLive =
          sourceFilter.value === "live" || sourceFilter.value === "companies" || includeLiveCheck.checked;
        const resp = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            skills: state.skills,
            seniority: state.seniority,
            resume_text: state.resumeTextSnippet,
            source: sourceFilter.value,
            modality: modalityFilter.value,
            job_seniority: jobSeniorityFilter.value,
            query: queryInput.value.trim(),
            min_score: Number(minScoreFilter.value || 0),
            sort_by: sortFilter.value,
            include_live: forceLive,
            deep_search: Boolean(deepSearchCheck && deepSearchCheck.checked),
            force_refresh: forceRefresh,
            country: (state.profile && state.profile.country) || "Brasil",
          }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || `Erro HTTP ${resp.status}`);

        state.jobs = data.jobs || [];
        state.skillGaps = data.skill_gaps || [];
        state.courses = data.recommended_courses || [];
        state.sources = data.sources || {};
        state.externalLinks = data.external_links || [];
        if (state.profile && data.suggested_roles) {
          state.profile.suggested_roles = data.suggested_roles;
          renderRoles();
        }
        if (resultsLiveStatus) {
          const ts = data.updated_at || new Date().toLocaleTimeString("pt-BR");
          resultsLiveStatus.textContent = `🟢 Atualizado às ${ts}`;
        }
        if (forceRefresh && prevIds.size > 0) {
          const newCount = state.jobs.filter((j) => !prevIds.has(j.id)).length;
          showToast(newCount > 0 ? `🔄 +${newCount} nova(s) vaga(s) carregada(s)!` : "🟢 Vagas atualizadas com sucesso!");
        }
        renderSkillGaps();
        renderCourses();
        renderExternalLinks();
        renderJobs();
      } catch (err) {
        console.error(err);
        if (resultsLiveStatus) resultsLiveStatus.textContent = "Falha ao atualizar";
        if (resultsSummary) resultsSummary.innerHTML = `<span style="color:var(--danger);">${escapeHtml(err.message || "Erro ao consultar vagas.")}</span>`;
      }
    };

    if (immediate) {
      run();
    } else {
      searchDebounce = setTimeout(run, 260);
    }
  }

  function renderHomeFilteredCards() {
    if (!homeLiveGrid) return;
    let list = state.homeRawJobs || [];
    const f = state.homeFilter || "all";
    if (f === "remote") {
      list = list.filter((j) => /remot/i.test(`${j.modality || ""} ${j.location || ""}`));
    } else if (f === "brazil") {
      list = list.filter((j) => /brasil|brazil|s[aã]o paulo|rio de janeiro|base brasil|github br/i.test(`${j.location || ""} ${j.geo_label || ""} ${j.source || ""}`));
    } else if (f === "tech") {
      list = list.filter((j) => /python|react|node|ia|ai|cloud|devops|data|dados|security|engineer|dev/i.test(`${j.title || ""} ${(j.skills || []).join(" ")}`));
    }
    const subset = list.slice(0, 6);
    if (!subset.length) {
      homeLiveGrid.innerHTML = `<div class="empty-state" style="padding:24px;">Nenhuma oportunidade nesta categoria no momento.</div>`;
      return;
    }
    homeLiveGrid.innerHTML = subset
      .map(
        (j) => `
        <a class="mini-job-card" href="${escapeHtml(safeHttpUrl(j.url))}" target="_blank" rel="noopener noreferrer">
          <div class="company-head-row">
            ${buildCompanyAvatarHtml(j.company, true)}
            <div style="min-width:0;flex:1;">
              <span class="source-tag">${escapeHtml(j.source)}</span>
              <strong style="display:block;">${escapeHtml(j.title)}</strong>
            </div>
          </div>
          <span class="mini-job-meta">${escapeHtml(j.company)} · ${escapeHtml(j.geo_label || j.location)} · ${escapeHtml(j.modality)}</span>
          ${j.salary && j.salary !== "A combinar" ? `<span class="mini-job-meta tabular-num" style="color:var(--success);font-weight:600;">${escapeHtml(j.salary)}</span>` : ""}
        </a>`
      )
      .join("");
  }

  async function loadHomeLiveJobs(forceRefresh = false) {
    if (!homeLiveGrid) return;
    if (homeLiveStatus) homeLiveStatus.textContent = "🔄 Carregando vagas ao vivo...";
    try {
      const resp = await fetch(`/api/live-jobs?force_refresh=${forceRefresh ? "true" : "false"}`);
      const data = await resp.json();
      if (!resp.ok) throw new Error("Falha ao carregar feed.");
      state.homeRawJobs = data.jobs || [];
      const ts = data.updated_at || new Date().toLocaleTimeString("pt-BR");
      if (homeLiveStatus) homeLiveStatus.textContent = `🟢 ${data.total_jobs || state.homeRawJobs.length} vagas · Atualizado às ${ts}`;
      renderHomeFilteredCards();
      updateHeroLiveMetrics();
      refreshNotificationsBadge();
      if (forceRefresh) showToast("🟢 Vagas recentes atualizadas!");
    } catch {
      if (homeLiveStatus) homeLiveStatus.textContent = "⚠️ Indisponível no momento";
    }
  }

  function startAutoRefreshLoop() {
    clearInterval(autoRefreshInterval);
    autoRefreshInterval = setInterval(() => {
      if (document.hidden) return;
      if (autoRefreshCheck && !autoRefreshCheck.checked) return;
      if (!resultsSection.classList.contains("hidden") && state.profile) {
        triggerResearch(true, true);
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
      ${p.pages} página(s) · ${p.word_count} palavras
      ${contacts.length ? `<br/>${contacts.map(escapeHtml).join(" · ")}` : ""}
    `;

    // ATS Audit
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

    senioritySelect.value = state.seniority;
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
    rolesList.innerHTML = roles
      .map((r) => `<span class="pill role">${escapeHtml(r)}</span>`)
      .join("");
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
        <button type="button" class="gap-item" style="--gap-pct:${Math.min(100, Number(g.demand_pct) || 0)}%;" data-add-gap="${escapeHtml(g.skill)}" title="Clique para adicionar ao seu perfil">
          <span>+ ${escapeHtml(g.skill)}</span>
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

  function scoreClass(score) {
    if (score >= 70) return "score-high";
    if (score >= 45) return "score-mid";
    return "score-low";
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
      const terms = exclRaw.split(/[,;]+/).map((s) => s.trim().toLowerCase()).filter((s) => s.length >= 2);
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
    const highCount = visible.filter((j) => Number(j.match_score || 0) >= 75).length;
    const midCount = visible.filter((j) => Number(j.match_score || 0) >= 50 && Number(j.match_score || 0) < 75).length;
    const lowCount = Math.max(0, visible.length - highCount - midCount);
    const totalSafe = Math.max(visible.length, 1);
    const highPct = Math.round((highCount / totalSafe) * 100);
    const midPct = Math.round((midCount / totalSafe) * 100);
    const lowPct = Math.max(0, 100 - highPct - midPct);
    const remoteCount = visible.filter((j) => /remot/i.test(j.modality || "")).length;
    const remotePct = visible.length ? Math.round((remoteCount / visible.length) * 100) : 0;
    const salaries = visible.map((j) => Number(j.salary_numeric || 0)).filter((v) => v > 0);
    const topSal = salaries.length ? Math.max(...salaries) : 0;
    const topSalFmt = topSal > 0 ? (topSal >= 1000 ? `${Math.round(topSal / 1000)}k` : String(topSal)) : "A combinar";

    const atsVal = state.profile?.ats_audit?.score ?? 0;
    const atsLvl = state.profile?.ats_audit?.level || "—";
    const atsBand = atsVal >= 85 ? "score-high" : atsVal >= 65 ? "score-mid" : "score-low";
    if (railAtsBadge) railAtsBadge.textContent = `${atsVal}`;
    const tracked = Object.values(state.tracker).map(normalizeKanbanStage);
    const applied = tracked.filter((s) => s && s !== "Salva").length;
    const interviews = tracked.filter((s) => s === "Entrevista" || s === "Teste técnico" || s === "Aprovado").length;
    const conv = applied ? Math.round((interviews / applied) * 100) : 0;

    execKpiStrip.innerHTML = `
      <div class="exec-kpi-card">
        <div class="exec-kpi-meta" style="flex:1;">
          <span class="exec-kpi-label">Oportunidades</span>
          <strong class="exec-kpi-value">${visible.length}</strong>
          <span class="exec-kpi-sub">${highCount} alta compatibilidade (≥75%)</span>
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
          <span class="exec-kpi-sub">Teto salarial: ${escapeHtml(topSalFmt)}</span>
        </div>
        <div class="exec-kpi-icon"><svg class="ui-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg></div>
      </div>
      <div class="exec-kpi-card">
        <div class="exec-kpi-meta">
          <span class="exec-kpi-label">Pipeline Kanban</span>
          <strong class="exec-kpi-value">${conv}%</strong>
          <span class="exec-kpi-sub">${tracked.length} rastreadas · ${interviews} entrevistas</span>
        </div>
        <div class="exec-kpi-icon"><svg class="ui-icon" viewBox="0 0 24 24"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg></div>
      </div>`;
    const kpiAtsBtn = document.getElementById("kpiAtsCardBtn");
    if (kpiAtsBtn) kpiAtsBtn.addEventListener("click", openImproveModal);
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
                return `
                  <div class="kanban-card" draggable="true" data-drag-job-id="${escapeHtml(j.id)}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                      <span class="kanban-card-title">${escapeHtml(j.title)}</span>
                      <span class="score-badge ${scoreClass(j.match_score)}" style="min-width:44px;padding:2px 6px;font-size:0.72rem;">${j.match_score}%</span>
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
                      <button type="button" class="btn btn-ghost btn-xs" data-kanban-move="${escapeHtml(j.id)}" data-kanban-stage="" title="Remover">✕</button>
                    </div>
                  </div>`;
              })
              .join("")
          : `<div class="kanban-empty">Sem vagas em "${st.label}". Arraste um cartão aqui.</div>`;
        return `<div class="kanban-col" data-stage="${st.key}"><div class="kanban-col-header"><span class="kanban-col-title">${st.label}</span><span class="kanban-col-count">${colJobs.length}</span></div>${cardsHtml}</div>`;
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
    if (idx >= 0) state.compareIds.splice(idx, 1);
    else {
      if (state.compareIds.length >= 3) {
        showToast("⚠️ Limite de 3 vagas para comparação simultânea.");
        return;
      }
      state.compareIds.push(jobId);
    }
    renderCompareDock();
    renderJobs();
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
        return `
          <div class="compare-col-card ${isWinner ? "winner" : ""}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                ${isWinner ? `<span class="pill matched" style="margin-bottom:6px;">🏆 Melhor Match</span><br/>` : ""}
                <strong style="font-size:0.96rem;color:var(--text-strong);">${escapeHtml(j.title)}</strong>
                <div class="hint">${escapeHtml(j.company)} · ${escapeHtml(j.source)}</div>
              </div>
              ${buildRadialGaugeHtml(j.match_score, scoreClass(j.match_score))}
            </div>
            <div class="compare-metric-row"><span>Modalidade</span><strong>${escapeHtml(j.modality)}</strong></div>
            <div class="compare-metric-row"><span>Localização</span><strong>${escapeHtml(j.location)}</strong></div>
            <div class="compare-metric-row"><span>Senioridade</span><strong>${escapeHtml(j.seniority)}</strong></div>
            <div class="compare-metric-row"><span>Salário</span><strong>${escapeHtml(j.salary || "A combinar")}</strong></div>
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

  function updateFilterUI() {
    if (activeFilterCount) {
      let count = 0;
      if (modalityFilter?.value) count++;
      if (jobSeniorityFilter?.value) count++;
      if (sourceFilter?.value && sourceFilter.value !== "all") count++;
      if (minScoreFilter?.value && minScoreFilter.value !== "0") count++;
      if (trackerFilter?.value) count++;
      if (excludeQueryInput?.value.trim()) count++;
      if (state.onlyWithSalary) count++;
      activeFilterCount.textContent = String(count);
      activeFilterCount.classList.toggle("hidden", count === 0);
    }
    const chipState = {
      remote: modalityFilter?.value === "Remoto",
      highMatch: minScoreFilter?.value === "75",
      hasSalary: Boolean(state.onlyWithSalary),
      companies: sourceFilter?.value === "companies",
      tracked: trackerFilter?.value === "any_tracked",
    };
    document.querySelectorAll("[data-quick-chip]").forEach((c) => c.classList.toggle("active", Boolean(chipState[c.dataset.quickChip])));
  }

  function renderJobs() {
    renderExecKpis();
    renderKanban();
    renderCompareDock();
    renderApplyBatchDock();
    updateFilterUI();
    renderActiveFilterPills();
    updateHeroLiveMetrics();
    refreshNotificationsBadge();
    const visibleJobs = getFilteredJobs();
    const liveTotal =
      (state.sources.company_sites_br || 0) +
      (state.sources.company_sites_global || 0) +
      (state.sources.remotive || 0) +
      (state.sources.arbeitnow || 0) +
      (state.sources.jobicy || 0) +
      (state.sources.remoteok || 0) +
      (state.sources.himalayas || 0) +
      (state.sources.weworkremotely || 0) +
      (state.sources.workingnomads || 0) +
      (state.sources.landingjobs || 0) +
      (state.sources.github_br || 0);
    const trackedCount = Object.keys(state.tracker).length;
    const modeLabel = state.sources.deep_search ? "Busca Profunda" : "APIs Ao Vivo";

    resultsSummary.innerHTML = `
      <span>Exibindo <strong>${visibleJobs.length}</strong> vaga(s) · Rastreadas: <strong>${trackedCount}</strong></span>
      <span>Base Brasil: ${state.sources.local_br || 0} · ${modeLabel}: ${liveTotal}</span>
    `;

    if (sourcesStrip) {
      const sourceLabels = [
        ["Empresas BR (Carreiras)", state.sources.company_sites_br],
        ["Empresas Globais (Carreiras)", state.sources.company_sites_global],
        ["Base Brasil", state.sources.local_br],
        ["GitHub BR", state.sources.github_br],
        ["Remotive", state.sources.remotive],
        ["Jobicy", state.sources.jobicy],
        ["Arbeitnow", state.sources.arbeitnow],
        ["RemoteOK", state.sources.remoteok],
        ["Working Nomads", state.sources.workingnomads],
        ["Landing.jobs", state.sources.landingjobs],
        ["Himalayas", state.sources.himalayas],
        ["We Work Remotely", state.sources.weworkremotely],
      ].filter(([, count]) => Number(count || 0) > 0);
      sourcesStrip.innerHTML = sourceLabels
        .map(([label, count]) => `<span class="source-chip">${escapeHtml(label)}: <strong>${count}</strong></span>`)
        .join("");
    }

    if (!visibleJobs.length) {
      jobsGrid.innerHTML = `
        <div class="empty-state">
          <p>Nenhuma vaga encontrada com os filtros atuais.</p>
          <p style="margin-top:6px;font-size:0.85rem;">Tente reduzir o match mínimo, limpar a busca ou adicionar mais habilidades no painel ao lado.</p>
        </div>`;
      return;
    }

    jobsGrid.innerHTML = visibleJobs
      .map((job) => {
        const currentStatus = normalizeKanbanStage(state.tracker[job.id] || "");
        const matchedHtml = (job.matched_skills || [])
          .slice(0, 4)
          .map((s) => `<span class="pill matched">✓ ${escapeHtml(s)}</span>`)
          .join("");
        const relatedHtml = (job.related_skills || [])
          .slice(0, 2)
          .map((s) => `<span class="pill related">≈ ${escapeHtml(s)}</span>`)
          .join("");
        const missingHtml = (job.missing_skills || [])
          .slice(0, 3)
          .map((s) => `<span class="pill missing">${escapeHtml(s)}</span>`)
          .join("");

        const isBookmarked = Boolean(currentStatus);
        const isCompared = state.compareIds.includes(job.id);
        const isApplySelected = state.applySelectedIds.includes(job.id);
        const bandCls = job.match_score >= 70 ? "band-high" : job.match_score >= 45 ? "band-mid" : "band-low";
        return `
          <article class="job-card ${bandCls} ${isCompared ? "is-compared" : ""} ${isApplySelected ? "is-apply-selected" : ""}">
            <div class="job-card-top">
              <div class="job-card-head-left">
                <div class="company-head-row">
                  ${buildCompanyAvatarHtml(job.company)}
                  <div style="min-width:0;flex:1;">
                    <span class="source-tag">${escapeHtml(job.source)}</span>
                    <h3 class="job-title"><button type="button" class="job-title-btn" data-detail-id="${escapeHtml(job.id)}">${escapeHtml(job.title)}</button></h3>
                    <div class="job-company">${escapeHtml(job.company)}</div>
                  </div>
                </div>
              </div>
              <div class="job-card-head-right">
                ${buildRadialGaugeHtml(job.match_score, scoreClass(job.match_score), "MATCH")}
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
              ${job.geo_label ? `<span>${escapeHtml(job.geo_label)}</span>` : ""}
              <span>${escapeHtml(job.location)}</span>
              <span>${escapeHtml(job.modality)}</span>
              <span>${escapeHtml(job.seniority)}</span>
              ${job.salary ? `<span class="tabular-num">${escapeHtml(job.salary)}</span>` : ""}
            </div>

            <p class="job-reason">${escapeHtml(job.match_reason)}</p>

            <div class="pill-list">
              ${matchedHtml}${relatedHtml}${missingHtml}
            </div>

            <div class="job-card-footer">
              <select class="select-input status-mini-select" data-status-id="${escapeHtml(job.id)}">
                <option value="" ${currentStatus === "" ? "selected" : ""}>Rastrear...</option>
                <option value="Salva" ${currentStatus === "Salva" ? "selected" : ""}>Salva</option>
                <option value="Candidatada" ${currentStatus === "Candidatada" ? "selected" : ""}>Candidatada</option>
                <option value="Em análise" ${currentStatus === "Em análise" ? "selected" : ""}>Em análise</option>
                <option value="Entrevista" ${currentStatus === "Entrevista" ? "selected" : ""}>Entrevista</option>
                <option value="Teste técnico" ${currentStatus === "Teste técnico" ? "selected" : ""}>Teste técnico</option>
                <option value="Aprovado" ${currentStatus === "Aprovado" ? "selected" : ""}>Aprovado</option>
                <option value="Reprovado" ${currentStatus === "Reprovado" ? "selected" : ""}>Reprovado</option>
              </select>
              <div class="card-actions-right">
                <button type="button" class="btn btn-secondary btn-small" data-detail-id="${escapeHtml(job.id)}">
                  Ver Detalhes
                </button>
                <a class="btn btn-primary btn-small" href="${escapeHtml(safeHttpUrl(job.url))}" target="_blank" rel="noopener noreferrer">
                  Candidatar ↗
                </a>
              </div>
            </div>
          </article>`;
      })
      .join("");
  }

  function renderBreakdownHtml(bd) {
    if (!bd) return "";
    const items = [
      ["Habilidades", bd.skills],
      ["Semântica TF-IDF", bd.semantic],
      ["Senioridade", bd.seniority],
      ["Afinidade de Cargo", bd.role],
    ];
    return items
      .map(
        ([label, val]) => `
        <div class="breakdown-item">
          <div class="breakdown-top"><span>${label}</span><strong>${val}%</strong></div>
          <div class="ats-bar-track" style="margin-bottom:0">
            <div class="ats-bar-fill" style="width:${val}%"></div>
          </div>
        </div>`
      )
      .join("");
  }

  function openJobModal(jobId) {
    const job = state.jobs.find((j) => j.id === jobId);
    if (!job) return;
    state.activeJob = job;

    modalSource.textContent = `${job.source} · ${job.match_score}% Match`;
    modalTitle.textContent = job.title;
    modalCompany.textContent = job.company;
    modalMeta.innerHTML = `
      <span>📍 ${escapeHtml(job.location)}</span>
      <span>💼 ${escapeHtml(job.modality)}</span>
      <span>🎯 ${escapeHtml(job.seniority)}</span>
      <span>💰 ${escapeHtml(job.salary || "A combinar")}</span>
    `;
    modalReason.textContent = job.match_reason;
    modalBreakdown.innerHTML = renderBreakdownHtml(job.score_breakdown);
    modalDescription.textContent = job.description || "Descrição não informada.";

    const matchedHtml = (job.matched_skills || []).map((s) => `<span class="pill matched">✓ ${escapeHtml(s)}</span>`).join("");
    const relatedHtml = (job.related_skills || []).map((s) => `<span class="pill related">≈ ${escapeHtml(s)} (relacionada)</span>`).join("");
    modalMatchedSkills.innerHTML = matchedHtml + relatedHtml || `<span class="pill missing">Nenhuma skill direta em comum</span>`;

    modalMissingSkills.innerHTML = (job.missing_skills || []).length
      ? job.missing_skills.map((s) => `<span class="pill missing">${escapeHtml(s)}</span>`).join("")
      : `<span class="pill matched">Você cobre todas as skills listadas!</span>`;

    modalPitch.textContent = job.pitch_suggestion || "";
    copyPitchBtn.textContent = "Copiar Mensagem";
    modalStatusSelect.value = normalizeKanbanStage(state.tracker[job.id] || "");
    modalApplyBtn.href = safeHttpUrl(job.url);

    // Reseta para aba Visão Geral
    document.querySelectorAll("[data-job-tab]").forEach((b) => {
      const isAct = b.dataset.jobTab === "overview";
      b.classList.toggle("active", isAct);
      b.setAttribute("aria-selected", String(isAct));
    });
    document.querySelectorAll("[data-job-panel]").forEach((p) => p.classList.toggle("hidden", p.dataset.jobPanel !== "overview"));

    if (modalTailorPanel) {
      const topMatched = (job.matched_skills || []).slice(0, 6).join(", ") || state.skills.slice(0, 5).join(", ");
      const tailoredDraft = [
        `RESUMO DIRECIONADO (${job.title} - ${job.company})`,
        `Profissional ${state.seniority} com foco em ${job.title} na ${job.company}. Experiência prática em ${topMatched}, orientada a métricas, escalabilidade e impacto no negócio.`,
        "",
        `COMPETÊNCIAS PRIORITÁRIAS`,
        [...(job.matched_skills || []), ...(job.related_skills || []), ...state.skills].filter((v, i, a) => a.indexOf(v) === i).slice(0, 12).join(" · "),
        "",
        state.resumeTextSnippet || "",
      ].join("\n").trim();
      modalTailorPanel.innerHTML = `
        <div class="pitch-box">
          <h4>✨ Currículo Direcionado para ${escapeHtml(job.title)} (${escapeHtml(job.company)})</h4>
          <textarea id="flaskTailoredText" class="resume-editor-textarea" style="min-height:210px;">${escapeHtml(tailoredDraft)}</textarea>
          <div class="studio-toolbar-row">
            <button type="button" class="btn btn-primary btn-small" id="flaskSendTailorToEditorBtn">📝 Abrir no Editor ATS</button>
            <button type="button" class="btn btn-secondary btn-small" id="flaskCopyTailorBtn">📋 Copiar</button>
          </div>
        </div>`;
      document.getElementById("flaskCopyTailorBtn")?.addEventListener("click", async () => {
        const val = document.getElementById("flaskTailoredText")?.value || "";
        try { await navigator.clipboard.writeText(val); showToast("📋 Currículo direcionado copiado!"); } catch {}
      });
      document.getElementById("flaskSendTailorToEditorBtn")?.addEventListener("click", () => {
        const val = document.getElementById("flaskTailoredText")?.value || "";
        closeModal();
        openImproveModal();
        if (atsResumeEditor) {
          atsResumeEditor.value = val;
          updateEditorStats(val);
          refreshImprovePlan(val, true);
        }
      });
    }

    if (modalOutreachPanel) {
      const q = encodeURIComponent(`recruiter OR "talent acquisition" "${job.company}"`);
      const qMgr = encodeURIComponent(`manager OR head OR lead "${job.company}"`);
      const qEmp = encodeURIComponent(job.company);
      const note = `Olá! Vi a vaga de ${job.title} na ${job.company}. Atuo como ${state.seniority} com ${(job.matched_skills || state.skills).slice(0, 3).join(", ")} e adoraria trocar uma ideia sobre como posso contribuir.`;
      const refTpl = `Olá! Tudo bem? Vi a vaga aberta de ${job.title} na ${job.company} e notei que você atua aí. Tenho experiência como ${state.seniority} com ${(job.matched_skills || state.skills).slice(0, 3).join(", ")}. Você teria 2 min para comentar sobre o time ou quem lidera essa contratação?`;
      modalOutreachPanel.innerHTML = `
        <div class="pitch-box">
          <h4>🤝 Abordagem Direta ao Recrutador</h4>
          <p>${escapeHtml(note.slice(0, 295))}</p>
          <div class="studio-toolbar-row">
            <a href="https://www.linkedin.com/search/results/people/?keywords=${q}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-small">🔎 Tech Recruiters ↗</a>
            <button type="button" class="btn btn-secondary btn-small" id="flaskCopyOutreachBtn">📋 Copiar Nota</button>
          </div>
        </div>
        <div class="pitch-box">
          <h4>🧭 Caminhos Quentes &amp; Indicação (Warm Path)</h4>
          <p>${escapeHtml(refTpl)}</p>
          <div class="studio-toolbar-row">
            <a href="https://www.linkedin.com/search/results/people/?keywords=${qMgr}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-xs">🧭 Hiring Managers ↗</a>
            <a href="https://www.linkedin.com/search/results/people/?keywords=${qEmp}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-xs">🤝 Pessoas na Empresa ↗</a>
            <button type="button" class="btn btn-primary btn-xs" id="flaskCopyRefBtn">📋 Copiar Pedido de Indicação</button>
          </div>
        </div>`;
      document.getElementById("flaskCopyOutreachBtn")?.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(note.slice(0, 295)); showToast("✓ Nota de conexão copiada!"); } catch {}
      });
      document.getElementById("flaskCopyRefBtn")?.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(refTpl); showToast("🤝 Mensagem de indicação copiada!"); } catch {}
      });
    }

    if (modalCoverLetterPanel) {
      modalCoverLetterPanel.innerHTML = `
        <div class="pitch-box">
          <h4>✉️ Carta de Apresentação Coesa (Motor IA Backend)</h4>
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
              <option value="pt">🇧🇷 Português</option>
              <option value="en">🇺🇸 English</option>
              <option value="es">🇪🇸 Español</option>
            </select>
          </div>
          <textarea id="modalCoverLetterText" class="resume-editor-textarea" style="min-height:220px;">Gerando carta sob medida...</textarea>
          <div class="studio-toolbar-row">
            <button type="button" class="btn btn-primary btn-small" id="copyCoverLetterBtn">📋 Copiar Carta</button>
            <button type="button" class="btn btn-secondary btn-small" id="dlCoverLetterTxtBtn">⬇ Baixar .TXT</button>
          </div>
        </div>`;
      const fetchCover = async () => {
        const candName = (state.resumeTextSnippet.split(/\r?\n/)[0] || "Profissional").split("-")[0].trim().slice(0, 60);
        try {
          const r = await fetch("/api/copilot/cover-letter", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              candidate_name: candName,
              seniority: state.seniority,
              skills: job.matched_skills?.length ? job.matched_skills : state.skills,
              job_title: job.title,
              company: job.company,
              job_description: job.description || "",
              tone: document.getElementById("clToneSel")?.value || "executivo",
              length: document.getElementById("clLenSel")?.value || "media",
              lang: document.getElementById("clLangSel")?.value || "pt",
            }),
          });
          const d = await r.json();
          if (!state.activeJob || state.activeJob.id !== job.id) return;
          const ta = document.getElementById("modalCoverLetterText");
          if (ta && d.cover_letter) ta.value = d.cover_letter;
        } catch {}
      };
      fetchCover();
      ["clToneSel", "clLenSel", "clLangSel"].forEach((id) => document.getElementById(id)?.addEventListener("change", fetchCover));
      document.getElementById("copyCoverLetterBtn")?.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(document.getElementById("modalCoverLetterText")?.value || ""); showToast("✉️ Carta copiada!"); } catch {}
      });
      document.getElementById("dlCoverLetterTxtBtn")?.addEventListener("click", () => {
        const val = document.getElementById("modalCoverLetterText")?.value || "";
        downloadBlob(new Blob([val], { type: "text/plain;charset=utf-8;" }), "carta_apresentacao.txt");
      });
    }

    if (modalCopilotPanel) {
      const savedNote = state.jobNotes[job.id] || "";
      const moveHistory = Array.isArray(state.trackerHistory[job.id]) ? state.trackerHistory[job.id] : [];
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
            <strong>📝 Notas CRM desta Vaga (Visíveis no Kanban)</strong>
            <button type="button" class="btn btn-primary btn-xs" id="saveJobNoteBtn">💾 Salvar Nota</button>
          </div>
          <textarea id="modalJobNoteInput" class="textarea-input" rows="2" placeholder="Ex: Entrevista dia 15 · Contato RH · Faixa salarial discutida...">${escapeHtml(savedNote)}</textarea>
        </div>
        ${historyHtml}
        <h4>⚡ Respostas Prontas para Formulários (Simplify-Style)</h4>
        <div id="flaskQaBankBox" class="emp-panel"><span class="hint">Carregando respostas personalizadas...</span></div>`;
      document.getElementById("saveJobNoteBtn")?.addEventListener("click", () => {
        const v = document.getElementById("modalJobNoteInput")?.value?.trim() || "";
        if (v) state.jobNotes[job.id] = v;
        else delete state.jobNotes[job.id];
        localStorage.setItem("vagamatch_job_notes", JSON.stringify(state.jobNotes));
        renderKanban();
        showToast("📝 Nota CRM salva!");
      });
      fetch("/api/copilot/application-qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_title: job.title,
          company: job.company,
          seniority: state.seniority,
          skills: job.matched_skills?.length ? job.matched_skills : state.skills,
          salary_script: state.vault?.salaryExpect || "",
        }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (!state.activeJob || state.activeJob.id !== job.id) return;
          const box = document.getElementById("flaskQaBankBox");
          if (!box || !Array.isArray(d.qa_bank)) return;
          box.innerHTML = d.qa_bank
            .map(
              (qa, i) => `
            <div class="qa-card">
              <div class="qa-card-head">
                <strong>${escapeHtml(qa.question)}</strong>
                <button type="button" class="btn btn-secondary btn-xs" data-f-copy-qa="${i}">📋 Copiar</button>
              </div>
              <p>${escapeHtml(qa.answer)}</p>
            </div>`
            )
            .join("");
          box.querySelectorAll("[data-f-copy-qa]").forEach((btn) => {
            btn.addEventListener("click", async () => {
              const ans = d.qa_bank[Number(btn.getAttribute("data-f-copy-qa"))]?.answer || "";
              try { await navigator.clipboard.writeText(ans); btn.textContent = "✓ Copiado"; setTimeout(() => { btn.textContent = "📋 Copiar"; }, 1400); } catch {}
            });
          });
        })
        .catch(() => {
          const box = document.getElementById("flaskQaBankBox");
          if (box && state.activeJob && state.activeJob.id === job.id) {
            box.innerHTML = `<span class="hint">Não foi possível carregar as respostas rápidas agora.</span>`;
          }
        });
    }

    if (modalInterviewPanel) {
      modalInterviewPanel.innerHTML = `<div class="pitch-box"><span class="hint">Montando simulador de entrevista para ${escapeHtml(job.title)}...</span></div>`;
      fetch("/api/copilot/interview-prep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_title: job.title,
          company: job.company,
          seniority: state.seniority,
          matched_skills: job.matched_skills || state.skills,
          missing_skills: job.missing_skills || [],
        }),
      })
        .then((r) => r.json())
        .then((sim) => {
          if (!state.activeJob || state.activeJob.id !== job.id || !sim || !Array.isArray(sim.questions)) return;
          modalInterviewPanel.innerHTML = `
            <div class="emp-panel">
              <div class="pitch-box">
                <strong>Simulador de entrevista para ${escapeHtml(job.title)} (${escapeHtml(job.company)})</strong>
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
                  <ul class="adapt-list">${(sim.smart_questions_to_ask || []).map((s) => `<li><span class="adapt-dot"></span><span>${escapeHtml(s)}</span></li>`).join("")}</ul>
                </div>
                <div class="pitch-box">
                  <strong>Armadilhas a evitar nesta vaga</strong>
                  <ul class="adapt-list">${(sim.red_flags_to_avoid || []).map((s) => `<li><span class="adapt-dot" style="background:var(--warning);"></span><span>${escapeHtml(s)}</span></li>`).join("")}</ul>
                </div>
              </div>
            </div>`;
        })
        .catch(() => {
          if (state.activeJob && state.activeJob.id === job.id) {
            modalInterviewPanel.innerHTML = `<div class="pitch-box"><span class="hint">Não foi possível carregar o simulador de entrevista agora. Tente novamente.</span></div>`;
          }
        });
    }

    jobModal.classList.remove("hidden");
  }

  function closeModal() {
    jobModal.classList.add("hidden");
    state.activeJob = null;
  }

  function exportJobsCsv() {
    const rows = getFilteredJobs();
    if (!rows.length) return;
    const headers = ["Titulo", "Empresa", "Match%", "Modalidade", "Senioridade", "Salario", "Status", "Fonte", "URL"];
    const csvLines = [headers.join(";")];
    for (const j of rows) {
      const vals = [
        j.title,
        j.company,
        j.match_score,
        j.modality,
        j.seniority,
        j.salary || "",
        state.tracker[j.id] || "",
        j.source,
        j.url,
      ].map((v) => `"${String(v).replaceAll('"', '""')}"`);
      csvLines.push(vals.join(";"));
    }
    const blob = new Blob(["\uFEFF" + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vagapulse_ai_vagas.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function runCustomComparison() {
    const desc = compareDescInput.value.trim();
    if (desc.length < 20) {
      compareResult.classList.remove("hidden");
      compareResult.innerHTML = `<span style="color:#fca5a5;">Cole uma descrição de vaga com pelo menos 20 caracteres.</span>`;
      return;
    }
    compareResult.classList.remove("hidden");
    compareResult.innerHTML = `<span>Calculando compatibilidade ATS...</span>`;
    try {
      const resp = await fetch("/api/compare-job", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_title: compareTitleInput.value.trim() || "Vaga Personalizada",
          job_description: desc,
          skills: state.skills,
          seniority: state.seniority,
          resume_text: state.resumeTextSnippet,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Erro na comparação.");

      const c = data.comparison;
      const compareMatchedHtml = (c.matched_skills || [])
        .map((s) => `<span class="pill matched">✓ ${escapeHtml(s)}</span>`)
        .join("");
      const compareRelatedHtml = (c.related_skills || [])
        .map((s) => `<span class="pill related">≈ ${escapeHtml(s)}</span>`)
        .join("");
      const compareMissingHtml = (c.missing_skills || []).length
        ? c.missing_skills.map((s) => `<span class="pill missing">${escapeHtml(s)}</span>`).join("")
        : '<span class="pill matched">Nenhuma lacuna detectada!</span>';
      const compareTipsHtml = (c.optimization_tips || [])
        .map((t) => `<li><span>💡</span><span>${escapeHtml(t)}</span></li>`)
        .join("");

      const mandatoryHtml = (c.mandatory_skills || []).length
        ? c.mandatory_skills.map((s) => `<span class="pill role">${escapeHtml(s)}</span>`).join("")
        : `<span class="hint">—</span>`;
      const niceHtml = (c.nice_to_have_skills || []).length
        ? c.nice_to_have_skills.map((s) => `<span class="pill">${escapeHtml(s)}</span>`).join("")
        : `<span class="hint">Nenhum diferencial separado detectado</span>`;

      compareResult.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div>
            <strong>${escapeHtml(c.title)}</strong>
            ${c.interview_likelihood ? `<div class="hint">Probabilidade estimada de entrevista: <strong>${c.interview_likelihood}%</strong> · ${escapeHtml(c.application_priority || "")}</div>` : ""}
          </div>
          <span class="score-badge ${scoreClass(c.match_score)}">${c.match_score}% MATCH</span>
        </div>
        <div class="breakdown-grid">${renderBreakdownHtml(c.score_breakdown)}</div>
        <div class="studio-grid-2">
          <div><span class="meta-label">Requisitos principais</span><div class="pill-list">${mandatoryHtml}</div></div>
          <div><span class="meta-label">Diferenciais detectados</span><div class="pill-list">${niceHtml}</div></div>
        </div>
        <div>
          <span class="meta-label">Skills Compatíveis &amp; Relacionadas</span>
          <div class="pill-list">
            ${compareMatchedHtml}
            ${compareRelatedHtml}
          </div>
        </div>
        <div>
          <span class="meta-label">Skills Faltantes</span>
          <div class="pill-list">
            ${compareMissingHtml}
          </div>
        </div>
        <div>
          <span class="meta-label">Dicas de Otimização ATS</span>
          <ul class="ats-checks" style="margin-top:6px;">
            ${compareTipsHtml}
          </ul>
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
    } catch (err) {
      compareResult.innerHTML = `<span style="color:#fca5a5;">${escapeHtml(err.message)}</span>`;
    }
  }

  // Upload events
  chooseFileBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    pdfInput.click();
  });

  sampleBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    analyzeUpload({ useSample: true });
  });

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

  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragover");
  });

  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove("dragover");
    globalDragDepth = 0;
    globalDropOverlay?.classList.add("hidden");
    const file = e.dataTransfer?.files?.[0];
    const ok = file && (window.VagaPulseUI ? window.VagaPulseUI.isSupportedResumeFile(file) : /\.(pdf|docx)$/i.test(file.name));
    if (ok) analyzeUpload({ file });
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
    sourceFilter.value = "all";
    minScoreFilter.value = "0";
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

  // Profile editing events
  skillsList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-skill]");
    if (!btn) return;
    const skill = btn.getAttribute("data-remove-skill");
    state.skills = state.skills.filter((s) => s !== skill);
    renderSkills();
    triggerResearch(true);
  });

  skillGapList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-add-gap]");
    if (!btn) return;
    const skill = btn.getAttribute("data-add-gap");
    if (!state.skills.some((s) => s.toLowerCase() === skill.toLowerCase())) {
      state.skills.push(skill);
      renderSkills();
      triggerResearch(true);
    }
  });

  function addSkillFromInput() {
    const value = newSkillInput.value.trim();
    if (!value) return;
    if (!state.skills.some((s) => s.toLowerCase() === value.toLowerCase())) {
      state.skills.push(value);
      renderSkills();
      triggerResearch(true);
    }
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
    triggerResearch(true);
  });

  // Filter events
  queryInput.addEventListener("input", () => triggerResearch(false));
  modalityFilter.addEventListener("change", () => triggerResearch(true));
  jobSeniorityFilter.addEventListener("change", () => triggerResearch(true));
  sourceFilter.addEventListener("change", () => triggerResearch(true));
  minScoreFilter.addEventListener("change", () => triggerResearch(true));
  sortFilter.addEventListener("change", () => triggerResearch(true));
  trackerFilter.addEventListener("change", renderJobs);
  if (clearFiltersBtn) {
    clearFiltersBtn.addEventListener("click", () => {
      queryInput.value = "";
      modalityFilter.value = "";
      jobSeniorityFilter.value = "";
      sourceFilter.value = "all";
      minScoreFilter.value = "0";
      sortFilter.value = "match";
      trackerFilter.value = "";
      if (excludeQueryInput) excludeQueryInput.value = "";
      state.onlyWithSalary = false;
      triggerResearch(true);
      showToast("Filtros limpos");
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
      triggerResearch(true);
    });
  }

  // Job card actions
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
    }
  });

  jobsGrid.addEventListener("change", (e) => {
    const sel = e.target.closest("[data-status-id]");
    if (sel) {
      setJobStatus(sel.getAttribute("data-status-id"), sel.value);
    }
  });

  // Job modal events
  closeModalBtn.addEventListener("click", closeModal);
  jobModal.addEventListener("click", (e) => {
    if (e.target === jobModal) closeModal();
  });
  modalStatusSelect.addEventListener("change", () => {
    if (state.activeJob) {
      setJobStatus(state.activeJob.id, modalStatusSelect.value);
    }
  });
  if (modalAdaptApplyBtn) {
    modalAdaptApplyBtn.addEventListener("click", () => {
      if (!state.activeJob) return;
      const job = state.activeJob;
      closeModal();
      openBatchApplyRunnerForJobs([job]);
    });
  }
  copyPitchBtn.addEventListener("click", async () => {
    if (!modalPitch.textContent) return;
    try {
      await navigator.clipboard.writeText(modalPitch.textContent);
      copyPitchBtn.textContent = "✓ Copiado!";
    } catch {
      copyPitchBtn.textContent = "Selecione e copie o texto";
    }
  });

  function updateEditorStats(text) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean).length;
    if (editorWordCount) editorWordCount.textContent = `${words} palavra(s) · ${String(text || "").length} caracteres`;
  }

  async function refreshImprovePlan(text, reparse = true) {
    if (!state.profile) return;
    if (editorSyncStatus) editorSyncStatus.textContent = "Recalculando diagnóstico ATS...";
    try {
      const resp = await fetch("/api/improve-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resume_text: text,
          reparse,
          pages: state.profile.pages,
          word_count: state.profile.word_count,
          skills: state.skills,
          suggested_roles: state.profile.suggested_roles || [],
          seniority: state.seniority,
          email: state.profile.email,
          phone: state.profile.phone,
          linkedin: state.profile.linkedin,
          github: state.profile.github,
          skill_gaps: state.skillGaps || [],
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Erro ao gerar plano ATS.");
      latestAtsPlan = data.improvement_plan;
      renderImprovementPlan(latestAtsPlan);
      if (editorSyncStatus) editorSyncStatus.textContent = "Diagnóstico ATS atualizado em tempo real";
    } catch (err) {
      improveBody.innerHTML = `<span style="color:#fca5a5;">${escapeHtml(err.message)}</span>`;
      if (editorSyncStatus) editorSyncStatus.textContent = "Erro ao atualizar diagnóstico";
    }
  }

  async function openImproveModal() {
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
    improveBody.innerHTML = `<span>Analisando seu currículo para montar o checklist de melhorias ATS...</span>`;
    await refreshImprovePlan(state.resumeTextSnippet, false);
  }

  function applyQuickAutoFixes() {
    if (!atsResumeEditor) return;
    let txt = atsResumeEditor.value;
    // 1. Remove colchete solto antes de telefone e formata (DD) 9XXXX-XXXX
    txt = txt.replace(/\[(\d{2})(\d{5})(\d{4})\b/g, "($1) $2-$3");
    txt = txt.replace(/\b(\d{2})(\d{5})(\d{4})\b/g, "($1) $2-$3");
    // 2. Corrige marcadores duplicados (• • ou * * ou - -)
    txt = txt.replace(/([•\*\-])\s*[•\*\-]\s+/g, "$1 ");
    // 3. Limpa espaços extras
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
      showToast("Permita pop-ups no navegador para imprimir/salvar o PDF.");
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

  function renderImprovementPlan(plan) {
    if (editorLiveScore) {
      editorLiveScore.textContent = `ATS: ${plan.current_score}/100 (${plan.current_level}) ➜ Meta: ${plan.projected_score}/100`;
      editorLiveScore.className = "editor-score-pill " + (plan.current_score >= 85 ? "score-high" : plan.current_score >= 65 ? "score-mid" : "score-low");
    }

    const prioClass = (p) => (p === "Alta" ? "prio-high" : p === "Média" ? "prio-mid" : "prio-low");
    const modsHtml = (plan.modifications || [])
      .map((m, idx) => {
        const foundHtml = (m.found_items || []).length
          ? `<div class="pill-list" style="margin:6px 0;">${m.found_items
              .map(
                (it) =>
                  `<button type="button" class="pill missing jump-item" data-jump-text="${escapeHtml(it)}" title="Clique para localizar este trecho no editor">🔍 ${escapeHtml(it)}</button>`
              )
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
        <div>
          <span class="meta-label">Score ATS Atual</span>
          <div class="improve-score-val">${plan.current_score}/100 <small>(${escapeHtml(plan.current_level)})</small></div>
        </div>
        <div class="improve-arrow">➜</div>
        <div>
          <span class="meta-label">Projetado</span>
          <div class="improve-score-val projected">${plan.projected_score}/100</div>
        </div>
        <div>
          <span class="meta-label">Melhorias</span>
          <div class="improve-score-val">${plan.total_modifications}</div>
        </div>
      </div>

      <h4>Melhorias Necessárias para Atender ATS</h4>
      <div class="mod-list">${modsHtml}</div>
    `;
  }

  // Compare modal events
  openCompareBtn.addEventListener("click", () => {
    compareModal.classList.remove("hidden");
  });
  closeCompareBtn.addEventListener("click", () => {
    compareModal.classList.add("hidden");
  });
  compareModal.addEventListener("click", (e) => {
    if (e.target === compareModal) compareModal.classList.add("hidden");
  });
  runCompareBtn.addEventListener("click", runCustomComparison);

  // Improve ATS Editor modal events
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
      }, 450);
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
      const haystack = atsResumeEditor.value;
      const pos = haystack.toLowerCase().indexOf(needle.toLowerCase());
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
    applyEditedResumeBtn.addEventListener("click", () => {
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
      triggerResearch(true);
      showToast("Currículo editado aplicado à busca de vagas!");
    });
  }

  // =========================================================================
  // Extreme 3.0 Flask Modules: Theme, Upload Tabs, Kanban, Compare Matrix,
  // Command Palette, Cyber Defense, LinkedIn CV Builder & Employability AI
  // =========================================================================
  function getCsrfToken() {
    const m = document.cookie.match(/(?:^|;\s*)vp_csrf=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : "";
  }
  async function secureApiFetch(url, options = {}) {
    const isForm = options.body instanceof FormData;
    const headers = {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      "X-Requested-With": "XMLHttpRequest",
      ...(getCsrfToken() ? { "X-CSRF-Token": getCsrfToken() } : {}),
      ...(options.headers || {}),
    };
    return fetch(url, { credentials: "same-origin", ...options, headers });
  }
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Theme Toggle
  const SUN_SVG = `<svg class="ui-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
  const MOON_SVG = `<svg class="ui-icon" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
  function applyTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("vagapulse_theme", next); } catch {}
    if (themeToggleBtn) themeToggleBtn.innerHTML = next === "light" ? MOON_SVG : SUN_SVG;
  }
  try { applyTheme(localStorage.getItem("vagapulse_theme") || "dark"); } catch { applyTheme("dark"); }
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
      applyTheme((document.documentElement.getAttribute("data-theme") || "dark") === "light" ? "dark" : "light");
    });
  }
  if (mobileMenuBtn && topbarMeta) {
    mobileMenuBtn.addEventListener("click", () => {
      const open = topbarMeta.classList.toggle("open");
      mobileMenuBtn.setAttribute("aria-expanded", String(open));
    });
  }

  // Upload Mode Tabs + Paste Text
  document.querySelectorAll("[data-upload-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.uploadMode;
      document.querySelectorAll("[data-upload-mode]").forEach((b) => {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-selected", String(b === btn));
      });
      if (pdfUploadPane) pdfUploadPane.classList.toggle("hidden", mode !== "pdf");
      if (textUploadPane) textUploadPane.classList.toggle("hidden", mode !== "text");
    });
  });
  if (fillSampleTextBtn && pasteResumeInput) {
    fillSampleTextBtn.addEventListener("click", () => {
      pasteResumeInput.value = [
        "MARIANA SILVA - DESENVOLVEDORA FULL STACK PLENO",
        "Email: mariana.silva@exemplo.com.br | Tel: (11) 98765-4321 | linkedin.com/in/marianasilva",
        "Sao Paulo - SP | Disponivel para Remoto e Hibrido",
        "",
        "RESUMO PROFISSIONAL",
        "Desenvolvedora Full Stack com 4 anos de experiencia em Python, FastAPI, Django, React, TypeScript, PostgreSQL, Docker e AWS.",
        "",
        "EXPERIENCIA PROFISSIONAL",
        "Desenvolvedora Full Stack Pleno - TechBrasil Solucoes (2022 - 2026)",
        "- Desenvolveu APIs REST em Python (FastAPI) atendendo 80 mil usuarios.",
        "- Otimizou consultas PostgreSQL e cache Redis, reduzindo latencia em 42%.",
        "- Automatizou pipelines CI/CD com GitHub Actions, Docker e AWS.",
        "",
        "FORMACAO ACADEMICA",
        "Bacharelado em Ciencia da Computacao (2018 - 2022)",
        "IDIOMAS: Portugues (Nativo) | Ingles (Avancado)",
      ].join("\n");
      showToast("✨ Currículo de exemplo preenchido!");
    });
  }
  if (analyzePastedTextBtn && pasteResumeInput) {
    analyzePastedTextBtn.addEventListener("click", () => {
      const txt = pasteResumeInput.value.trim();
      if (txt.length < 25) { showError("Cole pelo menos 25 caracteres do seu currículo."); return; }
      analyzeUpload({ rawTextOverride: txt });
    });
  }

  // Home Feed Chips & Job Modal Tabs
  document.querySelectorAll("[data-home-filter]").forEach((chip) => {
    chip.addEventListener("click", () => {
      state.homeFilter = chip.dataset.homeFilter || "all";
      document.querySelectorAll("[data-home-filter]").forEach((c) => c.classList.toggle("active", c === chip));
      renderHomeFilteredCards();
    });
  });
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

  // Smart Filter Studio + View Switcher
  if (toggleAdvFiltersBtn && advancedFiltersDrawer) {
    toggleAdvFiltersBtn.addEventListener("click", () => {
      const hidden = advancedFiltersDrawer.classList.toggle("hidden");
      toggleAdvFiltersBtn.setAttribute("aria-expanded", String(!hidden));
    });
  }
  document.querySelectorAll("[data-quick-chip]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const k = chip.dataset.quickChip;
      if (k === "remote" && modalityFilter) modalityFilter.value = modalityFilter.value === "Remoto" ? "" : "Remoto";
      if (k === "highMatch" && minScoreFilter) minScoreFilter.value = minScoreFilter.value === "75" ? "0" : "75";
      if (k === "hasSalary") {
        state.onlyWithSalary = !state.onlyWithSalary;
        renderJobs();
        return;
      }
      if (k === "companies" && sourceFilter) sourceFilter.value = sourceFilter.value === "companies" ? "all" : "companies";
      if (k === "tracked" && trackerFilter) {
        trackerFilter.value = trackerFilter.value === "any_tracked" ? "" : "any_tracked";
        renderJobs();
        return;
      }
      triggerResearch(true);
    });
  });

  function setViewMode(mode) {
    state.viewMode = mode === "kanban" ? "kanban" : mode === "list" ? "list" : "grid";
    document.querySelectorAll("[data-view-mode]").forEach((b) => b.classList.toggle("active", b.dataset.viewMode === state.viewMode));
    const isKanban = state.viewMode === "kanban";
    if (jobsGrid) {
      jobsGrid.classList.toggle("hidden", isKanban);
      jobsGrid.classList.toggle("view-list", state.viewMode === "list");
    }
    if (kanbanBoard) kanbanBoard.classList.toggle("hidden", !isKanban);
    if (isKanban) renderKanban();
  }
  document.querySelectorAll("[data-view-mode]").forEach((btn) => btn.addEventListener("click", () => setViewMode(btn.dataset.viewMode)));
  if (kanbanBoard) {
    let draggedJobId = null;
    kanbanBoard.addEventListener("click", (e) => {
      if (e.target.closest("#exportKanbanCsvBtn")) { exportKanbanCsv(); return; }
      const det = e.target.closest("[data-detail-id]");
      if (det) { openJobModal(det.getAttribute("data-detail-id")); return; }
      const mv = e.target.closest("[data-kanban-move]");
      if (mv) { setJobStatus(mv.getAttribute("data-kanban-move"), mv.getAttribute("data-kanban-stage")); showToast("Pipeline Kanban atualizado."); }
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
      if (e.dataTransfer) { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", draggedJobId); }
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
      if (jobId && stage) { setJobStatus(jobId, stage); showToast(`Vaga movida para "${stage}".`); }
      draggedJobId = null;
    });
  }

  // Compare Dock & Matrix
  if (compareDockChips) {
    compareDockChips.addEventListener("click", (e) => {
      const rm = e.target.closest("[data-remove-compare]");
      if (rm) toggleCompareJob(rm.getAttribute("data-remove-compare"));
    });
  }
  if (openCompareMatrixBtn) openCompareMatrixBtn.addEventListener("click", openCompareMatrixModal);
  if (clearCompareDockBtn) clearCompareDockBtn.addEventListener("click", () => { state.compareIds = []; renderCompareDock(); renderJobs(); });
  if (closeCompareMatrixBtn && compareMatrixModal) {
    closeCompareMatrixBtn.addEventListener("click", () => compareMatrixModal.classList.add("hidden"));
    compareMatrixModal.addEventListener("click", (e) => { if (e.target === compareMatrixModal) compareMatrixModal.classList.add("hidden"); });
  }

  // Cyber Defense Command Center (/api/security/dashboard & /api/security/sca)
  async function loadSecurityDashboard() {
    if (!securityMetricsGrid || !securityIncidentsList) return;
    securityMetricsGrid.innerHTML = `<div class="metric-tile"><span>Status</span><strong>Carregando...</strong></div>`;
    try {
      const resp = await fetch("/api/security/dashboard");
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Acesso restrito ao painel de segurança.");
      const chainValid = data.forensic_chain?.valid !== false;
      securityMetricsGrid.innerHTML = `
        <div class="metric-tile"><span>Defesa AI</span><strong style="color:var(--success);">Ativa</strong></div>
        <div class="metric-tile"><span>Total Eventos</span><strong>${data.total_events ?? 0}</strong></div>
        <div class="metric-tile"><span>Bloqueios</span><strong style="color:var(--danger);">${data.blocked_events ?? 0}</strong></div>
        <div class="metric-tile"><span>Cadeia Forense</span><strong style="color:${chainValid ? "var(--success)" : "var(--danger)"};">${chainValid ? "Íntegra ✓" : "Alerta"}</strong></div>
      `;
      const recent = (data.recent_events || []).slice(-10).reverse();
      securityIncidentsList.innerHTML = recent.length
        ? recent.map((ev) => `<div class="sec-incident-row"><div><strong>${escapeHtml((ev.categories || []).join(", ") || ev.event_type || "Evento")}</strong><div class="hint">${escapeHtml(ev.path || "/")} · IP ${escapeHtml(ev.ip || "—")}</div></div><span class="prio-badge ${ev.blocked ? "prio-high" : "prio-mid"}">Risco ${ev.risk_score ?? 0}</span></div>`).join("")
        : `<div class="empty-state" style="padding:18px;">✅ Nenhum incidente crítico registrado.</div>`;
    } catch (err) {
      securityMetricsGrid.innerHTML = `<div class="status-callout">${escapeHtml(err.message)}</div>`;
      securityIncidentsList.innerHTML = "";
    }
  }
  if (securityGuardBtn && securityModal) {
    securityGuardBtn.addEventListener("click", () => { securityModal.classList.remove("hidden"); loadSecurityDashboard(); });
    closeSecurityModalBtn?.addEventListener("click", () => securityModal.classList.add("hidden"));
    securityModal.addEventListener("click", (e) => { if (e.target === securityModal) securityModal.classList.add("hidden"); });
    refreshSecurityBtn?.addEventListener("click", loadSecurityDashboard);
    runScaScanBtn?.addEventListener("click", async () => {
      if (!securityScaBox) return;
      securityScaBox.classList.remove("hidden");
      securityScaBox.textContent = "Executando scanner SCA / SBOM de dependências...";
      try {
        const r = await fetch("/api/security/sca");
        const d = await r.json();
        securityScaBox.innerHTML = `<strong>📦 Scanner SCA/SBOM:</strong> ${d.total_packages ?? 0} pacotes inventariados · Alertas: <strong>${(d.findings || []).length}</strong>`;
      } catch {
        securityScaBox.textContent = "Não foi possível consultar o scanner SCA.";
      }
    });
  }

  // LinkedIn & Smart CV Builder (/api/cv/*)
  if (linkedinCvBtn && linkedinCvModal) {
    linkedinCvBtn.addEventListener("click", async () => {
      linkedinCvModal.classList.remove("hidden");
      try { await fetch("/api/linkedin/config"); } catch {}
      if (state.profile) {
        const sk = document.getElementById("liSkillsInput");
        if (sk && !sk.value) sk.value = state.skills.join(", ");
        const em = document.getElementById("liEmailInput");
        if (em && !em.value && state.profile.email) em.value = state.profile.email;
      }
    });
    closeLinkedinCvBtn?.addEventListener("click", () => linkedinCvModal.classList.add("hidden"));
    linkedinCvModal.addEventListener("click", (e) => { if (e.target === linkedinCvModal) linkedinCvModal.classList.add("hidden"); });

    document.getElementById("liGenerateCvBtn")?.addEventListener("click", async () => {
      const msgBox = document.getElementById("liConnectionMessage");
      const preview = document.getElementById("liCvPreview");
      const manual = {
        name: document.getElementById("liNameInput")?.value?.trim() || "Profissional",
        headline: document.getElementById("liHeadlineInput")?.value?.trim() || state.seniority,
        email: document.getElementById("liEmailInput")?.value?.trim() || "",
        summary: document.getElementById("liSummaryInput")?.value?.trim() || "",
        technical_skills: (document.getElementById("liSkillsInput")?.value || "").split(",").map((s) => s.trim()).filter(Boolean),
        experiences: (document.getElementById("liExpInput")?.value || "").split(/\n/).filter(Boolean).map((line) => ({ role: line, company: "Histórico", responsibilities: line })),
        education: (document.getElementById("liEduInput")?.value || "").split(/\n/).filter(Boolean),
      };
      const targetJob = document.getElementById("liTargetJobInput")?.value?.trim() || "";
      try {
        const r = await secureApiFetch("/api/cv/generate", {
          method: "POST",
          body: JSON.stringify({
            manual_data: manual,
            template: document.getElementById("liTemplateSelect")?.value || "complete",
            language: document.getElementById("liLanguageSelect")?.value || "pt",
            job_context: targetJob ? { title: "Vaga Alvo", description: targetJob } : null,
          }),
        });
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Erro ao gerar currículo.");
        if (preview) preview.value = data.generated?.content_text || "";
        if (msgBox) { msgBox.classList.remove("hidden"); msgBox.textContent = `✅ Currículo ATS gerado com sucesso! Score estimado: ${data.generated?.ats_score ?? "—"}/100`; }
      } catch (err) {
        if (msgBox) { msgBox.classList.remove("hidden"); msgBox.textContent = `⚠️ ${err.message}`; }
      }
    });

    const exportCvFormat = async (fmt, ext) => {
      const text = document.getElementById("liCvPreview")?.value || "";
      if (!text.trim()) { showToast("Gere um currículo antes de exportar."); return; }
      if (fmt === "txt") { downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8;" }), `curriculo_ats.${ext}`); return; }
      const r = await secureApiFetch("/api/cv/export", { method: "POST", body: JSON.stringify({ content_text: text, format: fmt }) });
      if (r.ok) downloadBlob(await r.blob(), `curriculo_vagapulse_ats.${ext}`);
      else showToast("Erro ao exportar documento.");
    };
    document.getElementById("liExportPdfBtn")?.addEventListener("click", () => exportCvFormat("pdf", "pdf"));
    document.getElementById("liExportDocxBtn")?.addEventListener("click", () => exportCvFormat("docx", "docx"));
    document.getElementById("liExportTxtBtn")?.addEventListener("click", () => exportCvFormat("txt", "txt"));
    document.getElementById("liApplyToSearchBtn")?.addEventListener("click", () => {
      const txt = document.getElementById("liCvPreview")?.value?.trim() || "";
      if (txt.length < 25) { showToast("Gere ou cole um currículo primeiro."); return; }
      linkedinCvModal.classList.add("hidden");
      analyzeUpload({ rawTextOverride: txt });
    });
  }

  // Employability AI (/api/employability/*)
  async function refreshEmpDashboard() {
    const kpiBox = document.getElementById("empKpiBox");
    const listBox = document.getElementById("empOppList");
    if (!kpiBox || !listBox) return;
    try {
      const r = await secureApiFetch("/api/employability/dashboard", { method: "GET" });
      if (!r.ok) return;
      const d = await r.json();
      const k = d.kpis;
      kpiBox.innerHTML = `
        <div class="metric-tile-grid">
          <div class="metric-tile"><span>Oportunidades</span><strong>${k.total_opportunities}</strong></div>
          <div class="metric-tile"><span>CVs Gerados</span><strong>${k.cvs_generated}</strong></div>
          <div class="metric-tile"><span>Candidaturas</span><strong>${k.applications_sent}</strong></div>
          <div class="metric-tile"><span>Entrevistas</span><strong>${k.interviews}</strong></div>
          <div class="metric-tile"><span>Média ATS</span><strong>${k.avg_ats_score}</strong></div>
        </div>`;
      listBox.innerHTML = (d.opportunities || []).map((o) => `
        <div class="sec-incident-row" style="margin-bottom:6px;">
          <div><strong>${escapeHtml(o.title)}</strong> — ${escapeHtml(o.company)}<div class="hint">Status: ${escapeHtml(o.status)}</div></div>
          <button type="button" class="btn btn-secondary btn-xs" data-confirm-apply="${escapeHtml(o.id)}">Confirmar Envio</button>
        </div>`).join("") || `<p class="hint">Nenhuma oportunidade cadastrada ainda.</p>`;
      listBox.querySelectorAll("[data-confirm-apply]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await secureApiFetch(`/api/employability/opportunities/${btn.dataset.confirmApply}/status`, {
            method: "POST",
            body: JSON.stringify({ status: "Candidatura enviada", confirm_applied: true }),
          });
          refreshEmpDashboard();
        });
      });
    } catch {}
  }
  if (employabilityBtn && employabilityModal) {
    employabilityBtn.addEventListener("click", () => { employabilityModal.classList.remove("hidden"); refreshEmpDashboard(); });
    closeEmployabilityBtn?.addEventListener("click", () => employabilityModal.classList.add("hidden"));
    employabilityModal.addEventListener("click", (e) => { if (e.target === employabilityModal) employabilityModal.classList.add("hidden"); });
    document.querySelectorAll("[data-emp-tab]").forEach((tabBtn) => {
      tabBtn.addEventListener("click", () => {
        const target = tabBtn.dataset.empTab;
        document.querySelectorAll("[data-emp-tab]").forEach((b) => {
          b.classList.toggle("active", b === tabBtn);
          b.setAttribute("aria-selected", String(b === tabBtn));
        });
        document.querySelectorAll("[data-emp-panel]").forEach((p) => p.classList.toggle("hidden", p.dataset.empPanel !== target));
        if (target === "tracker") refreshEmpDashboard();
      });
    });
    document.getElementById("empSimRunBtn")?.addEventListener("click", async () => {
      const outBox = document.getElementById("empSimOutput");
      const file = document.getElementById("empSimFileInput")?.files?.[0];
      const rawText = document.getElementById("empSimTextInput")?.value || state.resumeTextSnippet || "";
      const jobDesc = document.getElementById("empSimJobInput")?.value || "";
      const autoFix = Boolean(document.getElementById("empSimAutoFixChk")?.checked);
      let resp;
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("job_description", jobDesc);
        fd.append("auto_fix", String(autoFix));
        resp = await secureApiFetch("/api/employability/ats-simulate", { method: "POST", body: fd });
      } else {
        resp = await secureApiFetch("/api/employability/ats-simulate", {
          method: "POST",
          body: JSON.stringify({ raw_text: rawText, job_description: jobDesc, auto_fix: autoFix }),
        });
      }
      const d = await resp.json();
      if (!resp.ok) { if (outBox) outBox.textContent = d.error || "Erro na simulação."; return; }
      const s = d.simulation;
      if (outBox) {
        outBox.innerHTML = `
          <strong>Extração ATS: ${s.extraction_pct}% · Integridade: ${s.text_integrity}%</strong>
          <div><strong>Seções:</strong> ${escapeHtml((s.recognized_sections || []).join(", ") || "Nenhuma")}</div>
          <div><strong>Palavras-chave:</strong> ${escapeHtml((s.identified_keywords || []).join(", ") || "Nenhuma")}</div>
          ${(s.structural_issues || []).length ? `<div style="color:var(--warning);"><strong>Alertas:</strong> ${escapeHtml(s.structural_issues.join(" · "))}</div>` : `<div style="color:var(--success);">✓ Sem falhas estruturais.</div>`}
        `;
      }
    });
    document.getElementById("empGapRunBtn")?.addEventListener("click", async () => {
      const outBox = document.getElementById("empGapOutput");
      const skills = (document.getElementById("empMasterSkills")?.value || "").split(",").map((s) => s.trim()).filter(Boolean);
      const r = await secureApiFetch("/api/employability/skills-gap", {
        method: "POST",
        body: JSON.stringify({
          master_profile: { technical_skills: skills.length ? skills : state.skills },
          job_description: document.getElementById("empGapJobInput")?.value || "",
        }),
      });
      const d = await r.json();
      if (!r.ok || !outBox) return;
      const g = d.skills_gap;
      outBox.innerHTML = `<strong>Aderência Geral: ${g.overall_adherence}/100</strong><div class="hint">Técnica: ${g.indicators.technical}% · Experiência: ${g.indicators.experience}% · Acadêmica: ${g.indicators.academic}%</div>`;
    });
    document.getElementById("empOppGenBtn")?.addEventListener("click", async () => {
      const outBox = document.getElementById("empOppOutput");
      const master = {
        name: document.getElementById("empMasterName")?.value || "Profissional",
        email: document.getElementById("empMasterEmail")?.value || "",
        technical_skills: (document.getElementById("empMasterSkills")?.value || "").split(",").map((s) => s.trim()).filter(Boolean),
        experiences: (document.getElementById("empMasterExp")?.value || "").split(/\n/).filter(Boolean),
      };
      await secureApiFetch("/api/employability/master-profile", { method: "POST", body: JSON.stringify(master) });
      const oppR = await secureApiFetch("/api/employability/opportunities", {
        method: "POST",
        body: JSON.stringify({
          company: document.getElementById("empOppCompany")?.value || "Empresa",
          title: document.getElementById("empOppTitle")?.value || "Vaga Alvo",
          description: document.getElementById("empOppDesc")?.value || "",
        }),
      });
      if (!oppR.ok) return;
      const { opportunity } = await oppR.json();
      const genR = await secureApiFetch(`/api/employability/opportunities/${opportunity.id}/generate-cv`, {
        method: "POST",
        body: JSON.stringify({ language: "pt", purpose: "job_tailored" }),
      });
      if (genR.ok && outBox) {
        const g = await genR.json();
        outBox.innerHTML = `<strong>✅ Versão v${g.version.version_num} gerada (ATS: ${g.version.ats_score}/100)</strong><textarea class="resume-editor-textarea" style="min-height:130px;margin-top:6px;">${escapeHtml(g.version.content_text)}</textarea>`;
        refreshEmpDashboard();
      }
    });
    document.getElementById("empClearHistoryBtn")?.addEventListener("click", async () => {
      await secureApiFetch("/api/employability/history", { method: "DELETE" });
      refreshEmpDashboard();
      showToast("🗑️ Histórico de Empregabilidade limpo.");
    });
  }

  // Command Palette (Ctrl+K)
  const COMMANDS = [
    { icon: "00", label: "Selecionar Top 5 vagas e adaptar currículos para candidatura", cat: "Candidatura", run: () => { selectTopJobsForApply(5); openBatchApplyRunner(); } },
    { icon: "01", label: "Estúdio Visual A4 de Currículo", cat: "Currículo", run: () => openCareerStudio("a4") },
    { icon: "02", label: "Otimizar tópicos com Fórmula Google XYZ", cat: "Currículo", run: () => openCareerStudio("xyz") },
    { icon: "03", label: "Simular 5 motores ATS (Workday, Greenhouse, Gupy, Lever, Taleo)", cat: "ATS", run: () => openCareerStudio("ats5") },
    { icon: "04", label: "Referência salarial e cofre rápido", cat: "Carreira", run: () => openCareerStudio("salary") },
    { icon: "05", label: "Testar agora com currículo de exemplo", cat: "Início", run: () => analyzeUpload({ useSample: true }) },
    { icon: "06", label: "Colar texto do currículo", cat: "Início", run: () => { uploadSection?.classList.remove("hidden"); resultsSection?.classList.add("hidden"); document.querySelector('[data-upload-mode="text"]')?.click(); pasteResumeInput?.focus(); } },
    { icon: "07", label: "Abrir Editor de Currículo ATS", cat: "ATS", run: () => openImproveModal() },
    { icon: "08", label: "Abrir Painel de Empregabilidade", cat: "Carreira", run: () => employabilityBtn?.click() },
    { icon: "09", label: "Abrir LinkedIn e CV Builder", cat: "Currículo", run: () => linkedinCvBtn?.click() },
    { icon: "10", label: "Comparar currículo com vaga colada", cat: "ATS", run: () => compareModal?.classList.remove("hidden") },
    { icon: "11", label: "Visualizar em Pipeline Kanban", cat: "Visão", run: () => setViewMode("kanban") },
    { icon: "12", label: "Visualizar em Grade de vagas", cat: "Visão", run: () => setViewMode("grid") },
    { icon: "12b", label: "Visualizar em Lista compacta", cat: "Visão", run: () => setViewMode("list") },
    { icon: "13", label: "Executar busca profunda", cat: "Busca", run: () => deepSearchBtn?.click() },
    { icon: "14", label: "Exportar vagas filtradas (.CSV)", cat: "Exportar", run: () => exportCsvBtn?.click() },
    { icon: "15", label: "Abrir Central de Segurança", cat: "Segurança", run: () => securityGuardBtn?.click() },
    { icon: "16", label: "Ver histórico de candidaturas e backup", cat: "Carreira", run: () => openCareerStudio("salary") },
    { icon: "17", label: "Exportar backup completo (.JSON)", cat: "Dados", run: () => exportWorkspaceBackup() },
    { icon: "18", label: "Abrir Radar de Empregabilidade (Career Intelligence)", cat: "Inteligência", run: () => openCareerIntelModal() },
    { icon: "19", label: "Ajuda, Metodologia ATS e Privacidade LGPD", cat: "Ajuda", run: () => helpGuideModal?.classList.remove("hidden") },
    { icon: "20", label: "Alternar tema claro / escuro", cat: "Tema", run: () => themeToggleBtn?.click() },
  ];
  let cmdActiveIdx = 0;
  let cmdFiltered = COMMANDS;
  function renderCmdList(query = "") {
    if (!cmdPaletteList) return;
    const q = query.trim().toLowerCase();
    cmdFiltered = COMMANDS.filter((c) => !q || c.label.toLowerCase().includes(q) || c.cat.toLowerCase().includes(q));
    cmdActiveIdx = 0;
    cmdPaletteList.innerHTML = cmdFiltered.length
      ? cmdFiltered.map((c, i) => `<button type="button" class="cmd-item ${i === 0 ? "active" : ""}" data-cmd-idx="${i}"><span class="cmd-item-left"><span class="kbd-badge">${escapeHtml(c.icon)}</span><span>${escapeHtml(c.label)}</span></span><span class="cmd-item-cat">${escapeHtml(c.cat)}</span></button>`).join("")
      : `<div class="empty-state" style="padding:18px;">Nenhum comando encontrado.</div>`;
  }
  function openCmdPalette() {
    if (!cmdPaletteModal) return;
    cmdPaletteModal.classList.remove("hidden");
    if (cmdPaletteInput) { cmdPaletteInput.value = ""; renderCmdList(""); setTimeout(() => cmdPaletteInput.focus(), 20); }
  }
  if (cmdPaletteBtn) cmdPaletteBtn.addEventListener("click", openCmdPalette);
  if (cmdPaletteModal) cmdPaletteModal.addEventListener("click", (e) => { if (e.target === cmdPaletteModal) cmdPaletteModal.classList.add("hidden"); });
  if (cmdPaletteInput) {
    cmdPaletteInput.addEventListener("input", () => renderCmdList(cmdPaletteInput.value));
    cmdPaletteInput.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); cmdActiveIdx = Math.min(cmdFiltered.length - 1, cmdActiveIdx + 1); cmdPaletteList.querySelectorAll(".cmd-item").forEach((el, i) => el.classList.toggle("active", i === cmdActiveIdx)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); cmdActiveIdx = Math.max(0, cmdActiveIdx - 1); cmdPaletteList.querySelectorAll(".cmd-item").forEach((el, i) => el.classList.toggle("active", i === cmdActiveIdx)); }
      else if (e.key === "Enter") { e.preventDefault(); const it = cmdFiltered[cmdActiveIdx]; if (it) { cmdPaletteModal.classList.add("hidden"); it.run(); } }
    });
  }
  if (cmdPaletteList) {
    cmdPaletteList.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cmd-idx]");
      if (btn) { const it = cmdFiltered[Number(btn.getAttribute("data-cmd-idx"))]; if (it) { cmdPaletteModal.classList.add("hidden"); it.run(); } }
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
      if (queryInput && resultsSection && !resultsSection.classList.contains("hidden")) { e.preventDefault(); queryInput.focus(); }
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
      if (!jobModal.classList.contains("hidden")) closeModal();
      if (!compareModal.classList.contains("hidden")) compareModal.classList.add("hidden");
      if (improveModal && !improveModal.classList.contains("hidden")) improveModal.classList.add("hidden");
      cmdPaletteModal?.classList.add("hidden");
      securityModal?.classList.add("hidden");
      compareMatrixModal?.classList.add("hidden");
      linkedinCvModal?.classList.add("hidden");
      employabilityModal?.classList.add("hidden");
      careerCopilotModal?.classList.add("hidden");
      batchApplyModal?.classList.add("hidden");
      careerIntelModal?.classList.add("hidden");
      helpGuideModal?.classList.add("hidden");
      if (notificationsPopover && !notificationsPopover.classList.contains("hidden")) {
        notificationsPopover.classList.add("hidden");
        notificationsBtn?.setAttribute("aria-expanded", "false");
      }
    }
  });

  // =========================================================================
  // Smart Batch Application Runner (Backend /api/applications/*)
  // =========================================================================
  function renderApplyBatchDock() {
    if (!applyBatchDock || !applyDockCount || !applyDockChips) return;
    const jobsMap = new Map(state.jobs.map((j) => [j.id, j]));
    state.applySelectedIds = state.applySelectedIds.filter((id) => jobsMap.has(id));
    applyDockCount.textContent = String(state.applySelectedIds.length);
    if (!state.applySelectedIds.length) { applyBatchDock.classList.add("hidden"); return; }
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
    if (idx >= 0) state.applySelectedIds.splice(idx, 1);
    else {
      if (state.applySelectedIds.length >= 15) { showToast("Limite de 15 vagas por lote."); return; }
      state.applySelectedIds.push(jobId);
    }
    renderApplyBatchDock();
    renderJobs();
  }

  function selectTopJobsForApply(limit = 5) {
    const visible = getFilteredJobs().slice(0, limit);
    if (!visible.length) { showToast("Analise um currículo e carregue vagas primeiro."); return; }
    state.applySelectedIds = visible.map((j) => j.id);
    renderApplyBatchDock();
    renderJobs();
    showToast(`${visible.length} vaga(s) selecionada(s) para candidatura adaptada.`);
  }

  async function downloadBackendTailoredDoc(packet, fmt = "pdf") {
    try {
      const r = await fetch("/api/applications/export-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content_text: packet.tailored_resume_text,
          filename: packet.filename_slug || "curriculo_adaptado",
          format: fmt,
        }),
      });
      if (r.ok) {
        downloadBlob(await r.blob(), `${packet.filename_slug || "curriculo_adaptado"}.${fmt}`);
      } else {
        showToast("Erro ao exportar documento adaptado.");
      }
    } catch {
      showToast("Falha de rede ao exportar documento adaptado.");
    }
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
    if (!p) { applyWorkspace.innerHTML = `<div class="empty-state">Nenhuma vaga selecionada.</div>`; return; }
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
          <button type="button" class="btn btn-secondary btn-small" id="runnerDlDocxBtn">DOCX</button>
          <button type="button" class="btn btn-secondary btn-small" id="runnerDlTxtBtn">Pacote .TXT</button>
          ${mailtoHref ? `<a href="${escapeHtml(mailtoHref)}" class="btn btn-secondary btn-small">Enviar e-mail</a>` : ""}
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
        <ul class="adapt-list">${p.adaptations.map((a) => `<li><span class="adapt-dot"></span><span>${escapeHtml(a)}</span></li>`).join("")}</ul>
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
          ${(p.qa_bank || []).map((qa, i) => `<div class="qa-card"><div class="qa-card-head"><strong>${escapeHtml(qa.question)}</strong><button type="button" class="btn btn-secondary btn-xs" data-runner-copy-qa="${i}">Copiar</button></div><p>${escapeHtml(qa.answer)}</p></div>`).join("")}
        </div>
      </div>`;

    const syncEdits = () => {
      const cvTa = document.getElementById("runnerResumeText");
      const clTa = document.getElementById("runnerCoverText");
      if (cvTa) p.tailored_resume_text = cvTa.value;
      if (clTa) p.cover_letter = clTa.value;
    };
    document.getElementById("runnerResumeText")?.addEventListener("input", syncEdits);
    document.getElementById("runnerCoverText")?.addEventListener("input", syncEdits);
    document.getElementById("runnerCopyCvBtn")?.addEventListener("click", async () => { syncEdits(); try { await navigator.clipboard.writeText(p.tailored_resume_text); showToast("Currículo adaptado copiado."); } catch {} });
    document.getElementById("runnerCopyClBtn")?.addEventListener("click", async () => { syncEdits(); try { await navigator.clipboard.writeText(p.cover_letter); showToast("Carta copiada."); } catch {} });
    document.getElementById("runnerDlPdfBtn")?.addEventListener("click", () => { syncEdits(); downloadBackendTailoredDoc(p, "pdf"); });
    document.getElementById("runnerDlDocxBtn")?.addEventListener("click", () => { syncEdits(); downloadBackendTailoredDoc(p, "docx"); });
    document.getElementById("runnerDlTxtBtn")?.addEventListener("click", () => {
      syncEdits();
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
      downloadBlob(new Blob([packTxt], { type: "text/plain;charset=utf-8;" }), `${p.filename_slug || "pacote_candidatura"}.txt`);
      showToast("Pacote completo .TXT exportado.");
    });
    document.getElementById("runnerExecuteApplyBtn")?.addEventListener("click", async () => {
      syncEdits();
      await downloadBackendTailoredDoc(p, "pdf");
      try { await navigator.clipboard.writeText(p.cover_letter); } catch {}
      const targetUrl = safeHttpUrl(p.url);
      if (targetUrl !== "#") window.open(targetUrl, "_blank", "noopener,noreferrer");
      state.batchSubmittedIds.add(p.job_id);
      if (state.jobs.some((j) => j.id === p.job_id)) {
        setJobStatus(p.job_id, "Candidatada");
      }
      try {
        await fetch("/api/applications/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(p),
        });
      } catch {}
      renderBatchQueueSidebar();
      renderBatchActiveWorkspace();
      showToast(`Candidatura preparada para ${p.company}: PDF baixado, carta copiada e registrada no histórico.`);
    });
    applyWorkspace.querySelectorAll("[data-runner-copy-qa]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const qa = (p.qa_bank || [])[Number(btn.getAttribute("data-runner-copy-qa"))];
        if (!qa) return;
        try { await navigator.clipboard.writeText(qa.answer); btn.textContent = "Copiado"; setTimeout(() => { btn.textContent = "Copiar"; }, 1400); } catch {}
      });
    });
  }

  async function openBatchApplyRunnerForJobs(selectedJobs) {
    if (!batchApplyModal) return;
    if (!selectedJobs || !selectedJobs.length) { showToast("Selecione pelo menos 1 vaga nos cartões ou clique em 'Selecionar Top 5'."); return; }
    batchApplyModal.classList.remove("hidden");
    if (applyWorkspace) applyWorkspace.innerHTML = `<div class="loader"><div class="spinner"></div><span>Adaptando seu currículo para ${selectedJobs.length} vaga(s)...</span></div>`;
    try {
      const r = await fetch("/api/applications/prepare-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resume_text: (state.resumeTextSnippet || "").trim() || FLASK_SAMPLE_TEXT,
          skills: state.skills,
          seniority: state.seniority,
          jobs: selectedJobs,
          salary_expectation: state.vault?.salaryExpect || "",
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Falha ao preparar lote.");
      state.batchPackets = d.packets || [];
      state.batchActiveIdx = 0;
      renderBatchQueueSidebar();
      renderBatchActiveWorkspace();
    } catch (err) {
      if (applyWorkspace) applyWorkspace.innerHTML = `<div class="status-banner error">${escapeHtml(err.message)}</div>`;
    }
  }

  async function openBatchApplyRunner() {
    const jobsMap = new Map(state.jobs.map((j) => [j.id, j]));
    const selectedJobs = state.applySelectedIds.map((id) => jobsMap.get(id)).filter(Boolean);
    return openBatchApplyRunnerForJobs(selectedJobs);
  }

  if (selectTopJobsBtn) selectTopJobsBtn.addEventListener("click", () => selectTopJobsForApply(5));
  if (openBatchApplyBtn) openBatchApplyBtn.addEventListener("click", openBatchApplyRunner);
  if (clearApplyDockBtn) clearApplyDockBtn.addEventListener("click", () => { state.applySelectedIds = []; renderApplyBatchDock(); renderJobs(); });
  if (applyDockChips) applyDockChips.addEventListener("click", (e) => { const rm = e.target.closest("[data-remove-apply-sel]"); if (rm) toggleSelectApplyJob(rm.getAttribute("data-remove-apply-sel")); });
  if (closeBatchApplyBtn && batchApplyModal) {
    closeBatchApplyBtn.addEventListener("click", () => batchApplyModal.classList.add("hidden"));
    batchApplyModal.addEventListener("click", (e) => { if (e.target === batchApplyModal) batchApplyModal.classList.add("hidden"); });
  }
  if (applyQueueSidebar) applyQueueSidebar.addEventListener("click", (e) => { const it = e.target.closest("[data-runner-idx]"); if (!it) return; state.batchActiveIdx = Number(it.getAttribute("data-runner-idx")); renderBatchQueueSidebar(); renderBatchActiveWorkspace(); });
  if (runnerPrevBtn) runnerPrevBtn.addEventListener("click", () => { if (state.batchActiveIdx > 0) { state.batchActiveIdx--; renderBatchQueueSidebar(); renderBatchActiveWorkspace(); } });
  if (runnerNextBtn) runnerNextBtn.addEventListener("click", () => { if (state.batchActiveIdx < state.batchPackets.length - 1) { state.batchActiveIdx++; renderBatchQueueSidebar(); renderBatchActiveWorkspace(); } });
  if (runnerDownloadAllBtn) runnerDownloadAllBtn.addEventListener("click", () => { state.batchPackets.forEach((p, idx) => setTimeout(() => downloadBackendTailoredDoc(p, "pdf"), idx * 300)); showToast(`Baixando ${state.batchPackets.length} currículo(s) adaptado(s) em PDF.`); });

  // Frontend Craft Polish: Active Filter Pills, Scroll Progress, Back-to-Top, Mobile Collapse & Drag Overlay
  function renderActiveFilterPills() {
    if (!activeFiltersPills) return;
    const chips = [];
    if (queryInput?.value.trim()) chips.push({ key: "query", label: `Busca: ${queryInput.value.trim()}` });
    if (excludeQueryInput?.value.trim()) chips.push({ key: "exclude", label: `Excluir: ${excludeQueryInput.value.trim()}` });
    if (modalityFilter?.value) chips.push({ key: "modality", label: modalityFilter.value });
    if (jobSeniorityFilter?.value) chips.push({ key: "seniority", label: jobSeniorityFilter.value });
    if (sourceFilter?.value && sourceFilter.value !== "all") chips.push({ key: "source", label: sourceFilter.value === "companies" ? "Sites de empresas" : sourceFilter.value });
    if (minScoreFilter?.value && minScoreFilter.value !== "0") chips.push({ key: "minScore", label: `Match ≥ ${minScoreFilter.value}%` });
    if (trackerFilter?.value) chips.push({ key: "tracker", label: trackerFilter.value === "any_tracked" ? "Rastreadas" : `Status: ${trackerFilter.value}` });
    if (state.onlyWithSalary) chips.push({ key: "hasSalary", label: "Com faixa salarial" });
    if (!chips.length) { activeFiltersPills.classList.add("hidden"); activeFiltersPills.innerHTML = ""; return; }
    activeFiltersPills.classList.remove("hidden");
    activeFiltersPills.innerHTML = chips.map((c) => `<span class="active-filter-chip">${escapeHtml(c.label)} <button type="button" data-clear-chip="${c.key}" aria-label="Remover filtro">×</button></span>`).join("");
  }
  if (activeFiltersPills) {
    activeFiltersPills.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-clear-chip]");
      if (!btn) return;
      const k = btn.getAttribute("data-clear-chip");
      if (k === "query" && queryInput) queryInput.value = "";
      if (k === "exclude" && excludeQueryInput) { excludeQueryInput.value = ""; renderJobs(); return; }
      if (k === "modality" && modalityFilter) modalityFilter.value = "";
      if (k === "seniority" && jobSeniorityFilter) jobSeniorityFilter.value = "";
      if (k === "source" && sourceFilter) sourceFilter.value = "all";
      if (k === "minScore" && minScoreFilter) minScoreFilter.value = "0";
      if (k === "tracker" && trackerFilter) { trackerFilter.value = ""; renderJobs(); return; }
      if (k === "hasSalary") { state.onlyWithSalary = false; renderJobs(); return; }
      triggerResearch(true);
    });
  }
  if (toggleProfileMobileBtn && profilePanel) {
    toggleProfileMobileBtn.addEventListener("click", () => {
      const collapsed = profilePanel.classList.toggle("mobile-collapsed");
      toggleProfileMobileBtn.setAttribute("aria-expanded", String(!collapsed));
      if (toggleProfileMobileLabel) toggleProfileMobileLabel.textContent = collapsed ? "Mostrar" : "Ocultar";
    });
  }
  function setDesktopSidebarCollapsed(collapsed) {
    if (!resultsSection) return;
    resultsSection.classList.toggle("sidebar-collapsed", Boolean(collapsed));
    try { localStorage.setItem("vagapulse_sidebar_collapsed", collapsed ? "1" : "0"); } catch {}
  }
  try { if (localStorage.getItem("vagapulse_sidebar_collapsed") === "1") setDesktopSidebarCollapsed(true); } catch {}
  if (toggleSidebarDesktopBtn) toggleSidebarDesktopBtn.addEventListener("click", () => setDesktopSidebarCollapsed(true));
  if (expandSidebarDesktopBtn) expandSidebarDesktopBtn.addEventListener("click", () => setDesktopSidebarCollapsed(false));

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
        } else { showToast("Analise um currículo para acessar o Kanban."); }
        return;
      }
      if (target === "profile") {
        if (resultsSection && !resultsSection.classList.contains("hidden")) {
          profilePanel?.classList.remove("mobile-collapsed");
          profilePanel?.scrollIntoView({ behavior: "smooth", block: "start" });
        } else { uploadSection?.scrollIntoView({ behavior: "smooth", block: "start" }); }
        return;
      }
      if (target === "jobs") {
        if (resultsSection && !resultsSection.classList.contains("hidden")) {
          if (state.viewMode === "kanban") setViewMode("grid");
          jobsGrid?.scrollIntoView({ behavior: "smooth", block: "start" });
        } else { document.getElementById("liveFeedSection")?.scrollIntoView({ behavior: "smooth", block: "start" }); }
      }
    });
  }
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
  if (backToTopBtn) backToTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  let globalDragDepth = 0;
  window.addEventListener("dragenter", (e) => { if (!e.dataTransfer?.types?.includes("Files")) return; globalDragDepth++; globalDropOverlay?.classList.remove("hidden"); });
  window.addEventListener("dragover", (e) => { if (!e.dataTransfer?.types?.includes("Files")) return; e.preventDefault(); });
  window.addEventListener("dragleave", () => { globalDragDepth = Math.max(0, globalDragDepth - 1); if (globalDragDepth === 0) globalDropOverlay?.classList.add("hidden"); });
  window.addEventListener("drop", (e) => {
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault();
    globalDragDepth = 0;
    globalDropOverlay?.classList.add("hidden");
    const file = e.dataTransfer.files[0];
    const ok = file && (window.VagaPulseUI ? window.VagaPulseUI.isSupportedResumeFile(file) : /\.(pdf|docx)$/i.test(file.name));
    if (ok) analyzeUpload({ file });
    else if (file) showToast("Envie um arquivo em formato .PDF ou .DOCX para análise.");
  });

  // =========================================================================
  // VagaPulse AI 4.0 — Career Studio (Visual A4, XYZ Quantizer, 5 ATS, Salary & Vault)
  // + Negative Exclusion Filter & Saved Searches
  // =========================================================================
  const FLASK_SAMPLE_TEXT = [
    "MARIANA SILVA - DESENVOLVEDORA FULL STACK PLENO",
    "Email: mariana.silva@exemplo.com.br | Tel: (11) 98765-4321 | linkedin.com/in/marianasilva",
    "Sao Paulo - SP | Disponivel para Remoto e Hibrido",
    "",
    "RESUMO PROFISSIONAL",
    "Desenvolvedora Full Stack com 4 anos de experiencia em Python, FastAPI, Django, React, TypeScript, PostgreSQL, Docker e AWS.",
    "",
    "EXPERIENCIA PROFISSIONAL",
    "Desenvolvedora Full Stack Pleno - TechBrasil Solucoes (2022 - 2026)",
    "- Desenvolveu APIs REST em Python (FastAPI) atendendo 80 mil usuarios.",
    "- Otimizou consultas PostgreSQL e cache Redis, reduzindo latencia em 42%.",
    "- Responsavel por manter pipelines CI/CD com Docker e AWS.",
    "",
    "FORMACAO ACADEMICA",
    "Bacharelado em Ciencia da Computacao (2018 - 2022)",
  ].join("\n");

  function renderSavedSearches() {
    if (!savedSearchesRow) return;
    if (!state.savedSearches.length) { savedSearchesRow.classList.add("hidden"); return; }
    savedSearchesRow.classList.remove("hidden");
    savedSearchesRow.innerHTML =
      `<span class="meta-label" style="margin-inline-end:4px;">Buscas Salvas:</span>` +
      state.savedSearches.map((s, idx) => `<span class="pill role"><button type="button" class="btn-link" style="font-size:0.74rem;color:inherit;" data-apply-saved="${idx}">${escapeHtml(s.label)}</button><button type="button" class="pill-remove" data-del-saved="${idx}">×</button></span>`).join("");
  }
  renderSavedSearches();

  if (excludeQueryInput) excludeQueryInput.addEventListener("input", renderJobs);
  if (saveSearchBtn) {
    saveSearchBtn.addEventListener("click", () => {
      const parts = [queryInput?.value.trim(), modalityFilter?.value, minScoreFilter?.value !== "0" ? `≥${minScoreFilter.value}%` : "", excludeQueryInput?.value.trim() ? `-${excludeQueryInput.value.trim()}` : ""].filter(Boolean);
      const label = parts.join(" · ") || `Busca #${state.savedSearches.length + 1}`;
      state.savedSearches.unshift({ label, query: queryInput?.value || "", exclude: excludeQueryInput?.value || "", modality: modalityFilter?.value || "", minScore: minScoreFilter?.value || "0", source: sourceFilter?.value || "all" });
      state.savedSearches = state.savedSearches.slice(0, 8);
      localStorage.setItem("vagamatch_saved_searches", JSON.stringify(state.savedSearches));
      renderSavedSearches();
      showToast(`💾 Busca "${label}" salva!`);
    });
  }
  if (savedSearchesRow) {
    savedSearchesRow.addEventListener("click", (e) => {
      const ap = e.target.closest("[data-apply-saved]");
      if (ap) {
        const s = state.savedSearches[Number(ap.getAttribute("data-apply-saved"))];
        if (!s) return;
        if (queryInput) queryInput.value = s.query || "";
        if (excludeQueryInput) excludeQueryInput.value = s.exclude || "";
        if (modalityFilter) modalityFilter.value = s.modality || "";
        if (minScoreFilter) minScoreFilter.value = s.minScore || "0";
        if (sourceFilter) sourceFilter.value = s.source || "all";
        triggerResearch(true);
        showToast(`🔎 Busca "${s.label}" aplicada!`);
        return;
      }
      const del = e.target.closest("[data-del-saved]");
      if (del) {
        state.savedSearches.splice(Number(del.getAttribute("data-del-saved")), 1);
        localStorage.setItem("vagamatch_saved_searches", JSON.stringify(state.savedSearches));
        renderSavedSearches();
      }
    });
  }

  function renderVisualA4Html(resumeText, { template = "executive_modern", accent = "#4f46e5", density = "balanced" } = {}) {
    const raw = String(resumeText || "").trim();
    if (!raw) return `<div class="a4-empty">Digite seu currículo à esquerda para ver a folha A4 ao vivo.</div>`;
    const lines = raw.split(/\r?\n/);
    const secRe = /^(RESUMO(?:\s+PROFISSIONAL)?|OBJETIVO|SUMMARY|EXPERI[ÊE]NCIA(?:\s+PROFISSIONAL)?|EXPERIENCE|HABILIDADES(?:\s+T[ÉE]CNICAS)?|COMPET[ÊE]NCIAS|SKILLS|FORMA[ÇC][ÃA]O(?:\s+ACAD[ÊE]MICA)?|EDUCATION|IDIOMAS|LANGUAGES|CERTIFICA[ÇC][ÕO]ES|PROJETOS)$/i;
    let name = "";
    const sub = [];
    const secs = [];
    let cur = null;
    for (const rl of lines) {
      const ln = rl.trim();
      if (!ln) continue;
      if (!name) { name = ln; continue; }
      const ch = ln.replace(/:$/, "").trim();
      if (secRe.test(ch) || (ch.length >= 4 && ch.length <= 44 && ch === ch.toUpperCase() && /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(ch) && !/[@|•\-*]/.test(ch))) {
        cur = { title: ch, items: [] }; secs.push(cur); continue;
      }
      if (!cur) sub.push(ln); else cur.items.push(ln);
    }
    const renderItems = (items) => {
      const out = []; let inUl = false;
      for (const it of items) {
        if (/^[•\-*\u2022]\s+/.test(it)) {
          if (!inUl) { out.push("<ul>"); inUl = true; }
          out.push(`<li>${escapeHtml(it.replace(/^[•\-*\u2022]\s+/, ""))}</li>`);
        } else {
          if (inUl) { out.push("</ul>"); inUl = false; }
          out.push(/\b(?:19|20)\d{2}\b|\|/.test(it) && it.length < 120 ? `<div class="a4-role-line">${escapeHtml(it)}</div>` : `<p>${escapeHtml(it)}</p>`);
        }
      }
      if (inUl) out.push("</ul>");
      return out.join("");
    };
    return `<div class="a4-sheet tpl-${escapeHtml(template)} density-${escapeHtml(density)}" style="--a4-accent:${escapeHtml(accent)};"><header class="a4-header"><h1 class="a4-name">${escapeHtml(name)}</h1>${sub.map((s) => `<div class="a4-sub">${escapeHtml(s)}</div>`).join("")}</header><div class="a4-body">${secs.map((s) => `<section class="a4-section"><h2 class="a4-sec-title">${escapeHtml(s.title)}</h2><div class="a4-sec-content">${renderItems(s.items)}</div></section>`).join("")}</div></div>`;
  }

  function computeQuickAtsScore(txt) {
    const raw = String(txt || "").trim();
    if (raw.length < 20) return 0;
    const norm = raw.toLowerCase();
    let score = 38;
    if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(raw)) score += 12;
    if (/\b(?:19|20)\d{2}\b/.test(raw)) score += 12;
    if (/(\d+\s*%|r\$\s*\d|\b\d+x\b|\b\d+\s*(?:mil|k|usuarios|clientes)\b)/i.test(raw)) score += 14;
    if (norm.includes("linkedin.com") || norm.includes("github.com")) score += 8;
    const secs = ["resumo", "summary", "experiencia", "experience", "formacao", "education", "habilidades", "competencias", "skills"].filter((k) => norm.includes(k)).length;
    score += Math.min(16, secs * 4);
    return Math.min(99, score);
  }

  function updateA4Preview() {
    if (!a4PreviewStage || !a4SourceEditor) return;
    const txt = a4SourceEditor.value;
    a4PreviewStage.innerHTML = renderVisualA4Html(txt, {
      template: a4TemplateSelect?.value || "executive_modern",
      accent: state.a4Accent || "#4f46e5",
      density: a4DensitySelect?.value || "balanced",
    });
    if (a4LiveAtsBadge) {
      const score = computeQuickAtsScore(txt);
      a4LiveAtsBadge.textContent = `ATS: ${score}/100`;
      a4LiveAtsBadge.className = "editor-score-pill " + (score >= 80 ? "score-high" : score >= 62 ? "score-mid" : "score-low");
    }
  }

  function renderXyzCards(items) {
    if (!xyzOutputList) return;
    if (!items.length) { xyzOutputList.innerHTML = `<div class="empty-state" style="padding:18px;">Nenhum tópico encontrado.</div>`; return; }
    xyzOutputList.innerHTML = items.map((it, idx) => `
      <div class="xyz-bullet-card">
        <div class="mod-card-header"><strong>Tópico #${idx + 1} · Impacto: ${it.impact_score}/100</strong><span class="prio-badge ${it.has_metric ? "prio-low" : "prio-high"}">${it.has_metric ? "✓ Quantificado" : "⚠️ Sem Métrica"}</span></div>
        <div class="before-after-grid">
          <div class="ba-box ba-before"><span class="meta-label">❌ Original</span><p>${escapeHtml(it.original)}</p></div>
          <div class="ba-box ba-after"><span class="meta-label">⚡ Fórmula Google XYZ</span><p>${escapeHtml(it.xyz_version)}</p></div>
        </div>
        <div class="hint">${escapeHtml((it.issues || []).join(" · "))}</div>
        <div class="studio-toolbar-row">
          <button type="button" class="btn btn-secondary btn-xs" data-copy-xyz="${idx}">📋 Copiar XYZ</button>
          <button type="button" class="btn btn-primary btn-xs" data-apply-xyz="${idx}">✨ Aplicar no Currículo A4</button>
        </div>
      </div>`).join("");
    xyzOutputList._lastItems = items;
  }

  async function runAts5Matrix() {
    if (!ats5OutputBox) return;
    ats5OutputBox.innerHTML = `<div class="hint">Executando simulação nos 5 motores ATS...</div>`;
    const txt = (a4SourceEditor?.value || state.resumeTextSnippet || FLASK_SAMPLE_TEXT).trim();
    try {
      const r = await fetch("/api/copilot/ats-matrix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resume_text: txt, job_description: ats5JobDescInput?.value?.trim() || "" }),
      });
      const d = await r.json();
      const sim = d.matrix;
      if (!sim) return;
      ats5OutputBox.innerHTML = `
        <div class="status-callout"><strong>Média Corporativa Multi-ATS: ${sim.average_score}/100</strong>${sim.matched_job_skills?.length ? ` · Skills da vaga encontradas: <strong>${escapeHtml(sim.matched_job_skills.join(", "))}</strong>` : ""}</div>
        <div class="ats-engine-grid">${sim.engines.map((e) => {
          const css = e.score >= 80 ? "score-high" : e.score >= 62 ? "score-mid" : "score-low";
          return `<div class="ats-engine-card"><div class="ats-engine-card-top"><div><strong>${escapeHtml(e.engine)}</strong><div class="hint" style="font-size:0.7rem;">${escapeHtml(e.market)}</div></div>${buildRadialGaugeHtml(e.score, css)}</div><span class="prio-badge ${e.score >= 80 ? "prio-low" : e.score >= 62 ? "prio-mid" : "prio-high"}" style="align-self:flex-start;">${escapeHtml(e.status)}</span><ul class="ats-engine-checks">${e.checks.map((c) => `<li>• ${escapeHtml(c)}</li>`).join("")}</ul></div>`;
        }).join("")}</div>`;
    } catch {}
  }

  async function renderSalaryAndVault() {
    if (salaryBenchOutput) {
      try {
        const r = await fetch("/api/copilot/salary-benchmark", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: state.profile?.suggested_roles?.[0] || "Engenheiro de Software",
            seniority: state.seniority,
            skills: state.skills,
            market_salaries: state.jobs.map((j) => Number(j.salary_numeric || 0)),
          }),
        });
        const b = await r.json();
        const fmt = (v) => `R$ ${Number(v).toLocaleString("pt-BR")}`;
        salaryBenchOutput.innerHTML = `
          <div class="salary-range-bar" style="margin-top:8px;">
            <div class="salary-tier"><span>P25 (Entrada)</span><strong>${fmt(b.p25_monthly)}/mês</strong></div>
            <div class="salary-tier tier-median"><span>Mediana CLT</span><strong>${fmt(b.median_monthly)}/mês</strong></div>
            <div class="salary-tier"><span>P75 (Topo)</span><strong>${fmt(b.p75_monthly)}/mês</strong></div>
          </div>
          <div class="clt-pj-strip">
            <div class="metric-tile"><span>CLT Líquido Est.</span><strong>${fmt(b.clt_net_monthly_est || Math.round(b.median_monthly * 0.745))}/mês</strong></div>
            <div class="metric-tile"><span>Equivalente PJ</span><strong>${fmt(b.pj_equivalent_monthly_est || Math.round(b.median_monthly * 1.38))}/mês</strong></div>
            <div class="metric-tile"><span>Remoto Intl (USD)</span><strong>US$ ${Number(b.intl_remote_usd_annual_est || 0).toLocaleString("en-US")}/ano</strong></div>
          </div>
          <div class="hint" style="margin-top:8px;">Prêmio Skills Alta Demanda: <strong>+${b.premium_skills_bonus_pct || 0}%</strong></div>
          <div class="status-callout" style="margin-top:8px;"><strong>Script de Negociação:</strong> ${escapeHtml(b.negotiation_script)}<div style="margin-top:8px;"><button type="button" class="btn btn-secondary btn-xs" id="copySalaryScriptBtn">📋 Copiar Script Salarial</button></div></div>`;
        document.getElementById("copySalaryScriptBtn")?.addEventListener("click", async () => {
          try { await navigator.clipboard.writeText(b.negotiation_script); showToast("💰 Script copiado!"); } catch {}
        });
      } catch {}
    }
    const fields = [["vaultLinkedin", "linkedin", "🔗 LinkedIn"], ["vaultGithub", "github", "💻 GitHub"], ["vaultSalaryExpect", "salaryExpect", "💰 Pretensão"], ["vaultAvailability", "availability", "📅 Disponibilidade"]];
    for (const [elId, key] of fields) {
      const el = document.getElementById(elId);
      if (el && (!el.value || renderSalaryAndVault._forceVaultSync)) el.value = state.vault[key] || (key === "linkedin" ? state.profile?.linkedin || "" : key === "github" ? state.profile?.github || "" : "");
    }
    renderSalaryAndVault._forceVaultSync = false;
    if (vaultQuickCopyBar) {
      vaultQuickCopyBar.innerHTML = fields.map(([elId, , lbl]) => `<button type="button" class="btn btn-secondary btn-xs" data-copy-vault-el="${elId}">Copiar ${lbl.replace(/^[^\w]+\s*/, "")}</button>`).join("");
    }
    renderApplicationHistoryList();
  }

  async function renderApplicationHistoryList() {
    if (!appHistoryList) return;
    try {
      const r = await fetch("/api/applications/history");
      const d = await r.json();
      const hist = Array.isArray(d.history) ? d.history : [];
      if (!hist.length) {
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
              <div class="hint">${escapeHtml((h.submitted_at || "").slice(0, 16).replace("T", " "))} · ${escapeHtml(h.channel || "portal")}</div>
            </div>
            <span class="prio-badge prio-low tabular-num">ATS ${h.ats_coverage_before ?? 0}%→${h.ats_coverage_after ?? 0}%</span>
          </div>`
        )
        .join("");
    } catch {
      appHistoryList.innerHTML = `<div class="hint">Não foi possível carregar o histórico agora.</div>`;
    }
  }

  function exportWorkspaceBackup() {
    const payload = {
      schema: "vagapulse_backup_v1",
      exported_at: new Date().toISOString(),
      tracker: state.tracker,
      trackerDates: state.trackerDates,
      trackerHistory: state.trackerHistory,
      careerGoals: state.careerGoals,
      atsHistory: state.atsHistory,
      jobNotes: state.jobNotes,
      savedSearches: state.savedSearches,
      vault: state.vault,
    };
    downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8;" }), `vagapulse_backup_${new Date().toISOString().slice(0, 10)}.json`);
    showToast("Backup local (.JSON) exportado.");
  }

  function sanitizePlainMap(obj, valueValidator) {
    const out = {};
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return out;
    for (const [k, v] of Object.entries(obj)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      if (valueValidator(v)) out[k] = v;
    }
    return out;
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
        const data = JSON.parse(await file.text());
        if (data.schema !== "vagapulse_backup_v1") throw new Error("Arquivo de backup inválido.");
        if (data.tracker && typeof data.tracker === "object") {
          const cleaned = sanitizePlainMap(data.tracker, (v) => typeof v === "string");
          for (const [k, v] of Object.entries(cleaned)) cleaned[k] = normalizeKanbanStage(v);
          state.tracker = cleaned;
          safeStorageSet("vagamatch_tracker", state.tracker);
        }
        if (data.trackerDates && typeof data.trackerDates === "object") {
          state.trackerDates = sanitizePlainMap(data.trackerDates, (v) => typeof v === "number" && Number.isFinite(v));
          safeStorageSet("vagamatch_tracker_dates", state.trackerDates);
        }
        if (data.trackerHistory && typeof data.trackerHistory === "object") {
          state.trackerHistory = sanitizePlainMap(data.trackerHistory, (v) => Array.isArray(v));
          safeStorageSet("vagamatch_tracker_history", state.trackerHistory);
        }
        if (Array.isArray(data.careerGoals)) {
          state.careerGoals = data.careerGoals.filter((g) => g && typeof g === "object" && typeof g.text === "string").slice(0, 20);
          safeStorageSet("vagamatch_career_goals", state.careerGoals);
        }
        if (Array.isArray(data.atsHistory)) {
          state.atsHistory = data.atsHistory.filter((h) => h && typeof h === "object" && typeof h.ats === "number").slice(-12);
          safeStorageSet("vagamatch_ats_history", state.atsHistory);
        }
        if (data.jobNotes && typeof data.jobNotes === "object") {
          state.jobNotes = sanitizePlainMap(data.jobNotes, (v) => typeof v === "string");
          safeStorageSet("vagamatch_job_notes", state.jobNotes);
        }
        if (Array.isArray(data.savedSearches)) {
          state.savedSearches = data.savedSearches.filter((s) => s && typeof s === "object" && typeof s.label === "string").slice(0, 8);
          safeStorageSet("vagamatch_saved_searches", state.savedSearches);
          renderSavedSearches();
        }
        if (data.vault && typeof data.vault === "object") {
          state.vault = sanitizePlainMap(data.vault, (v) => typeof v === "string");
          safeStorageSet("vagamatch_copilot_vault", state.vault);
          renderSalaryAndVault._forceVaultSync = true;
        }
        renderSalaryAndVault();
        if (state.jobs.length) renderJobs();
        showToast("Backup restaurado com sucesso.");
      } catch (err) {
        showToast(err.message || "Falha ao importar backup JSON.");
      } finally {
        importWorkspaceBackupInput.value = "";
      }
    });
  }
  if (a4DownloadPdfBtn) {
    a4DownloadPdfBtn.addEventListener("click", async () => {
      const txt = (a4SourceEditor?.value || "").trim();
      if (txt.length < 20) { showToast("Preencha seu currículo antes de baixar o PDF."); return; }
      await downloadBackendTailoredDoc({ tailored_resume_text: txt, filename_slug: "curriculo_vagapulse_a4" }, "pdf");
    });
  }

  function openCareerStudio(tab = "a4") {
    if (!careerCopilotModal) return;
    if (a4SourceEditor && !a4SourceEditor.value.trim()) a4SourceEditor.value = (state.resumeTextSnippet || "").trim() || FLASK_SAMPLE_TEXT;
    document.querySelectorAll("[data-studio-tab]").forEach((b) => {
      const isAct = b.dataset.studioTab === tab;
      b.classList.toggle("active", isAct);
      b.setAttribute("aria-selected", String(isAct));
    });
    document.querySelectorAll("[data-studio-panel]").forEach((p) => p.classList.toggle("hidden", p.dataset.studioPanel !== tab));
    careerCopilotModal.classList.remove("hidden");
    if (tab === "a4") updateA4Preview();
    if (tab === "ats5") runAts5Matrix();
    if (tab === "salary") renderSalaryAndVault();
    if (tab === "xyz" && xyzOutputList && !xyzOutputList.childElementCount) xyzAuditResumeBtn?.click();
  }

  if (careerCopilotBtn) careerCopilotBtn.addEventListener("click", () => openCareerStudio("a4"));
  if (closeCareerCopilotBtn && careerCopilotModal) {
    closeCareerCopilotBtn.addEventListener("click", () => careerCopilotModal.classList.add("hidden"));
    careerCopilotModal.addEventListener("click", (e) => { if (e.target === careerCopilotModal) careerCopilotModal.classList.add("hidden"); });
  }
  document.querySelectorAll("[data-studio-tab]").forEach((btn) => btn.addEventListener("click", () => openCareerStudio(btn.dataset.studioTab)));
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
      const sheet = renderVisualA4Html(a4SourceEditor?.value || "", { template: a4TemplateSelect?.value, accent: state.a4Accent, density: a4DensitySelect?.value });
      const win = window.open("", "_blank", "width=900,height=1020");
      if (!win) {
        showToast("Permita pop-ups no navegador para salvar o currículo A4 em PDF.");
        return;
      }
      try { win.opener = null; } catch {}
      win.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Currículo A4 ATS</title><style>@page{size:A4;margin:14mm;}body{margin:0;background:#fff;color:#111827;font-family:Inter,Segoe UI,Arial,sans-serif;}.a4-sheet{--a4-accent:${escapeHtml(state.a4Accent)};font-size:11pt;line-height:1.48;}.a4-sheet.density-compact{font-size:9.8pt;line-height:1.38;}.a4-sheet.density-spacious{font-size:11.6pt;line-height:1.58;}.a4-sheet.tpl-classic_harvard{font-family:Georgia,serif;}.a4-sheet.tpl-classic_harvard .a4-header{text-align:center;border-bottom:1.5px solid #111827;}.a4-sheet.tpl-silicon_tech .a4-header{border-left:4px solid var(--a4-accent);border-bottom:1px solid #cbd5e1;padding-left:12px;}.a4-sheet.tpl-swiss_mono .a4-header{border-bottom:1.5px solid #0f172a;padding-bottom:12px;}.a4-sheet.tpl-swiss_mono .a4-sec-title{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:9pt;letter-spacing:.14em;color:#0f172a;border-bottom:1px dashed #cbd5e1;}.a4-header{border-bottom:2px solid var(--a4-accent);padding-bottom:10px;margin-bottom:14px;}.a4-name{margin:0 0 4px;font-size:19pt;}.a4-sub{font-size:9.5pt;color:#475569;}.a4-sec-title{font-size:10.5pt;text-transform:uppercase;letter-spacing:.08em;color:var(--a4-accent);border-bottom:1px solid #e2e8f0;padding-bottom:3px;margin:10px 0 6px;}.a4-role-line{font-weight:700;margin-top:6px;}ul{margin:4px 0 6px 18px;}</style></head><body>${sheet}<script>window.onload=function(){window.print();};</script></body></html>`);
      win.document.close();
    });
  }
  if (a4SyncToSearchBtn) {
    a4SyncToSearchBtn.addEventListener("click", () => {
      const txt = a4SourceEditor?.value?.trim() || "";
      if (txt.length < 25) return;
      careerCopilotModal?.classList.add("hidden");
      analyzeUpload({ rawTextOverride: txt });
    });
  }
  if (xyzQuantizeBtn) {
    xyzQuantizeBtn.addEventListener("click", async () => {
      const bullet = xyzSingleInput?.value?.trim() || "";
      if (!bullet) { showToast("Digite um tópico para otimizar com a fórmula XYZ."); return; }
      try {
        const r = await fetch("/api/copilot/quantize-bullet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bullet, lang: xyzLangSelect?.value || "pt" }) });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Erro ao otimizar tópico.");
        if (d.result) renderXyzCards([d.result]);
      } catch (err) {
        showToast(err.message || "Falha ao otimizar tópico.");
      }
    });
  }
  if (xyzAuditResumeBtn) {
    xyzAuditResumeBtn.addEventListener("click", async () => {
      const txt = (a4SourceEditor?.value || state.resumeTextSnippet || FLASK_SAMPLE_TEXT).trim();
      try {
        const r = await fetch("/api/copilot/quantize-bullet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resume_text: txt, lang: xyzLangSelect?.value || "pt" }) });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Erro ao auditar currículo.");
        if (Array.isArray(d.bullets)) renderXyzCards(d.bullets);
      } catch (err) {
        showToast(err.message || "Falha ao auditar tópicos do currículo.");
      }
    });
  }
  if (xyzOutputList) {
    xyzOutputList.addEventListener("click", async (e) => {
      const items = xyzOutputList._lastItems || [];
      const cp = e.target.closest("[data-copy-xyz]");
      if (cp) { const it = items[Number(cp.getAttribute("data-copy-xyz"))]; if (it) { try { await navigator.clipboard.writeText(it.xyz_version); showToast("⚡ Tópico XYZ copiado!"); } catch {} } return; }
      const ap = e.target.closest("[data-apply-xyz]");
      if (ap && a4SourceEditor) {
        const it = items[Number(ap.getAttribute("data-apply-xyz"))];
        if (!it) return;
        if (!a4SourceEditor.value.trim()) a4SourceEditor.value = state.resumeTextSnippet || FLASK_SAMPLE_TEXT;
        if (a4SourceEditor.value.includes(it.original)) a4SourceEditor.value = a4SourceEditor.value.replace(it.original, it.xyz_version.replace(/^•\s*/, ""));
        else a4SourceEditor.value += `\n${it.xyz_version}`;
        updateA4Preview();
        showToast("✅ Tópico XYZ aplicado ao Currículo Visual A4!");
      }
    });
  }
  if (runAts5MatrixBtn) runAts5MatrixBtn.addEventListener("click", runAts5Matrix);
  if (refreshSalaryBenchBtn) refreshSalaryBenchBtn.addEventListener("click", renderSalaryAndVault);
  if (saveVaultBtn) {
    saveVaultBtn.addEventListener("click", () => {
      state.vault = {
        linkedin: document.getElementById("vaultLinkedin")?.value?.trim() || "",
        github: document.getElementById("vaultGithub")?.value?.trim() || "",
        salaryExpect: document.getElementById("vaultSalaryExpect")?.value?.trim() || "",
        availability: document.getElementById("vaultAvailability")?.value?.trim() || "",
      };
      localStorage.setItem("vagamatch_copilot_vault", JSON.stringify(state.vault));
      showToast("🔐 Cofre Application Copilot salvo!");
    });
  }
  if (vaultQuickCopyBar) {
    vaultQuickCopyBar.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-copy-vault-el]");
      if (!btn) return;
      const val = document.getElementById(btn.getAttribute("data-copy-vault-el"))?.value?.trim() || "";
      if (!val) { showToast("Preencha o campo acima primeiro."); return; }
      try { await navigator.clipboard.writeText(val); showToast("📋 Copiado!"); } catch {}
    });
  }

  if (homeRefreshBtn) homeRefreshBtn.addEventListener("click", () => loadHomeLiveJobs(true));
  if (manualRefreshBtn) manualRefreshBtn.addEventListener("click", () => triggerResearch(true, true));
  if (autoRefreshCheck) {
    autoRefreshCheck.addEventListener("change", () => {
      showToast(autoRefreshCheck.checked ? "🟢 Auto-atualização ativada (a cada 5 min)" : "⏸ Auto-atualização pausada");
    });
  }

  // =========================================================================
  // VagaPulse Elite Edition — Hero KPIs, Smart Sidebar (10 itens),
  // Career Intelligence Radar SVG, Notificações Reais & Ajuda
  // =========================================================================
  function buildCareerRadarSvg(axes = []) {
    const safeAxes = axes.length ? axes : [
      { label: "ATS", value: 0 }, { label: "Skills", value: 0 }, { label: "Match", value: 0 },
      { label: "Mercado", value: 0 }, { label: "Perfil", value: 0 }, { label: "Pipeline", value: 0 },
    ];
    const n = safeAxes.length;
    const cx = 140, cy = 135, maxR = 88;
    const pt = (i, pct) => {
      const r = (Math.max(0, Math.min(100, Number(pct) || 0)) / 100) * maxR;
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    const rings = [25, 50, 75, 100].map((lv) => `<polygon points="${Array.from({ length: n }, (_, i) => pt(i, lv).map((v) => v.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="rgba(130,160,220,0.22)" stroke-width="1"/>`).join("");
    const spokes = safeAxes.map((ax, i) => {
      const [x, y] = pt(i, 100);
      const [lx, ly] = pt(i, 124);
      const anchor = lx < cx - 10 ? "end" : lx > cx + 10 ? "start" : "middle";
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(130,160,220,0.20)" stroke-width="1"/><text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="${anchor}" fill="var(--text-secondary)" font-size="9.5" font-weight="600" font-family="Inter, sans-serif">${escapeHtml(ax.label)} (${Math.round(ax.value)}%)</text>`;
    }).join("");
    const polyPoints = safeAxes.map((ax, i) => pt(i, ax.value).map((v) => v.toFixed(1)).join(",")).join(" ");
    const dots = safeAxes.map((ax, i) => {
      const [x, y] = pt(i, ax.value);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.8" fill="#00cfff" stroke="#050b19" stroke-width="1.5"/>`;
    }).join("");
    return `<svg viewBox="0 0 280 270" role="img" aria-label="Radar de Empregabilidade"><defs><linearGradient id="eliteRadarGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#635bff" stop-opacity="0.46"/><stop offset="100%" stop-color="#00cfff" stop-opacity="0.28"/></linearGradient></defs>${rings}${spokes}<polygon points="${polyPoints}" fill="url(#eliteRadarGrad)" stroke="#635bff" stroke-width="2" stroke-linejoin="round"/>${dots}</svg>`;
  }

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

  function buildTemporalSparklineSvg(history = []) {
    const pts = (Array.isArray(history) ? history : []).slice(-10);
    if (!pts.length) return `<div class="hint" style="padding:12px 0;text-align:center;">Analise ou edite seu currículo para registrar o primeiro marco de evolução real.</div>`;
    const w = 360, h = 112, padX = 24, padY = 16, plotW = w - padX * 2, plotH = h - padY * 2 - 14;
    const xFor = (i) => (pts.length === 1 ? w / 2 : padX + (i / (pts.length - 1)) * plotW);
    const yFor = (val) => padY + plotH - (Math.max(0, Math.min(100, Number(val) || 0)) / 100) * plotH;
    const gridLines = [25, 50, 75, 100].map((v) => `<line x1="${padX}" y1="${yFor(v).toFixed(1)}" x2="${w - padX}" y2="${yFor(v).toFixed(1)}" stroke="rgba(130,160,220,0.14)" stroke-width="1" stroke-dasharray="3 3"/>`).join("");
    const atsCoords = pts.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.ats).toFixed(1)}`).join(" ");
    const areaPath = pts.length > 1 ? `M ${xFor(0).toFixed(1)},${(padY + plotH).toFixed(1)} L ${pts.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.ats).toFixed(1)}`).join(" L ")} L ${xFor(pts.length - 1).toFixed(1)},${(padY + plotH).toFixed(1)} Z` : "";
    const dots = pts.map((p, i) => `<circle cx="${xFor(i).toFixed(1)}" cy="${yFor(p.ats).toFixed(1)}" r="3.6" fill="#10d6a0" stroke="#050b19" stroke-width="1.5"><title>${escapeHtml(p.label || `v${i + 1}`)}: ATS ${Math.round(p.ats)}/100</title></circle><text x="${xFor(i).toFixed(1)}" y="${(h - 4).toFixed(1)}" text-anchor="middle" fill="var(--text-muted)" font-size="8.5" font-family="Inter, sans-serif">${escapeHtml(p.label || `v${i + 1}`)}</text>`).join("");
    const delta = Math.round((Number(pts[pts.length - 1].ats) || 0) - (Number(pts[0].ats) || 0));
    const deltaTag = pts.length > 1 ? `${delta >= 0 ? "+" : ""}${delta} pts desde ${escapeHtml(pts[0].label || "v1")}` : `Marco inicial: ${Math.round(pts[0].ats)}/100`;
    return `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span class="hint" style="font-size:0.74rem;">${pts.length} registro(s) reais de currículo</span><span class="prio-badge ${delta >= 0 ? "prio-low" : "prio-mid"}">${deltaTag}</span></div><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Evolução temporal do Score ATS" style="width:100%;height:auto;display:block;"><defs><linearGradient id="eliteSparkGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#10d6a0" stop-opacity="0.34"/><stop offset="100%" stop-color="#10d6a0" stop-opacity="0.02"/></linearGradient></defs>${gridLines}${areaPath ? `<path d="${areaPath}" fill="url(#eliteSparkGrad)"/>` : ""}${pts.length > 1 ? `<polyline points="${atsCoords}" fill="none" stroke="#10d6a0" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}${dots}</svg>`;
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
    safeStorageSet("vagamatch_ats_history", state.atsHistory);
    if (cleanText.length >= 30) {
      state.resumeVersions.unshift({ id: `ver-${Date.now()}`, label: nowLabel, ats: score, words, text: cleanText.slice(0, 15000), at: Date.now() });
      state.resumeVersions = state.resumeVersions.slice(0, 6);
      safeStorageSet("vagamatch_resume_versions", state.resumeVersions);
    }
    renderAtsVersionsStrip();
  }

  function renderAtsVersionsStrip() {
    if (!atsVersionsStrip) return;
    if (!state.resumeVersions.length) { atsVersionsStrip.classList.add("hidden"); atsVersionsStrip.innerHTML = ""; return; }
    atsVersionsStrip.classList.remove("hidden");
    const baseScore = state.resumeVersions[state.resumeVersions.length - 1]?.ats ?? 0;
    atsVersionsStrip.innerHTML =
      `<span class="meta-label">Versões salvas:</span>` +
      state.resumeVersions.map((v, idx) => {
        const diff = v.ats - baseScore;
        const diffStr = idx < state.resumeVersions.length - 1 && diff !== 0 ? ` (${diff > 0 ? "+" : ""}${diff})` : "";
        return `<button type="button" class="ats-version-chip" data-restore-ver="${idx}" title="Restaurar versão salva em ${new Date(v.at).toLocaleString("pt-BR")}">${escapeHtml(v.label)} · ATS ${v.ats}${diffStr}</button>`;
      }).join("");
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
    if (!state.recentSearches.length) { recentSearchesBar.classList.add("hidden"); recentSearchesBar.innerHTML = ""; return; }
    recentSearchesBar.classList.remove("hidden");
    recentSearchesBar.innerHTML =
      `<span>Recentes:</span>` +
      state.recentSearches.slice(0, 5).map((s, idx) => `<button type="button" class="recent-search-chip" data-recent-search-idx="${idx}">${escapeHtml(s.label)}</button>`).join("") +
      `<button type="button" class="btn-link" data-clear-recent-searches="1" style="font-size:0.72rem;">Limpar</button>`;
  }
  if (recentSearchesBar) {
    recentSearchesBar.addEventListener("click", (e) => {
      if (e.target.closest("[data-clear-recent-searches]")) {
        state.recentSearches = [];
        safeStorageSet("vagamatch_recent_searches", []);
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
      safeStorageSet("vagamatch_recent_searches", state.recentSearches);
      renderRecentSearchesBar();
    }
    const isRemotoLoc = /^remot[oa]?$/i.test(loc);
    const combinedQuery = isRemotoLoc ? q : [q, loc].filter(Boolean).join(" ");
    if (!state.profile) {
      await analyzeUpload({ useSample: true });
    } else {
      resultsSection?.classList.remove("hidden");
      uploadSection?.classList.add("hidden");
    }
    if (queryInput) queryInput.value = combinedQuery;
    if (isRemotoLoc && modalityFilter) modalityFilter.value = "Remoto";
    if (combinedQuery || isRemotoLoc) triggerResearch(true);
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
      if (dest === "antifraud") { securityGuardBtn?.click(); return; }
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
      if (dest === "settings") { openCareerStudio("salary"); return; }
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
    if (careerRadarStage) careerRadarStage.innerHTML = buildCareerRadarSvg(axes);
    if (careerEvolutionStage) careerEvolutionStage.innerHTML = buildTemporalSparklineSvg(state.atsHistory);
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
      careerIntelCourses.innerHTML = state.courses.length
        ? state.courses.slice(0, 4).map((c) => `<a class="course-card" href="${escapeHtml(safeHttpUrl(c.url))}" target="_blank" rel="noopener noreferrer"><div class="course-top"><span class="course-skill-tag">${escapeHtml(c.target_skill)}</span><span class="course-cost-tag">${escapeHtml(c.cost || "Gratuito")}</span></div><strong class="course-title">${escapeHtml(c.title)}</strong><span class="course-provider">${escapeHtml(c.provider)} ↗</span></a>`).join("")
        : `<span class="hint">Recomendações aparecerão automaticamente ao detectar lacunas de competência.</span>`;
    }
    renderCareerGoalsList();
    careerIntelModal.classList.remove("hidden");
  }

  if (careerIntelTopBtn) careerIntelTopBtn.addEventListener("click", openCareerIntelModal);
  if (careerIntelGaps) {
    careerIntelGaps.addEventListener("click", (e) => {
      const masterBtn = e.target.closest("[data-radar-master]");
      if (masterBtn) {
        const sk = masterBtn.getAttribute("data-radar-master");
        if (sk && !state.skills.some((s) => s.toLowerCase() === sk.toLowerCase())) {
          state.skills.push(sk);
          renderSkills();
          triggerResearch(true);
          showToast(`Skill "${sk}" adicionada ao seu perfil!`);
          setTimeout(() => openCareerIntelModal(), 400);
        }
        return;
      }
      const goalBtn = e.target.closest("[data-radar-goal]");
      if (goalBtn) {
        const sk = goalBtn.getAttribute("data-radar-goal");
        if (sk) {
          state.careerGoals.unshift({ text: `Dominar ${sk} e incluir projetos práticos no currículo`, done: false, createdAt: Date.now() });
          state.careerGoals = state.careerGoals.slice(0, 20);
          safeStorageSet("vagamatch_career_goals", state.careerGoals);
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
    if (!rows.length) { showToast("Nenhuma vaga no Kanban para exportar."); return; }
    const headers = ["Etapa", "Cargo", "Empresa", "Match%", "Modalidade", "UltimaAtualizacao", "Movimentacoes", "NotasCRM", "URL"];
    const lines = [headers.join(";")];
    for (const r of rows) {
      const dt = state.trackerDates[r.id] ? new Date(state.trackerDates[r.id]).toLocaleDateString("pt-BR") : "";
      const moves = Array.isArray(state.trackerHistory[r.id]) ? state.trackerHistory[r.id].length : 0;
      lines.push([r.stage, r.job.title, r.job.company, r.job.match_score, r.job.modality, dt, moves, state.jobNotes[r.id] || "", r.job.url || ""].map((v) => `"${String(v).replaceAll('"', '""')}"`).join(";"));
    }
    downloadBlob(new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" }), `vagapulse_kanban_pipeline_${new Date().toISOString().slice(0, 10)}.csv`);
    showToast(`Pipeline Kanban (${rows.length} vagas) exportado em .CSV!`);
  }

  if (runFraudAuditBtn && fraudAuditOutput) {
    runFraudAuditBtn.addEventListener("click", async () => {
      const cleanUrl = String(fraudAuditUrlInput?.value || "").trim();
      const cleanCompany = String(fraudAuditCompanyInput?.value || "").trim();
      const cleanText = String(fraudAuditTextInput?.value || "").trim();
      fraudAuditOutput.classList.remove("hidden");
      fraudAuditOutput.innerHTML = `<div class="hint">Executando auditoria Trust Intelligence 3.0...</div>`;
      try {
        const resp = await fetch("/api/v3/trust/audit-job", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: cleanUrl, company: cleanCompany, description: cleanText }),
        });
        const data = await resp.json();
        const a = data.audit;
        if (!resp.ok || !a) throw new Error(data.error || "Falha na auditoria.");
        const verdictCls = a.risk_score >= 45 ? "verdict-danger" : a.risk_score >= 20 || a.tier === "Informação insuficiente" ? "verdict-warn" : "verdict-safe";
        const gaugeCls = a.risk_score >= 45 ? "score-low" : a.risk_score >= 20 ? "score-mid" : "score-high";
        const sigHtml = (a.signals || []).length
          ? a.signals.map((s) => `<div class="fraud-signal-item"><span class="prio-badge ${s.severity === "CRÍTICA" || s.severity === "ALTA" ? "prio-high" : "prio-mid"}">${escapeHtml(s.severity)}</span><div><strong>${escapeHtml(s.description)}</strong><div class="hint">Evidência: "${escapeHtml(s.evidence)}"</div></div></div>`).join("")
          : `<div class="fraud-signal-item"><div><strong>Sem sinais críticos identificados</strong><div class="hint">${escapeHtml(a.limitations)}</div></div></div>`;
        fraudAuditOutput.innerHTML = `
          <div class="fraud-hero-card">
            <div>
              <span class="fraud-verdict-badge ${verdictCls}">${escapeHtml(a.tier)}</span>
              <h4 class="u-mt-6">Resultado Trust Intelligence 3.0</h4>
              <p class="hint">${escapeHtml((a.recommendations || []).join(" "))}</p>
            </div>
            ${buildRadialGaugeHtml(a.trust_score, gaugeCls, "CONFIANÇA")}
          </div>
          <div class="fraud-pillars-grid">
            <div class="fraud-pillar-card"><span>Classificação</span><strong>${escapeHtml(a.tier)}</strong></div>
            <div class="fraud-pillar-card"><span>Domínio</span><strong>${escapeHtml(a.domain)}</strong></div>
            <div class="fraud-pillar-card"><span>Risco</span><strong class="tabular-num">${a.risk_score}/100 (${a.confidence}% conf.)</strong></div>
            <div class="fraud-pillar-card"><span>Ghost Job</span><strong>${escapeHtml(a.ghost_job?.status || "—")}</strong></div>
          </div>
          ${sigHtml}`;
      } catch (err) {
        fraudAuditOutput.innerHTML = `<div class="status-callout">${escapeHtml(err.message || "Não foi possível concluir a auditoria.")}</div>`;
      }
    });
  }

  // VagaPulse 3.0 Hub Tabs, Master Profile API (/api/v3/*), Watchlist 360° & STAR Copilot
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
      if (target === "master") loadMasterProfileFromApi();
      if (target === "watchlist") renderWatchlistTabFlask();
      if (target === "star") runStarAndAts2Flask();
    });
  });

  async function loadMasterProfileFromApi() {
    try {
      const r = await fetch("/api/v3/master-profile");
      if (!r.ok) return;
      const d = await r.json();
      const mp = d.profile || {};
      const comp = d.completeness || { completeness_score: 0, provenance_counts: { resume: 0, user_declared: 0 } };
      state.masterProfile = mp;
      if (Array.isArray(mp.watchlist_rules) && mp.watchlist_rules.length) {
        state.watchlistRules = mp.watchlist_rules;
        safeStorageSet("vagamatch_watchlist_rules", state.watchlistRules);
      }
      if (masterProfileStats) {
        masterProfileStats.innerHTML = `
          <div class="metric-tile"><span>Completude Perfil Mestre</span><strong>${comp.completeness_score}%</strong></div>
          <div class="metric-tile"><span>Skills do Currículo</span><strong>${comp.provenance_counts?.resume ?? 0}</strong></div>
          <div class="metric-tile"><span>Skills Declaradas</span><strong>${comp.provenance_counts?.user_declared ?? 0}</strong></div>
          <div class="metric-tile"><span>PII em Repouso</span><strong>Criptografado ✓</strong></div>`;
      }
      if (mpFullNameInput) mpFullNameInput.value = mp.full_name || "";
      if (mpHeadlineInput) mpHeadlineInput.value = mp.headline || "";
      if (mpEmailInput) mpEmailInput.value = mp.email || state.profile?.email || "";
      if (mpLinkedinInput) mpLinkedinInput.value = mp.linkedin || state.profile?.linkedin || "";
      if (mpExperiencesInput) mpExperiencesInput.value = (mp.experiences || []).join("\n");
      if (mpConsentStorage) mpConsentStorage.checked = mp.lgpd_consent?.storage !== false;
      if (mpConsentMatching) mpConsentMatching.checked = mp.lgpd_consent?.matching !== false;
      if (mpConsentCopilot) mpConsentCopilot.checked = mp.lgpd_consent?.copilot !== false;
    } catch {}
  }

  if (saveMasterProfileBtn) {
    saveMasterProfileBtn.addEventListener("click", async () => {
      const payload = {
        full_name: mpFullNameInput?.value?.trim() || "",
        headline: mpHeadlineInput?.value?.trim() || "",
        email: mpEmailInput?.value?.trim() || "",
        linkedin: mpLinkedinInput?.value?.trim() || "",
        experiences: (mpExperiencesInput?.value || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        skills: state.skills,
        seniority: state.seniority,
        target_roles: state.profile?.suggested_roles || [],
        resume_text: state.resumeTextSnippet || "",
        watchlist_rules: state.watchlistRules,
        lgpd_consent: {
          storage: Boolean(mpConsentStorage?.checked),
          matching: Boolean(mpConsentMatching?.checked),
          copilot: Boolean(mpConsentCopilot?.checked),
        },
      };
      try {
        const r = await fetch("/api/v3/master-profile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Erro ao salvar Perfil Mestre.");
        state.masterProfile = d.profile;
        safeStorageSet("vagamatch_master_profile_v3", d.profile);
        loadMasterProfileFromApi();
        showToast("Perfil Mestre salvo e criptografado na sessão!");
      } catch (err) {
        showToast(err.message || "Falha ao salvar Perfil Mestre.");
      }
    });
  }

  if (eraseLgpdMasterBtn) {
    eraseLgpdMasterBtn.addEventListener("click", async () => {
      const approved = window.confirm("Ação de alto impacto (LGPD): confirmar exclusão completa do Perfil Mestre na sessão e dados locais?");
      if (!approved) return;
      try {
        await fetch("/api/v3/master-profile", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ human_approved: true }),
        });
      } catch {}
      state.masterProfile = {};
      state.watchlistRules = [];
      state.careerGoals = [];
      state.tracker = {};
      state.trackerDates = {};
      state.trackerHistory = {};
      safeStorageSet("vagamatch_master_profile_v3", {});
      safeStorageSet("vagamatch_watchlist_rules", []);
      safeStorageSet("vagamatch_career_goals", []);
      persistTracker();
      loadMasterProfileFromApi();
      renderCareerGoalsList();
      updateHeroLiveMetrics();
      refreshNotificationsBadge();
      showToast("Exclusão LGPD executada com aprovação humana.");
    });
  }

  async function renderWatchlistTabFlask() {
    if (watchlistRulesList) {
      watchlistRulesList.innerHTML = state.watchlistRules.length
        ? state.watchlistRules.map((r, idx) => `<div class="career-goal-row"><span><strong>${escapeHtml(r.keyword)}</strong> · ${escapeHtml(r.modality || "Qualquer")} · Match ≥ ${Number(r.min_score || 0)}%</span><button type="button" class="btn btn-ghost btn-xs" data-wl-remove="${idx}" aria-label="Remover alerta">✕</button></div>`).join("")
        : `<span class="hint">Nenhuma regra ativa. Crie um alerta acima para monitorar oportunidades 360°.</span>`;
    }
    if (watchlistMatchesBox) {
      try {
        const pool = state.jobs.length ? state.jobs : state.homeRawJobs;
        const r = await fetch("/api/v3/watchlist/evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobs: pool, rules: state.watchlistRules }),
        });
        const d = await r.json();
        const alerts = Array.isArray(d.alerts) ? d.alerts : [];
        watchlistMatchesBox.innerHTML = alerts.length
          ? alerts.map((a) => `<div class="career-goal-row"><span><strong>${escapeHtml(a.keyword)}</strong>: ${a.matches_count} vaga(s) · Ex: ${escapeHtml(a.top_matches[0]?.title || "")}</span><span class="prio-badge prio-low">${a.matches_count}</span></div>`).join("")
          : `<span class="hint">Nenhuma correspondência nova nas vagas carregadas.</span>`;
      } catch {}
    }
  }

  if (addWatchlistRuleBtn && wlKeywordInput) {
    addWatchlistRuleBtn.addEventListener("click", () => {
      const kw = wlKeywordInput.value.trim();
      if (!kw) { showToast("Informe uma palavra-chave para o alerta 360°."); return; }
      state.watchlistRules.unshift({
        id: `wl-${Date.now()}`,
        keyword: kw.slice(0, 80),
        modality: wlModalitySelect?.value || "",
        min_score: Math.max(0, Math.min(100, Number(wlMinScoreInput?.value || 0))),
      });
      state.watchlistRules = state.watchlistRules.slice(0, 12);
      wlKeywordInput.value = "";
      safeStorageSet("vagamatch_watchlist_rules", state.watchlistRules);
      renderWatchlistTabFlask();
      showToast(`Alerta 360° criado para "${kw}".`);
    });
  }
  if (watchlistRulesList) {
    watchlistRulesList.addEventListener("click", (e) => {
      const rm = e.target.closest("[data-wl-remove]");
      if (!rm) return;
      state.watchlistRules.splice(Number(rm.getAttribute("data-wl-remove")), 1);
      safeStorageSet("vagamatch_watchlist_rules", state.watchlistRules);
      renderWatchlistTabFlask();
    });
  }

  async function runStarAndAts2Flask() {
    const resumeText = (state.resumeTextSnippet || state.masterProfile?.resume_text || "").trim();
    const jobDesc = starJobDescInput?.value?.trim() || "";
    try {
      const [atsR, starR] = await Promise.all([
        fetch("/api/v3/ats/diagnose", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resume_text: resumeText, job_description: jobDesc }) }),
        fetch("/api/v3/copilot/star-coach", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            job_title: starJobTitleInput?.value || "",
            company: starCompanyInput?.value || "",
            job_description: jobDesc,
            master_profile: { skills: state.skills, seniority: state.seniority, experiences: state.masterProfile?.experiences || [] },
          }),
        }),
      ]);
      const atsD = (await atsR.json()).diagnosis;
      const coach = (await starR.json()).star_coach;
      if (ats2DiagnosisOutput && atsD) {
        ats2DiagnosisOutput.innerHTML = `
          <div class="pitch-box">
            <strong>ATS Intelligence 2.0 — Diagnóstico Estrutural, Semântico e de Evidências</strong>
            <div class="metric-tile-grid u-mt-6">
              <div class="metric-tile"><span>Score Global 2.0</span><strong>${atsD.overall_score}/100</strong></div>
              <div class="metric-tile"><span>Estrutura</span><strong>${atsD.structural_score}/100</strong></div>
              <div class="metric-tile"><span>Semântica</span><strong>${atsD.semantic_score}/100</strong></div>
              <div class="metric-tile"><span>Evidências Reais</span><strong>${atsD.evidence_score}/100</strong></div>
            </div>
            <ul class="adapt-list u-mt-6">${(atsD.recommendations || []).map((r) => `<li><span class="adapt-dot"></span><span>${escapeHtml(r)}</span></li>`).join("")}</ul>
            <p class="hint u-mt-6"><strong>Limitação declarada:</strong> ${escapeHtml(atsD.limitations)}</p>
          </div>`;
      }
      if (starCoachOutput && coach) {
        starCoachOutput.innerHTML = `
          <div class="pitch-box">
            <strong>Copiloto STAR (${escapeHtml(coach.target_role)} · ${escapeHtml(coach.target_company)})</strong>
            <p class="hint">${escapeHtml(coach.zero_hallucination_notice)}</p>
            ${(coach.star_stories || []).map((st) => `<div class="interview-q-card u-mt-6"><span class="interview-cat">${escapeHtml(st.competency)}</span><strong>${escapeHtml(st.prompt)}</strong><p><strong>S:</strong> ${escapeHtml(st.star_template.S_situacao)}</p><p><strong>T:</strong> ${escapeHtml(st.star_template.T_tarefa)}</p><p><strong>A:</strong> ${escapeHtml(st.star_template.A_acao)}</p><p><strong>R:</strong> ${escapeHtml(st.star_template.R_resultado)}</p></div>`).join("")}
            <p class="hint u-mt-6"><strong>Defesa de lacunas:</strong> ${escapeHtml(coach.gap_defense_strategy)}</p>
          </div>`;
      }
    } catch {}
  }
  if (runStarAndAts2Btn) runStarAndAts2Btn.addEventListener("click", runStarAndAts2Flask);
  if (exportCareerReportBtn) {
    exportCareerReportBtn.addEventListener("click", () => {
      const now = new Date().toLocaleString("pt-BR");
      const atsScoreVal = state.profile?.ats_audit?.score ?? "N/A";
      const top15 = state.jobs.slice(0, 15);
      const avgMatch = top15.length ? Math.round(top15.reduce((s, j) => s + Number(j.match_score || 0), 0) / top15.length) : 0;
      const stageMap = {};
      for (const st of Object.values(state.tracker || {})) {
        const k = normalizeKanbanStage(st) || "Sem status";
        stageMap[k] = (stageMap[k] || 0) + 1;
      }
      const md = [
        `# Relatório de Inteligência de Carreira — VagaPulse Elite Edition`,
        `Gerado em: ${now}`,
        ``,
        `## Resumo Executivo (Dados Reais)`,
        `- **Currículo**: ${state.profile?.filename || "Nenhum arquivo enviado"}`,
        `- **Score ATS**: ${atsScoreVal}/100 (${state.profile?.ats_audit?.level || "Não analisado"})`,
        `- **Competências**: ${state.skills.length} (${state.skills.slice(0, 18).join(", ") || "nenhuma"})`,
        `- **Oportunidades analisadas**: ${state.jobs.length} · Match médio (Top 15): ${top15.length ? `${avgMatch}%` : "N/A"}`,
        ``,
        `## Pipeline Kanban`,
        ...(Object.keys(stageMap).length ? Object.entries(stageMap).map(([k, v]) => `- **${k}**: ${v} vaga(s)`) : [`- Nenhuma candidatura no Kanban.`]),
        ``,
        `## Lacunas Prioritárias`,
        ...(state.skillGaps.length ? state.skillGaps.slice(0, 10).map((g) => `- **${g.skill}** (${g.demand_pct}% das vagas)`) : [`- Nenhuma lacuna crítica detectada.`]),
        ``,
        `## Evolução ATS`,
        ...(state.atsHistory.length ? state.atsHistory.slice(-10).map((h) => `- ${h.label}: ATS **${Math.round(h.ats)}/100** (${h.skillsCount ?? 0} skills)`) : [`- Sem registros anteriores.`]),
        ``,
        `## Metas Profissionais`,
        ...(state.careerGoals.length ? state.careerGoals.map((g) => `- [${g.done ? "x" : " "}] ${g.text}`) : [`- Nenhuma meta cadastrada.`]),
      ].join("\n");
      downloadBlob(new Blob([md], { type: "text/markdown;charset=utf-8;" }), `vagapulse_relatorio_carreira_${new Date().toISOString().slice(0, 10)}.md`);
      showToast("Relatório executivo de carreira (.MD) exportado!");
    });
  }
  if (closeCareerIntelBtn && careerIntelModal) {
    closeCareerIntelBtn.addEventListener("click", () => careerIntelModal.classList.add("hidden"));
    careerIntelModal.addEventListener("click", (e) => { if (e.target === careerIntelModal) careerIntelModal.classList.add("hidden"); });
  }
  if (addCareerGoalBtn && careerGoalInput) {
    const addGoal = () => {
      const txt = careerGoalInput.value.trim();
      if (!txt) return;
      state.careerGoals.unshift({ text: txt.slice(0, 140), done: false, createdAt: Date.now() });
      state.careerGoals = state.careerGoals.slice(0, 20);
      careerGoalInput.value = "";
      safeStorageSet("vagamatch_career_goals", state.careerGoals);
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
        safeStorageSet("vagamatch_career_goals", state.careerGoals);
        renderCareerGoalsList();
      }
    });
    careerGoalsList.addEventListener("change", (e) => {
      const cb = e.target.closest("[data-goal-toggle]");
      if (cb) {
        const idx = Number(cb.getAttribute("data-goal-toggle"));
        if (state.careerGoals[idx]) {
          state.careerGoals[idx].done = cb.checked;
          safeStorageSet("vagamatch_career_goals", state.careerGoals);
          renderCareerGoalsList();
        }
      }
    });
  }

  function buildRealNotifications() {
    const items = [];
    const now = Date.now();
    const jobsMap = new Map(state.jobs.map((j) => [j.id, j]));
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
    const highCount = state.jobs.filter((j) => Number(j.match_score || 0) >= 80).length;
    if (highCount > 0) {
      items.push({
        title: `${highCount} vaga(s) com Match ≥ 80%`,
        detail: "Oportunidades de alta compatibilidade prontas para adaptação de currículo.",
        action: () => { jobsGrid?.scrollIntoView({ behavior: "smooth" }); },
      });
    }
    const wlPool = state.jobs.length ? state.jobs : state.homeRawJobs;
    for (const rule of state.watchlistRules || []) {
      const kw = String(rule?.keyword || "").trim().toLowerCase();
      if (!kw) continue;
      const mod = String(rule?.modality || "").trim().toLowerCase();
      const minSc = Number(rule?.min_score || 0);
      const hits = wlPool.filter((j) => {
        const hay = `${j.title || ""} ${j.company || ""} ${(j.skills || []).join(" ")} ${j.description || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
        if (mod && !String(j.modality || "").toLowerCase().includes(mod)) return false;
        if (minSc > 0 && Number(j.match_score || 0) < minSc) return false;
        return true;
      });
      if (hits.length) {
        items.push({
          title: `Alerta 360°: ${rule.keyword} (${hits.length} vaga${hits.length > 1 ? "s" : ""})`,
          detail: `Ex: ${hits[0].title} · ${hits[0].company}`,
          action: () => { openCareerIntelModal(); document.querySelector('[data-v3-tab="watchlist"]')?.click(); },
        });
      }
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
      notificationsList.innerHTML = `<div class="notif-empty">Tudo em dia! Nenhum alerta de follow-up ou ATS pendente.</div>`;
      return;
    }
    notificationsList._items = items;
    notificationsList.innerHTML = items.map((it, idx) => `<div class="notif-item" data-notif-idx="${idx}" style="cursor:pointer;"><strong>${escapeHtml(it.title)}</strong><p>${escapeHtml(it.detail)}</p></div>`).join("");
  }

  if (notificationsBtn && notificationsPopover) {
    notificationsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const hidden = notificationsPopover.classList.toggle("hidden");
      notificationsBtn.setAttribute("aria-expanded", String(!hidden));
      if (!hidden) renderNotificationsList();
    });
    if (closeNotifBtn) closeNotifBtn.addEventListener("click", () => { notificationsPopover.classList.add("hidden"); notificationsBtn.setAttribute("aria-expanded", "false"); });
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

  if (helpGuideBtn && helpGuideModal) helpGuideBtn.addEventListener("click", () => helpGuideModal.classList.remove("hidden"));
  if (closeHelpGuideBtn && helpGuideModal) {
    closeHelpGuideBtn.addEventListener("click", () => helpGuideModal.classList.add("hidden"));
    helpGuideModal.addEventListener("click", (e) => { if (e.target === helpGuideModal) helpGuideModal.classList.add("hidden"); });
  }

  // Carrega vagas automaticamente ao abrir a página e inicia atualização periódica
  loadHomeLiveJobs(false);
  updateHeroLiveMetrics();
  refreshNotificationsBadge();
  renderRecentSearchesBar();
  renderAtsVersionsStrip();
  startAutoRefreshLoop();
})();
