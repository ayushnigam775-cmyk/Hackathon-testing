import { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, Radio, ShieldCheck, Signal, Users } from "lucide-react";
import { radarAxes, telemetry, trackDistribution, trackProfiles } from "../data";

const accents = ["#00f0ff", "#ff2e5b", "#8b5cf6", "#10b981", "#f59e0b"];

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const track = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <span className="mono muted">{label}</span>
      {payload.map((item) => (
        <div className="tooltip-line" key={item.dataKey}>
          <i style={{ background: item.color }} />
          <span>{item.dataKey === "teams" ? "Sample teams" : item.name}</span>
          <strong>{item.value}{item.dataKey === "teams" ? "" : item.dataKey === "score" ? " / 100" : "%"}</strong>
        </div>
      ))}
      {track.prize && <div className="tooltip-line"><i style={{ background: "#f59e0b" }} /><span>Prize allocation</span><strong>₹{track.prize}L</strong></div>}
      {track.difficulty && <div className="tooltip-line"><i style={{ background: "#8b5cf6" }} /><span>Difficulty spread</span><strong>{track.difficulty}</strong></div>}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, detail, accent, delay }) {
  return (
    <div className="stat-card" style={{ "--stat-accent": accent, "--stat-delay": `${delay}ms` }}>
      <div className="stat-card-top"><span className="stat-icon"><Icon size={17} /></span><span className="stat-label">{label}</span></div>
      <strong className="stat-value">{value}</strong>
      <span className="stat-detail">{detail}</span>
    </div>
  );
}

export default function TelemetryDashboard({ timeframe, setTimeframe, selectedTrack, setSelectedTrack }) {
  const areaData = telemetry[timeframe];
  const radarData = useMemo(
    () => radarAxes.map((subject, index) => ({ subject, score: trackProfiles[selectedTrack][index], fullMark: 100 })),
    [selectedTrack]
  );

  return (
    <section className="section-shell telemetry-section" id="telemetry">
      <div className="section-heading-row">
        <div>
          <p className="eyebrow"><span className="eyebrow-index">02</span> MISSION TELEMETRY</p>
          <h2>See the signal.<br /><span className="gradient-text">Shape the defense.</span></h2>
        </div>
        <p className="section-intro">Challenge analytics are illustrative demo telemetry—not a live threat feed or event registration count.</p>
      </div>

      <div className="telemetry-stats">
        <StatCard icon={Radio} label="Sandbox status" value="ONLINE" detail="Synthetic environment" accent="#10b981" delay={0} />
        <StatCard icon={Signal} label="Attack vectors replayed" value="14.2k" detail="Demonstration sample" accent="#ff2e5b" delay={80} />
        <StatCard icon={ShieldCheck} label="Defense precision" value="94.8%" detail="Track benchmark sample" accent="#00f0ff" delay={160} />
        <StatCard icon={Users} label="Active teams" value="161" detail="Illustrative demo total" accent="#8b5cf6" delay={240} />
      </div>

      <div className="analytics-grid">
        <article className="glass-panel chart-panel chart-wide">
          <div className="chart-header">
            <div>
              <div className="panel-kicker"><span className="live-pip" /> SIMULATED SIGNAL STREAM</div>
              <h3>Attack vectors <span className="muted">vs.</span> AI defense</h3>
            </div>
            <div className="segmented-control" role="group" aria-label="Telemetry time range">
              {Object.keys(telemetry).map((period) => (
                <button
                  aria-pressed={timeframe === period}
                  className={timeframe === period ? "selected" : ""}
                  key={period}
                  onClick={() => setTimeframe(period)}
                >
                  {period}
                </button>
              ))}
            </div>
          </div>
          <div className="chart-legend"><span><i className="legend-red" /> Simulated attack vectors</span><span><i className="legend-cyan" /> AI defense precision</span></div>
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={areaData} margin={{ top: 12, right: 8, bottom: 0, left: -18 }}>
                <defs>
                  <linearGradient id="attackFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ff2e5b" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="defenseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#00f0ff" stopOpacity={0.26} />
                    <stop offset="100%" stopColor="#00f0ff" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#26334a" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fill: "#71819c", fontSize: 10, fontFamily: "JetBrains Mono" }} dy={8} />
                <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: "#71819c", fontSize: 10 }} />
                <Tooltip content={<ChartTooltip />} />
                <Area type="monotone" dataKey="attacks" name="Attack vectors" stroke="#ff2e5b" strokeWidth={2.4} fill="url(#attackFill)" activeDot={{ r: 4, stroke: "#ff2e5b", strokeWidth: 2, fill: "#100d18" }} />
                <Area type="monotone" dataKey="defense" name="Defense precision" stroke="#00f0ff" strokeWidth={2.4} fill="url(#defenseFill)" activeDot={{ r: 4, stroke: "#00f0ff", strokeWidth: 2, fill: "#100d18" }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-footnote"><span>DEMO DATASET · NOT LIVE SECURITY TELEMETRY</span><span className="mono">SAMPLE WINDOW · {timeframe.toUpperCase()}</span></div>
        </article>

        <article className="glass-panel chart-panel">
          <div className="chart-header">
            <div><div className="panel-kicker">TRACK CAPABILITY PROFILE</div><h3>Complexity radar</h3></div>
            <select aria-label="Select track for radar chart" value={selectedTrack} onChange={(event) => setSelectedTrack(event.target.value)}>
              {Object.keys(trackProfiles).map((track) => <option key={track}>{track}</option>)}
            </select>
          </div>
          <div className="chart-area radar-area">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="72%">
                <PolarGrid stroke="#2a3750" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: "#9aa8bd", fontSize: 10 }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                <Radar dataKey="score" stroke="#8b5cf6" strokeWidth={2.2} fill="#8b5cf6" fillOpacity={0.28} />
                <Tooltip content={<ChartTooltip />} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-footnote"><span>COMPLEXITY INDEX · 0–100</span><span className="mono">{selectedTrack.toUpperCase()}</span></div>
        </article>

        <article className="glass-panel chart-panel chart-wide">
          <div className="chart-header">
            <div><div className="panel-kicker">DEMO ALLOCATION</div><h3>Track distribution</h3></div>
            <span className="chart-total"><strong>161</strong> sample teams <ArrowUpRight size={14} /></span>
          </div>
          <div className="chart-area bar-area">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trackDistribution} margin={{ top: 18, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="#26334a" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="track" axisLine={false} tickLine={false} tick={{ fill: "#8290a6", fontSize: 10 }} dy={9} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#71819c", fontSize: 10 }} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="teams" name="Sample teams" radius={[5, 5, 0, 0]} maxBarSize={42} onClick={(entry) => setSelectedTrack(entry?.fullTrack || "All Tracks")} cursor="pointer">
                  {trackDistribution.map((entry, index) => <Cell key={entry.track} fill={accents[index]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="distribution-legend">{trackDistribution.map((item, index) => <span key={item.track}><i style={{ background: accents[index] }} />{item.track}<b>{item.teams} teams · {item.difficulty} · {item.prize.toFixed(1)}L</b></span>)}</div>
          <div className="chart-footnote"><span>TEAM COUNTS ARE ILLUSTRATIVE</span><span>PRIZE VALUES IN INR</span></div>
        </article>
      </div>
    </section>
  );
}
