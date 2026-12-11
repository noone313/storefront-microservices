import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE_URL || "http://host.docker.internal:8080";
const EMAIL = __ENV.EMAIL || "test@example.com";
const PASSWORD = __ENV.PASSWORD || "Password123";
const PRODUCT_ID = __ENV.PRODUCT_ID || "c0000000-0000-4000-8000-000000000002";

export const options = {
  vus: 1,
  iterations: 1,
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<800"],
    checks: ["rate>0.99"],
  },
  tags: { test: "smoke" },
};

const json = { "Content-Type": "application/json" };

function login() {
  const res = http.post(
    `${BASE}/auth/login`,
    JSON.stringify({ email: EMAIL, password: PASSWORD }),
    { headers: json, tags: { name: "POST /auth/login" } },
  );
  check(res, { "login 200": (r) => r.status === 200 });
  return res.json("accessToken");
}

export function setup() {
  const token = login();
  if (!token) throw new Error("login failed");
  return { token };
}

export default function (data) {
  const auth = { Authorization: `Bearer ${data.token}` };

  const products = http.get(`${BASE}/products?limit=5`, {
    headers: auth,
    tags: { name: "GET /products" },
  });
  check(products, {
    "products 200": (r) => r.status === 200,
    "products payload": (r) => Array.isArray(r.json("products")),
  });

  // نبدأ بسلة نظيفة حتى يكون المسار محددًا
  http.del(`${BASE}/cart`, null, { headers: auth, tags: { name: "DELETE /cart" } });

  const add = http.post(
    `${BASE}/cart/items`,
    JSON.stringify({ productId: PRODUCT_ID, quantity: 1 }),
    { headers: { ...auth, ...json }, tags: { name: "POST /cart/items" } },
  );
  check(add, { "cart add 201": (r) => r.status === 201 });

  const checkout = http.post(
    `${BASE}/cart/checkout`,
    JSON.stringify({
      cardNumber: "4111111111111111",
      cardName: "k6 smoke",
      expiry: "12/30",
      cvv: "123",
    }),
    { headers: { ...auth, ...json }, tags: { name: "POST /cart/checkout" } },
  );
  check(checkout, {
    "checkout 201": (r) => r.status === 201,
    "order paid": (r) => r.json("order.status") === "PAID",
  });

  const orders = http.get(`${BASE}/orders?limit=1`, {
    headers: auth,
    tags: { name: "GET /orders" },
  });
  check(orders, { "orders 200": (r) => r.status === 200 });

  sleep(1);
}
