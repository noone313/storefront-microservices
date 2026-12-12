export type Lang = "en" | "ar";
export type Bi = { en: string; ar: string };

export const ui = {
  brand: { en: "storefront / microservices", ar: "storefront / microservices" },
  nav: {
    intro: { en: "Intro", ar: "المقدمة" },
    architecture: { en: "Architecture", ar: "المعمارية" },
    microservices: { en: "Services", ar: "الخدمات" },
    technologies: { en: "Stack", ar: "التقنيات" },
    challenges: { en: "Challenges", ar: "التحديات" },
    observability: { en: "Signals", ar: "المراقبة" },
    performance: { en: "Evidence", ar: "الاختبارات" },
    future: { en: "Next", ar: "المستقبل" },
  },
  status: { en: "production-style portfolio backend", ar: "باكند محفظة بمستوى إنتاجي" },
  heroTitle: { en: "A storefront backend built to survive failure", ar: "باكند متجر مبني ليصمد أمام الفشل" },
  heroSubtitle: {
    en: "Five services, asynchronous events and an observability stack that proves every claim. Scroll to walk the checkout journey, the outages it survived, and the bugs load testing exposed.",
    ar: "خمس خدمات وأحداث غير متزامنة ومنظومة مراقبة تثبت كل ادعاء. مرّر لتتبع رحلة الشراء، والأعطال التي صمد أمامها، والأخطاء التي كشفها اختبار الحمل.",
  },
  heroCtaArch: { en: "Explore the architecture", ar: "استكشف المعمارية" },
  heroCtaChallenges: { en: "Engineering challenges", ar: "التحديات الهندسية" },
  viewRepo: { en: "View repository", ar: "زيارة المستودع" },
  langToggle: { en: "العربية", ar: "English" },
  introTitle: { en: "Not a CRUD demo. A system that survives.", ar: "ليس تطبيقًا تجريبيًا. نظام يصمد." },
  introLead: {
    en: "A storefront backend split into five independent services. Each owns its data and stays correct while payments retry, messages duplicate and workers crash.",
    ar: "باكند متجر مقسّم إلى خمس خدمات مستقلة. كل خدمة تملك بياناتها وتبقى صحيحة حين تتكرر المحاولات والرسائل وتسقط العمّال.",
  },
  introProblem: {
    en: "One database transaction cannot span auth, catalog, orders, payment and inventory. Keeping money and stock consistent across those boundaries is the real problem.",
    ar: "لا تجمع معاملة واحدة المصادقة والكتالوج والطلبات والدفع والمخزون. إبقاء المال والمخزون متسقين عبر هذه الحدود هو المشكلة الحقيقية.",
  },
  introWhy: {
    en: "Payments stay isolated, catalog scales alone, and every failure mode is explicit. The price is coordination — so the project invests in events, idempotency and proof.",
    ar: "الدفع معزول والكتالوج يتوسع وحده وكل أنماط الفشل صريحة. الثمن هو التنسيق، لذا يستثمر المشروع في الأحداث وخمول التكرار والأدلة.",
  },
  introHeading: { en: "Why this shape?", ar: "لماذا هذا الشكل؟" },
  microTitle: { en: "Five services, five clear jobs", ar: "خمس خدمات وخمس مهام واضحة" },
  microLead: {
    en: "Each service is a product with its own database, contract and failure modes. Open a row to see exactly what it owns.",
    ar: "كل خدمة منتج مستقل بقاعدته وعقده وأنماط فشله. افتح أي صف لترى ما تملكه بالتحديد.",
  },
  ownsLabel: { en: "Owns", ar: "تملك" },
  techAll: { en: "All", ar: "الكل" },
  ticker: [
    { en: "transactional outbox", ar: "صندوق صادر داخل المعاملة" },
    { en: "idempotent consumers", ar: "مستهلكون خاملو التكرار" },
    { en: "checkout saga", ar: "ساغا شراء" },
    { en: "payment reconciliation", ar: "مطابقة الدفع" },
    { en: "reservation states", ar: "حالات الحجز" },
    { en: "distributed tracing", ar: "تتبع موزع" },
    { en: "20-VU load tested", ar: "مُختبر بحمل 20 مستخدمًا" },
    { en: "116 passing tests", ar: "116 اختبارًا ناجحًا" },
  ],
  pillars: [
    { title: { en: "Own your data", ar: "لكل خدمة بياناتها" }, text: { en: "A separate PostgreSQL database per service, no cross-database queries.", ar: "قاعدة بيانات مستقلة لكل خدمة، ولا استعلامات مباشرة بين القواعد." } },
    { title: { en: "Events, not wishes", ar: "أحداث لا أمنيات" }, text: { en: "Transactional outbox, at-least-once delivery and idempotent consumers.", ar: "صندوق صادر داخل المعاملة، تسليم مرة على الأقل، ومستهلكون خاملو التكرار." } },
    { title: { en: "Prove it", ar: "أثبتها" }, text: { en: "116 tests, k6 load runs, trace, metrics and log evidence for each fix.", ar: "116 اختبارًا وجولات حمل وأدلة من التتبعات والمقاييس والسجلات لكل إصلاح." } },
  ],
  archTitle: { en: "One gateway, five services, real boundaries", ar: "بوابة واحدة وخمس خدمات وحدود حقيقية" },
  archLead: {
    en: "Click any node to see its role, routes and database. Animated packets trace the happy path and the asynchronous event path.",
    ar: "اضغط أي عقدة لترى دورها ومساراتها وقاعدتها. النقاط المتحركة تتبع المسار المباشر ومسار الحدث غير المتزامن.",
  },
  archLegendHttp: { en: "HTTP request", ar: "طلب مباشر" },
  archLegendEvent: { en: "RabbitMQ event", ar: "حدث رابيت إم كيو" },
  archLegendCache: { en: "Redis cache", ar: "كاش ريديس" },
  archPanelDb: { en: "Database", ar: "قاعدة البيانات" },
  archPanelPort: { en: "Port", ar: "المنفذ" },
  archPanelRoutes: { en: "Routes", ar: "المسارات" },
  archNoPublicPort: { en: "internal only", ar: "داخلي فقط" },
  techTitle: { en: "Every technology, and why it is here", ar: "كل تقنية، ولماذا هي هنا" },
  techLead: {
    en: "Grouped by concern. Each entry answers three questions: what it is, why we chose it, and what it actually does in this repository.",
    ar: "مجمّعة حسب الوظيفة. كل عنصر يجيب ثلاثة أسئلة: ما هو، ولماذا اخترناه، وما دوره الفعلي في هذا المستودع.",
  },
  techWhat: { en: "What is it?", ar: "ما هي؟" },
  techWhy: { en: "Why this one?", ar: "لماذا اخترناها؟" },
  techRole: { en: "Role in the project", ar: "دورها في المشروع" },
  challengesTitle: { en: "Bugs we caused, found and fixed", ar: "أخطاء صنعناها واكتشفناها وأصلحناها" },
  challengesLead: {
    en: "A real engineering log: what broke, why, how it was fixed, and the evidence that the fix holds.",
    ar: "سجل هندسي حقيقي: ما الذي انكسر، ولماذا، وكيف أُصلح، والدليل على أنه يصمد.",
  },
  chProblem: { en: "Problem", ar: "المشكلة" },
  chWhy: { en: "Cause", ar: "السبب" },
  chDetected: { en: "How we found it", ar: "كيف اكتشفناه" },
  chFixed: { en: "Fix", ar: "الحل" },
  chVerified: { en: "Result", ar: "النتيجة" },
  chEvidence: { en: "Evidence", ar: "الأدلة" },
  obsTitle: { en: "Three signals, one connected story", ar: "ثلاث إشارات وقصة واحدة مترابطة" },
  obsLead: {
    en: "Metrics answer what happened, traces answer where, logs answer why. One trace id and one service name tie them together in Grafana.",
    ar: "المقاييس تجيب ماذا حدث، والتتبعات تجيب أين، والسجلات تجيب لماذا. معرّف تتبع واحد واسم خدمة واحد يربطها في جرافانا.",
  },
  obsMetrics: { en: "Metrics path", ar: "مسار المقاييس" },
  obsTraces: { en: "Traces path", ar: "مسار التتبعات" },
  obsLogs: { en: "Logs path", ar: "مسار السجلات" },
  obsMetricsText: {
    en: "Each service exposes /metrics; Prometheus scrapes every 10s. Business counters sit next to latency histograms.",
    ar: "كل خدمة تكشف /metrics وبروميثيوس يسحبها كل عشر ثوانٍ. عدادات الأعمال بجانب هيستوغرامات الزمن.",
  },
  obsTracesText: {
    en: "The OTel SDK starts before Express, the gateway uses the official nginx OTel module, and spans flow through the collector into Tempo.",
    ar: "حزمة التتبع تبدأ قبل إكسبرس، والبوابة تستخدم وحدة تتبع إن جين إكس الرسمية، والسبان تنتقل عبر المجمّع إلى تيمبو.",
  },
  obsLogsText: {
    en: "Pino writes structured JSON with trace_id and span_id, Alloy ships container logs to Loki, and Grafana jumps both ways between trace and logs.",
    ar: "بينو يكتب JSON منظمًا يحمل معرّف التتبع والسبان، وألوي يرسل سجلات الحاويات إلى لوكي، وجرافانا تنتقل في الاتجاهين بين التتبع والسجلات.",
  },
  perfTitle: { en: "Measured, not promised", ar: "قياسات لا وعود" },
  perfLead: {
    en: "Numbers below come from the real test suites and k6 runs against the Docker stack through the gateway.",
    ar: "الأرقام التالية من مجموعات الاختبار وجولات k6 الفعلية على حزمة دوكر عبر البوابة.",
  },
  testsLabel: { en: "passing tests", ar: "اختبارًا ناجحًا" },
  smokeLabel: { en: "smoke checks passed", ar: "فحص دخان ناجح" },
  loadErrors: { en: "load error rate", ar: "نسبة أخطاء الحمل" },
  loadP95: { en: "load p95 latency", ar: "زمن الاستجابة P95 تحت الحمل" },
  perfSmoke: { en: "Smoke test", ar: "اختبار الدخان" },
  perfLoad: { en: "Load test", ar: "اختبار الحمل" },
  perfRace: { en: "Race condition found by load", ar: "سباق كشفه الحمل" },
  perfRecovery: { en: "Recovery after load", ar: "التعافي بعد الحمل" },
  perfSpanTitle: { en: "One checkout trace, five components", ar: "تتبع شراء واحد وخمسة مكوّنات" },
  perfSpanNote: {
    en: "Span counts from a single traced checkout journey: gateway handled three requests, and every service joined the same trace id.",
    ar: "عدد السبان من رحلة شراء واحدة متتبعة: البوابة عالجت ثلاثة طلبات وكل الخدمات شاركت نفس معرّف التتبع.",
  },
  futureTitle: { en: "What is next — clearly separated", ar: "ما القادم — مفصول بوضوح" },
  futureLead: {
    en: "Completed work is marked as shipped. The rest is deliberately deferred, not implied as done.",
    ar: "ما اكتمل موسوم كمنجَز. والباقي مؤجّل بوعي ولا يُقدَّم كأنه منفَّذ.",
  },
  shipped: { en: "Shipped", ar: "منجَز" },
  planned: { en: "Planned", ar: "مخطَّط" },
  footerNote: {
    en: "Built from the repository's code, tests and CI evidence. No feature or number on this page is invented.",
    ar: "مبني من كود المستودع واختباراته وأدلة التكامل المستمر. لا ميزة ولا رقم في هذه الصفحة مُختلق.",
  },
};

