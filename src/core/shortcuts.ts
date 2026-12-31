import { kvGet, kvSet } from "./db";

export type ShortcutAction =
  | "transmit"
  | "dot"
  | "dotAlt"
  | "dash"
  | "dashAlt"
  | "letterSpace"
  | "wordSpace"
  | "backspace";

export interface ShortcutBinding {
  /** KeyboardEvent.code (e.g. "Space", "KeyJ", "ControlLeft", "Period", "Minus") */
  code: string;
  /** Optional KeyboardEvent.key fallback for layout-dependent punctuation (e.g. ".", "-", "/") */
  key?: string;
  /** Optional modifier flags */
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
  meta?: boolean;
}

export type ShortcutMap = Record<ShortcutAction, ShortcutBinding>;

export interface ShortcutActionMeta {
  id: ShortcutAction;
  labelKey: string;
  contextKey: string;
  /** True for hold-to-transmit straight-key action */
  isHold?: boolean;
}

export const SHORTCUT_ACTIONS: ShortcutActionMeta[] = [
  { id: "transmit", labelKey: "settings.shortcuts.actions.transmit", contextKey: "settings.shortcuts.contexts.keyer", isHold: true },
  { id: "dot", labelKey: "settings.shortcuts.actions.dot", contextKey: "settings.shortcuts.contexts.allInput" },
  { id: "dotAlt", labelKey: "settings.shortcuts.actions.dotAlt", contextKey: "settings.shortcuts.contexts.allInput" },
  { id: "dash", labelKey: "settings.shortcuts.actions.dash", contextKey: "settings.shortcuts.contexts.allInput" },
  { id: "dashAlt", labelKey: "settings.shortcuts.actions.dashAlt", contextKey: "settings.shortcuts.contexts.allInput" },
  { id: "letterSpace", labelKey: "settings.shortcuts.actions.letterSpace", contextKey: "settings.shortcuts.contexts.relay" },
  { id: "wordSpace", labelKey: "settings.shortcuts.actions.wordSpace", contextKey: "settings.shortcuts.contexts.relay" },
  { id: "backspace", labelKey: "settings.shortcuts.actions.backspace", contextKey: "settings.shortcuts.contexts.editing" },
];

export const DEFAULT_SHORTCUTS: ShortcutMap = {
  transmit: { code: "Space", key: " " },
  dot: { code: "Period", key: "." },
  dotAlt: { code: "ControlLeft" },
  dash: { code: "Minus", key: "-" },
  dashAlt: { code: "ControlRight" },
  letterSpace: { code: "Comma", key: "," },
  wordSpace: { code: "Slash", key: "/" },
  backspace: { code: "Backspace", key: "Backspace" },
};

const SHORTCUTS_KEY = "keyboardShortcuts";

export function isModifierCode(code: string): boolean {
  return (
    code === "ControlLeft" ||
    code === "ControlRight" ||
    code === "ShiftLeft" ||
    code === "ShiftRight" ||
    code === "AltLeft" ||
    code === "AltRight" ||
    code === "MetaLeft" ||
    code === "MetaRight"
  );
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = el.tagName?.toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(el.isContentEditable);
}

export interface KeyEventLike {
  code: string;
  key: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
}

/**
 * Convert a KeyboardEvent into a persistable ShortcutBinding.
 * Modifier keys bound alone (like Left Ctrl / Right Ctrl) keep no extra modifier flags.
 */
export function bindingFromEvent(e: KeyEventLike): ShortcutBinding {
  const soloModifier = isModifierCode(e.code);
  const binding: ShortcutBinding = {
    code: e.code || e.key,
  };
  if (e.key && e.key !== "Unidentified" && e.key.length <= 12) {
    binding.key = e.key;
  }
  if (!soloModifier) {
    if (e.ctrlKey) binding.ctrl = true;
    if (e.altKey) binding.alt = true;
    if (e.shiftKey) binding.shift = true;
    if (e.metaKey) binding.meta = true;
  }
  return binding;
}

/**
 * Returns true if the given KeyboardEvent matches the binding.
 * Handles solo modifier keys cleanly and supports layout-dependent punctuation via `key`.
 */
export function matchesBinding(e: KeyEventLike, binding: ShortcutBinding | null | undefined): boolean {
  if (!binding || !binding.code) return false;
  if (binding.code === "UNBOUND") return false;

  const soloModifier = isModifierCode(binding.code);
  if (!soloModifier) {
    if (Boolean(e.ctrlKey) !== Boolean(binding.ctrl)) return false;
    if (Boolean(e.altKey) !== Boolean(binding.alt)) return false;
    if (Boolean(e.shiftKey) !== Boolean(binding.shift)) return false;
    if (Boolean(e.metaKey) !== Boolean(binding.meta)) return false;
  }

  if (e.code && e.code === binding.code) return true;
  if (binding.key && e.key && e.key.toLowerCase() === binding.key.toLowerCase()) return true;
  return false;
}

