import { motion, useReducedMotion } from "framer-motion";
import { ui } from "../content";
import { useLang } from "../i18n";

const stats = [
  { value: "5", label: { en: "services", ar: "خدمات" }, tone: "yellow" },
  { value: "116", label: { en: "tests", ar: "اختبارًا" }, tone: "orange" },
  { value: "0%", label: { en: "load errors", ar: "أخطاء حمل" }, tone: "coral" },
  { value: "139", label: { en: "spans / trace", ar: "سبانًا للتتبع" }, tone: "cream" },
];

const chips = [
  { id: "gateway", x: 196, y: 52, w: 128, label: "gateway", color: "#FF6B00" },
  { id: "auth", x: 44, y: 150, w: 118, label: "auth", color: "#FF9F1C" },
  { id: "product", x: 200, y: 150, w: 120, label: "product", color: "#FFE500" },
  { id: "order", x: 204, y: 252, w: 112, label: "order", color: "#FF4545" },
  { id: "payment", x: 366, y: 252, w: 120, label: "payment", color: "#FF6B00" },
  { id: "rabbitmq", x: 368, y: 150, w: 118, label: "rabbitmq", color: "#FF9F1C" },
];

const paths = [
  { d: "M260 108 V150", color: "#FFE500" },
  { d: "M320 204 H368", color: "#FF9F1C" },
  { d: "M260 108 C180 108 150 130 103 150", color: "#FF9F1C" },
  { d: "M260 294 C230 294 220 290 214 282", color: "#FF4545" },
  { d: "M316 282 H366", color: "#FF6B00" },
];

export function Hero() {
  const { t } = useLang();
  const reduce = useReducedMotion();

  return (
    <section className="hero" id="top">
      <div className="container hero-grid">
        <motion.div
          className="hero-left"
          initial={reduce ? false : { opacity: 0, y: 32 }}
          animate={reduce ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.75, ease: [0.2, 0.9, 0.2, 1] }}
        >
          <span className="hero-kicker">
            <i aria-hidden="true" />
            backend engineering · portfolio project
          </span>

          <h1>
            {t(ui.heroTitle)}
          </h1>

          <p className="hero-sub">{t(ui.heroSubtitle)}</p>

          <div className="hero-actions">
            <a className="btn solid" href="#architecture">
              {t(ui.heroCtaArch)} <span aria-hidden="true">↗</span>
            </a>
            <a className="btn outline" href="#challenges">
              {t(ui.heroCtaChallenges)}
            </a>
            <a
              className="btn bare"
              href="https://github.com/noone313/storefront-microservices"
              target="_blank"
              rel="noreferrer"
            >
              {t(ui.viewRepo)} ↗
            </a>
          </div>

          <div className="sticker-row">
            {stats.map((stat, index) => (
              <motion.div
                key={stat.value}
                className={`sticker ${stat.tone}`}
                initial={reduce ? false : { opacity: 0, rotate: -6, y: 12 }}
                animate={reduce ? undefined : { opacity: 1, rotate: index % 2 ? 2.5 : -2.5, y: 0 }}
                transition={{ duration: 0.45, delay: 0.3 + index * 0.08 }}
              >
                <strong>{stat.value}</strong>
                <span>{t(stat.label)}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>

        <motion.div
          className="hero-art"
          initial={reduce ? false : { opacity: 0, scale: 0.94 }}
          animate={reduce ? undefined : { opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, delay: 0.15, ease: [0.2, 0.9, 0.2, 1] }}
          aria-hidden="true"
        >
          <div className="art-board">
            <svg viewBox="0 0 540 360">
              <defs>
                <pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse">
                  <circle cx="1.5" cy="1.5" r="1.4" fill="#ffffff14" />
                </pattern>
              </defs>
              <rect x="0" y="0" width="540" height="360" rx="26" fill="#171717" />
              <rect x="0" y="0" width="540" height="360" rx="26" fill="url(#dots)" />

              {paths.map((path, index) => (
                <path key={index} d={path.d} stroke={path.color} strokeWidth="2.4" fill="none" opacity="0.8" />
              ))}

              {chips.map((chip) => (
                <g key={chip.id}>
                  <rect x={chip.x} y={chip.y} width={chip.w} height={46} rx={12} fill="#1f1f1f" stroke={chip.color} strokeWidth="2" />
                  <circle cx={chip.x + 16} cy={chip.y + 23} r="4.5" fill={chip.color} />
                  <text x={chip.x + 30} y={chip.y + 28} fill="#FFF9EF" fontSize="14" fontFamily="Space Grotesk, sans-serif">
                    {chip.label}
                  </text>
                </g>
              ))}

              {!reduce &&
                paths.map((path, index) => (
                  <circle key={index} r="4.5" fill="#FFF9EF">
                    <animateMotion dur={`${2.6 + index * 0.6}s`} begin={`${index * 0.5}s`} repeatCount="indefinite" path={path.d} />
                  </circle>
                ))}
            </svg>

            <span className="art-tag">one trace · five services</span>
          </div>

          <motion.div
            className="art-badge"
            animate={reduce ? undefined : { rotate: [8, 4, 8] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          >
            <span>checkout</span>
            <strong>201 → PAID</strong>
          </motion.div>
        </motion.div>
      </div>

      <div className="ticker" aria-hidden="true">
        <div className="ticker-track">
          {[...ui.ticker, ...ui.ticker].map((item, index) => (
            <span key={`${item.en}-${index}`}>
              {t(item)}
              <b>✦</b>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
