import { readFileSync } from "node:fs";

export const catalog = JSON.parse(
  readFileSync(new URL("../public/data/catalog.json", import.meta.url), "utf8"),
);
