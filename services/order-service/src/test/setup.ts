import { createPublicKey, generateKeyPairSync } from "node:crypto";
import { createServer } from "node:http";

// مفتاح خاص بالاختبارات فقط، يُولّد كل تشغيل ولا يُخزَّن في الريبو
if (!process.env.JWT_PRIVATE_KEY_BASE64) {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  process.env.JWT_PRIVATE_KEY_BASE64 = Buffer.from(privateKey).toString("base64");
  process.env.JWT_PUBLIC_KEY_BASE64 = Buffer.from(publicKey).toString("base64");
}

const INTERNAL_TOKEN = process.env.INTERNAL_API_TOKEN ?? "test-internal-token";
export const INTERNAL_HEADER = { "x-internal-token": INTERNAL_TOKEN };

// حالة مشتركة تتحكم بها الاختبارات لمحاكاة حالات الفشل
export const paymentStub = {
  approved: new Map<string, { reference: string; status: "APPROVED" | "REFUNDED" }>(),
  payAttempts: new Map<string, number>(),
  refundAttempts: new Map<string, number>(),
  failNextRefunds: 0,
  reservationValid: new Map<string, boolean>(),
};

export function resetPaymentStub() {
  paymentStub.approved.clear();
  paymentStub.payAttempts.clear();
  paymentStub.refundAttempts.clear();
  paymentStub.failNextRefunds = 0;
  paymentStub.reservationValid.clear();
}

// خدمة JWKS وهمية تحاكي خدمة الدخول أثناء الاختبار
const pem = Buffer.from(process.env.JWT_PUBLIC_KEY_BASE64!, "base64").toString("utf8");
const jwk = { ...createPublicKey(pem).export({ format: "jwk" }), kid: "test-key", use: "sig", alg: "RS256" };
const jwksBody = JSON.stringify({ keys: [jwk] });

const jwksServer = createServer((req, res) => {
  if (req.url === "/.well-known/jwks.json") {
    res.setHeader("Content-Type", "application/json");
    res.end(jwksBody);
    return;
  }
  res.statusCode = 404;
  res.end();
});

jwksServer.listen(Number(process.env.TEST_JWKS_PORT ?? 4001));
jwksServer.unref();

// خدمة منتجات وهمية تحاكي خدمة المنتجات أثناء الاختبار
const stubProduct = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  name: "Stub Product",
  priceCents: 25000,
  currency: "USD",
  stock: 5,
  active: true,
};

function readBody(req: import("node:http").IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => resolve(raw));
  });
}

const productServer = createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");

  if (req.method === "POST" && req.url === "/internal/reservations/check") {
    if (req.headers["x-internal-token"] !== INTERNAL_TOKEN) {
      res.statusCode = 401;
      res.end(JSON.stringify({ error: { message: "Unauthorized" } }));
      return;
    }
    const raw = await readBody(req);
    let orderId = "";
    try {
      orderId = (JSON.parse(raw) as { orderId?: string }).orderId ?? "";
    } catch {
      orderId = "";
    }
    res.end(JSON.stringify({ valid: paymentStub.reservationValid.get(orderId) ?? true }));
    return;
  }

  const match = req.method === "GET" ? /^\/products\/([^/]+)$/.exec(req.url ?? "") : null;
  if (match && match[1] === stubProduct.id) {
    res.end(JSON.stringify({ product: stubProduct }));
    return;
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ error: { message: "Product not found" } }));
});

productServer.listen(Number(process.env.TEST_PRODUCT_PORT ?? 4002));
productServer.unref();

// خدمة دفع وهمية تحاكي بوابة الدفع أثناء الاختبار، مع سيناريوهات فشل مضبوطة بالبطاقة
const paymentServer = createServer(async (req, res) => {
  const json = (status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(body));
  };

  const byOrder =
    req.method === "GET" ? /^\/internal\/payments\/by-order\/([^/]+)$/.exec(req.url ?? "") : null;
  if (byOrder) {
    if (req.headers["x-internal-token"] !== INTERNAL_TOKEN) {
      json(401, { error: { message: "Unauthorized" } });
      return;
    }
    const entry = paymentStub.approved.get(byOrder[1]);
    json(200, {
      payment: entry
        ? {
            id: "11111111-1111-4111-8111-111111111111",
            orderId: byOrder[1],
            amountCents: 25000,
            status: entry.status,
            reference: entry.reference,
          }
        : null,
    });
    return;
  }

  if (
    req.method === "POST" &&
    (req.url === "/payments/refund" || req.url === "/internal/payments/refund")
  ) {
    if (req.url === "/internal/payments/refund" && req.headers["x-internal-token"] !== INTERNAL_TOKEN) {
      json(401, { error: { message: "Unauthorized" } });
      return;
    }
    let reference = "";
    try {
      reference = (JSON.parse(await readBody(req)) as { reference?: string }).reference ?? "";
    } catch {
      reference = "";
    }
    if (paymentStub.failNextRefunds > 0) {
      paymentStub.failNextRefunds -= 1;
      json(500, { error: { message: "refund unavailable" } });
      return;
    }
    for (const entry of paymentStub.approved.values()) {
      if (entry.reference === reference) entry.status = "REFUNDED";
    }
    paymentStub.refundAttempts.set(reference, (paymentStub.refundAttempts.get(reference) ?? 0) + 1);
    json(200, { payment: { status: "REFUNDED", reference } });
    return;
  }

  if (req.method === "POST" && req.url === "/payments") {
    let body: { cardNumber?: string; orderId?: string } = {};
    try {
      body = JSON.parse(await readBody(req)) as { cardNumber?: string; orderId?: string };
    } catch {
      body = {};
    }
    const cardNumber = String(body.cardNumber ?? "").trim();
    const declined = cardNumber.endsWith("0000");
    const reference = "SIM-TEST-REF";

    if (body.orderId) {
      paymentStub.payAttempts.set(
        body.orderId,
        (paymentStub.payAttempts.get(body.orderId) ?? 0) + 1,
      );
      const existing = paymentStub.approved.get(body.orderId);
      if (!declined && existing) {
        json(201, { payment: { status: "APPROVED", reference: existing.reference } });
        return;
      }
    }

    if (declined) {
      json(201, { payment: { status: "DECLINED", reference } });
      return;
    }

    if (body.orderId) {
      paymentStub.approved.set(body.orderId, { reference, status: "APPROVED" });
    }

    // بطاقة فقدان الرد: تُسجَّل الدفعة ثم يُقطع الاتصال قبل الرد
    if (cardNumber === "4888888888888888") {
      setTimeout(() => res.destroy(), 10);
      return;
    }

    const respond = () => json(201, { payment: { status: "APPROVED", reference } });
    // بطاقة الدفع البطيء: تمنح اختبار السباق مع انتهاء المهلة نافذة حقيقية
    if (cardNumber === "4999999999999999") setTimeout(respond, 300);
    else respond();
    return;
  }

  res.statusCode = 404;
  res.end();
});

paymentServer.listen(Number(process.env.TEST_PAYMENT_PORT ?? 4004));
paymentServer.unref();
