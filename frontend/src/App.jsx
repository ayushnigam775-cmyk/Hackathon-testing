import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./App.css";
import {
  addTextEvidence,
  askCaseAssistant,
  compareCaseClaims,
  createCase,
  extractDeterministicClaims,
  extractGeminiEvidenceClaims,
  getApiBaseUrl,
  getAiStatus,
  getAssistantHistory,
  getCaseAuditEvents,
  getCaseClaims,
  getCaseFindings,
  getCaseGraph,
  getCaseNextCheck,
  getCaseTimeline,
  getEvidenceSource,
  getHealth,
  getEvaluationMetrics,
  getReportUrl,
  getCases,
  indexCaseEvidence,
  importWhatsAppChat,
  reviewClaim,
  uploadEvidence,
  updateCase,
  verifyEvidence,
} from "./services/api";
import {
  ActivityPage,
  AssistantPage,
  CaseExplorerPage,
  ClaimDriftPage,
  EvidencePage,
  EvaluationPage,
  GraphPage,
  NewInvestigationPage,
  OverviewPage,
  PassportPage,
  SettingsPage,
} from "./components/Pages";
import { Badge, Icon } from "./components/Ui";

const navigation = [
  { section: "WORKSPACE", items: [
    { id: "overview", label: "Overview", icon: "overview" },
    { id: "new-investigation", label: "New investigation", icon: "add" },
    { id: "case-explorer", label: "Case explorer", icon: "cases" },
  ] },
  { section: "ANALYSIS", items: [
    { id: "evidence", label: "Evidence timeline", icon: "timeline" },
    { id: "drift", label: "Claim drift analysis", icon: "drift" },
    { id: "assistant", label: "Case assistant", icon: "activity" },
    { id: "graph", label: "Scam intelligence graph", icon: "graph" },
  ] },
  { section: "RECORDS", items: [
    { id: "passport", label: "Evidence passport", icon: "passport" },
    { id: "activity", label: "Activity & audit log", icon: "activity" },
  ] },
  { section: "SYSTEM", items: [
    { id: "evaluation", label: "Evaluation metrics", icon: "drift" },
    { id: "settings", label: "Settings", icon: "settings" },
  ] },
];

const pageTitles = Object.fromEntries(
  navigation.flatMap((group) => group.items.map((item) => [item.id, item.label]))
);

function messageOf(result, key) {
  if (result.status === "fulfilled") return "";
  return result.reason?.message || `${key} could not be loaded`;
}

function resultData(result, key) {
  return result.status === "fulfilled" ? result.value?.[key] ?? null : null;
}