export interface ServiceInfo {
  id: string;
  name: string;
  color: string;
  port: string;
  database: Bi;
  role: Bi;
  routes: string[];
}

export const services: ServiceInfo[] = [
  {
    id: "gateway",
    name: "gateway",
    color: "#22d3ee",
    port: "8080",
    database: { en: "none", ar: "لا تملك قاعدة" },
    role: {
      en: "Nginx is the only host-exposed entry point. It routes auth, products, orders and cart, and emits an OpenTelemetry server span per request.",
      ar: "إن جين إكس هي نقطة الدخول الوحيدة المنشورة. توجه المصادقة والمنتجات والطلبات والسلة، وتُصدر سبان خادمًا لكل طلب.",
    },
    routes: ["/auth", "/products", "/orders", "/cart", "/gateway/health"],
  },
  {
    id: "auth",
    name: "auth-service",
    color: "#8b5cf6",
    port: "3001",
    database: { en: "auth_db", ar: "auth_db" },
    role: {
      en: "Owns users and tokens: RS256 access tokens, a public JWKS endpoint, and opaque refresh tokens with rotation, reuse detection and family revocation.",
      ar: "تملك المستخدمين والتوكنات: توكن وصول بترميز RS256 ونقطة JWKS عامة وتوكنات تجديد مع تدوير وكشف إعادة الاستخدام وإلغاء العائلة.",
    },
    routes: ["/auth/register", "/auth/login", "/auth/refresh", "/auth/logout", "/auth/me", "/.well-known/jwks.json"],
  },
  {
    id: "product",
    name: "product-service",
    color: "#34d399",
    port: "3002",
    database: { en: "product_db", ar: "product_db" },
    role: {
      en: "Catalog, stock and reservations. Consumes order events, deducts stock atomically, records RESERVED/CONFIRMED/RELEASED rows and caches only the product list in Redis.",
      ar: "الكتالوج والمخزون والحجوزات. يستهلك أحداث الطلبات ويخصم المخزون ذريًا ويسجل حالات الحجز ويكيش قائمة المنتجات فقط في ريديس.",
    },
    routes: ["/products", "/products/:id", "/internal/reservations/check"],
  },
  {
    id: "order",
    name: "order-service",
    color: "#fb923c",
    port: "3003",
    database: { en: "order_db", ar: "order_db" },
    role: {
      en: "Cart, orders and the checkout saga. Claims the cart atomically, writes the order with its outbox event in one transaction, delegates payment, and runs expiry and reconciliation jobs.",
      ar: "السلة والطلبات وساغا الشراء. يحجز السلة ذريًا ويكتب الطلب مع حدث الصادر في معاملة واحدة ويفوّض الدفع ويشغّل مهام الانتهاء والمطابقة.",
    },
    routes: ["/cart", "/cart/checkout", "/orders", "/orders/:id/pay", "/orders/:id/cancel"],
  },
  {
    id: "payment",
    name: "payment-service",
    color: "#3b82f6",
    port: "3004",
    database: { en: "payment_db", ar: "payment_db" },
    role: {
      en: "A simulated but standalone gateway. Records every attempt, enforces one approved payment per order with a unique constraint, and supports idempotent refunds. Never exposed publicly.",
      ar: "بوابة محاكاة مستقلة. تسجل كل محاولة وتضمن دفعة معتمدة واحدة لكل طلب بقيد فريد وتدعم استرجاعًا آمن الإعادة. غير مكشوفة للعامة.",
    },
    routes: ["/payments", "/payments/refund", "/internal/payments/by-order/:id"],
  },
];

