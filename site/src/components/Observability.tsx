import { ui } from "../content";
import { useLang } from "../i18n";
import { Reveal } from "./common";

const lanes = [
  {
    key: "metrics",
    title: ui.obsMetrics,
    text: ui.obsMetricsText,
    color: "#FFE500",
    nodes: [
      { en: "services ×4", ar: "الخدمات ×4" },
      { en: "/metrics", ar: "/metrics" },
      { en: "Prometheus", ar: "بروميثيوس" },
      { en: "Grafana", ar: "جرافانا" },
    ],
  },
  {
    key: "traces",
    title: ui.obsTraces,
    text: ui.obsTracesText,
    color: "#FF6B00",
    nodes: [
      { en: "services ×4", ar: "الخدمات ×4" },
      { en: "OTel SDK + nginx", ar: "حزمة التتبع + إن جين إكس" },
      { en: "Collector", ar: "المجمّع" },
      { en: "Tempo", ar: "تيمبو" },
      { en: "Grafana", ar: "جرافانا" },
    ],
  },
  {
    key: "logs",
    title: ui.obsLogs,
    text: ui.obsLogsText,
    color: "#FF4545",
    nodes: [
      { en: "Pino", ar: "بينو" },
      { en: "stdout", ar: "المخرجات" },
      { en: "Alloy", ar: "ألوي" },
      { en: "Loki", ar: "لوكي" },
      { en: "Grafana", ar: "جرافانا" },
    ],
  },
];

export function Observability() {
  const { t } = useLang();

  return (
    <section className="section obs-section" id="observability">
      <div className="container">
        <Reveal className="obs-head">
          <span className="section-index">06</span>
          <h2>{t(ui.obsTitle)}</h2>
          <p>{t(ui.obsLead)}</p>
        </Reveal>

        <div className="lanes">
          {lanes.map((lane, laneIndex) => (
            <Reveal key={lane.key} delay={laneIndex * 0.07}>
              <div className={`lane ${lane.key}`} style={{ ["--lane" as string]: lane.color }}>
                <div className="lane-copy">
                  <span className="lane-dot" aria-hidden="true" />
                  <h3>{t(lane.title)}</h3>
                  <p>{t(lane.text)}</p>
                </div>
                <div className="lane-flow">
                  {lane.nodes.map((node, index) => (
                    <span className="lane-node-wrap" key={`${lane.key}-${node.en}`}>
                      <span className="lane-node">{t(node)}</span>
                      {index < lane.nodes.length - 1 && <span className="lane-arrow" aria-hidden="true">→</span>}
                    </span>
                  ))}
                  <span className="lane-pulse" aria-hidden="true" />
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal className="obs-foot">
          <code>trace_id</code>
          <span>one id joins metrics, spans and log lines</span>
          <code>service_name</code>
        </Reveal>
      </div>
    </section>
  );
}
