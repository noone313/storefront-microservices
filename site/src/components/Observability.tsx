import { useReducedMotion } from "framer-motion";
import { ui } from "../content";
import { useLang } from "../i18n";
import { Reveal, SectionHeader } from "./common";

const nodes = [
  { id: "services", x: 24, y: 112, w: 156, h: 190, label: "services ×4", sub: "auth · product · order · payment", color: "#8b5cf6" },
  { id: "prometheus", x: 330, y: 64, w: 186, h: 58, label: "Prometheus", sub: "metrics, 10s scrape", color: "#3b82f6" },
  { id: "collector", x: 330, y: 184, w: 186, h: 58, label: "OTel Collector", sub: "OTLP pipeline", color: "#a78bfa" },
  { id: "tempo", x: 584, y: 184, w: 152, h: 58, label: "Tempo", sub: "trace store", color: "#8b5cf6" },
  { id: "pino", x: 130, y: 352, w: 140, h: 58, label: "Pino", sub: "JSON + trace_id", color: "#22d3ee" },
  { id: "alloy", x: 356, y: 334, w: 156, h: 58, label: "Grafana Alloy", sub: "container logs", color: "#34d399" },
  { id: "loki", x: 584, y: 320, w: 152, h: 58, label: "Loki", sub: "log store", color: "#34d399" },
  { id: "grafana", x: 800, y: 158, w: 148, h: 96, label: "Grafana", sub: "dashboards + explore", color: "#fb923c" },
];

const paths = [
  { color: "#3b82f6", d: "M180 150 C250 128 288 104 330 94", dur: 4, begin: 0 },
  { color: "#60a5fa", d: "M516 94 C610 100 710 140 800 186", dur: 4.6, begin: 1.2 },
  { color: "#a78bfa", d: "M180 210 H330", dur: 3.4, begin: 0.4 },
  { color: "#a78bfa", d: "M516 212 H584", dur: 3, begin: 1.4 },
  { color: "#a78bfa", d: "M736 202 C762 198 778 194 800 196", dur: 3.2, begin: 2 },
  { color: "#34d399", d: "M270 381 H356", dur: 3, begin: 0.8 },
  { color: "#34d399", d: "M512 366 C540 358 558 352 584 348", dur: 3, begin: 1.6 },
  { color: "#34d399", d: "M736 338 C768 312 784 278 800 250", dur: 3.6, begin: 2.4 },
];

export function Observability() {
  const { t } = useLang();
  const reduce = useReducedMotion();

  const cards = [
    { color: "#3b82f6", title: ui.obsMetrics, text: ui.obsMetricsText },
    { color: "#a78bfa", title: ui.obsTraces, text: ui.obsTracesText },
    { color: "#34d399", title: ui.obsLogs, text: ui.obsLogsText },
  ];

  return (
    <section className="section section-alt" id="observability">
      <div className="container">
        <SectionHeader eyebrow={ui.nav.observability} title={ui.obsTitle} lead={ui.obsLead} />

        <Reveal className="card obs-card">
          <svg viewBox="0 0 980 440" role="img" aria-label="Observability pipeline">
            <g stroke="#334155" strokeWidth="1.3" fill="none">
              {paths.map((path, index) => (
                <path key={index} d={path.d} strokeOpacity="0.55" />
              ))}
            </g>

            {nodes.map((node) => (
              <g key={node.id}>
                <rect
                  x={node.x}
                  y={node.y}
                  width={node.w}
                  height={node.h}
                  rx={16}
                  fill="#0b0e1a"
                  stroke={node.color}
                  strokeOpacity="0.6"
                />
                <text x={node.x + 16} y={node.y + (node.id === "services" ? 34 : 26)} className="node-title" fill="#f1f5ff">
                  {node.label}
                </text>
                <text x={node.x + 16} y={node.y + (node.id === "services" ? 56 : 46)} className="node-sub">
                  {node.sub}
                </text>
                {node.id === "services" &&
                  ["auth-service", "product-service", "order-service", "payment-service"].map((name, index) => (
                    <text key={name} x={node.x + 16} y={node.y + 84 + index * 24} className="node-sub" fill={["#c4b5fd", "#6ee7b7", "#fdba74", "#93c5fd"][index]}>
                      {name}
                    </text>
                  ))}
              </g>
            ))}

            {!reduce &&
              paths.map((path, index) => (
                <circle key={index} r="4" fill={path.color}>
                  <animateMotion dur={`${path.dur}s`} begin={`${path.begin}s`} repeatCount="indefinite" path={path.d} />
                </circle>
              ))}
          </svg>
        </Reveal>

        <div className="obs-cards">
          {cards.map((card, index) => (
            <Reveal key={card.title.en} delay={index * 0.08} className="card obs-explain">
              <span className="dot" style={{ background: card.color }} />
              <h3>{t(card.title)}</h3>
              <p>{t(card.text)}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
