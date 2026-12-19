// Prefix allocation: packs instructions into the opcode space by prefix length
// (Kraft check, shortest prefix first) and builds per-row bit layouts.

import type { Behavior, FieldKind, Layout, TArg, TInstruction } from "../isa/lib.ts";

export type { Layout };

export const bin = (n: bigint, len: number) =>
    len === 0 ? "" : n.toString(2).padStart(len, "0");

export type InstructionPart = {
    msbi: number;
    lsbi: number;
    width: number;
    string: string;
} & (
    | {
          paramName: string;
          kind: FieldKind;
      }
    | { prefixValue: number }
);

export type Row =
    | {
          free?: false;
          prefix: string;
          params: string;
          mnemonic: string;
          desc: string;
          category?: string;
          behavior?: Behavior;
          args: TArg[];
          enc: InstructionPart[];
      }
    | { free: true; prefix: string; enc: InstructionPart[] };

export type PackResult = {
    width: number;
    rows: Row[];
    /** fraction of the encoding space left unallocated */
    freeFraction: number;
};

export function makeEnc(
    prefix: bigint,
    prefixL: number,
    args: TArg[],
    instructionWidth: number,
): InstructionPart[] {
    const parts = [] as InstructionPart[];

    let top = instructionWidth - 1;

    parts.push({
        msbi: top,
        lsbi: top - prefixL + 1,
        width: prefixL,
        string: prefix.toString(2).padStart(prefixL, "0"),
        prefixValue: Number(prefix),
    });

    top -= prefixL;

    for (const arg of args) {
        let c = "?";

        if (arg.tag.startsWith("R") && arg.tag.length == 2) {
            c = arg.tag.charAt(1);
        } else {
            c = arg.tag.charAt(0);
        }

        parts.push({
            msbi: top,
            lsbi: top - arg.size + 1,
            width: arg.size,
            string: c.repeat(arg.size),
            paramName: arg.tag,
            kind: arg.kind,
        });
        top -= arg.size;
    }

    if (args.length == 0) {
        parts.push({
            msbi: top,
            lsbi: 0,
            width: top + 1,
            prefixValue: 0,
            string: "?".repeat(top + 1),
        });
    }

    return parts;
}

const blockValue = (p: string) => (p === "" ? 0 : parseInt(p, 2) / 2 ** p.length);

/**
 * Allocates opcodes:
 *  1. pinned instructions get their exact codes,
 *  2. everything else (single instructions and families) is placed shortest
 *     opcode first into the smallest free aligned block that fits, lowest
 *     address first (best-fit buddy allocation).
 */
export function packInstructions(
    instrs: TInstruction[],
    width: number,
    layout: Layout = {},
): PackResult {
    const opLen = new Map<string, number>();
    for (const i of instrs) {
        const argBits = i.args.reduce((s, a) => s + a.size, 0);
        const len = width - argBits;
        if (len < 1) throw new Error(`${i.name}: args use ${argBits} bits, no room for opcode`);
        if (opLen.has(i.name)) throw new Error(`duplicate mnemonic ${i.name}`);
        opLen.set(i.name, len);
    }
    const byName = new Map(instrs.map((i) => [i.name, i]));

    // Kraft check (exact, integer-scaled)
    const maxLen = Math.max(0, ...opLen.values());
    const used = [...opLen.values()].reduce((s, l) => s + (1n << BigInt(maxLen - l)), 0n);
    if (used > 1n << BigInt(maxLen)) {
        throw new Error(`Doesn't fit: Kraft sum = ${used}/${1n << BigInt(maxLen)} > 1`);
    }

    // free list of aligned blocks, as prefixes
    const free: string[] = [""];
    const take = (target: string, what: string) => {
        const idx = free.findIndex((b) => target.startsWith(b));
        if (idx < 0) throw new Error(`${what}: code ${target} overlaps an allocated block`);
        let b = free.splice(idx, 1)[0]!;
        while (b.length < target.length) {
            const next = target.slice(0, b.length + 1);
            free.push(b + (next.endsWith("0") ? "1" : "0"));
            b = next;
        }
    };

    const assigned = new Map<string, string>();

    // 1. pins
    for (const [name, code] of Object.entries(layout.pins ?? {})) {
        const len = opLen.get(name);
        if (len === undefined) throw new Error(`pin for unknown instruction ${name}`);
        if (!/^[01]+$/.test(code) || code.length !== len)
            throw new Error(`pin ${name}=${code}: needs exactly ${len} opcode bits`);
        take(code, name);
        assigned.set(name, code);
    }

    // 2. units: families + remaining singles, in definition order
    type Unit = { names: string[]; len: number; slotBits: number };
    const units: Unit[] = [];
    const inFamily = new Set<string>();
    for (const fam of layout.families ?? []) {
        const lens = new Set(fam.map((n) => opLen.get(n)));
        if (lens.has(undefined)) throw new Error(`family ${fam.join(",")}: unknown instruction`);
        if (lens.size !== 1) throw new Error(`family ${fam.join(",")}: members need equal opcode length`);
        for (const n of fam) {
            if (assigned.has(n) || inFamily.has(n)) throw new Error(`${n} is pinned or in two families`);
            inFamily.add(n);
        }
        const slotBits = Math.ceil(Math.log2(fam.length));
        const len = [...lens][0]! - slotBits;
        if (len < 0) throw new Error(`family ${fam.join(",")} is too large`);
        units.push({ names: fam, len, slotBits });
    }
    for (const i of instrs) {
        if (!assigned.has(i.name) && !inFamily.has(i.name))
            units.push({ names: [i.name], len: opLen.get(i.name)!, slotBits: 0 });
    }
    units.sort((a, b) => a.len - b.len); // stable: keeps definition order per length

    for (const u of units) {
        const fits = free
            .filter((b) => b.length <= u.len)
            .sort((a, b) => b.length - a.length || blockValue(a) - blockValue(b));
        const block = fits[0];
        if (block === undefined) throw new Error(`no room for ${u.names.join(",")}`);
        const base = block + "0".repeat(u.len - block.length);
        take(base, u.names.join(","));
        u.names.forEach((n, k) => {
            assigned.set(n, base + bin(BigInt(k), u.slotBits));
        });
        // unused slots of a non-power-of-two family go back to the free list
        for (let k = u.names.length; k < 1 << u.slotBits; k++) free.push(base + bin(BigInt(k), u.slotBits));
    }

    // rows, ordered by code
    const rows: Row[] = [];
    for (const [name, prefix] of assigned) {
        const i = byName.get(name)!;
        rows.push({
            prefix,
            params: i.args.map((a) => `<${a.tag}:${a.size}>`).join(" ").trim(),
            desc: i.description ?? "",
            mnemonic: i.name,
            category: i.category,
            behavior: i.behavior,
            args: i.args,
            enc: makeEnc(prefix === "" ? 0n : BigInt("0b" + prefix), prefix.length, i.args, width),
        });
    }
    for (const prefix of free) {
        rows.push({
            prefix,
            free: true,
            enc: makeEnc(prefix === "" ? 0n : BigInt("0b" + prefix), prefix.length, [], width),
        });
    }
    rows.sort((a, b) => blockValue(a.prefix) - blockValue(b.prefix));

    const freeFraction = free.reduce((s, p) => s + 2 ** -p.length, 0);
    return { width, rows, freeFraction };
}
