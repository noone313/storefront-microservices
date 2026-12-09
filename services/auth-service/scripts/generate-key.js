const { generateKeyPairSync } = require("node:crypto");

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

// نطبعه base64 بسطر واحد عشان يصلح لملفات .env و Docker
console.log(`JWT_PRIVATE_KEY_BASE64=${Buffer.from(privateKey).toString("base64")}`);