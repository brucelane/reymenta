// The patch side of the Strudel mix (split out of strudelMix.ts on 2026-12-05 so reymenta can copy it: no React,
// no store, `pnpm sync-core` there). The parts are the arguments of the patch's last line-starting `stack(...)`;
// the levels are a `mix({ ... }, { mute: [...], solo: [...] })` line above it. Pure (tested in test/unit.test.ts).

export interface MixParts {
  /** one name per stack() argument: the identifier, else "part <n>" */
  names: string[];
  /** where "stack(" starts in the code */
  at: number;
}

const IDENT = /^[A-Za-z_$][\w$]*$/;

// the index of the ")" closing the "(" at `open`, skipping strings and comments (-1 if none)
function closingParen(code: string, open: number): number {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    const c = code[i];
    if (c === "/" && code[i + 1] === "/") {
      const nl = code.indexOf("\n", i);
      if (nl < 0) return -1;
      i = nl;
      continue;
    }
    if (c === "/" && code[i + 1] === "*") {
      const end = code.indexOf("*/", i + 2);
      if (end < 0) return -1;
      i = end + 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < code.length && code[j] !== c) j += code[j] === "\\" ? 2 : 1;
      i = j;
      continue;
    }
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// the bracket depth at `pos` (strings and comments skipped)
function depthAt(code: string, pos: number): number {
  let depth = 0;
  for (let i = 0; i < pos; i++) {
    const c = code[i];
    if (c === "/" && code[i + 1] === "/") {
      const nl = code.indexOf("\n", i);
      if (nl < 0 || nl >= pos) return depth;
      i = nl;
      continue;
    }
    if (c === "/" && code[i + 1] === "*") {
      const end = code.indexOf("*/", i + 2);
      if (end < 0 || end >= pos) return -1; // inside a comment
      i = end + 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < code.length && code[j] !== c) j += code[j] === "\\" ? 2 : 1;
      if (j >= pos) return -1; // inside a string
      i = j;
      continue;
    }
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
  }
  return depth;
}

// the top-level arguments between "(" at `open` and its ")" at `close`
function splitArgs(code: string, open: number, close: number): string[] {
  const args: string[] = [];
  let depth = 0;
  let start = open + 1;
  for (let i = open + 1; i < close; i++) {
    const c = code[i];
    if (c === "/" && code[i + 1] === "/") {
      const nl = code.indexOf("\n", i);
      i = nl < 0 ? close : nl;
      continue;
    }
    if (c === "/" && code[i + 1] === "*") {
      const end = code.indexOf("*/", i + 2);
      i = end < 0 ? close : end + 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < close && code[j] !== c) j += code[j] === "\\" ? 2 : 1;
      i = j;
      continue;
    }
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
    else if (c === "," && depth === 0) {
      args.push(code.slice(start, i));
      start = i + 1;
    }
  }
  args.push(code.slice(start, close));
  // comments out, a trailing comma's empty argument dropped
  return args.map((a) => a.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "").trim()).filter((a) => a.length > 0);
}

