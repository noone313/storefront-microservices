import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { techCategories, technologies, ui } from "../content";
import { useLang } from "../i18n";
import { Reveal } from "./common";

export function Technologies() {
  const { t } = useLang();
  const reduce = useReducedMotion();
  const [category, setCategory] = useState("all");
  const [openName, setOpenName] = useState<string | null>(technologies[0]?.name ?? null);

  const items = useMemo(
    () =>
      category === "all"
        ? technologies
        : technologies.filter((tech) => tech.category === category),
    [category],
  );

  const labelFor = (id: string) =>
    techCategories.find((item) => item.id === id)?.label;

  return (
    <section className="section dark tech-section" id="technologies">
      <div className="container tech-layout">
        <aside className="tech-rail">
          <span className="section-index light">04</span>
          <h2>{t(ui.techTitle)}</h2>
          <p>{t(ui.techLead)}</p>
          <div className="tech-filters" role="tablist" aria-label="Technology categories">
            <button
              type="button"
              className={category === "all" ? "active" : ""}
              onClick={() => setCategory("all")}
            >
              {t(ui.techAll)}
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
        </aside>

        <div className="tech-list">
          {items.map((tech, index) => {
            const open = openName === tech.name;
            return (
              <Reveal key={tech.name} delay={Math.min(index * 0.02, 0.2)}>
                <article className={`tech-row ${open ? "open" : ""}`}>
                  <button
                    type="button"
                    className="tech-row-head"
                    aria-expanded={open}
                    onClick={() => setOpenName(open ? null : tech.name)}
                  >
                    <span className="tech-no">{String(index + 1).padStart(2, "0")}</span>
                    <span className="tech-name">{tech.name}</span>
                    <span className="tech-cat">{labelFor(tech.category) ? t(labelFor(tech.category)!) : ""}</span>
                    <span className="tech-sign" aria-hidden="true">
                      {open ? "−" : "+"}
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        className="tech-row-body"
                        initial={reduce ? false : { height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={reduce ? undefined : { height: 0, opacity: 0 }}
                        transition={{ duration: 0.28, ease: [0.2, 0.9, 0.2, 1] }}
                      >
                        <div className="tech-q">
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
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