export const infraNodes: ServiceInfo[] = [
  {
    id: "postgres",
    name: "PostgreSQL 16",
    color: "#64748b",
    port: "5433 dev",
    database: { en: "four databases", ar: "أربع قواعد" },
    role: {
      en: "One database per service — auth_db, product_db, order_db, payment_db — plus dedicated test databases. No service reads another service's tables.",
      ar: "قاعدة لكل خدمة مع قواعد اختبار مستقلة. لا تقرأ خدمة جداول خدمة أخرى إطلاقًا.",
    },
    routes: [],
  },
  {
    id: "rabbitmq",
    name: "RabbitMQ 3",
    color: "#f59e0b",
    port: "5672",
    database: { en: "topic exchange ecommerce", ar: "مبدل موضوعي باسم ecommerce" },
    role: {
      en: "Carries order.created, order.paid and order.cancelled. Each consumer has a delay-retry queue and a dead-letter queue; messages carry tracing context.",
      ar: "ينقل أحداث إنشاء الطلب ودفعه وإلغائه. لكل مستهلك طابور إعادة مؤجل وطابور ميت، والرسائل تحمل سياق التتبع.",
    },
    routes: [],
  },
  {
    id: "redis",
    name: "Redis",
    color: "#ef4444",
    port: "internal",
    database: { en: "cache only", ar: "كاش فقط" },
    role: {
      en: "Caches the product list for 15 seconds with a version key. Cache is fail-open; product detail is never cached so stock checks stay accurate.",
      ar: "يكيش قائمة المنتجات خمس عشرة ثانية بمفتاح إصدار. الكاش اختياري، وتفاصيل المنتج لا تُكاش ليبقى فحص المخزون دقيقًا.",
    },
    routes: [],
  },
];

export interface Tech {
  name: string;
  category: string;
  what: Bi;
  why: Bi;
  role: Bi;
}

export const techCategories: { id: string; label: Bi }[] = [
  { id: "runtime", label: { en: "Runtime & API", ar: "التشغيل والواجهة" } },
  { id: "data", label: { en: "Data & cache", ar: "البيانات والكاش" } },
  { id: "messaging", label: { en: "Messaging & edge", ar: "الرسائل والحافة" } },
  { id: "security", label: { en: "Security", ar: "الأمان" } },
  { id: "observability", label: { en: "Observability", ar: "المراقبة" } },
  { id: "delivery", label: { en: "Testing & delivery", ar: "الاختبار والتسليم" } },
];