/** The parts of the patch's last line-starting `stack(`, or null (no such call, or a single part). */
export function parseMixParts(code: string): MixParts | null {
  const re = /(^|\n)[ \t]*stack\(/g;
  const starts: number[] = [];
  for (let m = re.exec(code); m; m = re.exec(code)) starts.push(m.index + m[0].length - "stack(".length);
  // the last one outside any bracket (a stack() nested in the final one doesn't count)
  let last = -1;
  for (let k = starts.length - 1; k >= 0 && last < 0; k--) if (depthAt(code, starts[k]) === 0) last = starts[k];
  if (last < 0) return null;
  const open = last + "stack".length;
  const close = closingParen(code, open);
  if (close < 0) return null;
  const args = splitArgs(code, open, close);
  if (args.length < 2) return null;
  const seen = new Set<string>();
  const names = args.map((a, i) => {
    let name = IDENT.test(a) ? a : `part ${i + 1}`;
    // no quote in a name: it goes into the evaluated code as a single-quoted string (mixPrelude)
    for (let k = 2; seen.has(name); k++) name = `${IDENT.test(a) ? a : `part ${i + 1}`} ${k}`;
    seen.add(name);
    return name;
  });
  return { names, at: last };
}

/**
 * The code with its last stack(...) going through the mix, or null when it has no parts.
 * `code`: the same text with that `stack(` renamed `mixSt(` (same length, so every position in it, which the
 * playing-note boxes use, stays where it was); `prelude`: a line to evaluate before it, giving mixSt the parts'
 * names. Single-quoted on purpose: Strudel's transpiler turns every double-quoted string into a pattern.
 */
export function applyMix(code: string): { code: string; prelude: string; names: string[] } | null {
  const parts = parseMixParts(code);
  if (!parts) return null;
  return {
    code: `${code.slice(0, parts.at)}mixSt(${code.slice(parts.at + "stack(".length)}`,
    prelude: `mixNames([${parts.names.map((n) => `'${n}'`).join(", ")}])\n`,
    names: parts.names,
  };
}


export const MIX_MAX = 1.5;

export interface MixValues {
  levels: Record<string, number>;
  muted: Record<string, boolean>;
  solo: Record<string, boolean>;
}

// The levels live in the patch itself (2026-12-05, the user: "the mix sliders value should reflect in strudel code, also
// can be saved with the track"): a line `mix({ bass: 0.8, 'part 2': 1.2 }, { mute: ['gtr'], solo: ['bd'] })` above the
// last stack(...). `mix` is a no-op in Strudel's scope (strudelEngine.ts); the sliders read it from the code and write
// it back (no line = every part at 100 %). Single quotes on purpose: double-quoted strings become patterns in Strudel.
const MIX_LINE = /^[ \t]*mix\((.*)\)[ \t;]*(?=\r?$)/m;
const EMPTY: MixValues = { levels: {}, muted: {}, solo: {} };
export const EMPTY_MIX: MixValues = EMPTY;

/** The values of the code's mix(...) line (none, or one that doesn't parse: every part at 100 %). */
export function readMixLine(code: string): MixValues {
  const m = MIX_LINE.exec(code);
  if (!m) return EMPTY;
  try {
    const json = m[1]
      .replace(/'([^'\\]*)'/g, (_x, t: string) => JSON.stringify(t))
      .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":')
      .replace(/([:[,]\s*)(-?)\.(\d)/g, "$1$20.$3");
    const [levels, opts] = JSON.parse(`[${json}]`) as [Record<string, unknown>?, { mute?: unknown[]; solo?: unknown[] }?];
    const out: MixValues = { levels: {}, muted: {}, solo: {} };
    for (const [k, v] of Object.entries(levels ?? {}))
      if (typeof v === "number" && isFinite(v)) out.levels[k] = Math.max(0, Math.min(MIX_MAX, v));
    for (const k of opts?.mute ?? []) out.muted[String(k)] = true;
    for (const k of opts?.solo ?? []) out.solo[String(k)] = true;
    return out;
  } catch {
    return EMPTY;
  }
}

const key = (n: string) => (IDENT.test(n) ? n : `'${n.replace(/['\\]/g, "")}'`);
const round = (v: number) => Math.round(v * 100) / 100;

/** The mix(...) line for these values, "" when every part is at 100 % with no mute or solo. */
export function mixLineText(v: MixValues): string {
  const levels = Object.entries(v.levels).filter(([, l]) => round(l) !== 1);
  const muted = Object.keys(v.muted).filter((k) => v.muted[k]);
  const solo = Object.keys(v.solo).filter((k) => v.solo[k]);
  if (!levels.length && !muted.length && !solo.length) return "";
  const opts = [
    muted.length ? `mute: [${muted.map((k) => `'${k.replace(/['\\]/g, "")}'`).join(", ")}]` : "",
    solo.length ? `solo: [${solo.map((k) => `'${k.replace(/['\\]/g, "")}'`).join(", ")}]` : "",
  ].filter(Boolean);
  return `mix({ ${levels.map(([k, l]) => `${key(k)}: ${round(l)}`).join(", ")} }${opts.length ? `, { ${opts.join(", ")} }` : ""})`;
}

/** The code with its mix line replaced, added above the last stack( or removed (all at 100 %). */
export function withMixLine(code: string, v: MixValues): string {
  const line = mixLineText(v);
  const m = MIX_LINE.exec(code);
  if (m) {
    const end = m.index + m[0].length;
    if (line) return code.slice(0, m.index) + line + code.slice(end);
    // the line and its line break
    return code.slice(0, m.index) + code.slice(code[end] === "\r" ? end + 2 : code[end] === "\n" ? end + 1 : end);
  }
  if (!line) return code;
  const parts = parseMixParts(code);
  if (!parts) return code;
  const lineStart = code.lastIndexOf("\n", parts.at - 1) + 1;
  const eol = code.includes("\r\n") ? "\r\n" : "\n";
  return code.slice(0, lineStart) + line + eol + code.slice(lineStart);
}

const same = (a: MixValues, b: MixValues) => mixLineText(a) === mixLineText(b);
export const sameMix = same;

/** What a part plays at with these values: its level (1 when absent), 0 when muted or another part is soloed. */
export function mixGainOf(v: MixValues, name: string): number {
  if (v.muted[name]) return 0;
  if (Object.values(v.solo).some(Boolean) && !v.solo[name]) return 0;
  return v.levels[name] ?? 1;
}
