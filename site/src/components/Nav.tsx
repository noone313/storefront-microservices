import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ui } from "../content";
import { useLang } from "../i18n";

const links = [
  { id: "intro", label: ui.nav.intro },
  { id: "architecture", label: ui.nav.architecture },
  { id: "microservices", label: ui.nav.microservices },
  { id: "technologies", label: ui.nav.technologies },
  { id: "challenges", label: ui.nav.challenges },
  { id: "observability", label: ui.nav.observability },
  { id: "performance", label: ui.nav.performance },
  { id: "future", label: ui.nav.future },
];

export function Nav() {
  const { t, lang, toggle } = useLang();
  const [open, setOpen] = useState(false);

  return (
    <header className="nav">
      <div className="nav-inner container">
        <a className="brand" href="#top" aria-label="Storefront Microservices">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="brand-text">STOREFRONT<span>/MS</span></span>
        </a>

        <nav className="nav-links" aria-label="Sections">
          {links.map((link) => (
            <a key={link.id} href={`#${link.id}`}>
              {t(link.label)}
            </a>
          ))}
        </nav>

        <div className="nav-actions">
          <button className="lang-toggle" onClick={toggle} type="button">
            {lang === "en" ? "العربية" : "EN"}
          </button>
          <button
            className="menu-toggle"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-label="Menu"
            type="button"
          >
            <span />
            <span />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            className="mobile-menu"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22 }}
          >
            {links.map((link) => (
              <a key={link.id} href={`#${link.id}`} onClick={() => setOpen(false)}>
                {t(link.label)}
              </a>
            ))}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