export const technologies: Tech[] = [
  {
    name: "Node.js 24",
    category: "runtime",
    what: { en: "A JavaScript runtime built on V8.", ar: "بيئة تشغيل جافاسكربت مبنية على محرك V8." },
    why: { en: "One language across services and tooling, with native fetch and first-class async I/O for I/O-bound APIs.", ar: "لغة واحدة في الخدمات والأدوات، مع fetch أصلي وإدخال/إخراج غير متزامن مناسب لواجهات كثيفة الإدخال." },
    role: { en: "Runs all four services on Alpine images with non-root users.", ar: "تشغّل الخدمات الأربع على صور ألباين بمستخدم غير جذري." },
  },
  {
    name: "TypeScript",
    category: "runtime",
    what: { en: "A typed superset of JavaScript.", ar: "امتداد مُنمّط لجافاسكربت." },
    why: { en: "Contracts between services, Prisma types and test safety catch mistakes before runtime.", ar: "عقود بين الخدمات وأنواع بريزما وأمان الاختبارات تكشف الأخطاء قبل التشغيل." },
    role: { en: "Strict compilation for every service; CI fails on any type error.", ar: "ترجمة صارمة لكل خدمة، والتكامل المستمر يفشل عند أي خطأ نوعي." },
  },
  {
    name: "Express 5",
    category: "runtime",
    what: { en: "A minimal Node.js HTTP framework.", ar: "إطار HTTP خفيف لنود جي إس." },
    why: { en: "Predictable routing, middleware and error handling with async support in v5.", ar: "توجيه وميدلوير ومعالجة أخطاء متوقعة مع دعم غير متزامن في الإصدار الخامس." },
    role: { en: "Hosts public routes, health/readiness, metrics and internal endpoints.", ar: "يستضيف المسارات العامة والفحوص والمقاييس والمسارات الداخلية." },
  },
  {
    name: "Zod 4",
    category: "runtime",
    what: { en: "A schema validation library.", ar: "مكتبة للتحقق من المخططات." },
    why: { en: "Runtime validation complements static types at API boundaries.", ar: "تحقق وقت التشغيل يكمل الأنواع الثابتة عند حدود الواجهات." },
    role: { en: "Validates bodies, queries, headers and internal payloads; errors become structured 400s.", ar: "يتحقق من الأجسام والاستعلامات والرؤوس والحمولات الداخلية، وأخطاؤه تعود ردودًا منظمة." },
  },
  {
    name: "PostgreSQL 16",
    category: "data",
    what: { en: "A relational database with strict transactions.", ar: "قاعدة علائقية بمعاملات صارمة." },
    why: { en: "Money, stock and state transitions need real constraints and atomic conditional updates.", ar: "المال والمخزون وانتقالات الحالة تحتاج قيودًا حقيقية وتحديثات شرطية ذرية." },
    role: { en: "One database per service; unique keys enforce idempotency and reservation invariants.", ar: "قاعدة لكل خدمة، ومفاتيح فريدة تفرض سلامة التكرار والحجوزات." },
  },
  {
    name: "Prisma 7",
    category: "data",
    what: { en: "A TypeScript ORM and migration tool.", ar: "أداة نمذجة وترحيل لقواعد البيانات." },
    why: { en: "Typed queries, transactions and versioned migrations across four schemas.", ar: "استعلامات منمطة ومعاملات وتراحيل مُصدّرة لأربعة مخططات." },
    role: { en: "Client generated per service, driver adapter for PostgreSQL, query timing measured by an extension.", ar: "عميل لكل خدمة ومهايئ سائق لبوستجريس، وزمن الاستعلامات يُقاس بامتداد." },
  },
  {
    name: "Redis",
    category: "data",
    what: { en: "An in-memory data store.", ar: "مخزن بيانات في الذاكرة." },
    why: { en: "The product list is the hottest read; a short cache removes repeated database work.", ar: "قائمة المنتجات أكثر قراءة، والكاش القصير يزيل تكرار العمل على القاعدة." },
    role: { en: "Versioned keys, 15-second TTL, fail-open client and command latency metrics.", ar: "مفاتيح بإصدارات ومدة خمس عشرة ثانية وعميل يُعطّل بأمان ومقاييس لزمن الأوامر." },
  },
  {
    name: "RabbitMQ 3 + amqplib",
    category: "messaging",
    what: { en: "A message broker with topic exchanges.", ar: "وسيط رسائل بمبادلات موضوعية." },
    why: { en: "Order and inventory must decouple without a shared database transaction.", ar: "الطلبات والمخزون يجب أن ينفصلا دون معاملة موزعة." },
    role: { en: "Carries domain events, delayed retries and dead letters; publisher confirms are awaited.", ar: "ينقل أحداث النطاق والإعادات المؤجلة والعزل، وينتظر تأكيدات النشر." },
  },
  {
    name: "Nginx",
    category: "messaging",
    what: { en: "A reverse proxy and web server.", ar: "وكيل عكسي وخادم ويب." },
    why: { en: "A single hardened entry point hides internal ports and centralizes routing.", ar: "نقطة دخول واحدة محصّنة تخفي المنافذ الداخلية وتوحّد التوجيه." },
    role: { en: "Routes /auth, /products, /orders and /cart, passes trace context and emits gateway spans.", ar: "يوجه المسارات ويمرر سياق التتبع ويصدر سبان البوابة." },
  },
  {
    name: "JWT RS256 + JWKS",
    category: "security",
    what: { en: "Asymmetric signed tokens with a public key set.", ar: "توكنات موقعة غير متناظرة مع مجموعة مفاتيح عامة." },
    why: { en: "Services verify tokens without ever holding the signing secret.", ar: "الخدمات تتحقق من التوكنات دون امتلاك سر التوقيع." },
    role: { en: "auth signs; product, order and payment verify through the JWKS endpoint.", ar: "المصادقة توقّع، والخدمات الأخرى تتحقق عبر نقطة المفاتيح العامة." },
  },
  {
    name: "bcryptjs + refresh rotation",
    category: "security",
    what: { en: "Password hashing and opaque refresh tokens.", ar: "تجزئة كلمات المرور وتوكنات تجديد غير شفافة." },
    why: { en: "Passwords must never be reversible; refresh tokens must survive theft detection.", ar: "كلمات المرور لا تُسترجع، والتجديد يجب أن يكشف السرقة." },
    role: { en: "Cost-12 hashes; refresh tokens stored as SHA-256 with family revocation on reuse.", ar: "تجزئة بتكلفة 12، وتوكنات التجديد مخزنة كبصمة SHA-256 مع إلغاء العائلة عند الإعادة." },
  },
  {
    name: "Helmet + rate limiting",
    category: "security",
    what: { en: "HTTP hardening headers and request throttling.", ar: "رؤوس تحصين وحدود معدل للطلبات." },
    why: { en: "Baseline protection is cheaper than explaining why it is missing.", ar: "الحماية الأساسية أرخص من شرح غيابها." },
    role: { en: "Helmet on every service; a 15-minute limiter guards auth routes.", ar: "هيلمت في كل خدمة، ومحدد بخمس عشرة دقيقة يحمي مسارات المصادقة." },
  },
  {
    name: "Pino + pino-http",
    category: "observability",
    what: { en: "A structured JSON logger.", ar: "مسجّل سجلات JSON منظم." },
    why: { en: "Logs must be queryable and correlated with traces, not free text.", ar: "السجلات يجب أن تُستعلم وتُربط بالتتبعات لا أن تكون نصوصًا حرة." },
    role: { en: "Every line carries trace_id, span_id, request id and safe fields only.", ar: "كل سطر يحمل معرّف التتبع والسبان والطلب وحقولًا آمنة فقط." },
  },
  {
    name: "prom-client + Prometheus",
    category: "observability",
    what: { en: "Application metrics and a pull-based time-series database.", ar: "مقاييس تطبيق وقاعدة سلاسل زمنية بالسحب." },
    why: { en: "Business and latency signals must be measured, not guessed.", ar: "إشارات العمل والزمن يجب أن تُقاس لا تُخمّن." },
    role: { en: "/metrics per service, scraped every 10s; HTTP, DB, Redis, queue and business counters.", ar: "مسار مقاييس لكل خدمة يُسحب كل عشر ثوانٍ: HTTP وقاعدة وريديس وطوابير وعدادات أعمال." },
  },
  {
    name: "OpenTelemetry SDK",
    category: "observability",
    what: { en: "A vendor-neutral tracing API and SDK.", ar: "واجهة وحزمة تتبع محايدة." },
    why: { en: "A single trace id must cross HTTP, database, Redis and queue boundaries.", ar: "معرّف تتبع واحد يجب أن يعبر HTTP والقاعدة وريديس والطوابير." },
    role: { en: "Auto-instrumentation plus manual message spans with links for retries and replays.", ar: "أدوات تلقائية مع سبان رسائل يدوية وروابط للإعادة وإعادة التشغيل." },
  },
  {
    name: "OTel Collector",
    category: "observability",
    what: { en: "A telemetry pipeline.", ar: "خط أنابيب للقياسات." },
    why: { en: "Services should export to one internal endpoint, not know the backend.", ar: "الخدمات تصدّر إلى نقطة داخلية واحدة دون معرفة الخلفية." },
    role: { en: "Receives OTLP and batches it into Tempo; internal only.", ar: "يستقبل OTLP ويجمّعه إلى تيمبو؛ داخلي فقط." },
  },
  {
    name: "Tempo",
    category: "observability",
    what: { en: "A distributed tracing backend.", ar: "خلفية تخزين تتبعات موزعة." },
    why: { en: "Traces need a searchable store with span relationships and links.", ar: "التتبعات تحتاج مخزنًا قابلًا للبحث بعلاقات وروابط." },
    role: { en: "Stores traces locally and serves Grafana search and trace views.", ar: "يخزن التتبعات محليًا ويخدم البحث والعرض في جرافانا." },
  },
  {
    name: "Loki + Grafana Alloy",
    category: "observability",
    what: { en: "A log store plus a log collection agent.", ar: "مخزن سجلات وعميل جمع." },
    why: { en: "Container logs must be searchable by service and trace id without a heavy index.", ar: "سجلات الحاويات يجب أن تُبحث بالخدمة ومعرف التتبع دون فهرس ثقيل." },
    role: { en: "Alloy reads the Docker socket, labels services consistently and pushes to Loki.", ar: "ألوي يقرأ مقبس دوكر ويوسم الخدمات بانتظام ويدفع إلى لوكي." },
  },
  {
    name: "Grafana",
    category: "observability",
    what: { en: "A visualization and query frontend.", ar: "واجهة عرض واستعلام." },
    why: { en: "One place to read metrics, open traces and jump into logs.", ar: "مكان واحد لقراءة المقاييس وفتح التتبعات والانتقال للسجلات." },
    role: { en: "Provisioned Prometheus, Tempo and Loki datasources plus two dashboards.", ar: "مصادر بيانات جاهزة ولوحتان مهيأتان تلقائيًا." },
  },
  {
    name: "node:test + supertest",
    category: "delivery",
    what: { en: "Node's built-in test runner plus HTTP assertions.", ar: "مشغّل اختبارات مدمج مع تحققات HTTP." },
    why: { en: "Tests must run against real Postgres and RabbitMQ services in CI, not mocks everywhere.", ar: "الاختبارات يجب أن تعمل على بوستجريس ورابيت إم كيو الحقيقيين لا على محاكاة دائمة." },
    role: { en: "116 tests across four services, including failure-mode integration tests.", ar: "116 اختبارًا عبر الخدمات الأربع تشمل اختبارات فشل تكاملية." },
  },
  {
    name: "k6",
    category: "delivery",
    what: { en: "A load-testing tool written in Go.", ar: "أداة اختبار حمل مكتوبة بلغة غو." },
    why: { en: "Performance claims need traffic, thresholds and reproducible profiles.", ar: "ادعاءات الأداء تحتاج حركة وعتبات وملفات قابلة للتكرار." },
    role: { en: "Smoke and 20-VU load scenarios through the gateway with pass/fail thresholds.", ar: "سيناريوهات دخان وحمل بعشرين مستخدمًا عبر البوابة بعتبات نجاح وفشل." },
  },
  {
    name: "Docker Compose",
    category: "delivery",
    what: { en: "A multi-container orchestration tool for development.", ar: "أداة تنسيق حاويات للتطوير." },
    why: { en: "The whole topology must be reproducible with one command.", ar: "الطوبولوجيا كاملة يجب أن تتكرر بأمر واحد." },
    role: { en: "Runs services, migrations, databases, broker, cache and the observability stack.", ar: "يشغّل الخدمات والتراحيل وقواعد البيانات والوسيط والكاش ومنظومة المراقبة." },
  },
  {
    name: "GitHub Actions CI",
    category: "delivery",
    what: { en: "Hosted CI workflows.", ar: "سير عمل تكامل مستمر مستضاف." },
    why: { en: "No change should reach main without type checks and the full test suite.", ar: "لا تغيير يصل الرئيسي دون فحص أنواع وكل الاختبارات." },
    role: { en: "Starts Postgres and RabbitMQ, migrates test DBs, type-checks and runs 116 tests.", ar: "يشغّل القواعد والوسيط ويرحّل قواعد الاختبار ويفحص الأنواع وينفذ 116 اختبارًا." },
  },
  {
    name: "GHCR image publishing",
    category: "delivery",
    what: { en: "GitHub's container registry.", ar: "سجل حاويات جيت هب." },
    why: { en: "Registry images prove the build is deployable, not just runnable locally.", ar: "صور السجل تثبت أن البناء قابل للنشر لا للتشغيل المحلي فقط." },
    role: { en: "Publishes five public images on every main push, used by the images compose mode.", ar: "ينشر خمس صور عامة مع كل دفع، ويستخدمها وضع التركيب من الصور." },
  },
];

