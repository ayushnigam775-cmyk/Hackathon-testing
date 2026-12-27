import { useMemo, useState } from "react";
import {
  Badge,
  EmptyState,
  Icon,
  Panel,
  SectionHeading,
} from "./Ui";

function formatDate(value, options = {}) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    ...options,
  }).format(date);
}

function getCaseLabel(item) {
  return `C-${item?.id ?? item?.case_id ?? "?"}`;
}

function StatCard({ icon, label, value, note, tone = "cyan" }) {
  return (
    <Panel className="stat-card">
      <div className={`stat-icon stat-${tone}`}><Icon name={icon} size={19} /></div>
      <div className="stat-copy">
        <p>{label}</p>
        <strong>{value}</strong>
        <span>{note}</span>
      </div>
    </Panel>
  );
}

function ActivityItem({ event, caseLabel }) {
  return (
    <div className="activity-item">
      <span className="activity-marker"><Icon name="activity" size={14} /></span>
      <div className="activity-copy">
        <div className="activity-title">
          <strong>{event.event_type?.replaceAll("_", " ") || "Case activity"}</strong>
          <Badge tone="neutral">{caseLabel}</Badge>
        </div>
        <p>{event.details || "An audit event was recorded."}</p>
        <time>{formatDate(event.created_at, { timeStyle: "short" })}</time>
      </div>
    </div>
  );
}

