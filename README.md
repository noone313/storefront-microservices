# storefront-microservices

متجر إلكتروني (storefront) مبني بمعمارية **Microservices** باستخدام Node.js وTypeScript. كل خدمة مستقلة بمسؤولياتها وقاعدتها، وتتواصل الخدمات فيما بينها عبر HTTP وRabbitMQ.

> **الحالة الحالية:** خمس خدمات جاهزة (مصادقة، منتجات، طلبات، دفع محاكى، بوابة) مع كاش، أحداث موثوقة، مراقبة، واستمرار تكامل تلقائي.

## الخدمات

| الخدمة | المسؤولية | الحالة |
| --- | --- | --- |
| `auth-service` | المستخدمون والمصادقة وإصدار/تدوير التوكنات | ✅ جاهزة |
| `product-service` | كتالوج المنتجات: عرض وإضافة وتعديل المنتجات (الإضافة والتعديل للمدير) | ✅ جاهزة |
| `order-service` | السلة والطلبات وحالاتها ونشر أحداث الطلب | ✅ جاهزة |
| `payment-service` | بوابة دفع محاكاة مستقلة تحفظ سجل كل محاولة دفع | ✅ جاهزة (داخلية) |
| `gateway` | بوابة API موحدة (nginx) تعيد توجيه المسارات إلى الخدمات | ✅ جاهزة |
| `redis` | كاش قائمة المنتجات (داخلي، بلا منفذ منشور) | ✅ جاهزة |
| `prometheus` | جمع المقاييس من الخدمات كل 10 ثوانٍ | ✅ جاهزة |
| `grafana` | لوحات مراقبة + Tempo للتتبعات، تُهيّأ تلقائيًا | ✅ جاهزة |
| `otel-collector` | استقبال OTLP وتصديره إلى Tempo (داخلي) | ✅ جاهزة |
| `tempo` | تخزين التتبعات الموزعة (داخلي) | ✅ جاهزة |

## البنية

```
.
├── docker-compose.yml        # PostgreSQL 16 (5433) + RabbitMQ (5672 / 15672) + Redis (داخلي) + البوابة (8080) + Prometheus (9090) + Grafana (3000)
├── infra/postgres/init/      # إنشاء قواعد الخدمات
├── infra/gateway/            # إعداد nginx للبوابة
├── infra/observability/      # Prometheus وGrafana وOTel Collector وTempo
└── services/
    ├── auth-service/         # Express 5 + Prisma 7
    │   ├── prisma/           # Schema + Migrations
    │   ├── src/
    │   │   ├── routes/       # /auth/*
    │   │   ├── services/     # منطق الأعمال
    │   │   ├── middlewares/  # authenticate, requireRole, rate limit
    │   │   ├── schemas/      # تحقق Zod
    │   │   ├── keys.ts       # تحميل مفتاح RSA والتحقق منه
    │   │   └── tokens.ts     # توقيع والتحقق من JWT
    │   └── src/test/         # تهيئة الاختبارات
    ├── product-service/      # Express 5 + Prisma 7
    │   ├── prisma/           # Schema + Migrations
    │   └── src/
    │       ├── routes/       # /products/*
    │       ├── services/     # منطق الأعمال
    │       ├── consumers/    # استهلاك أحداث الطلبات
    │       ├── middlewares/  # authenticate عبر JWKS, requireRole
    │       ├── schemas/      # تحقق Zod
    │       └── test/         # تهيئة الاختبارات
    ├── order-service/        # Express 5 + Prisma 7 + amqplib
    │   ├── prisma/           # Schema + Migrations
    │   └── src/
    │       ├── routes/       # /orders/* و /cart/*
    │       ├── services/     # منطق الأعمال
    │       ├── events/       # ناشر الأحداث إلى RabbitMQ
    │       ├── middlewares/  # authenticate عبر JWKS
    │       ├── schemas/      # تحقق Zod
    │       └── test/         # تهيئة الاختبارات
    └── payment-service/      # Express 5 + Prisma 7
        ├── prisma/           # Schema + Migrations
        └── src/
            ├── routes/       # /payments/*
            ├── services/     # قرار الدفع المحاكى والسجل
            ├── middlewares/  # authenticate عبر JWKS
            └── test/         # تهيئة الاختبارات
```

