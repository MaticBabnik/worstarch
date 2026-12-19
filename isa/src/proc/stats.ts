// Statistics over a packed encoding.

import type { Behavior } from "../isa/lib.ts";
import type { Row } from "./pack.ts";

export type PartStat = {
    /** "<paramName> <width>" */
    key: string;
    paramName: string;
    width: number;
    count: number;
    /** distinct LSB positions this field appears at (insertion order) */
    positions: number[];
    instructions: string[];
};

/** Where each operand field (by name + width) lands across all instructions. */
export function encodingParts(rows: Row[]): PartStat[] {
    const stats = new Map<string, PartStat>();

    for (const row of rows) {
        for (const part of row.enc) {
            if (!("paramName" in part)) continue;

            const key = `${part.paramName} ${part.width}`;
            let st = stats.get(key);
            if (!st) {
                st = {
                    key,
                    paramName: part.paramName,
                    width: part.width,
                    count: 0,
                    positions: [],
                    instructions: [],
                };
                stats.set(key, st);
            }

            st.count++;
            if (!st.positions.includes(part.lsbi)) st.positions.push(part.lsbi);
            const name = !row.free ? row.mnemonic : "!@#";
            if (!st.instructions.includes(name)) st.instructions.push(name);
        }
    }

    return [...stats.values()];
}

/** Distinct operand-type postfixes (".rr", ".ri", ...) in use. */
export function typePostfixes(rows: Row[]): string[] {
    const out: string[] = [];
    for (const row of rows) {
        if (row.free) continue;
        const pf = row.mnemonic.split(".")[1] ?? "<none>";
        if (!out.includes(pf)) out.push(pf);
    }
    return out;
}

/** Number of bits taken by the opcode prefix of a row. */
export function prefixBits(row: Row): number {
    return row.prefix.length;
}

/** Share of the whole encoding space a row occupies. */
export function spaceShare(row: Row): number {
    return 2 ** -row.prefix.length;
}

// ---------------------------------------------------------------------------
// Opcode-space breakdowns

export type UsedRow = Extract<Row, { free?: false }>;

export type BreakdownEntry = {
    key: string;
    /** number of instructions */
    count: number;
    /** share of the whole encoding space */
    share: number;
    instructions: string[];
};

export type Breakdown = {
    entries: BreakdownEntry[];
    /** share of the encoding space that is unallocated */
    free: number;
};

/** Groups allocated rows by `keyOf` and sums their share of the encoding space. */
export function breakdown(
    rows: Row[],
    keyOf: (row: UsedRow) => string,
    order?: string[],
): Breakdown {
    const map = new Map<string, BreakdownEntry>();
    let free = 0;
    for (const row of rows) {
        const share = spaceShare(row);
        if (row.free) {
            free += share;
            continue;
        }
        const key = keyOf(row);
        let e = map.get(key);
        if (!e) {
            e = { key, count: 0, share: 0, instructions: [] };
            map.set(key, e);
        }
        e.count++;
        e.share += share;
        e.instructions.push(row.mnemonic);
    }
    const entries = [...map.values()];
    if (order) {
        const idx = (k: string) => {
            const i = order.indexOf(k);
            return i < 0 ? order.length : i;
        };
        entries.sort((a, b) => idx(a.key) - idx(b.key) || b.share - a.share);
    } else {
        entries.sort((a, b) => b.share - a.share);
    }
    return { entries, free };
}

/** Ready-made axes for `breakdown`. */
export const AXES = {
    category: (r: UsedRow) => r.category ?? "uncategorized",
    format: (r: UsedRow) => r.mnemonic.split(".")[1] ?? "none",
    regOperands: (r: UsedRow) => {
        const n = r.args.filter((a) => a.kind === "reg").length;
        return `${n} reg${n === 1 ? "" : "s"}`;
    },
    immWidth: (r: UsedRow) => {
        const imm = r.args.filter((a) => a.kind === "imm");
        if (imm.length === 0) return "no imm";
        return `imm${Math.max(...imm.map((a) => a.size))}`;
    },
    prefixLength: (r: UsedRow) => `${r.prefix.length}-bit opcode`,
} satisfies Record<string, (r: UsedRow) => string>;