export function OverviewPage({
  cases,
  summaries,
  verification,
  loading,
  onNavigate,
  onSelectCase,
  onRefresh,
}) {
  const recordDataLoaded = cases.every((item) => {
    const summary = summaries[item.id];
    return summary
      && summary.timeline !== null
      && summary.timeline !== undefined
      && summary.claims !== null
      && summary.claims !== undefined;
  });
  const auditDataLoaded = cases.every((item) => {
    const summary = summaries[item.id];
    return summary && summary.audit !== null && summary.audit !== undefined;
  });
  const evidenceCount = recordDataLoaded
    ? cases.reduce((total, item) => total + (summaries[item.id].timeline?.length || 0), 0)
    : null;
  const claimCount = recordDataLoaded
    ? cases.reduce((total, item) => total + (summaries[item.id].claims?.length || 0), 0)
    : null;
  const pendingCount = recordDataLoaded
    ? cases.reduce(
      (total, item) => total + (summaries[item.id].claims || []).filter((claim) => claim.status === "draft").length,
      0
    )
    : null;
  const hashedCount = recordDataLoaded
    ? cases.reduce(
      (total, item) => total + (summaries[item.id].timeline || []).filter((entry) => entry.sha256).length,
      0
    )
    : null;
  const completedChecks = Object.values(verification).filter((item) => !item.unavailable);
  const verifiedChecks = completedChecks.filter((item) => item.integrity_verified).length;
  const failedChecks = completedChecks.length - verifiedChecks;
  const integrityValue = completedChecks.length
    ? `${verifiedChecks}/${completedChecks.length}`
    : "Not run";

  const recentCases = [...cases]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, 5);
  const recentActivity = cases
    .flatMap((item) => (summaries[item.id]?.audit || []).map((event) => ({
      ...event,
      caseLabel: getCaseLabel(item),
      caseId: item.id,
    })))
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, 6);

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="LIVE CASE OVERVIEW"
        title="Investigation overview"
        detail="A source-first view of your saved recruitment evidence. All counts come from the connected backend."
        action={<button className="button button-quiet" onClick={onRefresh} disabled={loading}><Icon name="refresh" size={16} /> Refresh data</button>}
      />

      <div className="stat-grid">
        <StatCard icon="cases" label="Saved investigations" value={cases.length} note="Cases returned by the API" />
        <StatCard icon="file" label="Evidence items" value={evidenceCount ?? "—"} note={recordDataLoaded ? "Across fetched case timelines" : "Some case timelines unavailable"} tone="blue" />
        <StatCard icon="drift" label="Extracted claims" value={claimCount ?? "—"} note={recordDataLoaded ? "Deterministic and reviewed claims" : "Some claim records unavailable"} tone="violet" />
        <StatCard icon="clock" label="Awaiting review" value={pendingCount ?? "—"} note="Claims with draft status" tone="amber" />
        <StatCard icon="shield" label="Integrity checks" value={integrityValue} note={completedChecks.length ? `${failedChecks} hash mismatch(es) · session checks` : `${hashedCount ?? "—"} SHA-256 records · verification is per file`} tone={failedChecks ? "amber" : "emerald"} />
      </div>

      <div className="overview-grid">
        <Panel className="panel-table">
          <div className="panel-heading">
            <div><p className="eyebrow">YOUR WORKSPACE</p><h3>Recent investigations</h3></div>
            <button className="text-button" onClick={() => onNavigate("case-explorer")}>View all <Icon name="arrow" size={15} /></button>
          </div>
          {recentCases.length ? (
            <div className="recent-cases">
              {recentCases.map((item) => {
                const summary = summaries[item.id];
                return (
                  <button className="recent-case" key={item.id} onClick={() => onSelectCase(item.id)}>
                    <span className="case-initial"><Icon name="cases" size={17} /></span>
                    <span className="recent-case-main">
                      <strong>{item.title || "Untitled investigation"}</strong>
                      <small>{getCaseLabel(item)} <i /> {formatDate(item.created_at)}</small>
                    </span>
                    <span className="recent-case-meta">{summary?.timeline?.length ?? "—"} evidence</span>
                    <Icon name="chevron" size={16} className="muted-icon" />
                  </button>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon="cases"
              title={loading ? "Loading investigations" : "No investigations yet"}
              detail={loading ? "The case list is being retrieved." : "Create a case to start a source-linked investigation."}
              action={!loading && <button className="button button-primary" onClick={() => onNavigate("new-investigation")}><Icon name="add" size={16} /> New investigation</button>}
            />
          )}
        </Panel>

        <Panel className="panel-activity">
          <div className="panel-heading">
            <div><p className="eyebrow">AUDIT TRAIL</p><h3>Recent activity</h3></div>
            <button className="text-button" onClick={() => onNavigate("activity")}>Full log <Icon name="arrow" size={15} /></button>
          </div>
          {recentActivity.length ? (
            <div className="activity-list">
              {recentActivity.map((event, index) => (
                <button className="activity-button" key={`${event.caseId}-${event.created_at}-${index}`} onClick={() => onSelectCase(event.caseId)}>
                  <ActivityItem event={event} caseLabel={event.caseLabel} />
                </button>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="activity"
              title={!cases.length ? "No activity yet" : auditDataLoaded ? "No audit events recorded" : "Activity unavailable"}
              detail={!cases.length ? "Create an investigation to start recording case activity." : auditDataLoaded ? "Review and extraction actions will appear here when the backend records them." : "Audit history is still loading or not available from the backend."}
            />
          )}
        </Panel>
      </div>

      <div className="dashboard-footnote">
        <Icon name="shield" size={17} />
        <span><strong>Evidence-first, not verdict-first.</strong> Differences and payment indicators call for independent verification; they are not proof of fraud.</span>
        <Badge tone="blue">LOCAL WORKSPACE</Badge>
      </div>
    </div>
  );
}

export function NewInvestigationPage({ onCreate, onOpenCase, busy }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [created, setCreated] = useState(null);

  async function submit(event) {
    event.preventDefault();
    setCreated(null);
    const result = await onCreate({ title: title.trim(), description: description.trim() });
    if (result) {
      setCreated(result);
      setTitle("");
      setDescription("");
    }
  }

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="CASE INTAKE"
        title="New investigation"
        detail="Create a case record first. Add source material after the case is created."
      />
      <div className="new-case-grid">
        <Panel className="new-case-form-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">INVESTIGATION RECORD</p><h3>Case details</h3></div>
            <span className="panel-index">01 / 01</span>
          </div>
          <form className="form-stack" onSubmit={submit}>
            <label className="field-label">Case title <span>Required</span>
              <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} placeholder="e.g. Data Analyst offer review" required />
            </label>
            <label className="field-label">Case description <span>Required</span>
              <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={5} maxLength={2000} placeholder="Briefly describe the recruitment opportunity and what you want to verify." required />
            </label>
            <div className="form-note"><Icon name="lock" size={16} /><span>Case metadata is saved to the configured JobShield backend. Evidence is not sent to Gemini unless you explicitly request it later.</span></div>
            <button className="button button-primary button-large" type="submit" disabled={busy || !title.trim() || !description.trim()}>
              {busy ? <span className="spinner" /> : <Icon name="add" size={17} />}
              {busy ? "Creating case..." : "Create investigation"}
            </button>
          </form>
          {created && (
            <div className="created-result" role="status">
              <span className="success-icon"><Icon name="check" size={18} /></span>
              <div><strong>Investigation created</strong><p>{getCaseLabel(created)} · {created.title}</p></div>
              <button className="text-button" onClick={() => onOpenCase(created.case_id)}>Open case <Icon name="arrow" size={14} /></button>
            </div>
          )}
        </Panel>

        <aside className="new-case-aside">
          <Panel className="workflow-panel">
            <span className="workflow-emblem"><Icon name="shield" size={22} /></span>
            <p className="eyebrow">EVIDENCE WORKFLOW</p>
            <h3>Keep the source in view.</h3>
            <p>Attach original messages or supported files, preserve their integrity hash, then review each extracted claim against its source quotation.</p>
            <ol>
              <li><span>01</span><div><strong>Create a case</strong><small>Store investigation metadata</small></div></li>
              <li><span>02</span><div><strong>Add original evidence</strong><small>Text, supported files or WhatsApp TXT</small></div></li>
              <li><span>03</span><div><strong>Compare claims</strong><small>Investigate differences, not blame</small></div></li>
            </ol>
          </Panel>
          <div className="privacy-card"><Icon name="lock" size={16} /><span>Local-first by default. Optional cloud extraction always requires a separate consent action.</span></div>
        </aside>
      </div>
    </div>
  );
}

export function CaseExplorerPage({
  cases,
  summaries,
  selectedCaseId,
  search,
  onSearch,
  onSelectCase,
  onNavigate,
  onUpdateCase,
  updatingCase,
  loading,
}) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [evidenceFilter, setEvidenceFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(0);
  const [editingCase, setEditingCase] = useState(false);
  const [editedTitle, setEditedTitle] = useState("");
  const [editedDescription, setEditedDescription] = useState("");
  const pageSize = 7;

  const filteredCases = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return cases.filter((item) => {
      const summary = summaries[item.id];
      const searchable = `${getCaseLabel(item)} ${item.id} ${item.case_id || ""} ${item.title || ""} ${item.description || ""}`.toLowerCase();
      if (normalized && !searchable.includes(normalized)) return false;
      const created = item.created_at ? new Date(item.created_at) : null;
      if (dateFrom && (!created || created < new Date(`${dateFrom}T00:00:00`))) return false;
      if (dateTo && (!created || created > new Date(`${dateTo}T23:59:59`))) return false;
      if (evidenceFilter !== "all") {
        if (!summary || summary.timeline === null) return false;
        const hasEvidence = summary.timeline.length > 0;
        if (evidenceFilter === "with-evidence" && !hasEvidence) return false;
        if (evidenceFilter === "without-evidence" && hasEvidence) return false;
      }
      return true;
    }).sort((a, b) => {
      if (sort === "title") return (a.title || "").localeCompare(b.title || "");
      const difference = new Date(b.created_at || 0) - new Date(a.created_at || 0);
      return sort === "oldest" ? -difference : difference;
    });
  }, [cases, summaries, search, dateFrom, dateTo, evidenceFilter, sort]);

  const pageCount = Math.max(1, Math.ceil(filteredCases.length / pageSize));
  const visibleCases = filteredCases.slice(page * pageSize, (page + 1) * pageSize);
  const selectedCase = cases.find((item) => item.id === selectedCaseId);
  const selectedSummary = selectedCase ? summaries[selectedCase.id] : null;

  async function submitCaseUpdate(event) {
    event.preventDefault();
    const updated = await onUpdateCase(selectedCase.id, {
      title: editedTitle.trim(),
      description: editedDescription.trim(),
    });
    if (updated) setEditingCase(false);
  }

  function selectCase(caseId) {
    const item = cases.find((record) => record.id === caseId);
    setEditingCase(false);
    setEditedTitle(item?.title || "");
    setEditedDescription(item?.description || "");
    onSelectCase(caseId);
  }

  function changeSearch(value) {
    setPage(0);
    onSearch(value);
  }

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="CASE EXPLORER"
        title="Investigation records"
        detail={`${cases.length} case record${cases.length === 1 ? "" : "s"} returned by the backend. Search and filters run on fetched records; no search endpoint is assumed.`}
        action={<button className="button button-primary" onClick={() => onNavigate("new-investigation")}><Icon name="add" size={16} /> New case</button>}
      />
      <Panel className="explorer-toolbar">
        <label className="explorer-search">
          <Icon name="search" size={17} />
          <input value={search} onChange={(event) => changeSearch(event.target.value)} placeholder="Search title, case ID or description..." />
          {search && <button type="button" className="icon-button compact" onClick={() => changeSearch("")} aria-label="Clear search"><Icon name="close" size={15} /></button>}
        </label>
        <div className="filter-fields">
          <label><span>From</span><input type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setPage(0); }} /></label>
          <label><span>To</span><input type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPage(0); }} /></label>
          <label><span>Evidence</span><select value={evidenceFilter} onChange={(event) => { setEvidenceFilter(event.target.value); setPage(0); }}>
            <option value="all">All records</option><option value="with-evidence">Has evidence</option><option value="without-evidence">No evidence</option>
          </select></label>
          <label><span>Sort by</span><select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option>
          </select></label>
        </div>
      </Panel>

      <div className="explorer-layout">
        <Panel className="case-list-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">LOCAL FILTERS</p><h3>Cases <span className="count-bubble">{filteredCases.length}</span></h3></div>
            <span className="micro-label"><Icon name="filter" size={13} /> FILTERED IN BROWSER</span>
          </div>
          {loading && !cases.length ? <div className="skeleton-list"><i /><i /><i /></div> : visibleCases.length ? (
            <div className="case-list">
              {visibleCases.map((item) => {
                const summary = summaries[item.id];
                const selected = item.id === selectedCaseId;
                return (
                  <button key={item.id} className={`case-list-item ${selected ? "selected" : ""}`} onClick={() => selectCase(item.id)}>
                    <span className="case-list-mark"><Icon name="cases" size={17} /></span>
                    <span className="case-list-copy">
                      <strong>{item.title || "Untitled investigation"}</strong>
                      <small>{getCaseLabel(item)} <i /> {formatDate(item.created_at)}</small>
                    </span>
                    <span className="case-list-meta">
                      <Badge tone={summary?.timeline?.length ? "blue" : "neutral"}>{summary?.timeline === null || !summary ? "Loading" : `${summary.timeline.length} evidence`}</Badge>
                      <span className="status-not-tracked">Status not tracked</span>
                    </span>
                    <Icon name="chevron" size={16} />
                  </button>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon="search"
              title={cases.length ? "No matching cases" : "No cases found"}
              detail={cases.length ? "Try a different query, date range or evidence filter." : "Create the first case to begin an investigation."}
              action={!cases.length && <button className="button button-primary" onClick={() => onNavigate("new-investigation")}><Icon name="add" size={16} /> Create case</button>}
            />
          )}
          {filteredCases.length > pageSize && (
            <div className="pagination">
              <span>Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, filteredCases.length)} of {filteredCases.length}</span>
              <div><button className="button button-quiet" onClick={() => setPage((value) => Math.max(0, value - 1))} disabled={page === 0}>Previous</button><button className="button button-quiet" onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} disabled={page >= pageCount - 1}>Next</button></div>
            </div>
          )}
        </Panel>

        <Panel className="case-detail-panel">
          {selectedCase ? (
            <>
              <div className="detail-topline"><Badge tone="blue" dot>{getCaseLabel(selectedCase)}</Badge><span className="micro-label">CASE METADATA</span>{!editingCase && <button className="text-button" onClick={() => { setEditedTitle(selectedCase.title || ""); setEditedDescription(selectedCase.description || ""); setEditingCase(true); }}>Edit case</button>}</div>
              {editingCase ? (
                <form className="form-stack case-edit-form" onSubmit={submitCaseUpdate}>
                  <label className="field-label">Case title
                    <input value={editedTitle} onChange={(event) => setEditedTitle(event.target.value)} maxLength={160} required />
                  </label>
                  <label className="field-label">Case description
                    <textarea value={editedDescription} onChange={(event) => setEditedDescription(event.target.value)} rows={4} maxLength={2000} required />
                  </label>
                  <div className="detail-actions">
                    <button className="button button-primary" type="submit" disabled={updatingCase || !editedTitle.trim() || !editedDescription.trim()}>{updatingCase ? "Saving..." : "Save changes"}</button>
                    <button className="button button-quiet" type="button" onClick={() => { setEditedTitle(selectedCase.title || ""); setEditedDescription(selectedCase.description || ""); setEditingCase(false); }} disabled={updatingCase}>Cancel</button>
                  </div>
                </form>
              ) : (
                <>
                  <h3 className="detail-case-title">{selectedCase.title || "Untitled investigation"}</h3>
                  <p className="detail-description">{selectedCase.description || "No description was returned for this case."}</p>
                  <div className="detail-meta-grid">
                    <div><span>Created</span><strong>{formatDate(selectedCase.created_at)}</strong></div>
                    <div><span>Evidence</span><strong>{selectedSummary?.timeline?.length ?? "—"}</strong></div>
                    <div><span>Claims</span><strong>{selectedSummary?.claims?.length ?? "—"}</strong></div>
                    <div><span>Status</span><strong className="text-muted">Not tracked by API</strong></div>
                  </div>
                  <div className="detail-divider" />
                  <div className="detail-actions">
                    <button className="button button-primary" onClick={() => onNavigate("evidence")}><Icon name="timeline" size={16} /> Open evidence</button>
                    <button className="button button-quiet" onClick={() => onNavigate("drift")}><Icon name="drift" size={16} /> Review claims</button>
                  </div>
                </>
              )}
              {selectedSummary && Object.values(selectedSummary.errors).some(Boolean) && <p className="inline-warning"><Icon name="warning" size={14} /> Some case details could not be loaded.</p>}
            </>
          ) : (
            <EmptyState icon="cases" title="Select an investigation" detail="Choose a case record to inspect its metadata and evidence totals." />
          )}
        </Panel>
      </div>
      <div className="dashboard-footnote"><Icon name="warning" size={16} /><span>The backend does not expose a case status field; this view does not invent open/closed or risk labels.</span></div>
    </div>
  );
}

