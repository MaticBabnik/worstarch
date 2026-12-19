<script setup lang="ts">
import { computed } from "vue";
import arch from "../src/arch/main.ts";
import { buildReport } from "../src/report.ts";
import SpaceBar from "./components/SpaceBar.vue";
import EncodingTable from "./components/EncodingTable.vue";
import FieldStats from "./components/FieldStats.vue";
import Registers from "./components/Registers.vue";
import Breakdowns from "./components/Breakdowns.vue";
import BitShares from "./components/BitShares.vue";
import Treemap from "./components/Treemap.vue";

const report = computed(() => buildReport(arch));

const usedRows = computed(() => report.value.rows.filter((r) => !r.free));
const freePct = computed(() => (report.value.freeFraction * 100).toFixed(1));
const movingFields = computed(
    () => report.value.parts.filter((p) => p.positions.length > 1).length,
);
</script>

<template>
    <main class="page">
        <header class="head">
            <div>
                <h1>{{ arch.name }}</h1>
                <p class="muted">
                    Encoding overview, generated from <code>src/arch/main.ts</code>.
                    Edit the arch file and this page reloads.
                </p>
            </div>
            <dl class="kpis">
                <div>
                    <dt>Width</dt>
                    <dd>{{ arch.width }} bit</dd>
                </div>
                <div>
                    <dt>Instructions</dt>
                    <dd>{{ usedRows.length }}</dd>
                </div>
                <div>
                    <dt>Free space</dt>
                    <dd>{{ freePct }}%</dd>
                </div>
                <div>
                    <dt>Fields that move</dt>
                    <dd :class="{ warn: movingFields > 0 }">{{ movingFields }}</dd>
                </div>
            </dl>
        </header>

        <section class="card">
            <h2>Opcode space</h2>
            <p class="muted small">
                Each block is one instruction, sized by its share of the {{ 2 ** arch.width }}
                encodings (2<sup>−prefix length</sup>). Hatched blocks are unallocated.
            </p>
            <SpaceBar :rows="report.rows" />
        </section>

        <section class="card">
            <h2>Opcode map</h2>
            <p class="muted small">
                Treemap of the encoding space. <em>By prefix</em> splits the box once per opcode
                bit, alternating left/right and top/bottom, so a tile's position is its encoding
                and neighbouring tiles share a prefix (outlines mark the first nibble).
                <em>By category</em> groups instructions by category instead, with area still
                proportional to encoding space.
            </p>
            <Treemap :rows="report.rows" :categories="arch.categories" />
        </section>

        <section class="card">
            <h2>Opcode space breakdown</h2>
            <p class="muted small">
                How the encoding space is divided, grouped along different axes. "Space" is the
                share of all {{ 2 ** arch.width }} encodings; a short opcode with many operand
                bits takes a lot of space for a single instruction.
            </p>
            <Breakdowns :breakdowns="report.breakdowns" />
        </section>

        <section class="card">
            <h2>What the bits are spent on</h2>
            <p class="muted small">
                Bit classification of every instruction word. Weighted by encoding space, this
                says where the 16 bits go in practice; per instruction, it says how much of a
                typical instruction is opcode.
            </p>
            <BitShares :bits="report.bits" :width="arch.width" />
        </section>

        <section class="card">
            <h2>Encodings</h2>
            <EncodingTable :rows="report.rows" :width="arch.width" />
        </section>

        <div class="split">
            <section class="card">
                <h2>Field placement</h2>
                <p class="muted small">
                    Where each operand field sits across instructions. A field at more than
                    one position needs a mux in the decoder.
                </p>
                <FieldStats :parts="report.parts" :width="arch.width" />
            </section>

            <section class="card">
                <h2>Registers</h2>
                <Registers :registers="arch.registers" :special-regs="arch.specialRegs" />
                <h3 class="sub">Operand types in use</h3>
                <div class="chips">
                    <code v-for="p in report.postfixes" :key="p" class="chip">{{ p === "<none>" ? "no operands" : "." + p }}</code>
                </div>
            </section>
        </div>
    </main>
</template>

<style scoped>
.page {
    max-width: 1480px;
    margin: 0 auto;
    padding: 28px 16px 64px;
    display: flex;
    flex-direction: column;
    gap: 18px;
}
.head {
    display: flex;
    flex-wrap: wrap;
    gap: 16px 32px;
    align-items: flex-end;
    justify-content: space-between;
}
.head h1 {
    font-size: 28px;
}
.head p {
    margin: 4px 0 0;
}
.kpis {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 0;
}
.kpis > div {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 14px;
    min-width: 110px;
}
.kpis dt {
    font-size: 12px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
}
.kpis dd {
    margin: 0;
    font-family: var(--mono);
    font-size: 20px;
    font-weight: 600;
}
.kpis dd.warn {
    color: var(--warn);
}
.card h2 {
    font-size: 18px;
    margin-bottom: 4px;
}
.small {
    font-size: 13.5px;
    margin: 0 0 12px;
}
.split {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    gap: 18px;
    align-items: start;
}
@media (max-width: 860px) {
    .split {
        grid-template-columns: minmax(0, 1fr);
    }
}
.sub {
    font-size: 14px;
    margin: 18px 0 8px;
}
.chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}
.chip {
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 2px 10px;
    font-size: 13px;
}
</style>