## التقنيات

- Node.js 24 + TypeScript
- Express 5
- Prisma 7 + PostgreSQL 16
- RabbitMQ 3
- JWT بـ **RS256** ونشر المفتاح العام عبر **JWKS**
- Zod، Pino، Helmet، express-rate-limit
- prom-client + Prometheus + Grafana للمراقبة
- `node:test` + supertest
- Docker Compose

## البوابة (API Gateway)

منفذ واحد أمام كل الخدمات على `http://localhost:8080`:

| المسار | يذهب إلى |
| --- | --- |
| `/` | معلومات البوابة ومساراتها |
| `/auth/*` | `auth-service` |
| `/.well-known/jwks.json` | `auth-service` |
| `/products*` | `product-service` |
| `/orders*` | `order-service` |
| `/cart*` | `order-service` |
| `/gateway/health` | فحص صحة البوابة |

> منافذ الخدمات الداخلية (3001–3004) غير منشورة على الجهاز، ولا يمكن الوصول إليها إلا من داخل شبكة دوكر عبر البوابة.

## نقاط `auth-service`

| Method | Path | الحماية |
| --- | --- | --- |
| `POST` | `/auth/register` | Rate limit |
| `POST` | `/auth/login` | Rate limit |
| `POST` | `/auth/refresh` | Rate limit |
| `POST` | `/auth/logout` | Rate limit |
| `GET` | `/auth/me` | Bearer Token |
| `GET` | `/.well-known/jwks.json` | عام |
| `GET` | `/health`, `/ready` | عام |

## نقاط `product-service`

| Method | Path | الحماية |
| --- | --- | --- |
| `GET` | `/products` | عام (المنتجات الفعّالة فقط) |
| `GET` | `/products/:id` | عام |

قائمة المنتجات تدعم `?limit=20&offset=0&q=كلمة` للترقيم والبحث بالاسم، وترجع `products` مع `total`.
| `POST` | `/products` | Bearer Token + دور `ADMIN` |
| `PATCH` | `/products/:id` | Bearer Token + دور `ADMIN` (تعديل/تفعيل/إيقاف) |
| `GET` | `/health`, `/ready` | عام |

> خدمة المنتجات تتحقق من التوكنات عبر المفتاح العام الذي تنشره خدمة المصادقة في JWKS، ولا تعرف أي سر توقيع.

## نقاط `order-service`

| Method | Path | الحماية |
| --- | --- | --- |
| `POST` | `/orders` | Bearer Token (أي مستخدم) |
| `GET` | `/orders` | Bearer Token (طلباتك فقط، والمدير يرى الكل) |
| `GET` | `/orders/:id` | Bearer Token (صاحب الطلب أو `ADMIN`) |
| `POST` | `/orders/:id/pay` | Bearer Token (صاحب الطلب أو `ADMIN`) |
| `POST` | `/orders/:id/cancel` | Bearer Token (صاحب الطلب أو `ADMIN`) |
| `GET` | `/health`, `/ready` | عام |

قائمة الطلبات تدعم `?limit=20&offset=0&status=PENDING`.

### السلة والدفع المحاكى

| Method | Path | الحماية |
| --- | --- | --- |
| `GET` | `/cart` | Bearer Token (سلة المستخدم بأسعار حية) |
| `POST` | `/cart/items` | Bearer Token (إضافة أو جمع كمية) |
| `PATCH` | `/cart/items/:productId` | Bearer Token (تعديل الكمية) |
| `DELETE` | `/cart/items/:productId` | Bearer Token (حذف عنصر) |
| `DELETE` | `/cart` | Bearer Token (تفريغ السلة) |
| `POST` | `/cart/checkout` | Bearer Token (تحويل السلة إلى طلب وتفريغها) |