export function EvidencePage({
  caseRecord,
  detail,
  loading,
  onAddText,
  onUpload,
  onWhatsApp,
  onOpenSource,
  onVerify,
  verification,
  onGemini,
  busy,
}) {
  const [tab, setTab] = useState("text");
  const [sourceType, setSourceType] = useState("job_post");
  const [sourceLabel, setSourceLabel] = useState("");
  const [rawText, setRawText] = useState("");
  const [file, setFile] = useState(null);
  const [whatsAppFile, setWhatsAppFile] = useState(null);
  const [submittedUrl, setSubmittedUrl] = useState("");
  const [urlError, setUrlError] = useState("");
  const [storageConsent, setStorageConsent] = useState(false);
  const [cloudConsent, setCloudConsent] = useState(false);

  const timeline = detail?.timeline;
  const claims = detail?.claims;

  async function submitText(event) {
    event.preventDefault();
    const result = await onAddText({ sourceType, sourceLabel, rawText });
    if (result) {
      setSourceLabel("");
      setRawText("");
      setStorageConsent(false);
    }
  }

  async function submitFile(event) {
    event.preventDefault();
    if (!file) return;
    const result = await onUpload({ sourceType, sourceLabel, file });
    if (result) {
      setFile(null);
      setSourceLabel("");
      setStorageConsent(false);
      event.target.reset();
    }
  }

  async function submitWhatsApp(event) {
    event.preventDefault();
    if (!whatsAppFile) return;
    const result = await onWhatsApp(whatsAppFile);
    if (result) {
      setWhatsAppFile(null);
      setStorageConsent(false);
      event.target.reset();
    }
  }

  async function submitUrl(event) {
    event.preventDefault();
    let parsedUrl;
    try {
      parsedUrl = new URL(submittedUrl);
    } catch {
      setUrlError("Enter a complete HTTP or HTTPS URL.");
      return;
    }
    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      setUrlError("Only HTTP and HTTPS URLs can be saved as evidence.");
      return;
    }

    const result = await onAddText({
      sourceType: "url",
      sourceLabel: sourceLabel || "Submitted URL",
      rawText: submittedUrl,
    });
    if (result) {
      setSubmittedUrl("");
      setSourceLabel("");
      setStorageConsent(false);
      setUrlError("");
    }
  }

  if (!caseRecord) {
    return <EmptyState icon="cases" title="Select a case first" detail="Choose an investigation from the case selector to add or inspect its evidence." />;
  }

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow={`EVIDENCE ROOM · C-${caseRecord.id}`}
        title="Evidence timeline"
        detail="Original evidence stays linked to its case. File content is shown as received when text is available."
        action={<Badge tone="neutral">{timeline?.length ?? "—"} evidence items</Badge>}
      />
      <div className="evidence-layout">
        <Panel className="evidence-intake">
          <div className="panel-heading"><div><p className="eyebrow">ADD SOURCE MATERIAL</p><h3>Evidence intake</h3></div><span className="micro-label">CASE C-{caseRecord.id}</span></div>
          <div className="tab-list" role="tablist" aria-label="Evidence method">
            <button role="tab" aria-selected={tab === "text"} className={tab === "text" ? "active" : ""} onClick={() => setTab("text")}><Icon name="file" size={15} /> Pasted text</button>
            <button role="tab" aria-selected={tab === "file"} className={tab === "file" ? "active" : ""} onClick={() => setTab("file")}><Icon name="upload" size={15} /> File upload</button>
            <button role="tab" aria-selected={tab === "whatsapp"} className={tab === "whatsapp" ? "active" : ""} onClick={() => setTab("whatsapp")}><Icon name="timeline" size={15} /> WhatsApp TXT</button>
            <button role="tab" aria-selected={tab === "url"} className={tab === "url" ? "active" : ""} onClick={() => setTab("url")}><Icon name="external" size={15} /> URL</button>
          </div>

          {tab === "text" && (
            <form className="form-stack evidence-form" onSubmit={submitText}>
              <label className="field-label">Source type
                <select value={sourceType} onChange={(event) => setSourceType(event.target.value)}>
                  <option value="job_post">Job post</option><option value="chat">Recruiter chat</option><option value="email">Email</option><option value="offer">Offer letter</option><option value="other">Other text</option>
                </select>
              </label>
              <label className="field-label">Source label
                <input value={sourceLabel} onChange={(event) => setSourceLabel(event.target.value)} placeholder="e.g. Recruiter message · 27 Dec" />
              </label>
              <label className="field-label">Original message text
                <textarea value={rawText} onChange={(event) => setRawText(event.target.value)} rows={8} placeholder="Paste the message exactly as received. Do not remove context or edit the original wording." required />
              </label>
              <label className="consent-row"><input type="checkbox" checked={storageConsent} onChange={(event) => setStorageConsent(event.target.checked)} /><span>I consent to store this source in the configured local demo backend.</span></label>
              <button className="button button-primary" disabled={busy || !storageConsent || !rawText.trim()}><Icon name="add" size={16} /> Save source & extract deterministic claims</button>
              <p className="form-helper">This calls the text evidence route, then the backend's deterministic extraction route. It does not submit claims to the manual <code>/extract</code> endpoint.</p>
            </form>
          )}

          {tab === "url" && (
            <form className="form-stack evidence-form" onSubmit={submitUrl}>
              <label className="field-label">Submitted recruitment URL
                <input type="url" value={submittedUrl} onChange={(event) => { setSubmittedUrl(event.target.value); setUrlError(""); }} placeholder="https://careers.example/jobs/123" required />
              </label>
              <label className="field-label">Source label
                <input value={sourceLabel} onChange={(event) => setSourceLabel(event.target.value)} placeholder="e.g. Job listing · 27 Dec" />
              </label>
              {urlError && <p className="form-error" role="alert">{urlError}</p>}
              <label className="consent-row"><input type="checkbox" checked={storageConsent} onChange={(event) => setStorageConsent(event.target.checked)} /><span>I consent to store this URL in the configured backend.</span></label>
              <button className="button button-primary" disabled={busy || !submittedUrl || !storageConsent}><Icon name="add" size={16} /> Save URL as evidence</button>
              <p className="form-helper">The exact submitted URL is stored as source text and is never fetched or opened. Submitted links have not been independently reputation-checked.</p>
            </form>
          )}

          {tab === "file" && (
            <form className="form-stack evidence-form" onSubmit={submitFile}>
              <label className="field-label">Source type
                <select value={sourceType} onChange={(event) => setSourceType(event.target.value)}>
                  <option value="job_post">Job post</option><option value="chat">Recruiter chat</option><option value="email">Email</option><option value="offer">Offer letter</option><option value="other">Other file</option>
                </select>
              </label>
              <label className="field-label">Source label
                <input value={sourceLabel} onChange={(event) => setSourceLabel(event.target.value)} placeholder="Leave blank to use the file name" />
              </label>
              <label className="dropzone">
                <input type="file" accept=".pdf,.txt,.png,.jpg,.jpeg,.docx" onChange={(event) => setFile(event.target.files?.[0] || null)} />
                <span className="dropzone-icon"><Icon name="upload" size={22} /></span>
                <strong>{file?.name || "Choose a source file"}</strong>
                <small>PDF, TXT, PNG, JPG or DOCX · 10 MB maximum</small>
              </label>
              <label className="consent-row"><input type="checkbox" checked={storageConsent} onChange={(event) => setStorageConsent(event.target.checked)} /><span>I consent to store the original file in the configured backend.</span></label>
              <button className="button button-primary" disabled={busy || !file || !storageConsent}><Icon name="upload" size={16} /> Store original file</button>
              <p className="form-helper">TXT gets deterministic text extraction. Other supported formats are stored and hashed only; OCR/PDF reading is not available.</p>
            </form>
          )}

          {tab === "whatsapp" && (
            <form className="form-stack evidence-form" onSubmit={submitWhatsApp}>
              <div className="whatsapp-note"><Icon name="timeline" size={18} /><div><strong>WhatsApp text export</strong><p>Imports the original .txt using the backend's WhatsApp import route. No ZIP/media parsing is available.</p></div></div>
              <label className="dropzone">
                <input type="file" accept=".txt,text/plain" onChange={(event) => setWhatsAppFile(event.target.files?.[0] || null)} />
                <span className="dropzone-icon"><Icon name="upload" size={22} /></span>
                <strong>{whatsAppFile?.name || "Select WhatsApp .txt export"}</strong>
                <small>Only plain-text .txt exports are supported</small>
              </label>
              <label className="consent-row"><input type="checkbox" checked={storageConsent} onChange={(event) => setStorageConsent(event.target.checked)} /><span>I consent to store this chat export in the configured backend.</span></label>
              <button className="button button-primary" disabled={busy || !whatsAppFile || !storageConsent}><Icon name="upload" size={16} /> Import chat & extract deterministic claims</button>
            </form>
          )}

          <div className="cloud-consent-box">
            <label className="consent-row"><input type="checkbox" checked={cloudConsent} onChange={(event) => setCloudConsent(event.target.checked)} /><span>Allow one Gemini request for the selected evidence</span></label>
            <p>Only use with fictional or sanitized material. The full readable text is sent to Google; PII is not automatically masked.</p>
            {onGemini && <span className="cloud-consent-hint"><Icon name="lock" size={13} /> Per-use confirmation · API key stays server-side</span>}
          </div>
        </Panel>

        <Panel className="timeline-panel">
          <div className="panel-heading"><div><p className="eyebrow">SOURCE RECORDS</p><h3>Evidence ledger</h3></div><Badge tone="neutral">{timeline?.length ?? "—"} items</Badge></div>
          {loading && !timeline ? <div className="skeleton-list"><i /><i /><i /></div> : timeline === null ? (
            <EmptyState icon="warning" title="Timeline unavailable" detail={detail?.errors?.timeline || "The backend did not return this case's evidence timeline."} />
          ) : timeline?.length ? (
            <div className="timeline-list">
              {timeline.map((item, index) => {
                const integrity = verification[item.evidence_id];
                return (
                  <article className="evidence-card" key={item.evidence_id}>
                    <div className="evidence-card-line"><span className="timeline-node">{String(index + 1).padStart(2, "0")}</span><div className="evidence-card-main">
                      <div className="evidence-card-title"><div><span className="evidence-id">E-{item.evidence_id}</span><Badge tone="blue">{item.source_type?.replaceAll("_", " ") || "source"}</Badge></div>
                        <button className="icon-button" onClick={() => onOpenSource(item.evidence_id)} aria-label={`Inspect evidence ${item.evidence_id}`}><Icon name="external" size={16} /></button></div>
                      <h4>{item.source_label || "Untitled source"}</h4>
                      <div className="evidence-card-meta"><span><Icon name="clock" size={13} /> {formatDate(item.captured_at, { timeStyle: "short" })}</span><span>{item.text_available ? "Readable text available" : "Original file only"}</span></div>
                      <div className="hash-row"><code>{item.sha256 || "SHA-256 not returned"}</code></div>
                      <div className="evidence-actions">
                        <button className="text-button" onClick={() => onOpenSource(item.evidence_id)}>Inspect original <Icon name="arrow" size={14} /></button>
                        <button className="button button-quiet button-small" onClick={() => onVerify(item.evidence_id)} disabled={busy}><Icon name="shield" size={14} /> Verify integrity</button>
                        {onGemini && item.text_available && (
                          <button className="button button-quiet button-small" onClick={() => { onGemini(item.evidence_id, cloudConsent); setCloudConsent(false); }} disabled={busy || !cloudConsent} title={cloudConsent ? "Send this source text to Gemini once" : "Enable one-time cloud consent first"}>Gemini suggestions</button>
                        )}
                      </div>
                      {integrity && <div className="integrity-result"><Badge tone={integrity.unavailable ? "amber" : integrity.integrity_verified ? "emerald" : "red"} dot>{integrity.unavailable ? "Verification unavailable" : integrity.integrity_verified ? "Integrity verified" : "Hash mismatch"}</Badge><span>{integrity.message}</span></div>}
                    </div></div>
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState icon="file" title="No evidence attached" detail="Add pasted text, a supported file, or a WhatsApp TXT export to this case." />
          )}
        </Panel>
      </div>

      <Panel className="claims-strip">
        <div className="panel-heading"><div><p className="eyebrow">CLAIM LEDGER</p><h3>Extracted claims</h3></div><Badge tone="neutral">{claims?.length ?? "—"} claims</Badge></div>
        {claims === null ? <p className="text-muted">Claims are not available from the backend for this case.</p> : claims?.length ? (
          <div className="claim-table-wrap"><table className="data-table"><thead><tr><th>Field</th><th>Extracted value</th><th>Source</th><th>Method / confidence</th><th>Status</th></tr></thead><tbody>
            {claims.map((claim) => <tr key={claim.claim_id}><td><strong>{claim.field}</strong></td><td>{claim.value}<small className="table-quote">“{claim.raw_quote || "No exact quote returned"}”</small></td><td><button className="link-button" onClick={() => onOpenSource(claim.evidence_id)}>E-{claim.evidence_id}</button><small className="table-quote">{claim.source_label || "Source label unavailable"} · {formatDate(claim.captured_at, { timeStyle: "short" })}</small></td><td>{claim.extraction_method || "Unknown"}<small className="table-quote">{claim.confidence || "Confidence not returned"}</small></td><td><Badge tone={claim.status === "supported" ? "emerald" : claim.status === "draft" ? "amber" : "neutral"}>{claim.status || "unknown"}</Badge></td></tr>)}
          </tbody></table></div>
        ) : <p className="text-muted">No claims have been returned for this case yet.</p>}
      </Panel>
    </div>
  );
}

export function ClaimDriftPage({
  caseRecord,
  detail,
  comparisons,
  nextCheck,
  compareLoading,
  correctionDrafts,
  onCorrectionChange,
  onReview,
  onCompare,
  onOpenSource,
}) {
  if (!caseRecord) return <EmptyState icon="cases" title="Select a case first" detail="Choose an investigation to compare source-linked claims." />;
  const claims = detail?.claims;

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow={`FORENSIC COMPARISON · C-${caseRecord.id}`}
        title="Claim drift analysis"
        detail="Compare extracted statements across evidence sources. A mismatch is a reason to verify, never an automatic fraud verdict."
        action={<button className="button button-primary" onClick={onCompare} disabled={compareLoading}><Icon name="drift" size={16} /> {compareLoading ? "Comparing..." : "Run comparison"}</button>}
      />
      <div className="drift-callout"><span className="callout-icon"><Icon name="warning" size={18} /></span><div><strong>Evidence difference ≠ fraud finding</strong><p>Comparison status reflects only the data available in this case. Missing values are shown as not checked.</p></div></div>

      {nextCheck && (
        <Panel className={`next-check-card ${nextCheck.priority === "pause_before_payment" ? "next-warning" : ""}`}>
          <div className="next-check-icon"><Icon name={nextCheck.priority === "pause_before_payment" ? "warning" : "shield"} size={19} /></div>
          <div><p className="eyebrow">NEXT SAFE VERIFICATION</p><h3>{nextCheck.title}</h3><p>{nextCheck.action}</p><small>{nextCheck.reason}</small></div>
          {nextCheck.priority === "pause_before_payment" && <Badge tone="amber">PAUSE BEFORE PAYMENT</Badge>}
          {nextCheck.evidence_refs?.length > 0 && <div className="next-check-sources"><span>Supporting evidence</span>{nextCheck.evidence_refs.map((source) => <div className="next-check-source" key={source.evidence_id}><button className="link-button" onClick={() => onOpenSource(source.evidence_id)}>E-{source.evidence_id}</button><small>{source.source_label} · {formatDate(source.captured_at, { timeStyle: "short" })}</small></div>)}</div>}
        </Panel>
      )}

      <Panel className="panel-table">
        <div className="panel-heading"><div><p className="eyebrow">COMPARISON RESULT</p><h3>Before / after claim differences</h3></div>{comparisons && <Badge tone="neutral">{comparisons.length} fields</Badge>}</div>
        {comparisons === null ? <EmptyState icon="drift" title="Comparison not run" detail="Run a comparison to build a before/after view from the current source-linked claims." /> : comparisons.length ? (
          <div className="comparison-table-wrap"><table className="data-table comparison-table"><thead><tr><th>Claim field</th><th>Previous claim</th><th>Updated claim</th><th>Status</th><th>Reason</th></tr></thead><tbody>
            {comparisons.map((item, index) => <tr key={`${item.field}-${index}`}><td><strong>{item.field}</strong></td><td><div className="compare-value">{item.before_value || "Unknown"}{item.before_evidence_id && <button className="link-button" onClick={() => onOpenSource(item.before_evidence_id)}>E-{item.before_evidence_id}</button>}<small>{item.before_source_label || "Source not recorded"} · {formatDate(item.before_captured_at, { timeStyle: "short" })}</small></div></td><td><div className="compare-value">{item.after_value || "Unknown"}{item.after_evidence_id && <button className="link-button" onClick={() => onOpenSource(item.after_evidence_id)}>E-{item.after_evidence_id}</button>}<small>{item.after_source_label || "Source not recorded"} · {formatDate(item.after_captured_at, { timeStyle: "short" })}</small></div></td><td><Badge tone={item.status === "mismatch" ? "amber" : item.status === "supported" ? "emerald" : "neutral"} dot>{item.status?.replaceAll("_", " ") || "unknown"}</Badge></td><td className="reason-cell">{item.reason}</td></tr>)}
          </tbody></table></div>
        ) : <EmptyState icon="drift" title="No comparison rows returned" detail="The backend returned an empty result for this case." />}
      </Panel>

      <Panel className="panel-table">
        <div className="panel-heading"><div><p className="eyebrow">CLAIM REVIEW</p><h3>Source-linked claim ledger</h3></div><Badge tone="neutral">{claims?.length ?? "—"} claims</Badge></div>
        {claims === null ? <p className="text-muted">Claims could not be loaded. Check the backend connection and retry.</p> : claims?.length ? (
          <div className="review-claim-list">{claims.map((claim) => {
            const draftValue = correctionDrafts[claim.claim_id] ?? claim.value;
            const changed = draftValue !== claim.value;
            return (
              <article className="review-claim-row" key={claim.claim_id}>
                <div className="review-claim-top"><div><strong>{claim.field}</strong><Badge tone="neutral">E-{claim.evidence_id}</Badge></div><Badge tone={claim.status === "draft" ? "amber" : claim.status === "supported" ? "emerald" : "neutral"}>{claim.status}</Badge></div>
                <div className="review-claim-grid"><div><span>Extracted value</span><strong>{claim.value}</strong></div><div><span>Extraction</span><strong>{claim.extraction_method || "Unknown"} · {claim.confidence || "Unknown"} confidence</strong></div></div>
                <blockquote>“{claim.raw_quote || "No exact source quotation was returned. Inspect the original before reviewing."}”</blockquote>
                <div className="review-source-row"><button className="text-button" onClick={() => onOpenSource(claim.evidence_id)}>Open original source <Icon name="arrow" size={14} /></button><small>{claim.source_label || "Source label unavailable"} · {formatDate(claim.captured_at, { timeStyle: "short" })}</small></div>
                {claim.status === "draft" ? (
                  <div className="review-controls"><input aria-label={`Correct ${claim.field}`} value={draftValue} onChange={(event) => onCorrectionChange(claim.claim_id, event.target.value)} /><div><button className="button button-quiet button-small" onClick={() => onReview(claim, "supported", claim.value)} disabled={!claim.raw_quote}>Mark supported</button><button className="button button-primary button-small" onClick={() => onReview(claim, "user-reported", draftValue)} disabled={!changed || !draftValue.trim()}>Save correction</button></div></div>
                ) : <p className="review-locked"><Icon name="lock" size={14} /> Only draft claims can be edited in this view.</p>}
              </article>
            );
          })}</div>
        ) : <EmptyState icon="file" title="No extracted claims" detail="Add readable evidence first; the backend extraction route creates deterministic draft claims." />}
      </Panel>
    </div>
  );
}

export function GraphPage({ caseRecord, detail, onOpenSource }) {
  if (!caseRecord) return <EmptyState icon="cases" title="Select a case first" detail="The graph endpoint returns relationships for one case at a time." />;
  const graph = detail?.graph;
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const evidenceNodes = nodes.filter((node) => node.type === "evidence");
  const caseNode = nodes.find((node) => node.type === "case");

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow={`SOURCE RELATIONSHIPS · C-${caseRecord.id}`}
        title="Scam intelligence graph"
        detail="This backend currently models a case and the evidence it contains. Employer, domain or cross-case link analysis is not available."
      />
      {!graph ? (
        <Panel><EmptyState icon="graph" title="Graph endpoint unavailable" detail={detail?.errors?.graph || "The backend did not return graph data for this case."} /></Panel>
      ) : (
        <div className="graph-layout">
          <Panel className="graph-canvas">
            <div className="graph-canvas-header"><div><p className="eyebrow">LIVE API GRAPH</p><h3>Case-to-evidence links</h3></div><Badge tone="blue">{nodes.length} nodes · {edges.length} edges</Badge></div>
            <div className="graph-root-node"><span className="graph-node-icon"><Icon name="cases" size={19} /></span><div><strong>{caseNode?.label || caseRecord.title}</strong><small>CASE · C-{caseRecord.id}</small></div><Badge tone="blue">Investigation</Badge></div>
            {evidenceNodes.length ? <div className="graph-branch-list">{evidenceNodes.map((node) => {
              const edge = edges.find((item) => item.target === node.id);
              const evidenceId = node.id.replace("evidence-", "");
              return <div className="graph-branch" key={node.id}><span className="graph-edge-line"><i /></span><span className="graph-edge-label">{edge?.relationship || "linked"}</span><button className="graph-evidence-node" onClick={() => onOpenSource(evidenceId)}><span className="graph-node-icon evidence"><Icon name="file" size={17} /></span><span><strong>{node.label}</strong><small>E-{evidenceId} · Evidence source</small></span><Icon name="external" size={15} /></button></div>;
            })}</div> : <div className="graph-no-edges"><p>No evidence relationships are currently recorded for this case.</p></div>}
          </Panel>
          <Panel className="graph-scope-panel">
            <p className="eyebrow">GRAPH SCOPE</p><h3>What this graph can show</h3>
            <div className="scope-row"><Badge tone="emerald">Available</Badge><span>Case contains evidence records</span></div>
            <div className="scope-row"><Badge tone="neutral">Not implemented</Badge><span>Shared employers, domains, phone numbers or accounts</span></div>
            <div className="scope-row"><Badge tone="neutral">Not implemented</Badge><span>Cross-case identity resolution or external registry matches</span></div>
            <p className="scope-footnote">No inferred connections or mock nodes are shown. Select a source node to inspect the original record.</p>
          </Panel>
        </div>
      )}
    </div>
  );
}