export interface Challenge {
  id: string;
  title: Bi;
  tag: Bi;
  problem: Bi;
  why: Bi;
  detected: Bi;
  fixed: Bi;
  verified: Bi;
  evidence: string[];
}

export const challenges: Challenge[] = [
  {
    id: "duplicate-payment",
    title: { en: "Double checkout from one cart", ar: "شراء مزدوج من سلة واحدة" },
    tag: { en: "Concurrency", ar: "تزامن" },
    problem: {
      en: "Two simultaneous checkout requests read the same cart, both charged the card and both created a paid order.",
      ar: "طلبا شراء متزامنان قرآ السلة نفسها، فسُحب المال مرتين وأُنشئ طلبان مدفوعان.",
    },
    why: {
      en: "The cart was read, paid and cleared without an atomic claim, so both requests passed the empty check.",
      ar: "قُرئت السلة ودُفع ثم فُرّغت دون حجز ذري، فمرّ الطلبان من فحص السلة غير الفارغة.",
    },
    detected: {
      en: "A deliberate race script fired two checkouts at once; both returned 201 with two payments.",
      ar: "سكربت سباق متعمد أطلق عمليتي شراء معًا، فأعادتا 201 ودفعتين.",
    },
    fixed: {
      en: "Atomic DELETE … RETURNING cart claim before any charge: the loser gets 409 and never pays. An optional Idempotency-Key replays the stored response.",
      ar: "حجز ذري للسلة عبر DELETE … RETURNING قبل الدفع: الخاسر يأخذ 409 ولا يدفع. ومفتاح اختياري يعيد نفس الاستجابة المخزنة.",
    },
    verified: {
      en: "Same race returned 201 + 409 with one order and one payment; repeated keys replay the same order.",
      ar: "السباق نفسه أعاد 201 و409 مع طلب ودفعة واحدة، وتكرار المفتاح يعيد الطلب نفسه.",
    },
    evidence: ["201 + 409", "1 order / 1 payment", "replay safe"],
  },
  {
    id: "reservations",
    title: { en: "Stock restored that was never deducted", ar: "إعادة مخزون لم يُخصم أصلًا" },
    tag: { en: "Inventory", ar: "المخزون" },
    problem: {
      en: "Cancellation blindly incremented stock, so an order whose deduction had been skipped could inflate inventory.",
      ar: "الإلغاء كان يزيد المخزون بلا شرط، فيتضخم المخزون لطلب لم يُخصم بنده أصلًا.",
    },
    why: {
      en: "Decrement-then-compensate had no record of what was actually deducted.",
      ar: "الخصم ثم التعويض لم يكن يحفظ سجلًا لما خُصم فعلًا.",
    },
    detected: {
      en: "Code review of the cancellation path plus a skipped-deduction scenario in tests.",
      ar: "مراجعة مسار الإلغاء ومحاكاة سيناريو خصم متخطى في الاختبارات.",
    },
    fixed: {
      en: "Explicit reservations (RESERVED/CONFIRMED/RELEASED). Cancellation only releases RESERVED rows once, with a conditional update.",
      ar: "حجوزات صريحة بثلاث حالات. الإلغاء يحرر صفوف RESERVED فقط ومرة واحدة بتحديث شرطي.",
    },
    verified: {
      en: "A cancelled order releases exactly once; a second cancel is rejected; a skipped reservation is never restored.",
      ar: "الطلب الملغى يحرر مرة واحدة، والإلغاء الثاني يُرفض، والحجز المتخطى لا يُعاد.",
    },
    evidence: ["RESERVED → CONFIRMED", "RELEASED once", "no inflation"],
  },
  {
    id: "blackhole",
    title: { en: "Failed events vanished without a trace", ar: "الأحداث الفاشلة كانت تختفي بلا أثر" },
    tag: { en: "Reliability", ar: "الموثوقية" },
    problem: {
      en: "A consumer nack without requeue dropped messages permanently when processing failed.",
      ar: "رفض المستهلك للرسالة دون إعادة كان يُسقطها نهائيًا عند فشل المعالجة.",
    },
    why: {
      en: "The consumer had no retry queue and no dead-letter destination.",
      ar: "لم يكن للمستهلك طابور إعادة ولا وجهة عزل.",
    },
    detected: {
      en: "Tracing the failure path showed a paid order whose stock event was silently lost.",
      ar: "تتبع مسار الفشل كشف طلبًا مدفوعًا ضاع حدث مخزونه بصمت.",
    },
    fixed: {
      en: "Bounded retries: five attempts through a 10-second delay queue, then a dead-letter queue. Corrupt payloads are dead-lettered immediately; ACK only after the transaction succeeds.",
      ar: "إعادات محدودة: خمس محاولات عبر طابور تأخير عشر ثوانٍ ثم طابور ميت. الحمولات التالفة تُعزل فورًا، ولا تأكيد قبل نجاح المعاملة.",
    },
    verified: {
      en: "An integration test forces poison messages through retries into the DLQ. A live event published while Postgres was down was applied exactly once after recovery.",
      ar: "اختبار تكاملي يمرر رسائل سامة عبر الإعادات إلى العزل. وحدث حي أثناء توقف القاعدة طُبق مرة واحدة بعد التعافي.",
    },
    evidence: ["5 retries", "DLQ parked", "DB outage survived"],
  },
  {
    id: "outbox",
    title: { en: "The outbox published the same event twice", ar: "الصندوق الصادر نشر الحدث مرتين" },
    tag: { en: "Events", ar: "الأحداث" },
    problem: {
      en: "Four domain events produced nine broker publishes during a verification run.",
      ar: "أربعة أحداث نطاق أنتجت تسع عمليات نشر أثناء جولة تحقق.",
    },
    why: {
      en: "The immediate flush after a request raced the five-second dispatcher; both read the same unpublished rows.",
      ar: "الإطلاق الفوري بعد الطلب تزامن مع الموزع الدوري، فقرأ الاثنان نفس الصفوف غير المنشورة.",
    },
    detected: {
      en: "Metrics showed published events exceeding domain events; duplicate-consumption counters jumped.",
      ar: "أظهرت المقاييس أن المنشور يتجاوز عدد أحداث النطاق، وارتفعت عدادات التكرار.",
    },
    fixed: {
      en: "Concurrent flushes now share one in-flight promise. Publishing stays at-least-once and consumers stay idempotent via processed events and unique keys.",
      ar: "النداءات المتزامنة تتشارك عملية نشر واحدة. التسليم يبقى مرة على الأقل والمستهلكون خاملو التكرار بالمفاتيح الفريدة.",
    },
    verified: {
      en: "The same four events produced exactly four publishes with zero new duplicates.",
      ar: "الأحداث الأربعة نفسها أنتجت أربع عمليات نشر بالضبط دون تكرار جديد.",
    },
    evidence: ["4 events → 4 publishes", "at-least-once", "idempotent"],
  },
  {
    id: "saga",
    title: { en: "Charged order, missing order", ar: "دفعة ناجحة بلا طلب" },
    tag: { en: "Saga", ar: "ساغا" },
    problem: {
      en: "Checkout authorized payment before the order existed; a lost response could charge twice or leave an orphan payment.",
      ar: "الشراء كان يفوّض الدفع قبل وجود الطلب، فضياع الرد قد يسحب مرتين أو يترك دفعة يتيمة.",
    },
    why: {
      en: "The payment call carried no order id, so no uniqueness guard could bind retries to one attempt.",
      ar: "نداء الدفع لم يحمل معرّف الطلب، فلم يوجد قيد يربط الإعادة بمحاولة واحدة.",
    },
    detected: {
      en: "A deliberate lost-response test and a stale approved payment without an order.",
      ar: "اختبار متعمد لفقدان الرد ودفعة معتمدة قديمة بلا طلب.",
    },
    fixed: {
      en: "Order-first checkout: the order is created, then paid by id. Decline cancels and releases; unresolved payment keeps the order pending; approved payments are unique per order; rare cancellations refund as REFUNDED.",
      ar: "الشراء يبدأ بالطلب ثم الدفع بمعرّفه. الرفض يلغي ويحرر، والنتيجة المجهولة تُبقي الطلب معلقًا، والدفعة معتمدة واحدة لكل طلب، والإلغاء النادر يُسترجع.",
    },
    verified: {
      en: "Concurrent pays return one approved payment and one paid order; declines leave a cancelled order and restored cart.",
      ar: "الدفع المتزامن يعيد دفعة واحدة وطلبًا مدفوعًا واحدًا، والرفض يترك طلبًا ملغى وسلة معادة.",
    },
    evidence: ["order-first", "REFUNDED path", "one approved / order"],
  },
  {
    id: "reconciliation",
    title: { en: "Crash window between payment and order state", ar: "نافذة انهيار بين الدفع وحالة الطلب" },
    tag: { en: "Recovery", ar: "التعافي" },
    problem: {
      en: "If the order service died after an approved charge, the order stayed pending; expiry could cancel it while money was captured.",
      ar: "إذا سقطت خدمة الطلبات بعد دفعة معتمدة بقي الطلب معلقًا، وقد يلغيه الانتهاء بعد سحب المال.",
    },
    why: {
      en: "No process compared order state with payment state after crashes.",
      ar: "لم توجد عملية تقارن حالة الطلب بحالة الدفع بعد الانهيارات.",
    },
    detected: {
      en: "Design review of the crash window, then a live simulated lost response.",
      ar: "مراجعة تصميمية للنافذة ثم محاكاة حية لرد مفقود.",
    },
    fixed: {
      en: "A periodic reconciliation sweep: finalize pending orders with an approved payment and valid reservation, otherwise cancel and refund. Payment and product state come from internal token-protected APIs; cancelled orders are marked once.",
      ar: "مهمة مطابقة دورية: إتمام الطلبات المعلقة ذات الدفع المعتمد والحجز الصالح، وإلا تلغى وتسترجع. الحالة تأتي من واجهات داخلية محمية، والطلب الملغى يوسم مرة واحدة.",
    },
    verified: {
      en: "A pending order with an approved payment was finalized with its reference; a cancelled order with an approved payment was refunded; a second sweep refunded nothing.",
      ar: "طلب معلق بدفعة معتمدة أُتم بمرجعه، وطلب ملغى بدفعة معتمدة استُرجع، والجولة الثانية لم تسترجع شيئًا.",
    },
    evidence: ["2-min grace", "24h horizon", "backlog gauge"],
  },
  {
    id: "tracing",
    title: { en: "Every service told a different story", ar: "كل خدمة كانت تحكي قصة مختلفة" },
    tag: { en: "Tracing", ar: "التتبع" },
    problem: {
      en: "HTTP, database, Redis and queue activity had no shared identity, so a slow checkout required guessing.",
      ar: "نشاط HTTP وقاعدة البيانات وريديس والطوابير بلا هوية مشتركة، فتطلب البطء تخمينًا.",
    },
    why: {
      en: "Metrics were per-service and message context was not propagated explicitly.",
      ar: "المقاييس كانت لكل خدمة على حدة وسياق الرسائل لم يكن يمرر صراحة.",
    },
    detected: {
      en: "Phase design called for proving one purchase journey under one trace id.",
      ar: "المرحلة تطلبت إثبات رحلة شراء واحدة تحت معرّف تتبع واحد.",
    },
    fixed: {
      en: "OTel SDK in every service, the official nginx OTel module at the edge, manual message spans, links for retries and replays, and Pino logs carrying trace and span ids.",
      ar: "حزمة تتبع في كل خدمة ووحدة إن جين إكس الرسمية في الحافة وسبان رسائل يدوية وروابط للإعادة وإعادة التشغيل وسجلات بينو تحمل معرّفات التتبع.",
    },
    verified: {
      en: "One checkout trace contains 139 spans across gateway, auth, order, product and payment, including DB, Redis and consumer spans.",
      ar: "تتبع شراء واحد يحوي 139 سبانًا عبر البوابة والمصادقة والطلبات والمنتجات والدفع، مع سبان القاعدة وريديس والمستهلك.",
    },
    evidence: ["139 spans", "5 components", "trace ↔ logs"],
  },
  {
    id: "load-race",
    title: { en: "Load exposed a reservation race", ar: "الحمل كشف سباق حجوزات" },
    tag: { en: "Load testing", ar: "اختبار الحمل" },
    problem: {
      en: "After a 20-VU run, some paid orders still showed RESERVED reservations — money captured, state stuck.",
      ar: "بعد جولة بعشرين مستخدمًا بقيت حجوزات RESERVED لطلبات مدفوعة: المال سُحب والحالة عالقة.",
    },
    why: {
      en: "The paid event and order creation raced: a unique-conflict on the reservation row was mistaken for a duplicate event, rolling back the paid event.",
      ar: "حدث الدفع وإنشاء الطلب تسابقا، فاعتُبر تعارض القيد الفريد تكرارًا للحدث فتراجعت معاملة الدفع.",
    },
    detected: {
      en: "Post-load SQL audit compared order status with reservation status and found 9 then 4 stuck rows.",
      ar: "تدقيق SQL بعد الحمل قارن حالة الطلب بالحجز فوجد 9 ثم 4 صفوف عالقة.",
    },
    fixed: {
      en: "Conflict handling now confirms the existing row or reverts its deduction, plus a 30-second settlement sweep that confirms RESERVED reservations whose paid event is recorded.",
      ar: "معالجة التعارض تؤكد الصف الموجود أو تتراجع عن الخصم، مع مهمة تسوية كل ثلاثين ثانية تؤكد الحجوزات التي سُجل دفعها.",
    },
    verified: {
      en: "A third identical load run created 2,935 paid orders with zero stuck reservations, exact stock accounting, and eight races healed automatically.",
      ar: "جولة ثالثة مماثلة أنشأت 2935 طلبًا مدفوعًا دون أي حجز عالق، بمخزون مطابق وثماني حالات سباق عولجت تلقائيًا.",
    },
    evidence: ["2,935 orders", "0 stuck", "8 auto-healed"],
  },
];