function App() {
  const [activeView, setActiveView] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cases, setCases] = useState([]);
  const [summaries, setSummaries] = useState({});
  const [selectedCaseId, setSelectedCaseId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [health, setHealth] = useState({ status: "checking", message: "Checking API..." });
  const [aiStatus, setAiStatus] = useState(null);
  const [evaluationMetrics, setEvaluationMetrics] = useState(null);
  const [evaluationLoading, setEvaluationLoading] = useState(false);
  const [evaluationError, setEvaluationError] = useState("");
  const [assistantMessages, setAssistantMessages] = useState([]);
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantHistoryError, setAssistantHistoryError] = useState("");
  const [assistantIndexResult, setAssistantIndexResult] = useState(null);
  const [assistantIndexBusy, setAssistantIndexBusy] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [compareLoading, setCompareLoading] = useState(false);
  const [pageError, setPageError] = useState("");
  const [pageNotice, setPageNotice] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");
  const globalSearchInput = useRef(null);
  const [correctionDrafts, setCorrectionDrafts] = useState({});
  const [verification, setVerification] = useState({});
  const [comparisonState, setComparisonState] = useState({
    caseId: null,
    comparisons: null,
    recommendation: null,
  });
  const [sourcePanel, setSourcePanel] = useState(null);
  const detailRequest = useRef(0);
  const assistantHistoryRequest = useRef(0);

  const checkBackend = useCallback(async () => {
    try {
      const response = await getHealth();
      setHealth({
        status: response.status === "healthy" ? "healthy" : "unavailable",
        message: response.message || response.service || "Backend responded",
      });
    } catch (error) {
      setHealth({ status: "unavailable", message: error.message });
    }
  }, []);

  const checkAiStatus = useCallback(async () => {
    try {
      setAiStatus(await getAiStatus());
    } catch (error) {
      setAiStatus({ configured: false, status_error: error.message });
    }
  }, []);

  const loadEvaluation = useCallback(async () => {
    setEvaluationLoading(true);
    setEvaluationError("");
    try {
      setEvaluationMetrics(await getEvaluationMetrics());
    } catch (error) {
      setEvaluationError(error.message);
    } finally {
      setEvaluationLoading(false);
    }
  }, []);

  const loadWorkspace = useCallback(async (preferredCaseId = null, preserveMessages = false) => {
    setWorkspaceLoading(true);
    if (!preserveMessages) {
      setPageError("");
      setPageNotice("");
    }
    try {
      const caseList = await getCases();
      if (!Array.isArray(caseList)) {
        throw new Error("The cases endpoint did not return a case list.");
      }
      setCases(caseList);
      setSelectedCaseId((current) => {
        const preferred = preferredCaseId ?? current;
        if (preferred !== null && caseList.some((item) => Number(item.id) === Number(preferred))) {
          return Number(preferred);
        }
        return caseList.length ? Number(caseList[0].id) : null;
      });

      const loadedSummaries = await Promise.all(caseList.map(async (item) => {
        const [timelineResult, claimsResult, auditResult] = await Promise.allSettled([
          getCaseTimeline(item.id),
          getCaseClaims(item.id),
          getCaseAuditEvents(item.id),
        ]);
        return [item.id, {
          timeline: resultData(timelineResult, "timeline"),
          claims: resultData(claimsResult, "claims"),
          audit: resultData(auditResult, "events"),
          errors: {
            timeline: messageOf(timelineResult, "Evidence timeline"),
            claims: messageOf(claimsResult, "Claims"),
            audit: messageOf(auditResult, "Audit history"),
          },
        }];
      }));
      setSummaries(Object.fromEntries(loadedSummaries));
      return caseList;
    } catch (error) {
      setPageError(error.message);
      setCases([]);
      setSummaries({});
      return [];
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  const loadCaseDetail = useCallback(async (caseId) => {
    if (!caseId) {
      detailRequest.current += 1;
      setDetail(null);
      setDetailLoading(false);
      return;
    }
    const requestId = ++detailRequest.current;
    setDetailLoading(true);
    setDetail({
      caseId,
      loading: true,
      timeline: null,
      claims: null,
      audit: null,
      graph: null,
      findings: null,
      errors: {},
    });
    const [timelineResult, claimsResult, auditResult, graphResult, findingsResult] =
      await Promise.allSettled([
        getCaseTimeline(caseId),
        getCaseClaims(caseId),
        getCaseAuditEvents(caseId),
        getCaseGraph(caseId),
        getCaseFindings(caseId),
      ]);
    if (requestId !== detailRequest.current) return;
    setDetail({
      caseId,
      loading: false,
      timeline: resultData(timelineResult, "timeline"),
      claims: resultData(claimsResult, "claims"),
      audit: resultData(auditResult, "events"),
      graph: graphResult.status === "fulfilled" ? graphResult.value : null,
      findings: resultData(findingsResult, "findings"),
      errors: {
        timeline: messageOf(timelineResult, "Evidence timeline"),
        claims: messageOf(claimsResult, "Claims"),
        audit: messageOf(auditResult, "Audit history"),
        graph: messageOf(graphResult, "Graph"),
        findings: messageOf(findingsResult, "Findings"),
      },
    });
    setDetailLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      await Promise.all([
        checkBackend(),
        checkAiStatus(),
        loadWorkspace(),
        loadEvaluation(),
      ]);
    };
    bootstrap();
    const intervalId = window.setInterval(() => {
      if (active) checkBackend();
    }, 30000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      detailRequest.current += 1;
    };
  }, [checkBackend, checkAiStatus, loadEvaluation, loadWorkspace]);

  useEffect(() => {
    function handleKeyboardShortcut(event) {
      const target = event.target;
      const isEditingText = target instanceof HTMLElement
        && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

      if (event.key === "/" && !isEditingText && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        globalSearchInput.current?.focus();
      }
      if (event.key === "Escape") {
        setSidebarOpen(false);
        setSourcePanel(null);
      }
    }

    window.addEventListener("keydown", handleKeyboardShortcut);
    return () => window.removeEventListener("keydown", handleKeyboardShortcut);
  }, []);

  useEffect(() => {
    loadCaseDetail(selectedCaseId);
    setComparisonState({ caseId: null, comparisons: null, recommendation: null });
    setCorrectionDrafts({});
  }, [selectedCaseId, loadCaseDetail]);

  useEffect(() => {
    const requestId = ++assistantHistoryRequest.current;
    setAssistantMessages([]);
    setAssistantHistoryError("");
    setAssistantIndexResult(null);
    if (!selectedCaseId) {
      setAssistantLoading(false);
      return undefined;
    }
    setAssistantLoading(true);
    getAssistantHistory(selectedCaseId)
      .then((response) => {
        if (requestId === assistantHistoryRequest.current) {
          setAssistantMessages(response.messages || []);
        }
      })
      .catch((error) => {
        if (requestId === assistantHistoryRequest.current) {
          setAssistantHistoryError(error.message);
        }
      })
      .finally(() => {
        if (requestId === assistantHistoryRequest.current) {
          setAssistantLoading(false);
        }
      });
    return () => {
      assistantHistoryRequest.current += 1;
    };
  }, [selectedCaseId]);

  const selectedCase = useMemo(
    () => cases.find((item) => Number(item.id) === Number(selectedCaseId)) || null,
    [cases, selectedCaseId]
  );

  function navigate(view) {
    setActiveView(view);
    setSidebarOpen(false);
    setPageError("");
  }

  function openCase(caseId, view = "case-explorer") {
    setSelectedCaseId(Number(caseId));
    setActiveView(view);
    setSidebarOpen(false);
  }

  async function refreshAfterMutation(caseId = selectedCaseId) {
    await Promise.all([loadWorkspace(caseId, true), loadCaseDetail(caseId)]);
  }

  async function handleCreateCase(caseData) {
    setActionBusy(true);
    setPageError("");
    setPageNotice("");
    try {
      const created = await createCase(caseData);
      setPageNotice(`Case C-${created.case_id} was created and saved by the backend.`);
      await loadWorkspace(created.case_id);
      await loadCaseDetail(created.case_id);
      return created;
    } catch (error) {
      setPageError(error.message);
      return null;
    } finally {
      setActionBusy(false);
    }
  }

  async function handleUpdateCase(caseId, caseData) {
    setActionBusy(true);
    setPageError("");
    setPageNotice("");
    try {
      await updateCase(caseId, caseData);
      setPageNotice(`Case C-${caseId} was updated.`);
      await refreshAfterMutation(caseId);
      return true;
    } catch (error) {
      setPageError(error.message);
      return false;
    } finally {
      setActionBusy(false);
    }
  }

  async function handleTextEvidence({ sourceType, sourceLabel, rawText }) {
    if (!selectedCaseId) {
      setPageError("Select or create a case before adding evidence.");
      return false;
    }
    setActionBusy(true);
    setPageError("");
    setPageNotice("");
    let evidence;
    try {
      evidence = await addTextEvidence(selectedCaseId, {
        source_type: sourceType,
        source_label: sourceLabel || "Pasted evidence",
        raw_text: rawText,
      });
      try {
        await extractDeterministicClaims(selectedCaseId, evidence.evidence_id);
        setPageNotice(`Evidence E-${evidence.evidence_id} is saved. Deterministic draft claims were extracted.`);
      } catch (error) {
        setPageError(`Evidence E-${evidence.evidence_id} was saved, but claim extraction failed: ${error.message}`);
      }
      await refreshAfterMutation(selectedCaseId);
      return true;
    } catch (error) {
      setPageError(error.message);
      return false;
    } finally {
      setActionBusy(false);
    }
  }

  async function handleFileUpload({ sourceType, sourceLabel, file }) {
    if (!selectedCaseId) {
      setPageError("Select or create a case before uploading evidence.");
      return false;
    }
    setActionBusy(true);
    setPageError("");
    setPageNotice("");
    try {
      const evidence = await uploadEvidence(
        selectedCaseId,
        sourceType,
        sourceLabel || file.name,
        file
      );
      if (file.name.toLowerCase().endsWith(".txt")) {
        try {
          await extractDeterministicClaims(selectedCaseId, evidence.evidence_id);
          setPageNotice(`TXT source E-${evidence.evidence_id} is stored and deterministic claims were extracted.`);
        } catch (error) {
          setPageError(`File E-${evidence.evidence_id} was stored, but claim extraction failed: ${error.message}`);
        }
      } else {
        setPageNotice(`Original file E-${evidence.evidence_id} was stored with its SHA-256 hash. Text extraction is not available for this format.`);
      }
      await refreshAfterMutation(selectedCaseId);
      return true;
    } catch (error) {
      setPageError(error.message);
      return false;
    } finally {
      setActionBusy(false);
    }
  }

  async function handleWhatsAppImport(file) {
    if (!selectedCaseId) {
      setPageError("Select or create a case before importing a WhatsApp chat.");
      return false;
    }
    setActionBusy(true);
    setPageError("");
    setPageNotice("");
    try {
      const evidence = await importWhatsAppChat(selectedCaseId, file);
      try {
        await extractDeterministicClaims(selectedCaseId, evidence.evidence_id);
        setPageNotice(`WhatsApp TXT E-${evidence.evidence_id} was imported and deterministic claims were extracted.`);
      } catch (error) {
        setPageError(`WhatsApp TXT E-${evidence.evidence_id} was imported, but claim extraction failed: ${error.message}`);
      }
      await refreshAfterMutation(selectedCaseId);
      return true;
    } catch (error) {
      setPageError(error.message);
      return false;
    } finally {
      setActionBusy(false);
    }
  }

  async function handleGemini(evidenceId, consentGranted) {
    if (!consentGranted) {
      setPageError("Confirm one-time cloud-processing consent before requesting Gemini suggestions.");
      return;
    }
    setActionBusy(true);
    setPageError("");
    setPageNotice("");
    try {
      const result = await extractGeminiEvidenceClaims(selectedCaseId, evidenceId);
      setPageNotice(`${result.claims.length} Gemini suggestion(s) saved as draft claims. Review them against the source.`);
      await refreshAfterMutation(selectedCaseId);
    } catch (error) {
      setPageError(error.message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleVerify(evidenceId) {
    setPageError("");
    try {
      const result = await verifyEvidence(selectedCaseId, evidenceId);
      setVerification((current) => ({ ...current, [evidenceId]: result }));
    } catch (error) {
      setPageError(error.message);
      setVerification((current) => ({
        ...current,
        [evidenceId]: { integrity_verified: false, message: error.message, unavailable: true },
      }));
    }
  }

  async function handleOpenSource(evidenceId) {
    if (!selectedCaseId) return;
    setSourcePanel({ status: "loading", evidenceId });
    try {
      const data = await getEvidenceSource(selectedCaseId, evidenceId);
      setSourcePanel({ status: "ready", evidenceId, data });
    } catch (error) {
      setSourcePanel({ status: "error", evidenceId, error: error.message });
    }
  }

  async function handleReview(claim, status, correctedValue) {
    if (claim.status !== "draft") {
      setPageError("Only draft claims can be reviewed or corrected from this screen.");
      return;
    }
    setActionBusy(true);
    setPageError("");
    setPageNotice("");
    try {
      await reviewClaim(selectedCaseId, claim.claim_id, status, correctedValue);
      setPageNotice(status === "supported" ? "Claim marked supported and audit history updated." : "Correction saved as user-reported and audit history updated.");
      await refreshAfterMutation(selectedCaseId);
    } catch (error) {
      setPageError(error.message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCompare() {
    if (!selectedCaseId) return;
    setCompareLoading(true);
    setPageError("");
    setPageNotice("");
    try {
      const result = await compareCaseClaims(selectedCaseId);
      const next = await getCaseNextCheck(selectedCaseId);
      setComparisonState({
        caseId: selectedCaseId,
        comparisons: result.comparisons || [],
        recommendation: next.recommendation || null,
      });
      setPageNotice("Comparison completed. Review mismatches as verification prompts, not fraud verdicts.");
      await refreshAfterMutation(selectedCaseId);
    } catch (error) {
      setPageError(error.message);
    } finally {
      setCompareLoading(false);
    }
  }

  async function handleAssistantIndex(consentGranted) {
    if (!selectedCaseId) {
      setPageError("Select a case before indexing its evidence.");
      return false;
    }
    setAssistantIndexBusy(true);
    setPageError("");
    setPageNotice("");
    try {
      const result = await indexCaseEvidence(selectedCaseId, consentGranted);
      setAssistantIndexResult(result);
      setPageNotice(
        consentGranted
          ? "Case evidence was indexed with consented Gemini embeddings."
          : "Case evidence was indexed locally; no source text was sent to Gemini."
      );
      return true;
    } catch (error) {
      setPageError(error.message);
      return false;
    } finally {
      setAssistantIndexBusy(false);
    }
  }

  async function handleAssistantSend(question, consentGranted) {
    if (!selectedCaseId) {
      setPageError("Select a case before asking about its evidence.");
      return false;
    }
    setActionBusy(true);
    setPageError("");
    setPageNotice("");
    try {
      const result = await askCaseAssistant(
        selectedCaseId,
        question,
        consentGranted
      );
      setAssistantMessages((current) => [
        ...current,
        result.user_message,
        result.assistant_message,
      ]);
      setPageNotice(
        result.mode === "gemini_grounded"
          ? "Gemini returned a draft answer with checked source quotations."
          : "Case assistant returned retrieved evidence only; no external answer was generated."
      );
      await loadEvaluation();
      return true;
    } catch (error) {
      setPageError(error.message);
      return false;
    } finally {
      setActionBusy(false);
    }
  }

  function handleGlobalSearch(event) {
    event.preventDefault();
    navigate("case-explorer");
  }

  const pageComparisons = comparisonState.caseId === selectedCaseId
    ? comparisonState.comparisons
    : null;
  const pageRecommendation = comparisonState.caseId === selectedCaseId
    ? comparisonState.recommendation
    : null;

  return (
    <div className="app-shell">
      {sidebarOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <button className="brand-lockup" onClick={() => navigate("overview")} aria-label="JobShield AI overview">
          <span className="brand-mark"><Icon name="shield" size={22} /></span>
          <span className="brand-type"><strong>JOBSHIELD <i>AI</i></strong><small>RECRUITMENT INTELLIGENCE</small></span>
        </button>
        <div className="workspace-switch"><span className="workspace-avatar">L</span><span><strong>Local workspace</strong><small>Evidence environment</small></span><Icon name="chevron" size={14} /></div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map((group) => (
            <div className="nav-group" key={group.section}>
              <p className="nav-section-label">{group.section}</p>
              {group.items.map((item) => (
                <button key={item.id} data-view={item.id} className={`nav-item ${activeView === item.id ? "active" : ""}`} onClick={() => navigate(item.id)} aria-current={activeView === item.id ? "page" : undefined}>
                  <Icon name={item.icon} size={17} /><span>{item.label}</span>{activeView === item.id && <i className="nav-active-dot" />}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="local-status"><span className="pulse-dot" /><span><strong>Local-first by default</strong><small>Cloud calls need consent</small></span></div>
          <p>JOBSHIELD AI <span>·</span> DEMO WORKSPACE</p>
        </div>
      </aside>

      <main className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Icon name="menu" size={20} /></button>
            <div className="breadcrumbs"><span>Workspace</span><Icon name="chevron" size={13} /><strong>{pageTitles[activeView]}</strong></div>
          </div>
          <div className="topbar-tools">
            <form className="global-search" onSubmit={handleGlobalSearch}>
              <Icon name="search" size={16} />
              <input ref={globalSearchInput} aria-label="Search cases" value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} placeholder="Search investigations..." />
              {globalSearch && <button type="button" className="icon-button compact search-clear" onClick={() => setGlobalSearch("")} aria-label="Clear search"><Icon name="close" size={14} /></button>}
              <kbd>/</kbd>
            </form>
            <span className={`connection-pill ${health.status}`} title={health.message}><i />{health.status === "healthy" ? "API connected" : health.status === "checking" ? "Connecting" : "API offline"}</span>
            <button className="icon-button topbar-bell" onClick={() => navigate("activity")} aria-label="Open activity and audit log"><Icon name="bell" size={18} /><i /></button>
            <div className="profile-chip" title="Authentication is not implemented"><span className="profile-avatar"><Icon name="user" size={15} /></span><span><strong>LOCAL</strong><small>No account</small></span></div>
          </div>
        </header>

        <div className="content-area" data-view={activeView}>
          {(pageError || pageNotice) && (
            <div className={`flash-message ${pageError ? "flash-error" : "flash-success"}`} role={pageError ? "alert" : "status"}>
              <Icon name={pageError ? "warning" : "check"} size={17} /><span>{pageError || pageNotice}</span>
              <button className="icon-button compact" onClick={() => { setPageError(""); setPageNotice(""); }} aria-label="Dismiss message"><Icon name="close" size={15} /></button>
            </div>
          )}

          {activeView === "overview" && <OverviewPage cases={cases} summaries={summaries} verification={verification} loading={workspaceLoading} onNavigate={navigate} onSelectCase={(id) => openCase(id, "case-explorer")} onRefresh={() => loadWorkspace(selectedCaseId)} />}
          {activeView === "new-investigation" && <NewInvestigationPage onCreate={handleCreateCase} onOpenCase={(id) => openCase(id, "case-explorer")} busy={actionBusy} />}
          {activeView === "case-explorer" && <CaseExplorerPage cases={cases} summaries={summaries} selectedCaseId={selectedCaseId} search={globalSearch} onSearch={setGlobalSearch} onSelectCase={(id) => setSelectedCaseId(Number(id))} onNavigate={navigate} onUpdateCase={handleUpdateCase} updatingCase={actionBusy} loading={workspaceLoading} />}
          {activeView === "evidence" && <EvidencePage caseRecord={selectedCase} detail={detail} loading={detailLoading} onAddText={handleTextEvidence} onUpload={handleFileUpload} onWhatsApp={handleWhatsAppImport} onOpenSource={handleOpenSource} onVerify={handleVerify} verification={verification} onGemini={handleGemini} busy={actionBusy} />}
          {activeView === "drift" && <ClaimDriftPage caseRecord={selectedCase} detail={detail} comparisons={pageComparisons} nextCheck={pageRecommendation} compareLoading={compareLoading} correctionDrafts={correctionDrafts} onCorrectionChange={(id, value) => setCorrectionDrafts((current) => ({ ...current, [id]: value }))} onReview={handleReview} onCompare={handleCompare} onOpenSource={handleOpenSource} />}
          {activeView === "assistant" && <AssistantPage caseRecord={selectedCase} messages={assistantMessages} loading={assistantLoading} historyError={assistantHistoryError} busy={actionBusy} indexing={assistantIndexBusy} indexResult={assistantIndexResult} providerStatus={aiStatus} onIndex={handleAssistantIndex} onSend={handleAssistantSend} onOpenSource={handleOpenSource} />}
          {activeView === "graph" && <GraphPage caseRecord={selectedCase} detail={detail} onOpenSource={handleOpenSource} />}
          {activeView === "passport" && <PassportPage caseRecord={selectedCase} detail={detail} comparisons={pageComparisons} onOpenSource={handleOpenSource} reportUrl={selectedCase ? getReportUrl(selectedCase.id) : ""} />}
          {activeView === "activity" && <ActivityPage cases={cases} summaries={summaries} selectedCaseId={selectedCaseId} detail={detail} onSelectCase={(id) => setSelectedCaseId(id)} />}
          {activeView === "evaluation" && <EvaluationPage metrics={evaluationMetrics} loading={evaluationLoading} error={evaluationError} onRefresh={loadEvaluation} />}
          {activeView === "settings" && <SettingsPage backendUrl={getApiBaseUrl()} health={health} aiStatus={aiStatus} onRefresh={() => Promise.all([checkBackend(), checkAiStatus()])} loading={health.status === "checking"} />}
        </div>
      </main>

      {sourcePanel && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSourcePanel(null); }}>
          <section className="source-modal" role="dialog" aria-modal="true" aria-labelledby="source-modal-title">
            <div className="source-modal-head">
              <div><p className="eyebrow">ORIGINAL SOURCE · E-{sourcePanel.evidenceId}</p><h2 id="source-modal-title">{sourcePanel.data?.source_label || (sourcePanel.status === "loading" ? "Loading source..." : "Source preview")}</h2></div>
              <button className="icon-button" onClick={() => setSourcePanel(null)} aria-label="Close source preview"><Icon name="close" size={19} /></button>
            </div>
            {sourcePanel.status === "loading" && <div className="source-loading"><span className="spinner" /> Retrieving original evidence from the backend...</div>}
            {sourcePanel.status === "error" && <div className="source-error"><Icon name="warning" size={18} /> {sourcePanel.error}</div>}
            {sourcePanel.data && (
              <>
                <div className="source-modal-meta"><Badge tone="blue">{sourcePanel.data.source_type}</Badge><span>{sourcePanel.data.captured_at ? new Date(sourcePanel.data.captured_at).toLocaleString() : "Timestamp unavailable"}</span></div>
                <div className="source-modal-hash"><span>SHA-256</span><code>{sourcePanel.data.sha256 || "Not available"}</code></div>
                <div className="source-text">
                  {sourcePanel.data.text_available ? <pre>{sourcePanel.data.raw_text}</pre> : <div className="source-no-text"><Icon name="file" size={24} /><strong>Text preview unavailable</strong><span>The backend stores the original file but does not extract text from this format.</span></div>}
                </div>
                <p className="source-safety-note"><Icon name="lock" size={14} /> Source shown as plain text. URLs are not automatically opened.</p>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default App;
