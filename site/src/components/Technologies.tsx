import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { techCategories, technologies, ui } from "../content";
import { useLang } from "../i18n";
import { Reveal, SectionHeader } from "./common";

export function Technologies() {
  const { t } = useLang();
  const reduce = useReducedMotion();
  const [category, setCategory] = useState("all");
  const [openName, setOpenName] = useState<string | null>(null);

  const items = useMemo(
    () =>
      category === "all"
        ? technologies
        : technologies.filter((tech) => tech.category === category),
    [category],
  );

  return (
    <section className="section section-alt" id="technologies">
      <div className="container">
        <SectionHeader eyebrow={ui.nav.technologies} title={ui.techTitle} lead={ui.techLead} />

        <div className="tech-tabs" role="tablist" aria-label="Technology categories">
          <button
            type="button"
            className={category === "all" ? "active" : ""}
            onClick={() => setCategory("all")}
          >
            All
          </button>
          {techCategories.map((item) => (
            <button
              key={item.id}
              type="button"
              className={category === item.id ? "active" : ""}
              onClick={() => setCategory(item.id)}
            >
              {t(item.label)}
            </button>
          ))}
        </div>

        <div className="tech-grid">
          {items.map((tech, index) => {
            const open = openName === tech.name;
            return (
              <Reveal key={tech.name} delay={Math.min(index * 0.03, 0.3)}>
                <motion.article layout className={`card tech-card ${open ? "open" : ""}`}>
                  <button
                    type="button"
                    className="tech-head"
                    aria-expanded={open}
                    onClick={() => setOpenName(open ? null : tech.name)}
                  >
                    <span>{tech.name}</span>
                    <span className={`chevron ${open ? "up" : ""}`} aria-hidden="true">
                      ⌄
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        className="tech-body"
                        initial={reduce ? false : { height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={reduce ? undefined : { height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      >
                        <div className="tech-qa">
                          <div>
                            <h4>{t(ui.techWhat)}</h4>
                            <p>{t(tech.what)}</p>
                          </div>
                          <div>
                            <h4>{t(ui.techWhy)}</h4>
                            <p>{t(tech.why)}</p>
                          </div>
                          <div>
                            <h4>{t(ui.techRole)}</h4>
                            <p>{t(tech.role)}</p>
                          </div>
                        </div>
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
