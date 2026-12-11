// تحقق حي من تتبع البوابة: traceparent صالح/غائب/غير صالح، وفشل توجيه.
// يتطلب حزمة قيد التشغيل (البوابة + Tempo + Grafana).
const GATEWAY = process.env.GATEWAY_URL ?? "http://localhost:8080";
const GRAFANA = process.env.GRAFANA_URL ?? "http://localhost:3000";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failures = 0;

function check(label, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? " — " + detail : ""}`);
  if (!ok) failures += 1;
}

async function tempoJson(path) {
  const res = await fetch(`${GRAFANA}/api/datasources/proxy/uid/tempo${path}`);
  if (!res.ok) throw new Error(`tempo ${path} -> ${res.status}`);
  return res.json();
}

async function traceById(id, attempts = 15) {
  for (let i = 0; i < attempts; i++) {
    const body = await tempoJson(`/api/v2/traces/${id}`).catch(() => null);
    if (body?.trace?.resourceSpans?.length) return body.trace;
    await sleep(1000);
  }
  return null;
}

function attr(span, key) {
  return (span.attributes ?? []).find((a) => a.key === key)?.value;
}

function summarize(trace) {
  const services = new Set();
  let gateway = null;
  for (const rs of trace.resourceSpans) {
    const svc = (rs.resource?.attributes ?? []).find((a) => a.key === "service.name")?.value?.stringValue;
    if (svc) services.add(svc);
    for (const ss of rs.scopeSpans ?? []) {
      for (const sp of ss.spans ?? []) {
        if (svc === "gateway") gateway = sp;
      }
    }
  }
  const v = (key) => {
    const value = gateway ? attr(gateway, key) : undefined;
    return value?.stringValue ?? value?.intValue;
  };
  return {
    services: [...services],
    gatewayTarget: v("http.target") ?? v("url.path"),
    gatewayStatus: v("http.status_code") ?? v("http.response.status_code"),
    gatewayName: gateway?.name,
  };
}

// تتبعات البوابة تُبحث بوسم الخدمة، وليس بقائمة عامة مزدحمة بسبان الخلفية
async function gatewayTraceCandidates(sinceMs) {
  const end = Math.floor(Date.now() / 1000) + 5;
  const start = end - 3600;
  const body = await tempoJson(
    `/api/search?tags=${encodeURIComponent("service.name=gateway")}&start=${start}&end=${end}&limit=50`,
  );
  return (body.traces ?? [])
    .filter((t) => Number(t.startTimeUnixNano) / 1e6 >= sinceMs - 1000)
    .sort((a, b) => Number(b.startTimeUnixNano) - Number(a.startTimeUnixNano));
}

async function findGatewayTrace(sinceMs, predicate = () => true) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidates = await gatewayTraceCandidates(sinceMs);
    for (const candidate of candidates.slice(0, 10)) {
      const trace = await traceById(candidate.traceID, 3);
      if (!trace) continue;
      const info = summarize(trace);
      if (info.gatewayTarget !== undefined && predicate(info)) return { trace, info, id: candidate.traceID };
    }
    await sleep(1000);
  }
  return null;
}

const hex = (len) =>
  Array.from({ length: len }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");

// 1) traceparent صالح: يُكمل البوابة نفس التتبع ويظهر span لها
{
  const traceId = hex(32);
  const spanId = hex(16);
  const started = Date.now();
  const res = await fetch(`${GATEWAY}/gateway/health`, {
    headers: { traceparent: `00-${traceId}-${spanId}-01` },
  });
  const trace = await traceById(traceId);
  const info = trace ? summarize(trace) : null;
  check("valid traceparent: request ok", res.status === 200, `status ${res.status}`);
  check("valid traceparent: same trace reached Tempo", Boolean(trace), traceId);
  check("valid traceparent: gateway span exists", info?.gatewayName === "/gateway/health", info?.gatewayName ?? "");
  check("valid traceparent: gateway span status 200", String(info?.gatewayStatus) === "200", `status ${info?.gatewayStatus}`);
  void started;
}

// 2) بلا traceparent: البوابة تبدأ تتبعًا جديدًا وتُسلسل الخدمة تحته
{
  const started = Date.now();
  const res = await fetch(`${GATEWAY}/products?limit=1`);
  await sleep(1500);
  const found = await findGatewayTrace(started, (info) => String(info.gatewayTarget).startsWith("/products"));
  check("no traceparent: request ok", res.status === 200, `status ${res.status}`);
  check("no traceparent: gateway started a trace", Boolean(found), found?.id ?? "");
  check(
    "no traceparent: downstream service nested",
    Boolean(found?.info.services.includes("product-service")),
    found?.info.services.join(", ") ?? "",
  );
}

// 3) traceparent غير صالح: يُتجاهل ويُبدأ تتبع جديد
{
  const marker = "00-not-a-valid-traceparent-01";
  const probe = `probe=${Date.now()}`;
  const started = Date.now();
  const res = await fetch(`${GATEWAY}/products?limit=1&${probe}`, {
    headers: { traceparent: marker },
  });
  await sleep(1500);
  const found = await findGatewayTrace(started, (info) => String(info.gatewayTarget).includes(probe));
  check("invalid traceparent: request still ok", res.status === 200, `status ${res.status}`);
  check(
    "invalid traceparent: a fresh gateway trace was started",
    Boolean(found) && !String(found.id).includes("invalid"),
    found?.id ?? "",
  );
}

// 4) فشل توجيه: span يُسجَّل رغم عدم وجود خدمة خلفية
{
  const started = Date.now();
  const res = await fetch(`${GATEWAY}/does-not-exist`);
  await sleep(1500);
  const found = await findGatewayTrace(started, (info) => info.gatewayTarget === "/does-not-exist");
  check("gateway failure: client sees 404", res.status === 404, `status ${res.status}`);
  check("gateway failure: span recorded with status", String(found?.info.gatewayStatus) === "404", `span status ${found?.info.gatewayStatus}`);
  check(
    "gateway failure: no downstream services",
    Boolean(found) && found.info.services.every((s) => s === "gateway"),
    found?.info.services.join(", ") ?? "",
  );
}

console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
