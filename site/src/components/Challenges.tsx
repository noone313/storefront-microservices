import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { challenges, ui } from "../content";
import { useLang } from "../i18n";
import { Reveal, SectionHeader } from "./common";

const blocks = [
  { key: "problem", label: ui.chProblem, color: "#f87171" },
  { key: "why", label: ui.chWhy, color: "#fb923c" },
  { key: "detected", label: ui.chDetected, color: "#22d3ee" },
  { key: "fixed", label: ui.chFixed, color: "#34d399" },
  { key: "verified", label: ui.chVerified, color: "#8b5cf6" },
] as const;

export function Challenges() {
  const { t } = useLang();
  const reduce = useReducedMotion();
  const [openId, setOpenId] = useState(challenges[0].id);

  return (
    <section className="section" id="challenges">
      <div className="container">
        <SectionHeader eyebrow={ui.nav.challenges} title={ui.challengesTitle} lead={ui.challengesLead} />

        <div className="timeline">
          {challenges.map((challenge, index) => {
            const open = openId === challenge.id;
            return (
              <Reveal key={challenge.id} delay={Math.min(index * 0.04, 0.3)}>
                <article className={`timeline-item ${open ? "open" : ""}`}>
                  <button
                    type="button"
                    className="timeline-head"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? "" : challenge.id)}
                  >
                    <span className="timeline-dot" aria-hidden="true" />
                    <span className="timeline-number">{String(index + 1).padStart(2, "0")}</span>
                    <span className="timeline-title">{t(challenge.title)}</span>
                    <span className="tag">{t(challenge.tag)}</span>
                    <span className={`chevron ${open ? "up" : ""}`} aria-hidden="true">
                      ⌄
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        className="timeline-body"
                        initial={reduce ? false : { height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={reduce ? undefined : { height: 0, opacity: 0 }}
                        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                      >
                        <div className="story-grid">
                          {blocks.map((block) => (
                            <div className="story-block" key={block.key}>
                              <h4>
                                <i style={{ background: block.color }} />
                                {t(block.label)}
                              </h4>
                              <p>{t(challenge[block.key])}</p>
                            </div>
                          ))}
                        </div>
                        <div className="evidence">
                          <span className="evidence-label">{t(ui.chEvidence)}</span>
                          {challenge.evidence.map((item) => (
                            <code key={item}>{item}</code>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
