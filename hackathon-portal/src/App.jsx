import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  CircleDot,
  Command,
  Cpu,
  Database,
  LockKeyhole,
  Menu,
  Search,
  Shield,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { problems, tracks } from "./data";
import NeuralCanvas from "./components/NeuralCanvas";
import TerminalRules from "./components/TerminalRules";
import HackathonTimeline from "./components/HackathonTimeline";

const TelemetryDashboard = lazy(() => import("./components/TelemetryDashboard"));
const ProblemDrawer = lazy(() => import("./components/ProblemDrawer"));

const difficultyOptions = ["All levels", "Medium", "Hard", "Boss Level"];
const eventDate = new Date("2027-01-31T18:00:00+05:30").getTime();
const storageKey = "neural-obsidian-shortlist";

function readSavedProblems() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) || "[]");
    return Array.isArray(saved) ? saved.filter((id) => problems.some((problem) => problem.id === id)) : [];
  } catch {
    return [];
  }
}

function AnimatedNumber({ target, format }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: .6 });
  const value = useMotionValue(0);
  const rounded = useTransform(value, (current) => format(Math.round(current)));
  useEffect(() => {
    if (!inView) return undefined;
    const controls = animate(value, target, { duration: 1.55, ease: "easeOut" });
    return () => controls.stop();
  }, [inView, target, value]);
  return <motion.span ref={ref}>{rounded}</motion.span>;
}

function Countdown() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const remaining = Math.max(0, eventDate - now);
  const values = [
    ["DAYS", Math.floor(remaining / 86400000)],
    ["HRS", Math.floor((remaining / 3600000) % 24)],
    ["MIN", Math.floor((remaining / 60000) % 60)],
    ["SEC", Math.floor((remaining / 1000) % 60)],
  ];
  return (
    <div className="countdown" aria-label={`Demo event countdown: ${values.map(([, value]) => String(value).padStart(2, "0")).join(":")}`}>
      <span className="countdown-label">DEMO COUNTDOWN</span>
      <div className="countdown-values">
        {values.map(([unit, value]) => <span key={unit}><strong>{String(value).padStart(2, "0")}</strong><small>{unit}</small></span>)}
      </div>
    </div>
  );
}

function BrandMark() {
  return (
    <a className="brand-lockup" href="#top" aria-label="Neural Obsidian home">
      <span className="brand-emblem"><Shield size={19} /><i /></span>
      <span className="brand-type"><strong>NEURAL<span>//</span>OBSIDIAN</strong><small>CYBER × AI HACKATHON</small></span>
    </a>
  );
}

function Navbar({ savedCount, onSubmit, menuOpen, setMenuOpen }) {
  const navLinks = [["Telemetry", "#telemetry"], ["Challenges", "#challenges"], ["Guardrails", "#guardrails"], ["Timeline", "#timeline"]];
  return (
    <header className="site-header">
      <div className="navbar">
        <BrandMark />
        <nav className={`main-nav ${menuOpen ? "nav-open" : ""}`} aria-label="Main navigation">
          {navLinks.map(([label, href]) => <a href={href} key={href} onClick={() => setMenuOpen(false)}>{label}</a>)}
          <a className="mobile-submit-link" href="#submit" onClick={(event) => { event.preventDefault(); setMenuOpen(false); onSubmit(); }}>Submit prototype</a>
        </nav>
        <div className="navbar-right">
          <Countdown />
          <button className="shortlist-counter" onClick={() => document.querySelector("#challenges")?.scrollIntoView({ behavior: "smooth" })} aria-label={`${savedCount} problems shortlisted`}>
            <Bookmark size={15} /><span>{savedCount}</span>
          </button>
          <button className="button button-primary navbar-cta" onClick={onSubmit}>Submit prototype <ArrowUpRight size={14} /></button>
          <button className="icon-action mobile-menu-button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X size={19} /> : <Menu size={19} />}</button>
        </div>
      </div>
    </header>
  );
}

