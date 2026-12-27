import { useState } from "react";
import { motion } from "framer-motion";
import { ShieldAlert, Terminal } from "lucide-react";
import { terminalContent } from "../data";

export default function TerminalRules() {
  const [activeTab, setActiveTab] = useState("rules.sh");
  return (
    <section className="section-shell terminal-section" id="guardrails">
      <div className="section-heading-row">
        <div>
          <p className="eyebrow"><span className="eyebrow-index">04</span> RULES & GUARDRAILS</p>
          <h2>Build boldly.<br /><span className="gradient-text">Break nothing real.</span></h2>
        </div>
        <p className="section-intro">Every challenge runs in a scoped sandbox. Strong security work is reproducible, reversible, and responsible.</p>
      </div>
      <div className="terminal-layout">
        <div className="terminal-window">
          <div className="terminal-chrome">
            <div className="terminal-dots"><i /><i /><i /></div>
            <div className="terminal-window-title"><Terminal size={13} /> neural-obsidian <span>/</span> guardrails</div>
            <span className="terminal-status"><i /> SANDBOXED</span>
          </div>
          <div className="terminal-tabs" role="tablist" aria-label="Hackathon policy files">
            {Object.keys(terminalContent).map((tab) => (
              <button className={activeTab === tab ? "active" : ""} id={`tab-${tab}`} role="tab" aria-selected={activeTab === tab} key={tab} onClick={() => setActiveTab(tab)}>
                {tab}
              </button>
            ))}
          </div>
          <motion.pre className="terminal-code" key={activeTab} role="tabpanel" aria-labelledby={`tab-${activeTab}`} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}>
            {terminalContent[activeTab].map((line, index) => <span className={index === 0 ? "terminal-command" : ""} key={`${activeTab}-${line}`}>{line || " "}</span>)}
          </motion.pre>
          <div className="terminal-footer"><span><i /> POLICY PACK v1.4.2</span><span>LAST AUDIT · 08 JAN 2027</span></div>
        </div>
        <aside className="guardrail-card">
          <span className="guardrail-icon"><ShieldAlert size={19} /></span>
          <span className="micro-label">RED-TEAMING IS A PRIVILEGE</span>
          <h3>Stay inside the lines.</h3>
          <p>Use challenge sandboxes only. Do not target public systems, real users, or assets outside the written scope.</p>
          <a href="#timeline">Read event timeline <span>↗</span></a>
        </aside>
      </div>
    </section>
  );
}
