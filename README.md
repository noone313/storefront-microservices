# storefront-microservices

متجر إلكتروني (storefront) مبني بمعمارية **Microservices** باستخدام Node.js وTypeScript. كل خدمة مستقلة بمسؤولياتها وقاعدتها، وتتواصل الخدمات فيما بينها عبر HTTP وRabbitMQ.

> **الحالة الحالية:** خدمة `auth-service` جاهزة (تسجيل/دخول، JWT RS256، JWKS، Refresh Tokens مع Rotation). بقية الخدمات تُضاف تدريجيًا.

## الخدمات

| الخدمة | المسؤولية | الحالة |
| --- | --- | --- |
| `auth-service` | المستخدمون والمصادقة وإصدار/تدوير التوكنات | ✅ جاهزة |
| `product-service` | الكتالوج والمنتجات | قريبًا |
| `order-service` | السلات والطلبات | قريبًا |
| `payment-service` | الدفع | قريبًا |

## البنية

```
.
├── docker-compose.yml        # PostgreSQL 16 (5433) + RabbitMQ (5672 / 15672)
├── infra/postgres/init/      # إنشاء قواعد الخدمات
└── services/
    └── auth-service/         # Express 5 + Prisma 7
        ├── prisma/           # Schema + Migrations
        ├── src/
        │   ├── routes/       # /auth/*
        │   ├── services/     # منطق الأعمال
        │   ├── middlewares/  # authenticate, requireRole, rate limit
        │   ├── schemas/      # تحقق Zod
        │   ├── keys.ts       # تحميل مفتاح RSA والتحقق منه
        │   └── tokens.ts     # توقيع والتحقق من JWT
        └── src/test/         # تهيئة الاختبارات
```

## التقنيات

- Node.js 24 + TypeScript
- Express 5
- Prisma 7 + PostgreSQL 16
- RabbitMQ 3
- JWT بـ **RS256** ونشر المفتاح العام عبر **JWKS**
- Zod، Pino، Helmet، express-rate-limit
- `node:test` + supertest
- Docker Compose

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

## التشغيل محليًا

### الخيار الأول: كل شيء عبر دوكر
يتطلب وجود ملف `services/auth-service/.env` يحتوي مفتاح JWT (انظر الخيار الثاني لإنشائه).

```bash
docker compose up -d --build
```

الأمر يبني خدمة المصادقة، يطبّق ترحيلات قاعدة البيانات تلقائيًا، ثم يشغّلها على `http://localhost:3001`.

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
```

## الاختبارات

```bash
cd services/auth-service
npm run test:db:migrate
npm test
```

## الأمان

- الـ Refresh Tokens تُخزَّن كـ SHA-256 hash فقط، مع Rotation وكشف إعادة الاستخدام وإلغاء العائلة عند الاشتباه.
- المفتاح الخاص لـ JWT يُولَّد محليًا ويوضع في `.env` (مستثنى من Git). باقي الخدمات تتحقق عبر المفتاح العام في JWKS فقط.
- ملفات `.env` و`.env.test` غير مرفوعة، والريبو يحتوي فقط على `.env.example`.
