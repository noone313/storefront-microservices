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

const productServer = createServer((req, res) => {
  const match = req.method === "GET" ? /^\/products\/([^/]+)$/.exec(req.url ?? "") : null;
  res.setHeader("Content-Type", "application/json");
  if (match && match[1] === stubProduct.id) {
    res.end(JSON.stringify({ product: stubProduct }));
    return;
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ error: { message: "Product not found" } }));
});

productServer.listen(Number(process.env.TEST_PRODUCT_PORT ?? 4002));
productServer.unref();

// خدمة دفع وهمية تحاكي بوابة الدفع أثناء الاختبار
const paymentServer = createServer((req, res) => {
  if (req.method === "POST" && req.url === "/payments") {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      let body: { cardNumber?: string } = {};
      try {
        body = raw ? (JSON.parse(raw) as { cardNumber?: string }) : {};
      } catch {
        body = {};
      }
      const declined = String(body.cardNumber ?? "").trim().endsWith("0000");
      res.statusCode = 201;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          payment: {
            id: "11111111-1111-4111-8111-111111111111",
            status: declined ? "DECLINED" : "APPROVED",
            reference: "SIM-TEST-REF",
          },
        }),
      );
    });
    return;
  }
  res.statusCode = 404;
  res.end();
});

paymentServer.listen(Number(process.env.TEST_PAYMENT_PORT ?? 4004));
paymentServer.unref();