function SignalTicker() {
  const signals = [
    ["#10B981", "ZERO-DAY SANDBOX", "ONLINE"],
    ["#8B5CF6", "LLM RED-TEAM TRACK", "OPEN"],
    ["#00F0FF", "SYNTHETIC DATASETS", "VERIFIED"],
    ["#F59E0B", "MENTOR WINDOW", "JAN 24"],
    ["#FF2E5B", "ATTACK SIMULATION", "ISOLATED"],
  ];
  const items = [...signals, ...signals];
  return (
    <div className="signal-strip" aria-label="Demonstration event status ticker">
      <div className="signal-strip-label"><span className="live-pip" /> DEMO SIGNALS</div>
      <div className="ticker-viewport"><div className="ticker-track" aria-hidden="true">
        {items.map(([color, label, value], index) => <span className="ticker-item" key={`${label}-${index}`}><i style={{ background: color }} />{label}<b style={{ color }}>{value}</b></span>)}
      </div></div>
      <span className="signal-strip-note">ILLUSTRATIVE · NOT LIVE</span>
    </div>
  );
}

function Hero({ onBrowse, onSubmit }) {
  return (
    <section className="hero-section" id="top">
      <NeuralCanvas />
      <div className="hero-vignette" />
      <div className="hero-content">
        <motion.div className="hero-kicker" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .12 }}>
          <span className="kicker-mark"><Command size={13} /></span>
          <span>OPEN CHALLENGE SERIES</span>
          <i />
          <span className="kicker-demo">DEMO PORTAL · 2027</span>
        </motion.div>
        <motion.h1 initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: .09, delayChildren: .22 } } }}>
          {["SECURE", "WHAT'S", "NEXT"].map((word, index) => (
            <motion.span className={index === 1 ? "hero-word-accent" : ""} key={word} variants={{ hidden: { opacity: 0, y: 28, filter: "blur(8px)" }, show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: .55, ease: [.2, .75, .25, 1] } } }}>
              {word}{index === 0 ? <br /> : " "}
            </motion.span>
          ))}
        </motion.h1>
        <motion.p className="hero-subtitle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .66, duration: .6 }}>
          Build the next generation of cyber defense. Six real-world inspired challenges. One safe sandbox. <strong>Your signal starts here.</strong>
        </motion.p>
        <motion.div className="hero-actions" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .78 }}>
          <button className="button button-primary button-hero" onClick={onBrowse}>Explore challenges <ArrowRight size={16} /></button>
          <button className="button button-quiet button-hero-secondary" onClick={onSubmit}><span className="play-mark"><span /></span> Submit a prototype</button>
        </motion.div>
        <div className="hero-proof"><span><Check size={13} /> SAFE-BY-DESIGN</span><span><Database size={13} /> SYNTHETIC DATA</span><span><CircleDot size={13} /> HUMAN-LED JUDGING</span></div>
        <div className="hero-side-note mono"><span>SYS.STATUS</span> ALL SYSTEMS NOMINAL<br /><span>EVENT.MODE</span> SANDBOX / ISOLATED</div>
      </div>
      <div className="hero-scroll-cue"><span>SCROLL TO EXPLORE</span><ArrowDown size={14} /></div>
      <div className="hero-gradient-edge" />
    </section>
  );
}

const heroStats = [
  { label: "Prize pool", target: 275, format: (value) => `₹${(value / 10).toFixed(1)}L`, detail: "Demo allocation", icon: Trophy, accent: "#f59e0b" },
  { label: "Problem tracks", target: 6, format: (value) => String(value).padStart(2, "0"), detail: "Curated challenges", icon: Cpu, accent: "#8b5cf6" },
  { label: "Registered hackers", target: 2480, format: (value) => value.toLocaleString(), detail: "Illustrative count", icon: Sparkles, accent: "#00f0ff" },
  { label: "Datasets ready", target: 12, format: (value) => String(value).padStart(2, "0"), detail: "Synthetic & consented", icon: Database, accent: "#10b981" },
];

function HeroStats() {
  return (
    <div className="hero-stats-shell">
      <div className="hero-stats">
        {heroStats.map(({ label, target, format, detail, icon: Icon, accent }, index) => (
          <motion.article className="hero-stat" key={label} style={{ "--stat-color": accent }} initial={{ opacity: 0, y: 15 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: index * .07 }}>
            <div className="hero-stat-icon"><Icon size={16} /></div>
            <div className="hero-stat-main"><span>{label}</span><strong><AnimatedNumber target={target} format={format} /></strong><small>{detail}</small></div>
            <span className="hero-stat-index mono">0{index + 1}</span>
          </motion.article>
        ))}
      </div>
      <p className="demo-data-note"><i /> ALL COUNTS, PRIZES, AND TELEMETRY ON THIS PREVIEW ARE ILLUSTRATIVE DEMO DATA</p>
    </div>
  );
}

