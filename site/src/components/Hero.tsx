import { motion, useReducedMotion } from "framer-motion";
import { ui } from "../content";
import { useLang } from "../i18n";

const stats = [
  { value: "5", label: { en: "services", ar: "خدمات" } },
  { value: "116", label: { en: "tests", ar: "اختبارًا" } },
  { value: "0%", label: { en: "load errors", ar: "أخطاء حمل" } },
  { value: "139", label: { en: "spans / trace", ar: "سبانًا للتتبع" } },
];

export function Hero() {
  const { t } = useLang();
  const reduce = useReducedMotion();

  return (
    <section className="hero container" id="intro">
      <div className="hero-orbs" aria-hidden="true">
        <motion.span
          className="orb orb-a"
          animate={reduce ? undefined : { x: [0, 30, 0], y: [0, -20, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.span
          className="orb orb-b"
          animate={reduce ? undefined : { x: [0, -24, 0], y: [0, 24, 0] }}
          transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.span
          className="orb orb-c"
          animate={reduce ? undefined : { x: [0, 18, 0], y: [0, 16, 0] }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>

      <motion.div
        className="hero-copy"
        initial={reduce ? false : { opacity: 0, y: 30 }}
        animate={reduce ? undefined : { opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className="status-pill">
          <span className="pulse" />
          {t(ui.status)}
        </span>
        <h1>{t(ui.heroTitle)}</h1>
        <p>{t(ui.heroSubtitle)}</p>
        <div className="hero-actions">
          <a className="btn primary" href="#architecture">
            {t(ui.heroCtaArch)}
          </a>
          <a className="btn ghost" href="#challenges">
            {t(ui.heroCtaChallenges)}
          </a>
          <a
            className="btn link"
            href="https://github.com/noone313/storefront-microservices"
            target="_blank"
            rel="noreferrer"
          >
            {t(ui.viewRepo)} ↗
          </a>
        </div>
      </motion.div>

      <div className="hero-stats">
        {stats.map((stat, index) => (
          <motion.div
            key={stat.value}
            className="hero-stat"
            initial={reduce ? false : { opacity: 0, y: 18 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.35 + index * 0.08 }}
          >
            <strong>{stat.value}</strong>
            <span>{t(stat.label)}</span>
          </motion.div>
        ))}
      </div>

      <div className="hero-pillars">
        {ui.pillars.map((pillar) => (
          <div className="pillar" key={pillar.title.en}>
            <h3>{t(pillar.title)}</h3>
            <p>{t(pillar.text)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
