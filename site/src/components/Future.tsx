import { future, ui } from "../content";
import { useLang } from "../i18n";
import { Reveal, SectionHeader } from "./common";

export function Future() {
  const { t } = useLang();

  return (
    <section className="section section-alt" id="future">
      <div className="container">
        <SectionHeader eyebrow={ui.nav.future} title={ui.futureTitle} lead={ui.futureLead} />

        <div className="future-grid">
          <Reveal className="card future-card shipped-card">
            <h3>
              <span className="badge shipped">{t(ui.shipped)}</span>
            </h3>
            <ul>
              {future.shipped.map((item) => (
                <li key={item.en}>
                  <span className="check" aria-hidden="true">✓</span>
                  {t(item)}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal className="card future-card planned-card" delay={0.08}>
            <h3>
              <span className="badge planned">{t(ui.planned)}</span>
            </h3>
            <ul>
              {future.planned.map((item) => (
                <li key={item.en}>
                  <span className="ring" aria-hidden="true" />
                  {t(item)}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