- قرار الدفع ليس ضمنيًا داخل خدمة الطلبات: كل طلب دفع يُرسل إلى خدمة الدفع المستقلة، وهي التي تقرر وتُولّد المرجع وتحفظ سجل كل محاولة في قاعدة بياناتها.
- حقول البطاقة اختيارية كلها: أي رقم يُقبل في المحاكاة، وما ينتهي بأربعة أصفار يُرفض بخطأ 402 للتوضيح، والطلب الناجح يُعيد مرجعًا وهميًا يبدأ بـ `SIM-`.
- **ساغا الشراء (الطلب أولًا):** تُحجز بنود السلة ذريًا، ثم يُنشأ الطلب `PENDING` ويُحجز المخزون عبر `order.created`، ثم يُدفع الطلب بمعرّفه فيصبح `PAID` ويصل `order.paid` لتأكيد الحجز.
- بطاقة مرفوضة: تُلغى الطلبية (`CANCELLED`) فتُحرَّر الحجوزات عبر `order.cancelled` وتعاد البنود إلى السلة.
- نتيجة دفع غير محسومة (انقطاع بين الخدمتين): يبقى الطلب `PENDING` والحجز قائمًا، ويعيد العميل الدفع بأمان لأنه مرتبط بالطلب.
- الطلبات غير المدفوعة تُلغى تلقائيًا بعد 15 دقيقة، فيتحرر المخزون.
- الدفع آمن الإعادة: الدفعة المعتمدة واحدة لكل طلب بقيد فريد، وإعادة الدفع تعيد الطلب نفسه. وإذا أُلغي الطلب بالسباق بعد سحب المبلغ، تُعكس الدفعة (`REFUNDED`) كتعويض.
- مفتاح `Idempotency-Key` اختياري في ترويسة إتمام الشراء (UUID): تكرار الطلب بالنفس المفتاح يعيد نفس الاستجابة المخزّنة، ومفتاح جديد على سلة فارغة يُرفض بخطأ 409.

حالات الطلب: `PENDING` بانتظار الدفع، و`PAID` مدفوع، و`CANCELLED` ملغى. تأكيد الدفع هنا محاكاة بدون بوابة دفع حقيقية. الدفع آمن للإعادة: طلب صحيح على طلب مدفوع يعيد الطلب نفسه دون سحب جديد، وخدمة الدفع تضمن بقيد فريد دفعة معتمدة واحدة لكل طلب حتى تحت التزامن. الإلغاء مرة واحدة فقط من حالة `PENDING` وإلا يُرفض بخطأ 409. النافذة بين نجاح الدفع وتوقف خدمة الطلبات تُغلقها المطابقة الدورية أدناه.

## المطابقة الدورية (Reconciliation)

مهمة في خدمة الطلبات كل دقيقة تعالج الحالات التي لا يحسمها مسار الطلب:

| حالة الطلب | حالة الدفع | الإجراء |
| --- | --- | --- |
| `PENDING` | `APPROVED` والحجز صالح | إتمام الطلب `PAID` مع حدث `order.paid` |
| `PENDING` | `APPROVED` والحجز غير صالح | إلغاء الطلب وتحرير الحجز ثم استرجاع الدفعة |
| `CANCELLED` | `APPROVED` | استرجاع الدفعة ثم ختم `reconciledAt` |
| `PAID` | `APPROVED` | لا إجراء |