export function PassportPage({ caseRecord, detail, comparisons, onOpenSource, reportUrl }) {
  if (!caseRecord) return <EmptyState icon="cases" title="Select a case first" detail="The Evidence Passport is generated for one case at a time." />;
  const evidence = detail?.timeline;
  const claims = detail?.claims;

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="GENERATED FROM BACKEND RECORDS"
        title="Evidence Passport"
        detail="Review the case-linked source inventory and claims before downloading the backend-generated PDF."
        action={<a className="button button-primary" href={reportUrl} target="_blank" rel="noreferrer"><Icon name="download" size={16} /> Open / download PDF</a>}
      />
      <Panel className="passport-cover">
        <div className="passport-brand"><span className="passport-logo"><Icon name="shield" size={22} /></span><div><strong>JOBSHIELD <i>AI</i></strong><small>RECRUITMENT EVIDENCE INTELLIGENCE</small></div></div>
        <div className="passport-cover-meta"><Badge tone="blue">CASE C-{caseRecord.id}</Badge><span>Created {formatDate(caseRecord.created_at)}</span></div>
        <h2>{caseRecord.title || "Untitled investigation"}</h2>
        <p>{caseRecord.description || "No case description was returned."}</p>
        <div className="passport-counts"><div><span>Evidence records</span><strong>{evidence?.length ?? "—"}</strong></div><div><span>Claim records</span><strong>{claims?.length ?? "—"}</strong></div><div><span>Comparison rows</span><strong>{comparisons?.length ?? "Not run"}</strong></div></div>
        <div className="passport-disclaimer"><Icon name="warning" size={16} /><span>This document is an evidence summary. A hash supports integrity checking, not the truth or authorship of a claim. A mismatch is not proof of fraud.</span></div>
      </Panel>

      <Panel className="panel-table">
        <div className="panel-heading"><div><p className="eyebrow">EVIDENCE INVENTORY</p><h3>Source records & integrity data</h3></div><Badge tone="neutral">{evidence?.length ?? "—"} items</Badge></div>
        {evidence === null ? <p className="text-muted">Evidence inventory unavailable.</p> : evidence?.length ? <div className="passport-evidence-list">{evidence.map((item) => <div className="passport-evidence-row" key={item.evidence_id}><span className="passport-evidence-id">E-{item.evidence_id}</span><div><strong>{item.source_label}</strong><small>{item.source_type} · {formatDate(item.captured_at, { timeStyle: "short" })}</small><code>{item.sha256 || "SHA-256 not available"}</code></div><button className="text-button" onClick={() => onOpenSource(item.evidence_id)}>Inspect <Icon name="arrow" size={14} /></button></div>)}</div> : <EmptyState icon="file" title="No evidence in this case" detail="The PDF will reflect the records currently saved by the backend." />}
      </Panel>

      <Panel className="panel-table">
        <div className="panel-heading"><div><p className="eyebrow">PROOF-OF-CLAIM LEDGER</p><h3>Extracted claims & source quotations</h3></div><Badge tone="neutral">{claims?.length ?? "—"} claims</Badge></div>
        {claims === null ? <p className="text-muted">Claim ledger unavailable.</p> : claims?.length ? <div className="passport-evidence-list">{claims.map((claim) => <article className="passport-claim-row" key={claim.claim_id}><div className="passport-claim-title"><strong>{claim.field}</strong><Badge tone={claim.status === "draft" ? "amber" : "neutral"}>{claim.status}</Badge></div><p>{claim.value}</p><blockquote>“{claim.raw_quote || "No exact quote returned"}”</blockquote><div className="passport-claim-meta"><button className="link-button" onClick={() => onOpenSource(claim.evidence_id)}>Evidence E-{claim.evidence_id}</button><span>{claim.source_label || "Source label unavailable"} · {formatDate(claim.captured_at, { timeStyle: "short" })}</span><span>{claim.extraction_method || "Unknown"} · {claim.confidence || "Unknown"} confidence</span></div></article>)}</div> : <p className="text-muted">No claims recorded.</p>}
      </Panel>
    </div>
  );
}