export function bindingSignature(binding: ShortcutBinding | null | undefined): string {
  if (!binding || !binding.code || binding.code === "UNBOUND") return "";
  const parts: string[] = [];
  if (binding.ctrl) parts.push("ctrl");
  if (binding.alt) parts.push("alt");
  if (binding.shift) parts.push("shift");
  if (binding.meta) parts.push("meta");
  parts.push(binding.code.toLowerCase());
  return parts.join("+");
}

const FRIENDLY_CODES: Record<string, string> = {
  Space: "Space",
  ControlLeft: "Left Ctrl",
  ControlRight: "Right Ctrl",
  ShiftLeft: "Left Shift",
  ShiftRight: "Right Shift",
  AltLeft: "Left Alt",
  AltRight: "Right Alt",
  MetaLeft: "Left Meta",
  MetaRight: "Right Meta",
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Backspace: "Backspace",
  Enter: "Enter",
  Tab: "Tab",
  Escape: "Esc",
  Delete: "Del",
  Period: ".",
  Comma: ",",
  Minus: "-",
  Equal: "=",
  Slash: "/",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Backquote: "`",
};

export function formatBinding(binding: ShortcutBinding | null | undefined): string {
  if (!binding || !binding.code || binding.code === "UNBOUND") return "—";
  const parts: string[] = [];
  if (binding.ctrl) parts.push("Ctrl");
  if (binding.alt) parts.push("Alt");
  if (binding.shift) parts.push("Shift");
  if (binding.meta) parts.push("Meta");

  let keyLabel = FRIENDLY_CODES[binding.code];
  if (!keyLabel) {
    if (binding.code.startsWith("Key")) keyLabel = binding.code.slice(3);
    else if (binding.code.startsWith("Digit")) keyLabel = binding.code.slice(5);
    else if (binding.code.startsWith("Numpad")) keyLabel = `Num ${binding.code.slice(6)}`;
    else if (binding.key && binding.key.length === 1) keyLabel = binding.key.toUpperCase();
    else keyLabel = binding.code;
  }
  parts.push(keyLabel);
  return parts.join(" + ");
}

/**
 * Find any other action sharing the exact same binding signature.
 */
export function findShortcutConflicts(map: ShortcutMap): Record<ShortcutAction, ShortcutAction[]> {
  const conflicts = {} as Record<ShortcutAction, ShortcutAction[]>;
  const sigToActions = new Map<string, ShortcutAction[]>();

  for (const meta of SHORTCUT_ACTIONS) {
    conflicts[meta.id] = [];
    const sig = bindingSignature(map[meta.id]);
    if (!sig) continue;
    const list = sigToActions.get(sig) ?? [];
    list.push(meta.id);
    sigToActions.set(sig, list);
  }

  for (const actions of sigToActions.values()) {
    if (actions.length < 2) continue;
    for (const a of actions) {
      conflicts[a] = actions.filter((other) => other !== a);
    }
  }

  return conflicts;
}

export function mergeShortcuts(raw: Partial<Record<string, unknown>> | null | undefined): ShortcutMap {
  const result: ShortcutMap = { ...DEFAULT_SHORTCUTS };
  if (!raw || typeof raw !== "object") return result;

  for (const meta of SHORTCUT_ACTIONS) {
    const candidate = raw[meta.id];
    if (candidate && typeof candidate === "object") {
      const c = candidate as Partial<ShortcutBinding>;
      if (typeof c.code === "string" && c.code.length > 0) {
        result[meta.id] = {
          code: c.code,
          ...(typeof c.key === "string" ? { key: c.key } : {}),
          ...(c.ctrl ? { ctrl: true } : {}),
          ...(c.alt ? { alt: true } : {}),
          ...(c.shift ? { shift: true } : {}),
          ...(c.meta ? { meta: true } : {}),
        };
      }
    }
  }
  return result;
}

export async function getShortcuts(): Promise<ShortcutMap> {
  const stored = await kvGet<Partial<ShortcutMap>>(SHORTCUTS_KEY);
  return mergeShortcuts(stored);
}

export async function setShortcuts(map: ShortcutMap): Promise<void> {
  await kvSet(SHORTCUTS_KEY, map);
}