export const perf = {
  tests: { total: 116, suites: [
    { name: "auth", count: 42, color: "#8b5cf6" },
    { name: "order", count: 35, color: "#fb923c" },
    { name: "product", count: 28, color: "#34d399" },
    { name: "payment", count: 11, color: "#3b82f6" },
  ] },
  smoke: { checks: "7 / 7", p95: "228.6 ms", errors: "0 %", requests: 6 },
  load: {
    vus: 20,
    iterations: 2931,
    requests: 5863,
    errorRate: "0.00 %",
    p95: "23.6 – 25.5 ms",
    average: "13 ms",
    dbP95: "9.8 ms",
    redisP95: "< 1.1 ms",
    queueDepth: 0,
    outboxPeak: 5,
  },
  race: { before: [9, 4], after: 0, healed: 8, orders: 2935 },
  spans: [
    { name: "order-service", count: 80, color: "#fb923c" },
    { name: "product-service", count: 59, color: "#34d399" },
    { name: "payment-service", count: 22, color: "#3b82f6" },
    { name: "auth-service", count: 24, color: "#8b5cf6" },
    { name: "gateway", count: 3, color: "#22d3ee" },
  ],
};

export const future = {
  shipped: [
    { en: "Five services with a single nginx gateway", ar: "خمس خدمات وبوابة واحدة" },
    { en: "RS256 + JWKS authentication with refresh rotation", ar: "مصادقة RS256 ونقطة مفاتيح عامة مع تدوير التجديد" },
    { en: "Cart, checkout saga, simulated standalone payments", ar: "سلة وساغا شراء ودفع محاكى مستقل" },
    { en: "Outbox, retries, DLQ, reservations, reconciliation", ar: "صندوق صادر وإعادات وعزل وحجوزات ومطابقة" },
    { en: "Metrics, traces, logs wired into Grafana", ar: "مقاييس وتتبعات وسجلات مربوطة بجرافانا" },
    { en: "CI with 116 tests, GHCR images, smoke and load runs", ar: "تكامل مستمر بـ116 اختبارًا وصور ونشر وجولات حمل" },
  ],
  planned: [
    { en: "Stress, spike and soak test profiles", ar: "ملفات اختبار إجهاد وارتفاع مفاجئ وثبات طويل" },
    { en: "Gateway latency in Prometheus (span metrics or nginx exporter)", ar: "زمن البوابة في بروميثيوس عبر مقاييس السبان أو مصدّر إن جين إكس" },
    { en: "Rate limiting at the gateway, shared across replicas", ar: "حدود معدل في البوابة مشتركة بين النسخ" },
    { en: "Scheduled cleanup for checkout idempotency rows", ar: "تنظيف دوري لصفوف مفاتيح الشراء" },
    { en: "Automated DLQ replay policy and alerting", ar: "سياسة إعادة تلقائية للرسائل المعزولة وتنبيهات" },
    { en: "Production deployment with TLS and secret management", ar: "نشر إنتاجي بشهادة أمان وإدارة أسرار" },
  ],
};

