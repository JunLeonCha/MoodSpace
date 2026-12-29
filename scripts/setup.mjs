import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";
if (existsSync(".env")) {
  console.log(".env existe déjà, conservé.");
  process.exit(0);
}
const secret = () => randomBytes(32).toString("hex");
writeFileSync(
  ".env",
  `POSTGRES_PASSWORD=${secret()}\nSECRET_KEY_BASE=${secret()}${secret()}\nS3_ACCESS_KEY_ID=moodspace-${randomBytes(8).toString("hex")}\nS3_SECRET_ACCESS_KEY=${secret()}\nPHX_HOST=localhost\nAPP_PORT=8088\n`,
);
console.log(
  ".env créé avec des secrets aléatoires. Lancez docker compose up --build -d.",
);
