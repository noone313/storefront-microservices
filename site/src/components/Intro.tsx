import { ui } from "../content";
import { useLang } from "../i18n";
import { Reveal } from "./common";

const labels = {
  problem: { en: "The problem", ar: "المشكلة" },
  choice: { en: "The choice", ar: "الخيار" },
  proof: { en: "The proof", ar: "الدليل" },
};

export function Intro() {
  const { t } = useLang();

  const points = [
    { label: labels.problem, text: ui.introProblem, color: "#FF4545" },
    { label: labels.choice, text: ui.introWhy, color: "#FF6B00" },
    { label: labels.proof, text: ui.pillars[2].text, color: "#FFE500" },
  ];

  return (
    <section className="intro section" id="intro">
      <div className="container intro-grid">
        <Reveal className="intro-head">
          <span className="section-index">01</span>
          <h2>{t(ui.introTitle)}</h2>
          <p>{t(ui.introLead)}</p>
          <span className="intro-stamp">EST. 2025 · NODE / POSTGRES / RABBITMQ</span>
        </Reveal>

        <div className="intro-points">
          {points.map((point, index) => (
            <Reveal key={point.label.en} delay={index * 0.08}>
              <div className="intro-point" style={{ borderColor: point.color }}>
                <span className="intro-point-no" style={{ color: point.color }}>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3>{t(point.label)}</h3>
                  <p>{t(point.text)}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
