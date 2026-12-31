import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REQUIRED_LOCALES = ["en", "fa", "de", "ko", "zh", "ja", "ar", "es", "fr", "ru", "tr"] as const;

function flattenKeys(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      Object.assign(out, flattenKeys(value as Record<string, unknown>, next));
    } else {
      out[next] = String(value ?? "");
    }
  }
  return out;
}

describe("i18n locale parity", () => {
  const localesDir = path.resolve(process.cwd(), "src/i18n/locales");
  const enJson = JSON.parse(fs.readFileSync(path.join(localesDir, "en.json"), "utf8")) as Record<string, unknown>;
  const enKeys = flattenKeys(enJson);

  it("includes all 7 primary requested locales plus supporting locales with zero missing keys", () => {
    for (const code of REQUIRED_LOCALES) {
      const filePath = path.join(localesDir, `${code}.json`);
      assert.ok(fs.existsSync(filePath), `Missing locale file ${code}.json`);
      const data = JSON.parse(fs.readFileSync(filePath, "utf8")) as Record<string, unknown>;
      const flat = flattenKeys(data);

      for (const key of Object.keys(enKeys)) {
        assert.ok(key in flat, `Locale ${code} is missing key "${key}"`);
        assert.ok(flat[key].trim().length > 0, `Locale ${code} has empty translation for "${key}"`);
      }
    }
  });

  it("includes full attribution credit keys in English and target languages", () => {
    for (const code of ["en", "fa", "de", "ko", "zh", "ja", "ar"]) {
      const data = JSON.parse(fs.readFileSync(path.join(localesDir, `${code}.json`), "utf8")) as Record<string, unknown>;
      const flat = flattenKeys(data);
      assert.ok("settings.sections.about" in flat, `${code} missing settings.sections.about`);
      assert.ok("settings.about.developedBy" in flat, `${code} missing settings.about.developedBy`);
      assert.ok(flat["settings.about.developedBy"].includes("mh3n.com"), `${code} credit missing mh3n.com`);
      assert.ok(flat["settings.about.developedBy"].includes("dahgan.com"), `${code} credit missing dahgan.com`);
      assert.ok(flat["settings.about.developedBy"].includes("parsegan.com"), `${code} credit missing parsegan.com`);
    }
  });
});