- تُتجاهل الطلبات الأحدث من دقيقتين (قد تكون قيد الدفع)، وتُفحص طلبات آخر 24 ساعة فقط، بدفعة من 20 طلبًا.
- لا تقرأ قاعدة الدفع ولا قاعدة المنتجات مباشرة: تستخدم واجهات داخلية محمية برمز خدمة `X-Internal-Token` وغير مكشوفة عبر البوابة.
- الاسترجاع idempotent: دفعة معتمدة واحدة لكل طلب، وإعادة المطابقة لا تكرر الاسترجاع. الطلب الملغى يُختم بـ `reconciledAt` فلا يُفحص مرة بعد مرة.
- فشل أي خطوة (مثل تعذر الاسترجاع) لا يُختم الطلب، وتعيد الدورة التالية المحاولة دون أثر مزدوج.
- ما تجاوز نطاق 24 ساعة لا يختفي: يُعدّ في مقياس `reconciliation_backlog_orders`، ويظهر في لوحة تنبيه (أخضر/برتقالي/أحمر) ويُسجَّل تحذير.
- كل دورة تسجل ملخصها وتظهر عداداتها في Grafana (`reconciliation_runs_total`، `reconciliation_finalized_total`، `reconciliation_failures_total`).
- خدمات الطلبات والمنتجات والدفع تتشارك `INTERNAL_API_TOKEN` (قيمة عشوائية في `.env`، وموجودة في ملفات المثال).

### ضمانات على مستوى قاعدة البيانات

| القيد | يحمي |
| --- | --- |
| `payments.approved_order_id` فريد | دفعة معتمدة واحدة لكل طلب حتى تحت التزامن |
| `payments.reference` فريد | مرجع دفعة فريد |
| `stock_reservations (order_id, product_id)` فريد | حجز واحد لكل بند، والتكرار لا يخصم مرتين |
| `processed_events.event_id` مفتاح أساسي | معالجة مرة واحدة لكل حدث |
| `cart_items (user_id, product_id)` فريد | بند سلة واحد وتجميع كميات |
| `outbox_events.id` مفتاح أساسي | حدث واحد لكل نشر |

انتقالات الحالة (PENDING→PAID/CANCELLED، وتحرير/تأكيد الحجز، والاسترجاع) تُنفَّذ بتحديثات شرطية ذرية (CAS) على مستوى قاعدة البيانات: `UPDATE ... WHERE status = ...`، فالفائز واحد فقط. هذه ضمانة ذرية في القاعدة وليست فحصًا في التطبيق، لكنها ليست Trigger؛ من يريد منع أي كتابة تتجاوز الحالات المشروعة حتى من خارج التطبيق يحتاج Trigger أو ضوابط صلاحيات.

## الأحداث (RabbitMQ)

- عند إنشاء طلب أو إلغائه أو دفعه، يُحفظ الحدث في جدول `outbox_events` داخل نفس معاملة قاعدة البيانات، ثم ينشره موزّع دوري كل 5 ثوانٍ مع تأكيدات، ويُطلق النشر فورًا بعد كل عملية. فشل النشر لا يضيع الحدث.
- خدمة المنتجات تستهلك `order.created` من طابور `product-service.order-created` وتخصم المخزون ذريًا (لا تنزل القيمة تحت الصفر)، و**تسجّل حجزًا** لكل بند خُصم فعلًا.
- عند إنشاء طلب مدفوع فورًا يُسجَّل الحجز `CONFIRMED`؛ وعند الدفع اللاحق يصل حدث `order.paid` من طابور `product-service.order-paid` لتأكيد الحجوزات المعلّقة.
- عند إلغاء طلب، تنشر خدمة الطلبات حدث `order.cancelled`، فيحرر المستهلك حجوزات الطلب بحالة `RESERVED` فقط ومرة واحدة (تحديث الحالة شرطي)، فلا يمكن إعادة كمية لم تُخصم أصلًا.
- التسليم at-least-once: الاستهلاك خامل التكرار عبر جدول `processed_events`، وتكرار الحجز نفسه محمي بقيد فريد `(orderId, productId)`.
- رسالة أخفقت معالجتها لا تُرمى: تُعاد عبر طابور تأخير (10 ثوانٍ) حتى خمس محاولات، ثم تُعزل في طابور ميت `*.dlq` للمراجعة؛ الرسائل التالفة بنيويًا تُعزل فورًا. لا يُرسل ACK قبل نجاح المعاملة.
- مستهلكو خدمة المنتجات يعيدون الاتصال ويعيدون بناء الطوابير والربط تلقائيًا بعد انقطاع الوسيط، دون إعادة تشغيل الخدمة (مغطى باختبار تكاملي يقطع الاتصال عمدًا، وآخر يثبت الإعادة المحدودة والعزل).
- عند الإنشاء تتحقق خدمة الطلبات من كفاية المخزون وترفض بخطأ 409 عند عدمها، كتحقق وقائي؛ الضمان النهائي يبقى في الخصم الذري عند وصول الحدث.
- ترتيب أحداث `order.created` و`order.paid` و`order.cancelled` غير مضمون بين الطوابير؛ لذلك يتحقق المستهلك من الأحداث المسجلة لنفس الطلب: الدفع قبل الإنشاء يحجز ويؤكد مباشرة، والإلغاء قبل الإنشاء يمنع أي حجز، فلا خصم مزدوج ولا حجز عالق.

