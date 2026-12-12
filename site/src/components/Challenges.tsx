import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { challenges, perf, ui } from "../content";
import { useLang } from "../i18n";
import { Reveal } from "./common";

export function Challenges() {
  const { t } = useLang();
  const reduce = useReducedMotion();
  const featured = challenges.find((item) => item.id === "load-race")!;
  const rest = challenges.filter((item) => item.id !== "load-race");
  const [openId, setOpenId] = useState<string>(rest[0]?.id ?? "");

  return (
    <section className="section dark challenge-section" id="challenges">
      <div className="container">
        <Reveal className="challenge-head">
          <span className="section-index light">05</span>
          <h2>{t(ui.challengesTitle)}</h2>
          <p>{t(ui.challengesLead)}</p>
        </Reveal>

        <Reveal className="race-feature">
          <div className="race-copy">
            <span className="race-kicker">FEATURED INCIDENT · LOAD TESTING</span>
            <h3>{t(featured.title)}</h3>
            <p>{t(featured.why)}</p>
            <p className="race-fix">{t(featured.fixed)}</p>
            <div className="race-chips">
              <span>2,935 orders</span>
              <span>0 stuck</span>
              <span>{perf.race.healed} auto-healed</span>
            </div>
          </div>
          <div className="race-chart">
            <div className="race-bar-row">
              <span>before</span>
              <div className="race-bars">
                <i style={{ width: "18%", background: "#FF4545" }} />
                <i style={{ width: "9%", background: "#FF6B00" }} />
              </div>
              <strong>9 / 4</strong>
            </div>
            <div className="race-bar-row">
              <span>after</span>
              <div className="race-bars">
                <i style={{ width: "2%", background: "#FFE500" }} />
              </div>
              <strong>0</strong>
            </div>
            <div className="race-verdict">stock exact · queues 0 · outbox 0</div>
          </div>
        </Reveal>

        <div className="challenge-list">
          {rest.map((challenge) => {
            const open = openId === challenge.id;
            const index = challenges.indexOf(challenge) + 1;
            return (
              <article className={`challenge-row ${open ? "open" : ""}`} key={challenge.id}>
                <button
                  type="button"
                  className="challenge-row-head"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? "" : challenge.id)}
                >
                  <span className="challenge-no">{String(index).padStart(2, "0")}</span>
                  <span className="challenge-title">{t(challenge.title)}</span>
                  <span className="challenge-tag">{t(challenge.tag)}</span>
                  <span className="challenge-sign" aria-hidden="true">
                    {open ? "−" : "+"}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div
                      className="challenge-body"
                      initial={reduce ? false : { height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={reduce ? undefined : { height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: [0.2, 0.9, 0.2, 1] }}
                    >
                      <div className="ch-track">
                        <div className="ch-step problem">
                          <span className="ch-step-label">{t(ui.chProblem)}</span>
                          <p>{t(challenge.problem)}</p>
                        </div>
                        <div className="ch-step cause">
                          <span className="ch-step-label">{t(ui.chWhy)}</span>
                          <p>{t(challenge.why)}</p>
                        </div>
                        <div className="ch-step fix">
                          <span className="ch-step-label">{t(ui.chFixed)}</span>
                          <p>{t(challenge.fixed)}</p>
                        </div>
                        <div className="ch-step result">
                          <span className="ch-step-label">{t(ui.chVerified)}</span>
                          <p>{t(challenge.verified)}</p>
                        </div>
                      </div>
                      <p className="ch-found">
                        <b>{t(ui.chDetected)}:</b> {t(challenge.detected)}
                      </p>
                      <div className="ch-evidence">
                        {challenge.evidence.map((item) => (
                          <code key={item}>{item}</code>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
