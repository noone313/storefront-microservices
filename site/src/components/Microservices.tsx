import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { microOwns, services, ui } from "../content";
import { useLang } from "../i18n";
import { Reveal, SectionHeader } from "./common";

const edgeLabels = {
  edge: { en: "edge entry", ar: "نقطة دخول الحافة" },
  none: { en: "no database", ar: "بلا قاعدة بيانات" },
};

function Glyph({ id }: { id: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (id) {
    case "gateway":
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M4 16h24M20 8l8 8-8 8M12 8l-8 8 8 8" {...common} />
        </svg>
      );
    case "auth":
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="12" cy="12" r="7" {...common} />
          <path d="M17 17l10 10M22 22l3-3M26 26l3-3" {...common} />
        </svg>
      );
    case "product":
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M6 10l10-5 10 5v12l-10 5-10-5z" {...common} />
          <path d="M6 10l10 5 10-5M16 15v12" {...common} />
        </svg>
      );
    case "order":
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M8 4h16v24l-4-3-4 3-4-3-4 3z" {...common} />
          <path d="M12 11h8M12 16h8M12 21h5" {...common} />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <rect x="3" y="8" width="26" height="17" rx="3" {...common} />
          <path d="M3 13h26M8 21h5" {...common} />
        </svg>
      );
  }
}

export function Microservices() {
  const { t } = useLang();
  const reduce = useReducedMotion();
  const [openId, setOpenId] = useState<string>("order");

  return (
    <section className="micro section" id="microservices">
      <div className="container">
        <SectionHeader eyebrow={ui.nav.microservices} title={ui.microTitle} lead={ui.microLead} />

        <div className="svc-list">
          {services.map((service, index) => {
            const open = openId === service.id;
            const owns = microOwns[service.id] ?? [];
            return (
              <Reveal key={service.id} delay={Math.min(index * 0.05, 0.25)}>
                <motion.article
                  className={`svc-row ${open ? "open" : ""}`}
                  style={{ ["--accent" as string]: service.color }}
                  layout={!reduce}
                >
                  <button
                    type="button"
                    className="svc-head"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? "" : service.id)}
                  >
                    <span className="svc-index">{String(index + 1).padStart(2, "0")}</span>
                    <span className="svc-icon">
                      <Glyph id={service.id} />
                    </span>
                    <span className="svc-name">
                      <strong>{service.name}</strong>
                      <small>
                        {service.database.en === "none"
                          ? t(index === 0 ? edgeLabels.edge : edgeLabels.none)
                          : t(service.database)}
                      </small>
                    </span>
                    <span className="svc-meta">
                      <code>{service.port}</code>
                    </span>
                    <span className="svc-toggle" aria-hidden="true">
                      {open ? "−" : "+"}
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        className="svc-body"
                        initial={reduce ? false : { height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={reduce ? undefined : { height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: [0.2, 0.9, 0.2, 1] }}
                      >
                        <p className="svc-role">{t(service.role)}</p>
                        <div className="svc-owns">
                          <span className="owns-label">{t(ui.ownsLabel)}</span>
                          <ul>
                            {owns.map((item) => (
                              <li key={item.en}>{t(item)}</li>
                            ))}
                          </ul>
                        </div>
                        {service.routes.length > 0 && (
                          <div className="svc-routes">
                            {service.routes.map((route) => (
                              <code key={route}>{route}</code>
                            ))}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