// ---------------------------------------------------------------------------
// What the bits are spent on

export type BitKind = "opcode" | "reg" | "imm" | "enum" | "unused" | "free";
export const BIT_KINDS: BitKind[] = ["opcode", "reg", "imm", "enum", "unused", "free"];

export type BitShare = Record<BitKind, number>;

const emptyShare = (): BitShare => ({ opcode: 0, reg: 0, imm: 0, enum: 0, unused: 0, free: 0 });

/** Bit kinds of one row, as counts of bits (sum = width). */
export function rowBits(row: Row, width: number): BitShare {
    const out = emptyShare();
    if (row.free) {
        out.free = width;
        return out;
    }
    let used = 0;
    for (const p of row.enc) {
        if ("paramName" in p) out[p.kind] += p.width;
        else if (p.string.startsWith("?")) out.unused += p.width;
        else out.opcode += p.width;
        used += p.width;
    }
    out.unused += width - used;
    return out;
}

/**
 * Fractions of bits by kind.
 * - `bySpace`: over every possible encoding (each row weighted by its share of
 *   the space): "of all 2^width words, what are the bits spent on".
 * - `perInstruction`: plain average over allocated instructions.
 */
export function bitShares(rows: Row[], width: number) {
    const bySpace = emptyShare();
    const perInstruction = emptyShare();
    const used = rows.filter((r) => !r.free);
    for (const row of rows) {
        const bits = rowBits(row, width);
        const w = spaceShare(row);
        for (const k of BIT_KINDS) bySpace[k] += (bits[k] / width) * w;
        if (!row.free)
            for (const k of BIT_KINDS) perInstruction[k] += bits[k] / width / used.length;
    }
    return { bySpace, perInstruction };
}

// ---------------------------------------------------------------------------
// Behaviour-derived views


export type Effects = {
    reads: string[];
    writes: string[];
    mem?: string;
    special: string[];
};

/** Reads/writes split out of a behaviour ("update" counts as both). */
export function effectsOf(b: Behavior | undefined): Effects | undefined {
    if (!b) return undefined;
    const reads: string[] = [];
    const writes: string[] = [];
    for (const [k, a] of Object.entries(b.regs)) {
        if (a === "read" || a === "update") reads.push(k);
        if (a === "set" || a === "update") writes.push(k);
    }
    return {
        reads,
        writes,
        mem: b.mem ? `${b.mem.dir === "read" ? "load" : "store"} ${b.mem.width}` : undefined,
        special: b.special,
    };
}

/**
 * Axes that need the instruction's behaviour. `isGpr(name)` says whether an
 * implicit register name lives in the general register file (e.g. sp = r15).
 */
export function behaviorAxes(isGpr: (name: string) => boolean) {
    const operandTags = (r: UsedRow) => new Set(r.args.filter((a) => a.kind === "reg").map((a) => a.tag));
    return {
        regfilePorts: (r: UsedRow) => {
            if (!r.behavior) return "unspecified";
            const ops = operandTags(r);
            let rd = 0;
            let wr = 0;
            for (const [k, a] of Object.entries(r.behavior.regs)) {
                if (!ops.has(k) && !isGpr(k)) continue;
                if (a === "read" || a === "update") rd++;
                if (a === "set" || a === "update") wr++;
            }
            return `${rd}R ${wr}W`;
        },
        memAccess: (r: UsedRow) =>
            !r.behavior ? "unspecified" : (effectsOf(r.behavior)!.mem ?? "no memory"),
        implicitState: (r: UsedRow) => {
            if (!r.behavior) return "unspecified";
            const ops = operandTags(r);
            const imp = Object.keys(r.behavior.regs).filter((k) => !ops.has(k)).sort();
            return imp.length ? imp.join(" ") : "none";
        },
        special: (r: UsedRow) =>
            !r.behavior ? "unspecified" : r.behavior.special.length ? r.behavior.special.join(" ") : "none",
    } satisfies Record<string, (r: UsedRow) => string>;
}
