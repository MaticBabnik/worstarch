// Plain-text renderers (used by the CLI).

import type { TRegister } from "../isa/lib.ts";
import type { Row } from "./pack.ts";
import type { BitShare, Breakdown, PartStat } from "./stats.ts";
import { BIT_KINDS } from "./stats.ts";

export function formatRegisters(registers: Record<string, TRegister>): string {
    return Object.values(registers)
        .map(
            (x) =>
                `${x.names.join(",").padEnd(15)} ${typeof x.index === "number" ? `Regfile @ ${x.index}` : "<special>"}`,
        )
        .join("\n");
}

export function formatInstructionTable(rows: Row[]): string {
    const prew = Math.max(...rows.map((r) => r.prefix.length));
    const parw = Math.max(...rows.map((r) => (r.free ? 0 : r.params.length)));
    const mnew = Math.max(...rows.map((r) => (r.free ? 0 : r.mnemonic.length)));

    return rows
        .map((r) =>
            r.free
                ? `${r.prefix} free`
                : `${r.prefix.padEnd(prew)} ${r.params.padEnd(parw)} : ${r.mnemonic.padEnd(mnew)} ${r.desc}`,
        )
        .join("\n");
}

/** Bit string of a row, padded to `width` with '.' */
export function encodingString(row: Row, width: number): string {
    return row.enc.map((p) => p.string).join("").padEnd(width, ".");
}

export function formatEncodingTable(rows: Row[], width: number): string {
    return rows
        .map((row) => {
            const name = row.free ? "free" : row.mnemonic;
            const str = encodingString(row, width);
            const nibbles: string[] = [];
            for (let i = 0; i < width; i += 4) nibbles.push(str.substring(i, i + 4));
            return `${nibbles.join(" ")} ${name}`;
        })
        .join("\n");
}

export function formatParts(parts: PartStat[]): string {
    return parts
        .map(
            (v) =>
                `${v.key.padEnd(10)} : N=${v.count} Pos=[${v.positions.join(",")}] Instr=[${v.instructions.join(",")}]`,
        )
        .join("\n");
}


const pct = (x: number) => `${(x * 100).toFixed(1)}%`.padStart(6);

export function formatBreakdown(b: Breakdown): string {
    const kw = Math.max(4, ...b.entries.map((e) => e.key.length));
    const lines = b.entries.map(
        (e) => `${e.key.padEnd(kw)} ${pct(e.share)}  n=${String(e.count).padStart(2)}  ${e.instructions.join(" ")}`,
    );
    lines.push(`${"free".padEnd(kw)} ${pct(b.free)}`);
    return lines.join("\n");
}

export function formatBitShares(bits: { bySpace: BitShare; perInstruction: BitShare }): string {
    const lines = [`${"".padEnd(8)} ${"space".padStart(6)} ${"instr".padStart(6)}`];
    for (const k of BIT_KINDS) {
        lines.push(`${k.padEnd(8)} ${pct(bits.bySpace[k])} ${pct(bits.perInstruction[k])}`);
    }
    return lines.join("\n");
}