export function ActivityPage({ cases, summaries, selectedCaseId, detail, onSelectCase }) {
  const selectedEventsValue = detail?.audit;
  const allAuditLoaded = cases.every((item) => summaries[item.id]?.audit !== null);
  const events = selectedCaseId
    ? selectedEventsValue
    : allAuditLoaded
      ? cases.flatMap((item) => (summaries[item.id]?.audit || []).map((event) => ({ ...event, caseId: item.id })))
      : null;
  const sortedEvents = events ? [...events].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)) : null;

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="APPEND-ONLY CASE HISTORY"
        title="Activity & audit log"
        detail="Audit details are returned by the backend per case. This interface does not claim to be tamper-proof or a security audit system."
        action={<label className="case-filter-select"><span>Case</span><select value={selectedCaseId || ""} onChange={(event) => onSelectCase(event.target.value ? Number(event.target.value) : null)}><option value="">All fetched cases</option>{cases.map((item) => <option value={item.id} key={item.id}>C-{item.id} · {item.title}</option>)}</select></label>}
      />
      <Panel className="audit-panel">
        <div className="panel-heading"><div><p className="eyebrow">{selectedCaseId ? `CASE C-${selectedCaseId}` : "ALL CASES"}</p><h3>Recorded events</h3></div><Badge tone="neutral">{sortedEvents?.length ?? "—"} events</Badge></div>
        {sortedEvents === null ? <EmptyState icon="warning" title="Audit events unavailable" detail={detail?.errors?.audit || "The audit route could not return events for the selected case."} /> : sortedEvents.length ? <div className="full-audit-list">{sortedEvents.map((event, index) => <div className="full-audit-row" key={`${event.caseId || selectedCaseId}-${event.created_at}-${index}`}><span className="audit-rail"><i /></span><time>{formatDate(event.created_at, { timeStyle: "short" })}</time><div><div className="audit-row-title"><strong>{event.event_type?.replaceAll("_", " ") || "Case event"}</strong><Badge tone="neutral">C-{event.caseId || selectedCaseId}</Badge></div><p>{event.details || "No event details returned."}</p></div></div>)}</div> : <EmptyState icon="activity" title="No audit events recorded" detail="Claim reviews and Gemini proposal actions are recorded when those routes are used." />}
      </Panel>
      <div className="dashboard-footnote"><Icon name="lock" size={16} /><span>Review events are application records. The backend does not expose user identities or cryptographic audit-chain verification.</span></div>
    </div>
  );
}

