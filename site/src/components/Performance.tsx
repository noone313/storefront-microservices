import { motion, useReducedMotion } from "framer-motion";
import { perf, ui } from "../content";
import { useLang } from "../i18n";
import { Counter, Reveal, SectionHeader } from "./common";

export function Performance() {
  const { t } = useLang();
  const reduce = useReducedMotion();
  const maxSuite = Math.max(...perf.tests.suites.map((suite) => suite.count));
  const maxSpan = Math.max(...perf.spans.map((span) => span.count));

  return (
    <section className="section dark perf-section" id="performance">
      <div className="container">
        <SectionHeader eyebrow={ui.nav.performance} title={ui.perfTitle} lead={ui.perfLead} />

        <div className="stats-band">
          <Reveal className="stat-card">
            <strong>
              <Counter to={perf.tests.total} />
            </strong>
            <span>{t(ui.testsLabel)}</span>
          </Reveal>
          <Reveal className="stat-card" delay={0.05}>
            <strong>{perf.smoke.checks}</strong>
            <span>{t(ui.smokeLabel)}</span>
          </Reveal>
          <Reveal className="stat-card" delay={0.1}>
            <strong>{perf.load.errorRate}</strong>
            <span>{t(ui.loadErrors)}</span>
          </Reveal>
          <Reveal className="stat-card" delay={0.15}>
            <strong>{perf.load.p95}</strong>
            <span>{t(ui.loadP95)}</span>
          </Reveal>
        </div>

        <div className="perf-grid">
          <Reveal className="card perf-card">
            <h3>{t(ui.perfSmoke)}</h3>
            <ul className="kv">
              <li><span>checks</span><strong>{perf.smoke.checks}</strong></li>
              <li><span>p95</span><strong>{perf.smoke.p95}</strong></li>
              <li><span>errors</span><strong>{perf.smoke.errors}</strong></li>
              <li><span>requests</span><strong>{perf.smoke.requests}</strong></li>
            </ul>
            <p className="note">login → products → cart → paid checkout → orders</p>
          </Reveal>

          <Reveal className="card perf-card" delay={0.06}>
            <h3>{t(ui.perfLoad)}</h3>
            <ul className="kv">
              <li><span>VUs</span><strong>{perf.load.vus}</strong></li>
              <li><span>iterations</span><strong>{perf.load.iterations.toLocaleString("en-US")}</strong></li>
              <li><span>HTTP requests</span><strong>{perf.load.requests.toLocaleString("en-US")}</strong></li>
              <li><span>average</span><strong>{perf.load.average}</strong></li>
              <li><span>errors</span><strong>{perf.load.errorRate}</strong></li>
            </ul>
            <div className="profile" aria-label="Load profile">
              <motion.span className="ramp" initial={{ scaleX: reduce ? 1 : 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.6 }} />
              <motion.span className="hold" initial={{ scaleX: reduce ? 1 : 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.9, delay: 0.3 }} />
              <motion.span className="down" initial={{ scaleX: reduce ? 1 : 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.9 }} />
            </div>
            <p className="note">30s ramp → 2m hold → 30s down</p>
          </Reveal>

          <Reveal className="card perf-card" delay={0.12}>
            <h3>Latency against thresholds</h3>
            <div className="bar-row">
              <span>p95 actual</span>
              <div className="bar"><motion.i style={{ background: "#34d399" }} initial={{ width: reduce ? "6%" : 0 }} whileInView={{ width: "6%" }} viewport={{ once: true }} transition={{ duration: 0.8 }} /></div>
              <code>{perf.load.p95}</code>
            </div>
            <div className="bar-row">
              <span>p95 limit</span>
              <div className="bar"><motion.i style={{ background: "#334155" }} initial={{ width: reduce ? "100%" : 0 }} whileInView={{ width: "100%" }} viewport={{ once: true }} transition={{ duration: 0.9, delay: 0.2 }} /></div>
              <code>1,000 ms</code>
            </div>
            <div className="pass-row">
              <span className="pass">✓ p99 within 2,000 ms limit</span>
              <span className="pass">✓ checks 100%</span>
            </div>
            <p className="note">k6 thresholds from the same run; p99 passed the 2s limit.</p>
          </Reveal>

          <Reveal className="card perf-card" delay={0.18}>
            <h3>System under load</h3>
            <ul className="kv">
              <li><span>DB p95</span><strong>{perf.load.dbP95}</strong></li>
              <li><span>Redis p95</span><strong>{perf.load.redisP95}</strong></li>
              <li><span>queue depth</span><strong>{perf.load.queueDepth}</strong></li>
              <li><span>outbox peak</span><strong>{perf.load.outboxPeak}</strong></li>
              <li><span>reconciliation backlog</span><strong>0</strong></li>
            </ul>
            <p className="note">queues and outbox returned to zero within seconds after the run.</p>
          </Reveal>
        </div>

        <div className="perf-grid two">
          <Reveal className="card perf-card">
            <h3>Test suites</h3>
            <div className="suite-bars">
              {perf.tests.suites.map((suite) => (
                <div className="suite-row" key={suite.name}>
                  <span>{suite.name}</span>
                  <div className="bar">
                    <motion.i
                      style={{ background: suite.color }}
                      initial={{ width: reduce ? `${(suite.count / maxSuite) * 100}%` : 0 }}
                      whileInView={{ width: `${(suite.count / maxSuite) * 100}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.8 }}
                    />
                  </div>
                  <code>{suite.count}</code>
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal className="card perf-card" delay={0.06}>
            <h3>{t(ui.perfSpanTitle)}</h3>
            <div className="suite-bars">
              {perf.spans.map((span) => (
                <div className="suite-row" key={span.name}>
                  <span>{span.name}</span>
                  <div className="bar">
                    <motion.i
                      style={{ background: span.color }}
                      initial={{ width: reduce ? `${(span.count / maxSpan) * 100}%` : 0 }}
                      whileInView={{ width: `${(span.count / maxSpan) * 100}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.8 }}
                    />
                  </div>
                  <code>{span.count}</code>
                </div>
              ))}
            </div>
            <p className="note">{t(ui.perfSpanNote)}</p>
          </Reveal>
        </div>

        <Reveal className="card race-card">
          <h3>{t(ui.perfRace)}</h3>
          <div className="race-grid">
            <div className="race-side bad">
              <span className="race-label">load run 1 &amp; 2</span>
              <strong>
                {perf.race.before.join(" / ")}
              </strong>
              <span>stuck reservations</span>
            </div>
            <span className="race-arrow" aria-hidden="true">→</span>
            <div className="race-side good">
              <span className="race-label">load run 3 after the fix</span>
              <strong>{perf.race.after}</strong>
              <span>stuck reservations · {perf.race.orders.toLocaleString("en-US")} paid orders</span>
            </div>
            <div className="race-note">
              <span className="pill">{perf.race.healed} races healed by the 30s sweep</span>
              <span className="pill">stock exact</span>
              <span className="pill">queues + outbox 0</span>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
