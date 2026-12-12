import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { infraNodes, services, ui, type ServiceInfo } from "../content";
import { useLang } from "../i18n";
import { Reveal, SectionHeader } from "./common";

interface NodeBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
  color: string;
  sub: string;
}

const nodes: NodeBox[] = [
  { id: "client", x: 18, y: 276, w: 118, h: 64, name: "client", color: "#e2e8f0", sub: "browser / demo" },
  { id: "gateway", x: 178, y: 276, w: 122, h: 64, name: "gateway", color: "#22d3ee", sub: ":8080" },
  { id: "auth", x: 372, y: 78, w: 166, h: 64, name: "auth", color: "#8b5cf6", sub: ":3001 · auth_db" },
  { id: "product", x: 372, y: 258, w: 166, h: 64, name: "product", color: "#34d399", sub: ":3002 · product_db" },
  { id: "order", x: 372, y: 438, w: 166, h: 64, name: "order", color: "#fb923c", sub: ":3003 · order_db" },
  { id: "payment", x: 612, y: 438, w: 158, h: 64, name: "payment", color: "#3b82f6", sub: ":3004 · payment_db" },
  { id: "rabbitmq", x: 612, y: 258, w: 158, h: 64, name: "RabbitMQ", color: "#f59e0b", sub: "topic exchange" },
  { id: "redis", x: 612, y: 108, w: 158, h: 64, name: "Redis", color: "#ef4444", sub: "list cache 15s" },
];

const clientInfo: ServiceInfo = {
  id: "client",
  name: "client",
  color: "#e2e8f0",
  port: "8081 demo",
  database: { en: "none", ar: "لا يملك" },
  role: {
    en: "Any HTTP client. The repository ships a small static demo page that drives the same gateway API a real frontend would use.",
    ar: "أي عميل HTTP. المستودع يتضمن صفحة عرض ثابتة تستخدم نفس واجهة البوابة التي سيستخدمها أي واجهة حقيقية.",
  },
  routes: [],
};

const flows = [
  {
    color: "#22d3ee",
    path: "M136 308 H300 C330 400 340 455 372 462",
    dur: 4.2,
    begin: 0,
  },
  {
    color: "#3b82f6",
    path: "M456 438 V322",
    dur: 2.6,
    begin: 0.6,
  },
  {
    color: "#fb923c",
    path: "M540 470 H612",
    dur: 2.4,
    begin: 1,
  },
  {
    color: "#34d399",
    path: "M540 455 C575 400 590 330 612 305",
    dur: 3.4,
    begin: 1.6,
  },
  {
    color: "#34d399",
    path: "M612 282 C570 278 550 286 540 290",
    dur: 3.4,
    begin: 2.6,
  },
  {
    color: "#ef4444",
    path: "M540 270 C570 220 590 170 612 150",
    dur: 3.8,
    begin: 1.2,
  },
];

export function Architecture() {
  const { t } = useLang();
  const reduce = useReducedMotion();
  const all = [clientInfo, ...services, ...infraNodes];
  const [selectedId, setSelectedId] = useState("gateway");
  const selected = all.find((item) => item.id === selectedId) ?? services[0];

  return (
    <section className="section" id="architecture">
      <div className="container">
        <SectionHeader eyebrow={ui.nav.architecture} title={ui.archTitle} lead={ui.archLead} />

        <div className="arch-grid">
          <Reveal className="card arch-card">
            <div className="arch-legend">
              <span><i style={{ background: "#22d3ee" }} />{t(ui.archLegendHttp)}</span>
              <span><i style={{ background: "#34d399" }} />{t(ui.archLegendEvent)}</span>
              <span><i style={{ background: "#ef4444" }} />{t(ui.archLegendCache)}</span>
            </div>

            <svg viewBox="0 0 980 600" role="img" aria-label="Architecture diagram">
              <defs>
                <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M0 0 L10 5 L0 10 z" fill="#64748b" />
                </marker>
              </defs>

              <g stroke="#334155" strokeWidth="1.4" fill="none" markerEnd="url(#arrow)">
                <path d="M136 308 H178" />
                <path d="M300 292 C328 230 338 150 372 118" />
                <path d="M300 308 H372" />
                <path d="M300 326 C328 398 338 452 372 462" />
                <path d="M456 438 V322" />
                <path d="M538 470 H612" />
                <path d="M538 455 C574 400 592 332 612 305" />
                <path d="M612 282 C572 276 552 284 538 290" />
                <path d="M538 270 C570 220 590 170 612 150" />
              </g>

              <text x="610" y="245" className="edge-label" textAnchor="middle">
                order.created / paid / cancelled
              </text>
              <text x="470" y="385" className="edge-label" textAnchor="start">
                HTTP price + stock
              </text>

              {nodes.map((node) => {
                const isSelected = node.id === selectedId;
                return (
                  <g
                    key={node.id}
                    className={`arch-node ${isSelected ? "selected" : ""}`}
                    onClick={() => setSelectedId(node.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") setSelectedId(node.id);
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={node.name}
                  >
                    <rect
                      x={node.x}
                      y={node.y}
                      width={node.w}
                      height={node.h}
                      rx={16}
                      fill="#0b0e1a"
                      stroke={node.color}
                      strokeOpacity={isSelected ? 1 : 0.55}
                      strokeWidth={isSelected ? 2.4 : 1.4}
                    />
                    <text x={node.x + 16} y={node.y + 27} className="node-title" fill="#f1f5ff">
                      {node.name}
                    </text>
                    <text x={node.x + 16} y={node.y + 46} className="node-sub">
                      {node.sub}
                    </text>
                  </g>
                );
              })}

              <g
                className={`arch-node db-group ${selectedId === "postgres" ? "selected" : ""}`}
                onClick={() => setSelectedId("postgres")}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") setSelectedId("postgres");
                }}
                tabIndex={0}
                role="button"
                aria-label="PostgreSQL"
              >
                <rect x={372} y={548} width={398} height={38} rx={12} fill="#0b0e1a" stroke="#64748b" strokeOpacity={0.6} />
                <text x={384} y={572} className="node-sub">
                  PostgreSQL · auth_db · product_db · order_db · payment_db
                </text>
              </g>

              {!reduce &&
                flows.map((flow, index) => (
                  <circle key={index} r="4.5" fill={flow.color} opacity="0.95">
                    <animateMotion
                      dur={`${flow.dur}s`}
                      begin={`${flow.begin}s`}
                      repeatCount="indefinite"
                      path={flow.path}
                    />
                    <animate attributeName="opacity" values="0.2;1;0.2" dur={`${flow.dur}s`} repeatCount="indefinite" />
                  </circle>
                ))}
            </svg>
          </Reveal>

          <Reveal className="card arch-panel" delay={0.1}>
            <motion.div key={selected.id} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
              <span className="panel-kicker" style={{ color: selected.color }}>
                {selected.name}
              </span>
              <p className="panel-role">{t(selected.role)}</p>
              <dl className="panel-meta">
                <div>
                  <dt>{t(ui.archPanelDb)}</dt>
                  <dd>{t(selected.database)}</dd>
                </div>
                <div>
                  <dt>{t(ui.archPanelPort)}</dt>
                  <dd>{selected.port}</dd>
                </div>
              </dl>
              {selected.routes.length > 0 && (
                <div className="panel-routes">
                  <dt>{t(ui.archPanelRoutes)}</dt>
                  <div className="chips">
                    {selected.routes.map((route) => (
                      <code key={route}>{route}</code>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
