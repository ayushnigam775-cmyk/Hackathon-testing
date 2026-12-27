const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8001"
).replace(/\/+$/, "");

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, options);
  } catch {
    throw new Error(`Cannot reach the JobShield backend at ${API_BASE_URL}.`);
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      detail = body.detail || body.message || detail;
    } catch {
      // Some FastAPI errors may have an empty or non-JSON body.
    }
    throw new Error(detail);
  }

  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) return response.json();
  return response;
}

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export function getHealth() {
  return request("/health");
}

export function getAiStatus() {
  return request("/ai/status");
}

export function getEvaluationMetrics() {
  return request("/evaluation/metrics");
}

export function getAssistantHistory(caseId) {
  return request(`/cases/${caseId}/assistant/history`);
}

export function indexCaseEvidence(caseId, confirmCloudProcessing = false) {
  return request(`/cases/${caseId}/assistant/index`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      confirm_cloud_processing: confirmCloudProcessing,
    }),
  });
}

export function askCaseAssistant(caseId, question, confirmCloudProcessing = false) {
  return request(`/cases/${caseId}/assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question,
      confirm_cloud_processing: confirmCloudProcessing,
    }),
  });
}

export function getCases() {
  return request("/cases");
}

export function getCase(caseId) {
  return request(`/cases/${caseId}`);
}

export function createCase(caseData) {
  return request("/cases", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(caseData),
  });
}

export function updateCase(caseId, caseData) {
  return request(`/cases/${caseId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(caseData),
  });
}

export function addTextEvidence(caseId, evidence) {
  return request(`/cases/${caseId}/evidence/text`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(evidence),
  });
}

function toEvidenceForm(sourceType, sourceLabel, file) {
  const formData = new FormData();
  formData.append("source_type", sourceType);
  formData.append("source_label", sourceLabel);
  formData.append("file", file);
  return formData;
}

export function uploadEvidence(caseId, sourceType, sourceLabel, file) {
  return request(
    `/cases/${caseId}/evidence`,
    { method: "POST", body: toEvidenceForm(sourceType, sourceLabel, file) }
  );
}

export function importWhatsAppChat(caseId, file) {
  const formData = new FormData();
  formData.append("file", file);
  return request(`/cases/${caseId}/import-whatsapp`, {
    method: "POST",
    body: formData,
  });
}

export function getCaseTimeline(caseId) {
  return request(`/cases/${caseId}/timeline`);
}

export function getEvidenceSource(caseId, evidenceId) {
  return request(`/cases/${caseId}/evidence/${evidenceId}`);
}

export function verifyEvidence(caseId, evidenceId) {
  return request(`/cases/${caseId}/evidence/${evidenceId}/verify`);
}

export function extractDeterministicClaims(caseId, evidenceId) {
  return request(`/cases/${caseId}/evidence/${evidenceId}/extract`, {
    method: "POST",
  });
}

export function extractGeminiEvidenceClaims(caseId, evidenceId) {
  return request(`/cases/${caseId}/evidence/${evidenceId}/extract/gemini`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm_cloud_processing: true }),
  });
}

export function getCaseClaims(caseId) {
  return request(`/cases/${caseId}/claims`);
}

export function getCaseAuditEvents(caseId) {
  return request(`/cases/${caseId}/audit`);
}

export function reviewClaim(caseId, claimId, status, correctedValue) {
  return request(`/cases/${caseId}/claims/${claimId}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      status,
      corrected_value: correctedValue,
    }),
  });
}

export function compareCaseClaims(caseId) {
  return request(`/cases/${caseId}/compare`, { method: "POST" });
}

export function getCaseFindings(caseId) {
  return request(`/cases/${caseId}/findings`);
}

export function getCaseNextCheck(caseId) {
  return request(`/cases/${caseId}/next-verification`);
}

export function getCaseGraph(caseId) {
  return request(`/cases/${caseId}/graph`);
}

export function getReportUrl(caseId) {
  return `${API_BASE_URL}/cases/${caseId}/report`;
}