export function SettingsPage({ backendUrl, health, aiStatus, onRefresh, loading }) {
  return (
    <div className="page-stack">
      <SectionHeading eyebrow="WORKSPACE CONFIGURATION" title="Settings & system status" detail="This demo has no user accounts or profile service. These are the backend connection and evidence-processing settings actually available to the frontend." action={<button className="button button-quiet" onClick={onRefresh} disabled={loading}><Icon name="refresh" size={16} /> Check connection</button>} />
      <div className="settings-grid">
        <Panel className="settings-card"><div className="settings-card-head"><span className="settings-icon"><Icon name="shield" size={19} /></span><div><p className="eyebrow">API CONNECTION</p><h3>JobShield backend</h3></div></div><div className="settings-line"><span>Base URL</span><code>{backendUrl}</code></div><div className="settings-line"><span>Health status</span><Badge tone={health.status === "healthy" ? "emerald" : health.status === "checking" ? "amber" : "red"} dot>{health.status === "healthy" ? "Connected" : health.status === "checking" ? "Checking" : "Unavailable"}</Badge></div><div className="settings-line"><span>API response</span><span>{health.message || "No health response"}</span></div><p className="settings-note">Configure a different address with <code>VITE_API_BASE_URL</code> before starting Vite.</p></Panel>
        <Panel className="settings-card"><div className="settings-card-head"><span className="settings-icon amber"><Icon name="file" size={19} /></span><div><p className="eyebrow">SUPPORTED EVIDENCE</p><h3>Input capabilities</h3></div></div><ul className="settings-list"><li><Badge tone="emerald">Available</Badge><span>Pasted text and deterministic claim extraction</span></li><li><Badge tone="emerald">Available</Badge><span>PDF, TXT, PNG, JPG, DOCX storage with SHA-256</span></li><li><Badge tone="emerald">Available</Badge><span>WhatsApp TXT import route</span></li><li><Badge tone="neutral">Pending</Badge><span>OCR / PDF / image / DOCX text extraction</span></li><li><Badge tone="neutral">Pending</Badge><span>URL submission and automatic link inspection</span></li></ul></Panel>
        <Panel className="settings-card"><div className="settings-card-head"><span className="settings-icon violet"><Icon name="lock" size={19} /></span><div><p className="eyebrow">CLOUD PROCESSING</p><h3>Optional Gemini features</h3></div></div><div className="settings-line"><span>Provider</span><Badge tone={aiStatus?.configured ? "emerald" : "neutral"} dot>{aiStatus?.configured ? "Configured" : "Not configured"}</Badge></div><div className="settings-line"><span>Generation model</span><code>{aiStatus?.model || "Unavailable"}</code></div><div className="settings-line"><span>Embedding model</span><code>{aiStatus?.embedding_model || "Unavailable"}</code></div>{(aiStatus?.configuration_error || aiStatus?.status_error) && <div className="security-callout neutral"><Icon name="warning" size={17} /><span>{aiStatus.configuration_error || aiStatus.status_error}</span></div>}<p className="settings-copy">The backend reads <code>GEMINI_API_KEY</code>; no key is sent to or stored in this frontend. Every extraction, embedding, or assistant request requires a separate explicit consent action.</p><div className="security-callout"><Icon name="warning" size={17} /><span>When you consent, the selected evidence text and/or question is sent unmasked to Google. Use only material you are authorized to share; sanitize personal details first.</span></div><p className="settings-note">Model outputs remain suggestions. The assistant checks exact source quotations; that check does not prove every generated statement is supported.</p></Panel>
        <Panel className="settings-card"><div className="settings-card-head"><span className="settings-icon"><Icon name="user" size={19} /></span><div><p className="eyebrow">IDENTITY</p><h3>Local demo workspace</h3></div></div><p className="settings-copy">No authentication, user profile, role permissions or multi-user isolation are exposed by the current backend.</p><div className="security-callout neutral"><Icon name="lock" size={17} /><span>Do not use this local demo to store other people's sensitive evidence without an approved security and privacy setup.</span></div></Panel>
      </div>
    </div>
  );
}

