import fs from "node:fs";
import path from "node:path";

const enPath = path.join(process.cwd(), "src", "messages", "en.json");
const hiPath = path.join(process.cwd(), "src", "messages", "hi.json");

function flattenKeys(obj, prefix = "") {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

const en = JSON.parse(fs.readFileSync(enPath, "utf8"));
const hi = JSON.parse(fs.readFileSync(hiPath, "utf8"));

const enKeys = flattenKeys(en);
const hiKeys = flattenKeys(hi);

const missingInHi = enKeys.filter((k) => !hiKeys.includes(k));
const missingInEn = hiKeys.filter((k) => !enKeys.includes(k));

if (missingInHi.length || missingInEn.length) {
  console.error("i18n key mismatch found!");
  if (missingInHi.length) console.error("Missing in hi.json:", missingInHi);
  if (missingInEn.length) console.error("Missing in en.json:", missingInEn);
  process.exit(1);
}

console.log(`i18n check passed: ${enKeys.length} keys match in en.json and hi.json.`);
