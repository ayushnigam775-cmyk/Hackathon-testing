import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Check, Clipboard, ExternalLink, LockKeyhole, X } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

function RubricTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="tooltip-line"><i style={{ background: payload[0].payload.color }} /><span>{payload[0].name}</span><strong>{payload[0].value}%</strong></div>
    </div>
  );
}

export default function ProblemDrawer({ problem, bookmarked, onBookmark, onClose, onToast }) {
  const closeRef = useRef(null);

  useEffect(() => {
    closeRef.current?.focus();
    const closeOnEscape = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  async function copySnippet(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`${label} copied to clipboard`);
    } catch {
      onToast("Clipboard access is unavailable in this browser");
    }
  }

  return (
    <motion.div className="drawer-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.aside className="problem-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", damping: 30, stiffness: 280 }}>
        <div className="drawer-topbar">
          <span className="drawer-id mono">{problem.id}</span>
          <div className="drawer-controls">
            <button className={`icon-action ${bookmarked ? "is-saved" : ""}`} onClick={() => onBookmark(problem.id)} aria-label={bookmarked ? "Remove from team shortlist" : "Add to team shortlist"}><LockKeyhole size={16} />{bookmarked ? "Shortlisted" : "Shortlist"}</button>
            <button className="icon-action close-action" ref={closeRef} onClick={onClose} aria-label="Close details"><X size={18} /></button>
          </div>
        </div>
        <div className="drawer-scroll">
          <div className="drawer-heading">
            <div className="tag-row"><span className="track-chip">{problem.track}</span><span className={`difficulty-chip ${problem.difficulty.toLowerCase().replace(" ", "-")}`}>{problem.difficulty}</span><span className="bounty-chip">BOUNTY {problem.bounty}</span></div>
            <h2 id="drawer-title">{problem.title}</h2>
            <p>{problem.summary}</p>
          </div>

          <section className="drawer-section">
            <div className="drawer-section-title"><span className="section-marker threat-marker">01</span><div><span className="micro-label">THREAT SCENARIO</span><h3>Why this matters</h3></div></div>
            <p className="drawer-copy">{problem.scenario}</p>
          </section>

          <section className="drawer-section deliverable-section">
            <div className="drawer-section-title"><span className="section-marker deliverable-marker">02</span><div><span className="micro-label">EXPECTED DELIVERABLE</span><h3>Build the defense</h3></div></div>
            <p className="drawer-copy">{problem.deliverable}</p>
            <ul className="constraint-list">{problem.constraints.map((constraint) => <li key={constraint}><Check size={14} />{constraint}</li>)}</ul>
          </section>

          <section className="drawer-section">
            <div className="drawer-section-title"><span className="section-marker data-marker">03</span><div><span className="micro-label">STARTER KIT</span><h3>Endpoints & dataset</h3></div></div>
            <div className="snippet-card">
              <div className="snippet-head"><span><i className="terminal-pip" /> API ENDPOINT</span><button onClick={() => copySnippet(problem.endpoint, "Endpoint")}><Clipboard size={13} /> Copy</button></div>
              <code>{problem.endpoint}</code>
              <a href="#terminal" onClick={onClose}>Open rules terminal <ExternalLink size={12} /></a>
            </div>
            <div className="snippet-card">
              <div className="snippet-head"><span><i className="dataset-pip" /> VERIFIED DATASET</span><button onClick={() => copySnippet(problem.cli, "Dataset command")}><Clipboard size={13} /> Copy</button></div>
              <p className="dataset-name">{problem.dataset}</p>
              <code>{problem.cli}</code>
            </div>
          </section>

          <section className="drawer-section rubric-section">
            <div className="drawer-section-title"><span className="section-marker rubric-marker">04</span><div><span className="micro-label">JUDGING FRAMEWORK</span><h3>Scoring rubric</h3></div></div>
            <div className="rubric-layout">
              <div className="rubric-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={problem.rubric} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={4} stroke="none">
                      {problem.rubric.map((item) => <Cell key={item.name} fill={item.color} />)}
                    </Pie>
                    <Tooltip content={<RubricTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="rubric-center"><strong>100%</strong><span>TOTAL</span></div>
              </div>
              <div className="rubric-legend">{problem.rubric.map((item) => <div key={item.name}><i style={{ background: item.color }} /><span>{item.name}</span><strong>{item.value}%</strong></div>)}</div>
            </div>
          </section>
          <div className="drawer-disclaimer"><LockKeyhole size={14} /><span>Challenge datasets and telemetry are demonstration content. Follow the sandbox scope and ethics rules.</span></div>
        </div>
      </motion.aside>
    </motion.div>
  );
}
