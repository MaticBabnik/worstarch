<script setup lang="ts">
import { BIT_KINDS, type BitKind, type BitShare } from "../../src/proc/stats.ts";

defineProps<{ bits: { bySpace: BitShare; perInstruction: BitShare }; width: number }>();

const LABEL: Record<BitKind, string> = {
    opcode: "opcode",
    reg: "registers",
    imm: "immediates",
    enum: "enums (cond)",
    unused: "unused",
    free: "unallocated",
};

function style(k: BitKind): Record<string, string> {
    switch (k) {
        case "opcode":
            return { background: "var(--prefix-bg)" };
        case "reg":
            return { "--h": "205" };
        case "imm":
            return { "--h": "35" };
        case "enum":
            return { "--h": "340" };
        default:
            return {};
    }
}
const cls = (k: BitKind) =>
    k === "free" ? "free-hatch" : k === "unused" ? "unused" : k === "opcode" ? "" : "field";

const pct = (x: number) => (x * 100).toFixed(1) + "%";
</script>

<template>
    <div class="rows">
        <div v-for="[label, share] in ([['All encodings', bits.bySpace], ['Average instruction', bits.perInstruction]] as const)" :key="label" class="row">
            <div class="lbl">
                {{ label }}
                <span class="muted small">
                    {{ label === "All encodings" ? `every one of the ${2 ** width} words, weighted` : "each instruction counted once" }}
                </span>
            </div>
            <div class="stack">
                <template v-for="k in BIT_KINDS" :key="k">
                    <div
                        v-if="share[k] > 0"
                        class="seg"
                        :class="cls(k)"
                        :style="{ ...style(k), width: share[k] * 100 + '%' }"
                        :title="`${LABEL[k]}: ${pct(share[k])}`"
                    >
                        <span v-if="share[k] > 0.07" class="inl mono" :class="{ onopc: k === 'opcode' }">{{ pct(share[k]) }}</span>
                    </div>
                </template>
            </div>
        </div>
    </div>
    <ul class="legend">
        <li v-for="k in BIT_KINDS" :key="k">
            <span class="sw" :class="cls(k)" :style="style(k)" />{{ LABEL[k] }}
            <span class="muted mono">{{ pct(bits.bySpace[k]) }} / {{ pct(bits.perInstruction[k]) }}</span>
        </li>
    </ul>
</template>

<style scoped>
.rows {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 10px;
}
.lbl {
    font-size: 13.5px;
    font-weight: 500;
    margin-bottom: 4px;
    display: flex;
    gap: 8px;
    align-items: baseline;
    flex-wrap: wrap;
}
.small {
    font-weight: 400;
    font-size: 12.5px;
}
.stack {
    display: flex;
    height: 30px;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid var(--border);
}
.seg {
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: inset -1px 0 0 var(--surface);
}
.inl {
    font-size: 12px;
    font-weight: 600;
}
.onopc {
    color: var(--prefix-text);
}
.unused {
    background: var(--surface-2);
}
.legend {
    list-style: none;
    padding: 0;
    margin: 12px 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    font-size: 13px;
}
.legend li {
    display: inline-flex;
    gap: 6px;
    align-items: center;
}
.sw {
    width: 12px;
    height: 12px;
    border-radius: 3px;
    display: inline-block;
}
</style>
