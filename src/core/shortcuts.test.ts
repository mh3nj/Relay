import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SHORTCUTS,
  bindingFromEvent,
  findShortcutConflicts,
  formatBinding,
  isTypingTarget,
  matchesBinding,
  mergeShortcuts,
  type ShortcutMap,
} from "./shortcuts";

describe("keyboard shortcuts engine", () => {
  it("matches default bindings by code and fallback key", () => {
    assert.equal(matchesBinding({ code: "Space", key: " " }, DEFAULT_SHORTCUTS.transmit), true);
    assert.equal(matchesBinding({ code: "Period", key: "." }, DEFAULT_SHORTCUTS.dot), true);
    assert.equal(matchesBinding({ code: "NumpadDecimal", key: "." }, DEFAULT_SHORTCUTS.dot), true);
    assert.equal(matchesBinding({ code: "ControlLeft", key: "Control", ctrlKey: true }, DEFAULT_SHORTCUTS.dotAlt), true);
    assert.equal(matchesBinding({ code: "ControlRight", key: "Control", ctrlKey: true }, DEFAULT_SHORTCUTS.dashAlt), true);
    assert.equal(matchesBinding({ code: "Minus", key: "-" }, DEFAULT_SHORTCUTS.dash), true);
    assert.equal(matchesBinding({ code: "KeyJ", key: "j" }, DEFAULT_SHORTCUTS.dot), false);
  });

  it("records custom key bindings including modifiers and solo modifiers", () => {
    const jBinding = bindingFromEvent({ code: "KeyJ", key: "j" });
    assert.equal(formatBinding(jBinding), "J");
    assert.equal(matchesBinding({ code: "KeyJ", key: "j" }, jBinding), true);
    assert.equal(matchesBinding({ code: "KeyJ", key: "j", ctrlKey: true }, jBinding), false);

    const chord = bindingFromEvent({ code: "KeyK", key: "k", shiftKey: true });
    assert.equal(formatBinding(chord), "Shift + K");
    assert.equal(matchesBinding({ code: "KeyK", key: "K", shiftKey: true }, chord), true);
    assert.equal(matchesBinding({ code: "KeyK", key: "k" }, chord), false);

    const soloShift = bindingFromEvent({ code: "ShiftLeft", key: "Shift", shiftKey: true });
    assert.equal(soloShift.shift, undefined);
    assert.equal(formatBinding(soloShift), "Left Shift");
  });

  it("detects conflicts between duplicate shortcuts and ignores unbound slots", () => {
    const map: ShortcutMap = {
      ...DEFAULT_SHORTCUTS,
      dot: { code: "KeyZ", key: "z" },
      dash: { code: "KeyZ", key: "z" },
      dotAlt: { code: "UNBOUND" },
      dashAlt: { code: "UNBOUND" },
    };
    const conflicts = findShortcutConflicts(map);
    assert.deepEqual(conflicts.dot, ["dash"]);
    assert.deepEqual(conflicts.dash, ["dot"]);
    assert.deepEqual(conflicts.dotAlt, []);
    assert.deepEqual(conflicts.dashAlt, []);
    assert.deepEqual(conflicts.transmit, []);
  });

  it("merges partial stored maps safely over defaults", () => {
    const merged = mergeShortcuts({ dot: { code: "KeyA", key: "a" } });
    assert.equal(merged.dot.code, "KeyA");
    assert.equal(merged.dash.code, DEFAULT_SHORTCUTS.dash.code);
    assert.equal(formatBinding({ code: "UNBOUND" }), "—");
  });

  it("identifies text entry targets so shortcuts do not steal typing", () => {
    assert.equal(isTypingTarget({ tagName: "INPUT" } as unknown as EventTarget), true);
    assert.equal(isTypingTarget({ tagName: "textarea" } as unknown as EventTarget), true);
    assert.equal(isTypingTarget({ tagName: "DIV", isContentEditable: true } as unknown as EventTarget), true);
    assert.equal(isTypingTarget({ tagName: "BUTTON" } as unknown as EventTarget), false);
    assert.equal(isTypingTarget(null), false);
  });
});
