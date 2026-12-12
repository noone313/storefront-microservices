import { ui } from "../content";
import { useLang } from "../i18n";

export function Footer() {
  const { t } = useLang();

  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div>
          <strong>{t(ui.brand)}</strong>
          <p>{t(ui.footerNote)}</p>
        </div>
        <a
          href="https://github.com/noone313/storefront-microservices"
          target="_blank"
          rel="noreferrer"
        >
          github.com/noone313/storefront-microservices ↗
        </a>
      </div>
    </footer>
  );
}
