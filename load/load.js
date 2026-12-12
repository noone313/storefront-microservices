import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE_URL || "http://host.docker.internal:8080";
const EMAIL = __ENV.EMAIL || "test@example.com";
const PASSWORD = __ENV.PASSWORD || "Password123";
const PRODUCT_ID = __ENV.PRODUCT_ID || "e2e00000-0000-4000-8000-000000000001";
const JSON_HEADERS = { "Content-Type": "application/json" };

export const options = {
  scenarios: {
    load: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "30s", target: 20 },
        { duration: "2m", target: 20 },
        { duration: "30s", target: 0 },
      ],
      gracefulRampDown: "10s",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<1000", "p(99)<2000"],
    checks: ["rate>0.99"],
  },
  tags: { test: "load" },
};

export function setup() {
  const res = http.post(
    `${BASE}/auth/login`,
    JSON.stringify({ email: EMAIL, password: PASSWORD }),
    { headers: JSON_HEADERS, tags: { name: "POST /auth/login" } },
  );
  check(res, { "login 200": (r) => r.status === 200 });
  const token = res.json("accessToken");
  if (!token) throw new Error("login failed");
  return { token };
}

// كل دورة طلب مستقل ثم دفع فوري؛ بلا مفتاح idempotency وبلا سلة مشتركة
export default function (data) {
  const auth = { Authorization: `Bearer ${data.token}` };

  const created = http.post(
    `${BASE}/orders`,
    JSON.stringify({ items: [{ productId: PRODUCT_ID, quantity: 1 }] }),
    {
      headers: { ...auth, ...JSON_HEADERS },
      tags: { name: "POST /orders" },
    },
  );
  check(created, { "order created": (r) => r.status === 201 });
  if (created.status !== 201) {
    sleep(0.2);
    return;
  }

  const orderId = created.json("order.id");
  const paid = http.post(
    `${BASE}/orders/${orderId}/pay`,
    JSON.stringify({
      cardNumber: "4111111111111111",
      cardName: "k6 load",
      expiry: "12/30",
      cvv: "123",
    }),
    {
      headers: { ...auth, ...JSON_HEADERS },
      tags: { name: "POST /orders/:id/pay" },
    },
  );
  check(paid, {
    "order paid": (r) => r.status === 200 && r.json("order.status") === "PAID",
  });

  sleep(1);
}