### إعادة معالجة رسائل الـ DLQ

بعد إصلاح سبب الفشل، أعد الرسائل يدويًا وبحد أقصى عبر سكربت الخدمة:

```bash
cd services/product-service
node --env-file=.env scripts/replay-dlq.mjs product-service.order-created.dlq --limit 10          # معاينة
node --env-file=.env scripts/replay-dlq.mjs product-service.order-created.dlq --limit 10 --apply  # نقل
```

يعيد السكربت ضبط عدّاد المحاولات، ويقبل `--to` لتحديد طابور الهدف، ولا يطبع أي أسرار.

## التشغيل محليًا

### الخيار الأول: كل شيء عبر دوكر
يتطلب وجود ملفات البيئة للخدمات الأربع: `services/auth-service/.env` و`services/product-service/.env` و`services/order-service/.env` و`services/payment-service/.env` (انظر الخيار الثاني لإنشاء الأول، وتُنسخ الأخرى من `.env.example` مع تعديل قاعدة البيانات إذا لزم).

```bash
docker compose up -d --build
```

الأمر يبني الخدمات الأربع، يطبّق ترحيلات قواعد البيانات تلقائيًا، ثم يشغّلها مع البوابة. **منافذ الخدمات غير منشورة على جهازك**؛ كل الوصول يمر عبر البوابة الموحدة على `http://localhost:8080`.

### الخيار الثاني: تطوير مباشر بدون حاوية للخدمة

```bash
# 1) البنية التحتية
docker compose up -d postgres rabbitmq

# 2) خدمة المصادقة
cd services/auth-service
npm install

# 3) مفتاح JWT (محلي فقط، لا يُرفع)
cp .env.example .env
npm run keys:generate   # انسخ السطر الناتج إلى .env

# 4) قاعدة البيانات
npx prisma migrate dev
npm run dev             # http://localhost:3001

# 5) أول مدير (اختياري)
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=change_me_min_8_chars npm run seed:admin
```

## العرض التجريبي في المتصفح

بعد تشغيل التجمع، شغّل صفحة العرض:

```bash
node demo/server.mjs   # http://localhost:8081
```

وأنشئ منتجًا تجريبيًا إن لم يكن موجودًا:

```bash
docker exec ecommerce-postgres psql -U postgres -d product_db -c \
  "INSERT INTO products (id, name, price_cents, currency, stock, active, created_at, updated_at) \
   VALUES ('c0000000-0000-4000-8000-000000000002', 'مصباح ذكي تجريبي', 25000, 'USD', 100, true, NOW(), NOW()) \
   ON CONFLICT (id) DO UPDATE SET stock = 100;"
```