function DifficultyChip({ difficulty }) {
  return <span className={`difficulty-chip ${difficulty.toLowerCase().replace(" ", "-")}`}>{difficulty}</span>;
}

function ProblemCard({ problem, index, saved, onOpen, onBookmark }) {
  const pointerX = useMotionValue(.5);
  const pointerY = useMotionValue(.5);
  const rotateX = useSpring(useTransform(pointerY, [0, 1], [3, -3]), { stiffness: 220, damping: 24 });
  const rotateY = useSpring(useTransform(pointerX, [0, 1], [-3, 3]), { stiffness: 220, damping: 24 });

  function trackPointer(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    event.currentTarget.style.setProperty("--spot-x", `${x * 100}%`);
    event.currentTarget.style.setProperty("--spot-y", `${y * 100}%`);
    pointerX.set(x);
    pointerY.set(y);
  }

  function resetPointer() {
    pointerX.set(.5);
    pointerY.set(.5);
  }

  return (
    <motion.article
      className="problem-card"
      style={{ rotateX, rotateY, transformPerspective: 900, "--card-index": index }}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: .15 }}
      transition={{ delay: (index % 3) * .06, duration: .4 }}
      whileHover={{ y: -5, scale: 1.008 }}
      onPointerMove={trackPointer}
      onPointerLeave={resetPointer}
      onClick={() => onOpen(problem)}
      onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen(problem); } }}
      tabIndex={0}
      role="group"
      aria-label={`View challenge ${problem.id}: ${problem.title}`}
    >
      <div className="card-topline"><span className="problem-id mono">{problem.id}</span><button className={`bookmark-button ${saved ? "saved" : ""}`} aria-label={saved ? `Remove ${problem.id} from shortlist` : `Shortlist ${problem.id}`} aria-pressed={saved} onClick={(event) => { event.stopPropagation(); onBookmark(problem.id); }}>{saved ? <Check size={15} /> : <Bookmark size={15} />}</button></div>
      <div className="problem-tags"><span className="track-chip">{problem.track}</span><DifficultyChip difficulty={problem.difficulty} /></div>
      <h3>{problem.title}</h3>
      <p className="problem-hook">{problem.hook}</p>
      <div className="problem-impact"><div><span>IMPACT</span><strong>{problem.impact}<small>/100</small></strong></div><div className="impact-meter"><span style={{ width: `${problem.impact}%` }} /></div><span className="bounty-chip">{problem.bounty}</span></div>
      <div className="problem-stack">{problem.stack.map((tag) => <span key={tag}>{tag}</span>)}</div>
      <div className="problem-card-footer"><span className="dataset-status"><i /><span>{problem.dataset}</span></span><span className="open-card">BRIEF <ArrowUpRight size={13} /></span></div>
    </motion.article>
  );
}

