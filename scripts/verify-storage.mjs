import { request as playwrightRequest } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createDemo, baseURL } from "./demo.mjs";
const request = await playwrightRequest.newContext({ baseURL });
try {
  const demo = await createDemo(request);
  const assetId = demo.board.snapshot.objects.find(
    (o) => o.type === "image",
  ).assetId;
  const response = await request.get("/api/v1/assets/" + assetId + "/content");
  if (!response.ok()) throw new Error("Lecture S3 impossible.");
  const checksum = createHash("sha256")
    .update(await response.body())
    .digest("hex");
  mkdirSync("artifacts", { recursive: true });
  const file = "artifacts/storage-checksum.json";
  if (process.argv[2] === "before") {
    writeFileSync(file, JSON.stringify({ assetId, checksum }));
    console.log("Empreinte du média enregistrée avant redémarrage.");
  } else {
    const previous = JSON.parse(readFileSync(file, "utf8"));
    if (previous.assetId !== assetId || previous.checksum !== checksum)
      throw new Error("Le média diffère après redémarrage.");
    writeFileSync(
      "docs/storage-verification.json",
      JSON.stringify(
        {
          verified: true,
          date: "2026-10-29",
          scenario:
            "Média privé identique (SHA-256) après redémarrage SeaweedFS avec volume persistant.",
        },
        null,
        2,
      ) + "\n",
    );
    console.log(
      "Persistance S3 vérifiée : octets identiques après redémarrage.",
    );
  }
} finally {
  await request.dispose();
}