// ملكية كل خدمة — تُعرض في قسم الخدمات
export const microOwns: Record<string, Bi[]> = {
  gateway: [
    { en: "The only host-exposed port", ar: "المنفذ الوحيد المنشور للخارج" },
    { en: "Route mapping and trace-context propagation", ar: "توجيه المسارات وتمرير سياق التتبع" },
    { en: "A server span for every request", ar: "سبان خادم لكل طلب" },
  ],
  auth: [
    { en: "Users, passwords and RS256 access tokens", ar: "المستخدمون وكلمات المرور وتوكنات RS256" },
    { en: "Refresh rotation with reuse detection", ar: "تدوير التجديد مع كشف إعادة الاستخدام" },
    { en: "The public JWKS other services verify against", ar: "المفاتيح العامة التي تتحقق بها بقية الخدمات" },
  ],
  product: [
    { en: "Catalog and the only cached read path", ar: "الكتالوج ومسار القراءة الوحيد المكاش" },
    { en: "Atomic stock deduction and reservation states", ar: "خصم المخزون ذريًا وحالات الحجز" },
    { en: "Consumers for created, paid and cancelled events", ar: "مستهلكو أحداث الإنشاء والدفع والإلغاء" },
  ],
  order: [
    { en: "Cart, orders and the checkout saga", ar: "السلة والطلبات وساغا الشراء" },
    { en: "Outbox events written in the same transaction", ar: "أحداث الصادر داخل المعاملة نفسها" },
    { en: "Expiry and payment reconciliation jobs", ar: "مهام انتهاء المهلة ومطابقة الدفع" },
  ],
  payment: [
    { en: "Every simulated payment attempt is recorded", ar: "تسجيل كل محاولة دفع محاكاة" },
    { en: "One approved payment per order by constraint", ar: "دفعة معتمدة واحدة لكل طلب بقيد فريد" },
    { en: "Idempotent refunds for compensation", ar: "استرجاع آمن الإعادة للتعويض" },
  ],
};