function ProblemExplorer({ selectedTrack, setSelectedTrack, difficulty, setDifficulty, search, setSearch, searchRef, saved, onBookmark, onOpen }) {
  const filteredProblems = useMemo(() => problems.filter((problem) => (
    (selectedTrack === "All Tracks" || problem.track === selectedTrack)
    && (difficulty === "All levels" || problem.difficulty === difficulty)
    && (!search.trim() || `${problem.id} ${problem.title} ${problem.track} ${problem.summary} ${problem.stack.join(" ")}`.toLowerCase().includes(search.trim().toLowerCase()))
  )), [difficulty, search, selectedTrack]);

  return (
    <section className="section-shell problems-section" id="challenges">
      <div className="section-heading-row">
        <div>
          <p className="eyebrow"><span className="eyebrow-index">03</span> THE CHALLENGE BOARD</p>
          <h2>Problems worth<br /><span className="gradient-text">solving.</span></h2>
        </div>
        <p className="section-intro">Six sandboxed briefs inspired by real security problems. Pick a track, inspect the threat model, and build a responsible prototype.</p>
      </div>
      <div className="explorer-toolbar">
        <div className="filter-pills" role="tablist" aria-label="Filter problem tracks">
          {tracks.map((track) => (
            <button className={`filter-pill ${selectedTrack === track ? "active" : ""}`} role="tab" aria-selected={selectedTrack === track} key={track} onClick={() => setSelectedTrack(track)}>
              {selectedTrack === track && <motion.span className="filter-active-bg" layoutId="active-filter" />}
              <span>{track}</span>
            </button>
          ))}
        </div>
        <div className="explorer-controls">
          <label className="search-box"><Search size={16} /><input ref={searchRef} aria-label="Search challenges" placeholder="Search challenges…" value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>⌘ K</kbd></label>
          <label className="difficulty-select"><span>LEVEL</span><select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>{difficultyOptions.map((option) => <option key={option}>{option}</option>)}</select><ChevronDown size={14} /></label>
        </div>
      </div>
      <div className="results-meta"><span><strong>{filteredProblems.length.toString().padStart(2, "0")}</strong> CHALLENGES FOUND</span><span>DATASETS: <strong>VERIFIED DEMO CONTENT</strong></span></div>
      <AnimatePresence mode="wait">
        <motion.div className="problem-grid" key={`${selectedTrack}-${difficulty}-${search}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: .2 }}>
          {filteredProblems.map((problem, index) => <ProblemCard key={problem.id} problem={problem} index={index} saved={saved.includes(problem.id)} onOpen={onOpen} onBookmark={onBookmark} />)}
        </motion.div>
      </AnimatePresence>
      {!filteredProblems.length && <div className="empty-results"><Search size={21} /><h3>No matching challenges</h3><p>Try another track or search term.</p><button className="text-link" onClick={() => { setSearch(""); setSelectedTrack("All Tracks"); setDifficulty("All levels"); }}>Reset filters <ArrowRight size={14} /></button></div>}
      <div className="explorer-footer"><span><LockKeyhole size={13} /> CHALLENGE CONTENT IS A DEMONSTRATION</span><span className="mono">6 TRACKS · SANDBOX ONLY</span></div>
    </section>
  );
}

function SubmitModal({ onClose, onToast }) {
  const [submitted, setSubmitted] = useState(false);
  const closeRef = useRef(null);
  useEffect(() => {
    closeRef.current?.focus();
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  function submit(event) {
    event.preventDefault();
    setSubmitted(true);
    onToast("Demo preview shown; no organizer submission was sent.");
  }

  return (
    <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.section className="submit-modal" role="dialog" aria-modal="true" aria-labelledby="submit-title" initial={{ opacity: 0, y: 20, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: .98 }} transition={{ duration: .22 }}>
        <div className="modal-header"><div><span className="modal-kicker">PROTOTYPE INTAKE · DEMO ONLY</span><h2 id="submit-title">Put your signal<br />on the board.</h2></div><button className="icon-action" ref={closeRef} onClick={onClose} aria-label="Close submission preview"><X size={18} /></button></div>
        {submitted ? (
          <div className="submit-success"><span><Check size={22} /></span><h3>Preview ready</h3><p>This demo does not send or save entries. Connect a submission API to enable organizer intake.</p><button className="button button-primary" onClick={onClose}>Back to portal <ArrowRight size={14} /></button></div>
        ) : (
          <form className="submit-form" onSubmit={submit}>
            <div className="form-row"><label>Team name<input required maxLength={80} placeholder="e.g. Packet Garden" /></label><label>Problem ID<select defaultValue=""><option value="" disabled>Choose a challenge</option>{problems.map((problem) => <option key={problem.id} value={problem.id}>{problem.id} · {problem.title}</option>)}</select></label></div>
            <label>Contact email<input required type="email" placeholder="team@example.org" /></label>
            <label>Prototype URL<input required type="url" placeholder="https://…" /></label>
            <label>Short demo note<textarea required rows={3} maxLength={500} placeholder="What does your prototype defend against?" /></label>
            <p className="form-notice"><LockKeyhole size={14} /> Demo only. This form does not upload or submit your data.</p>
            <button className="button button-primary submit-button" type="submit">Stage preview <ArrowRight size={15} /></button>
          </form>
        )}
      </motion.section>
    </motion.div>
  );
}

function Toast({ message, onDismiss }) {
  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(onDismiss, 3200);
    return () => window.clearTimeout(timer);
  }, [message, onDismiss]);
  return (
    <AnimatePresence>
      {message && <motion.div className="toast-message" role="status" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}><Check size={16} /><span>{message}</span><button onClick={onDismiss} aria-label="Dismiss notification"><X size={14} /></button></motion.div>}
    </AnimatePresence>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-grid">
        <div><BrandMark /><p>Build the next generation of responsible cyber defense.</p><span className="footer-demo">DEMO PORTAL · NOT AN OFFICIAL REGISTRATION SERVICE</span></div>
        <div className="footer-links"><span className="micro-label">EXPLORE</span><a href="#telemetry">Mission telemetry</a><a href="#challenges">Problem tracks</a><a href="#guardrails">Rules & ethics</a><a href="#timeline">Event timeline</a></div>
        <div className="footer-links"><span className="micro-label">PARTICIPATE</span><a href="#challenges">Browse challenges</a><a href="#guardrails">Sandbox policy</a><a href="#top">Back to top ↑</a></div>
        <div className="footer-event"><span className="micro-label">EVENT WINDOW</span><strong>08 — 31 JAN 2027</strong><span className="mono">REMOTE · SANDBOXED</span></div>
      </div>
      <div className="footer-bottom"><span>© 2027 NEURAL//OBSIDIAN · DEMONSTRATION BRAND</span><span>BUILT FOR RESPONSIBLE SECURITY RESEARCH <i>✳</i></span></div>
    </footer>
  );
}

export default function App() {
  const [timeframe, setTimeframe] = useState("Live");
  const [selectedTrack, setSelectedTrack] = useState("All Tracks");
  const [difficulty, setDifficulty] = useState("All levels");
  const [search, setSearch] = useState("");
  const [saved, setSaved] = useState(readSavedProblems);
  const [selectedProblem, setSelectedProblem] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState("");
  const searchRef = useRef(null);
  const clearToast = () => setToast("");
  const showToast = (message) => setToast(message);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(saved));
    } catch {
      setToast("Shortlist works for this session, but browser storage is unavailable.");
    }
  }, [saved]);

  useEffect(() => {
    const shortcut = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.querySelector("#challenges")?.scrollIntoView({ behavior: "smooth" });
        window.setTimeout(() => searchRef.current?.focus(), 350);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    document.body.style.overflow = selectedProblem || modalOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [selectedProblem, modalOpen]);

  function toggleBookmark(problemId) {
    const isSaved = saved.includes(problemId);
    setSaved((current) => {
      const next = current.includes(problemId) ? current.filter((id) => id !== problemId) : [...current, problemId];
      return next;
    });
    showToast(isSaved ? "Removed from your team shortlist" : "Added to your team shortlist");
  }

  function browseChallenges() {
    document.querySelector("#challenges")?.scrollIntoView({ behavior: "smooth" });
    window.setTimeout(() => searchRef.current?.focus(), 500);
  }

  return (
    <div className="portal-shell">
      <Navbar savedCount={saved.length} onSubmit={() => setModalOpen(true)} menuOpen={menuOpen} setMenuOpen={setMenuOpen} />
      <SignalTicker />
      <main>
        <Hero onBrowse={browseChallenges} onSubmit={() => setModalOpen(true)} />
        <HeroStats />
        <Suspense fallback={<div className="section-loading" id="telemetry">Loading mission telemetry…</div>}>
          <TelemetryDashboard timeframe={timeframe} setTimeframe={setTimeframe} selectedTrack={selectedTrack} setSelectedTrack={setSelectedTrack} />
        </Suspense>
        <ProblemExplorer
          selectedTrack={selectedTrack}
          setSelectedTrack={setSelectedTrack}
          difficulty={difficulty}
          setDifficulty={setDifficulty}
          search={search}
          setSearch={setSearch}
          searchRef={searchRef}
          saved={saved}
          onBookmark={toggleBookmark}
          onOpen={setSelectedProblem}
        />
        <TerminalRules />
        <HackathonTimeline />
      </main>
      <Footer />
      <AnimatePresence>
        {selectedProblem && <Suspense fallback={<div className="drawer-loading">Opening challenge brief…</div>}><ProblemDrawer problem={selectedProblem} bookmarked={saved.includes(selectedProblem.id)} onBookmark={toggleBookmark} onClose={() => setSelectedProblem(null)} onToast={showToast} /></Suspense>}
        {modalOpen && <SubmitModal onClose={() => setModalOpen(false)} onToast={showToast} />}
      </AnimatePresence>
      <Toast message={toast} onDismiss={clearToast} />
    </div>
  );
}
