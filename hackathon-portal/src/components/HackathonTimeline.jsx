import { motion } from "framer-motion";
import { Check, Flag, Radio, Rocket, Trophy } from "lucide-react";
import { timeline } from "../data";

const icons = [Check, Radio, Rocket, Flag, Trophy];

export default function HackathonTimeline() {
  const now = Date.now();
  return (
    <section className="section-shell timeline-section" id="timeline">
      <div className="section-heading-row">
        <div>
          <p className="eyebrow"><span className="eyebrow-index">05</span> THE RUN OF SHOW</p>
          <h2>From first signal<br /><span className="gradient-text">to final demo.</span></h2>
        </div>
        <p className="section-intro">A sample event schedule for the portal preview. Organizer dates and registration are not connected to a live service.</p>
      </div>
      <div className="timeline-rail">
        <motion.div className="timeline-progress" initial={{ scaleX: 0 }} whileInView={{ scaleX: .36 }} viewport={{ once: true, amount: .45 }} transition={{ duration: 1.2, ease: "easeOut" }} />
        {timeline.map((item, index) => {
          const Icon = icons[index];
          const eventStart = Date.parse(`${item.occursOn}T00:00:00+05:30`);
          const status = now < eventStart ? "upcoming" : now < eventStart + 86400000 ? "active" : "complete";
          return (
            <motion.article className={`timeline-item ${status}`} key={item.title} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .25 }} transition={{ delay: index * .08, duration: .45 }}>
              <div className="timeline-node"><Icon size={16} /></div>
              <span className="timeline-date mono">{item.date}</span>
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
              <span className="timeline-state">{status === "complete" ? "COMPLETE" : status === "active" ? "CURRENT PHASE" : "UPCOMING"}</span>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