في الصفحة: سجّل الدخول بالحساب التجريبي `test@example.com` وكلمة المرور `Password123`، أضف منتجًا إلى السلة، ثم أتمّ الشراء ببطاقة المحاكاة. جرّب رقمًا ينتهي بـ `0000` لترى الرفض، وأي رقم آخر ينجح. راقب المخزون ينقص في الصفحة، وافتح لوحة رابيت إم كيو على `http://localhost:15672` لمشاهدة الطابور.

## التكامل المستمر (CI)

سير العمل `.github/workflows/ci.yml` يعمل عند كل دفع إلى `main` وعند طلبات الدمج:

- يشغّل قاعدة بيانات وبنكر رسائل مؤقتين على بيئة جيت هب.
- ينشئ قواعد الاختبار الأربع، ويولّد عميل بريزما لكل خدمة.
- يطبّق الترحيلات، ثم يشغّل فحص الأنواع واختبارات الخدمات الأربع بالكامل.

بهذا لا يدخل أي كود إلى الفرع الرئيسي دون اجتياز الاختبارات.

## التشغيل من الصور المنشورة

```bash
docker compose -f docker-compose.yml -f docker-compose.images.yml up -d
```

- يستخدم صور الخدمات الخمس من سجل الحاويات بدل بنائها محليًا.
- يغلق منافذ قاعدة البيانات وناقل الرسائل عن الجهاز في هذا الوضع، فتكون البيئة أقرب للإنتاج.
- تبقى خدمات الترحيل تُبنى من المصدر لأن صور التشغيل لا تحتوي أداة بريزما.

## نشر الصور (GitHub Actions)

سير العمل `.github/workflows/publish-images.yml` يعمل عند كل دفع إلى `main` أو يدويًا، ويبني خمس صور ويدفعها إلى سجل حاويات GitHub:

- `ghcr.io/noone313/storefront-microservices/auth-service`
- `ghcr.io/noone313/storefront-microservices/product-service`
- `ghcr.io/noone313/storefront-microservices/order-service`
- `ghcr.io/noone313/storefront-microservices/payment-service`
- `ghcr.io/noone313/storefront-microservices/gateway`

كل صورة تُوسم بـ `latest` وبوسم يحتوي مختصر رقم الكوميت، وتُستخدم ذاكرة بنّاء مشتركة لتسريع البناء. لا يحتاج السير عمل أي أسرار: يستخدم رمز GitHub التلقائي بصلاحية `packages: write`.

> بعد أول تشغيل، إذا ظهرت الحزم خاصة، اجعل ظهورها عامًا من إعدادات الحزمة في GitHub.

سحب صورة منشورة:

```bash
docker pull ghcr.io/noone313/storefront-microservices/gateway:latest
```

## الاختبارات

```bash
cd services/auth-service
npm run test:db:migrate
npm test
```

## الكاش (ريديس)

- قائمة المنتجات تُخزَّن في ريديس خمس عشرة ثانية، لأنها أكثر استجابة تُقرأ.
- الإبطال يعتمد رقم إصدار: أي تغيير يرفع الرقم فتُهمل المفاتيح القديمة وتنتهي تلقائيًا. يحدث ذلك عند إضافة منتج أو تعديله، وعند تغيّر المخزون بسبب حدث طلب أو إلغاء.
- تفاصيل المنتج الواحد لا تُخزَّن في الكاش، حتى يبقى التحقق من المخزون عند إنشاء الطلب دقيقًا.
- الكاش اختياري: إن غاب أو تعطل ريديس تعمل الخدمة بلا كاش، واختبارات الخدمة تعمل بلا ريديس أصلًا.

## المراقبة (Observability)

كل خدمة تعرض مقاييسها على مسار `/metrics` داخلي، وPrometheus يسحبها كل عشر ثوانٍ. المسار غير مكشوف عبر البوابة.