export function AssistantPage({
  caseRecord,
  messages,
  loading,
  historyError,
  busy,
  indexing,
  indexResult,
  providerStatus,
  onIndex,
  onSend,
  onOpenSource,
}) {
  const [question, setQuestion] = useState("");
  const [cloudConsent, setCloudConsent] = useState(false);

  async function submitQuestion(event) {
    event.preventDefault();
    if (!question.trim()) return;
    const succeeded = await onSend(question.trim(), cloudConsent);
    if (succeeded) setQuestion("");
  }

  if (!caseRecord) {
    return <EmptyState icon="cases" title="Select a case first" detail="The assistant can retrieve evidence and history only from one selected case." />;
  }

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow={`CASE-SCOPED RETRIEVAL · C-${caseRecord.id}`}
        title="Case evidence assistant"
        detail="Ask about readable sources in this case. Without per-request cloud consent, the assistant returns matching source excerpts only."
        action={<Badge tone={providerStatus?.configured ? "emerald" : "neutral"} dot>{providerStatus?.configured ? "Gemini configured" : "Local retrieval available"}</Badge>}
      />

      <Panel className="assistant-index-panel">
        <div>
          <p className="eyebrow">EVIDENCE INDEX</p>
          <h3>Prepare case sources for retrieval</h3>
          <p>Indexing preserves source text and stores a separate normalized search representation. Readable evidence is limited to 256 chunks per case.</p>
          {indexResult && <small>{indexResult.chunks_indexed} chunk(s) · {indexResult.method.replaceAll("_", " ")} · {indexResult.embeddings_created} new embedding(s)</small>}
        </div>
        <button className="button button-quiet" onClick={() => onIndex(cloudConsent)} disabled={indexing}>
          {indexing ? <span className="spinner" /> : <Icon name="refresh" size={16} />}
          {indexing ? "Indexing..." : "Index evidence"}
        </button>
      </Panel>

      <Panel className="assistant-chat-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">SOURCE-BOUND Q&A</p><h3>{caseRecord.title || `Case C-${caseRecord.id}`}</h3></div>
          <Badge tone="blue">C-{caseRecord.id}</Badge>
        </div>
        <div className="assistant-safety-note">
          <Icon name="lock" size={16} />
          <span>Case history is stored by the backend. A source citation is a traceability aid, not proof of truth, authorship, or identity.</span>
        </div>
        {historyError && <div className="assistant-error" role="alert">{historyError}</div>}
        <div className="assistant-messages" aria-live="polite">
          {loading && !messages.length && <div className="assistant-loading"><span className="spinner" /> Loading case conversation...</div>}
          {!loading && !messages.length && <EmptyState icon="activity" title="No case questions yet" detail="Ask a question to retrieve relevant excerpts from this case's readable evidence." />}
          {messages.map((message) => (
            <article className={`assistant-message ${message.role === "user" ? "assistant-user-message" : ""}`} key={message.id}>
              <div className="assistant-message-head">
                <strong>{message.role === "user" ? "You" : "JobShield evidence assistant"}</strong>
                {message.mode && <Badge tone={message.mode === "gemini_grounded" ? "violet" : "blue"}>{message.mode.replaceAll("_", " ")}</Badge>}
                <time>{formatDate(message.created_at, { timeStyle: "short" })}</time>
              </div>
              <p className="assistant-message-content">{message.content}</p>
              {message.citations?.length > 0 && (
                <div className="assistant-citations">
                  <span>Source excerpts</span>
                  {message.citations.map((citation, index) => (
                    <blockquote key={`${citation.evidence_id}-${index}`}>
                      <button className="link-button" onClick={() => onOpenSource(citation.evidence_id)}>E-{citation.evidence_id} · {citation.source_label || "Source"}</button>
                      <p>“{citation.quote}”</p>
                    </blockquote>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
        <form className="assistant-compose" onSubmit={submitQuestion}>
          <label className="field-label" htmlFor="case-assistant-question">Question about this case
            <textarea id="case-assistant-question" value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={2000} rows={3} placeholder="e.g. What salary is stated in the recruiter message?" />
          </label>
          <label className="consent-row assistant-consent">
            <input type="checkbox" checked={cloudConsent} onChange={(event) => setCloudConsent(event.target.checked)} />
            <span>For this action, allow sending the question and selected case excerpts to Google Gemini for embeddings and a grounded draft answer.</span>
          </label>
          <div className="assistant-compose-actions">
            <small>{cloudConsent ? "Cloud consent applies to this request only." : "Local mode: no question or source text is sent to Gemini."}</small>
            <button className="button button-primary" type="submit" disabled={busy || !question.trim()}>
              {busy ? <span className="spinner" /> : <Icon name="arrow" size={16} />}
              {busy ? "Searching case..." : "Ask about evidence"}
            </button>
          </div>
        </form>
      </Panel>
    </div>
  );
}

function MetricCard({ label, value, detail, tone = "cyan" }) {
  return (
    <Panel className="ai-metric-card">
      <span className={`ai-metric-accent ${tone}`} />
      <p>{label}</p>
      <strong>{value}</strong>
      <small>{detail}</small>
    </Panel>
  );
}

function formatMetric(value, suffix = "") {
  if (value === null || value === undefined) return "Not measured";
  return `${(value * 100).toFixed(1)}${suffix || "%"}`;
}

export function EvaluationPage({ metrics, loading, error, onRefresh }) {
  const benchmark = metrics?.benchmark;
  const runtime = metrics?.runtime;
  const binary = benchmark?.binary_claim_metrics;
  const languageRows = Object.entries(benchmark?.by_language || {});

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="MEASURED WORKSPACE SIGNALS"
        title="Evaluation & quality metrics"
        detail="Benchmark results are computed from a small synthetic labeled set. Runtime values come from records in this backend; unavailable measures are identified."
        action={<button className="button button-quiet" onClick={onRefresh} disabled={loading}><Icon name="refresh" size={16} /> Refresh metrics</button>}
      />
      {error && <div className="flash-message flash-error" role="alert"><Icon name="warning" size={17} />{error}</div>}
      {loading && !metrics && <Panel><div className="assistant-loading"><span className="spinner" /> Computing metrics from stored records...</div></Panel>}
      {metrics && (
        <>
          <Panel className="evaluation-benchmark-banner">
            <div><p className="eyebrow">{benchmark.benchmark_id}</p><h3>Curated synthetic regression benchmark</h3><p>{benchmark.benchmark_type} · {benchmark.sample_count} examples · not a production accuracy estimate</p></div>
            <Badge tone="amber">Small dataset</Badge>
          </Panel>
          <div className="ai-metrics-grid">
            <MetricCard label="Claim precision" value={formatMetric(binary?.precision)} detail={`${binary?.false_positive ?? 0} false positives on this benchmark`} tone="violet" />
            <MetricCard label="Claim recall" value={formatMetric(binary?.recall)} detail={`${binary?.false_negative ?? 0} missed positives on this benchmark`} tone="cyan" />
            <MetricCard label="Claim F1" value={formatMetric(binary?.f1)} detail={`${binary?.true_positive ?? 0} true positives`} tone="emerald" />
            <MetricCard label="Value exact match" value={formatMetric(benchmark.value_exact_match_accuracy)} detail="Role and normalized salary fields" tone="amber" />
          </div>

          <div className="ai-metrics-grid">
            <MetricCard label="Cases / evidence" value={`${runtime.case_count} / ${runtime.evidence_count}`} detail="Persisted in this backend" />
            <MetricCard label="Claims / comparisons" value={`${runtime.claim_count} / ${runtime.comparison_count}`} detail={`${runtime.gemini_claim_count} Gemini-proposed claims`} tone="violet" />
            <MetricCard label="Assistant answers" value={runtime.assistant_answer_count} detail={`${runtime.retrieval_only_answer_count} retrieval-only fallback(s)`} tone="emerald" />
            <MetricCard label="Exact citation rate" value={formatMetric(runtime.exact_citation_rate)} detail={`${runtime.citation_count} persisted source citation(s)`} tone="amber" />
          </div>

          <div className="evaluation-detail-grid">
            <Panel className="panel-table">
              <div className="panel-heading"><div><p className="eyebrow">LANGUAGE BREAKDOWN</p><h3>Synthetic benchmark by language</h3></div><Badge tone="neutral">{benchmark.language_detection_accuracy === undefined ? "—" : formatMetric(benchmark.language_detection_accuracy)}</Badge></div>
              {languageRows.length ? <div className="comparison-table-wrap"><table className="data-table"><thead><tr><th>Language</th><th>Samples</th><th>Precision</th><th>Recall</th><th>F1</th></tr></thead><tbody>{languageRows.map(([language, row]) => <tr key={language}><td>{language}</td><td>{row.samples}</td><td>{formatMetric(row.precision)}</td><td>{formatMetric(row.recall)}</td><td>{formatMetric(row.f1)}</td></tr>)}</tbody></table></div> : <EmptyState title="No language breakdown" detail="The benchmark did not return per-language metrics." /> }
            </Panel>
            <Panel className="evaluation-limits-panel">
              <p className="eyebrow">MEASUREMENT LIMITS</p>
              <h3>What these metrics do not claim</h3>
              <p>{benchmark.limitations}</p>
              <div className="settings-line"><span>Hallucination rate</span><Badge tone="neutral">Not measured</Badge></div>
              <p>{runtime.hallucination_metric_note}</p>
              <div className="settings-line"><span>Reported assistant tokens</span><strong>{runtime.reported_assistant_tokens ?? "Unavailable from provider responses"}</strong></div>
              <div className="settings-line"><span>Mean assistant latency</span><strong>{runtime.average_answer_latency_ms === null ? "No recorded answers" : `${runtime.average_answer_latency_ms} ms`}</strong></div>
              <div className="settings-line"><span>Reference knowledge</span><Badge tone="amber">{metrics.reference_knowledge.status}</Badge></div>
              <p>{metrics.reference_knowledge.message}</p>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
