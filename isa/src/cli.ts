import arch from "./arch/main.ts";
import { AXIS_LABELS, buildReport, type AxisId } from "./report.ts";
import {
    formatBitShares,
    formatBreakdown,
    formatEncodingTable,
    formatInstructionTable,
    formatParts,
    formatRegisters,
} from "./proc/format.ts";

const r = buildReport(arch);

console.log("# Registers");
console.log(formatRegisters(arch.registers));

console.log("\n# Instructions");
console.log(formatInstructionTable(r.rows));
console.log(`free: ${(r.freeFraction * 100).toFixed(1)}%`);

console.log("\n#Enc table");
console.log(formatEncodingTable(r.rows, arch.width));

console.log("\n# Encoding Parts");
console.log(formatParts(r.parts));

console.log("\n");

console.log(new Set(r.postfixes));

for (const id of Object.keys(AXIS_LABELS) as AxisId[]) {
    console.log(`\n# Breakdown: ${AXIS_LABELS[id]}`);
    console.log(formatBreakdown(r.breakdowns[id]));
}

console.log("\n# Bits spent on (share of all encodings / average instruction)");
console.log(formatBitShares(r.bits));