**مقاييس تقنية:** عدد الطلبات ومدة الاستجابة حسب المسار والحالة (تسمية المسار هي القالب وليست الرابط الخام)، ومقاييس العملية الافتراضية من Node.js.

**مقاييس عمل:**
- طلبات منشأة ومدفوعة وملغاة، ومدفوعات مرفوضة.
- أحداث Outbox المنشورة والمعلّقة حاليًا.
- أحداث الطلب التي طُبّقت على المخزون، والتكرارات المهملة.
- إصابات وإخفاقات كاش قائمة المنتجات.
- محاولات تسجيل الدخول حسب النتيجة.

**الوصول:**
- Grafana: `http://localhost:3000` — وصول فوري كعارض دون تسجيل دخول، ولوحة «Storefront — نظرة عامة» تُهيّأ تلقائيًا.
- Prometheus: `http://localhost:9090`.
- إعدادات المجلد: `infra/observability/`.

الصفحات والأسرار الخاصة بلوحات الإدارة تفترض بيئة محلية؛ في الإنتاج تُوضع خلف مصادقة.

## التتبع الموزع (OpenTelemetry) — المرحلة الأولى

```
الخدمات (SDK) → OTel Collector (OTLP 4318) → Tempo → Grafana
```

- SDK في الخدمات الأربع يبدأ قبل تحميل Express، ويشمل تلقائيًا: HTTP خادمًا وعميلًا، ميدلوير Express، استعلامات PostgreSQL عبر سائق Prisma، ورسائل RabbitMQ ناشرًا ومستهلكًا، وRedis.
- سياق W3C `traceparent` ينتقل بين الخدمات عبر HTTP، والبوابة (nginx) تمرّره كما هو عبر `traceparent`/`tracestate` دون توليد span بعد (هذه المرحلة الثانية).
- العينة 100% في التطوير عبر `OTEL_TRACES_SAMPLER=parentbased_always_on` وقابلة للضبط في الإنتاج بمتغيرات `OTEL_TRACES_SAMPLER`.
- Collector وTempo **داخليان فقط** بلا منافذ منشورة؛ Grafana تقرأ Tempo عبر مصدر بيانات مُهيّأ تلقائيًا.
- لا تُسجَّل أجسام الطلبات/الردود ولا رؤوس المصادقة. استعلامات SQL تظهر بمعاملاتها المرقّمة (`$1`) دون القيم، ورابط الوسيط تُقنّع كلمة سره.
- رسائل RabbitMQ تحمل السياق، فتظهر `CONSUMER` spans ضمن نفس الـ Trace بجانب ناشرها.

**التحقق الحي:** عملية شراء واحدة أنتجت Trace واحدًا يضم 139 span عبر أربع خدمات (order، product، payment، auth عبر JWKS)، مع spans لاستعلامات الصفوف والرسائل. البحث عن Trace ID متاح: `http://tempo:3200` داخليًا، أو عبر Grafana ← Explore ← Tempo.

**المتبقي في المراحل التالية:** span للبوابة نفسها، مراجعة سياق الرسائل المعاد تسليمها وDLQ، ربط `trace_id` بسجلات Pino، ولوحة رحلة الطلب والانتقال من Trace إلى Logs.

## الأمان

- الـ Refresh Tokens تُخزَّن كـ SHA-256 hash فقط، مع Rotation وكشف إعادة الاستخدام وإلغاء العائلة عند الاشتباه.
- المفتاح الخاص لـ JWT يُولَّد محليًا ويوضع في `.env` (مستثنى من Git). باقي الخدمات تتحقق عبر المفتاح العام في JWKS فقط.
- توكنات التجديد المنتهية تُحذف تلقائيًا يوميًا، والملغاة تبقى سبعة أيام لكشف إعادة الاستخدام ثم تُحذف.
- ملفات `.env` و`.env.test` غير مرفوعة، والريبو يحتوي فقط على `.env.example`.
