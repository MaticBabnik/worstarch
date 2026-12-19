// One structured report, shared by the CLI and the web overview.

import type { Arch } from "./isa/lib.ts";
import { packInstructions, type Row } from "./proc/pack.ts";
import {
    AXES,
    behaviorAxes,
    bitShares,
    breakdown,
    encodingParts,
    typePostfixes,
    type BitShare,
    type Breakdown,
    type PartStat,
    type UsedRow,
} from "./proc/stats.ts";

export type AxisId = keyof typeof AXES | keyof ReturnType<typeof behaviorAxes>;

export const AXIS_LABELS: Record<AxisId, string> = {
    category: "Category",
    format: "Operand format",
    regOperands: "Register operands",
    immWidth: "Immediate width",
    prefixLength: "Opcode length",
    regfilePorts: "Regfile ports",
    memAccess: "Memory access",
    implicitState: "Implicit state",
    special: "Special tags",
};

export type Report = {
    arch: Arch;
    rows: Row[];
    freeFraction: number;
    parts: PartStat[];
    postfixes: string[];
    breakdowns: Record<AxisId, Breakdown>;
    bits: { bySpace: BitShare; perInstruction: BitShare };
};

function naturalOrder(keys: string[]): string[] {
    return [...keys].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export function buildReport(arch: Arch): Report {
    const { rows, freeFraction } = packInstructions(arch.instructions, arch.width, arch.layout);

    const gprNames = new Set(
        Object.values(arch.registers)
            .filter((r) => typeof r.index === "number")
            .flatMap((r) => r.names),
    );
    const axes = { ...AXES, ...behaviorAxes((n) => gprNames.has(n)) };

    const breakdowns = {} as Record<AxisId, Breakdown>;
    for (const id of Object.keys(axes) as AxisId[]) {
        const keyOf = axes[id] as (r: UsedRow) => string;
        const order =
            id === "category"
                ? arch.categories
                : id === "format" || id === "implicitState" || id === "special"
                  ? undefined
                  : naturalOrder(rows.filter((r): r is UsedRow => !r.free).map(keyOf));
        breakdowns[id] = breakdown(rows, keyOf, order);
    }

    return {
        arch,
        rows,
        freeFraction,
        parts: encodingParts(rows),
        postfixes: typePostfixes(rows),
        breakdowns,
        bits: bitShares(rows, arch.width),
    };
}
