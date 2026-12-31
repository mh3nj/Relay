import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PALETTES, LIGHT_THEMES } from "./palettes";
import { MH3NJ_THEME_META } from "./mh3njPalettes";

describe("Theme palette system", () => {
  it("contains all 8 core Relay themes and all 34 Mh3nj themes (42 total)", () => {
    const names = Object.keys(PALETTES);
    assert.equal(names.length, 42);
    assert.equal(MH3NJ_THEME_META.length, 34);
  });

  it("assigns valid 6-digit hex colors to all required tokens", () => {
    const hexRe = /^#[0-9a-fA-F]{6}$/;
    for (const [name, palette] of Object.entries(PALETTES)) {
      for (const [token, val] of Object.entries(palette)) {
        assert.match(val, hexRe, `Theme ${name}.${token} = "${val}" is not valid 6-digit hex`);
      }
    }
  });

  it("marks every Mh3nj Light palette in LIGHT_THEMES", () => {
    for (const meta of MH3NJ_THEME_META) {
      if (meta.isLight) {
        assert.ok(LIGHT_THEMES.has(meta.id), `${meta.id} should be marked in LIGHT_THEMES`);
      }
    }
  });
});
