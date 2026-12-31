import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CHAR_TO_IMAGE, LIGHT_CHAR_TO_IMAGE, getCharImageSrc } from "./charImages";

test("getCharImageSrc maps dark and light character illustrations cleanly", () => {
  assert.equal(getCharImageSrc("k", false), "/map/dark-36.png");
  assert.equal(getCharImageSrc("K", true), "/map/light-36.png");
  assert.equal(getCharImageSrc("2", false), "/map/dark-18.png");
  assert.equal(getCharImageSrc("2", true), "/map/light-13.png");
  assert.equal(getCharImageSrc("§", false), null);
});

test("all mapped character illustration files exist in public/map", () => {
  const mapDir = path.resolve("public/map");
  for (const [char, id] of Object.entries(CHAR_TO_IMAGE)) {
    const file = path.join(mapDir, `dark-${id}.png`);
    assert.ok(fs.existsSync(file), `Missing dark image for '${char}': ${file}`);
  }
  for (const [char, id] of Object.entries(LIGHT_CHAR_TO_IMAGE)) {
    const file = path.join(mapDir, `light-${id}.png`);
    assert.ok(fs.existsSync(file), `Missing light image for '${char}': ${file}`);
  }
});
