<script setup lang="ts">
import { computed, ref } from "vue";
import { AXIS_LABELS, type AxisId } from "../../src/report.ts";
import type { Breakdown } from "../../src/proc/stats.ts";
import { categoryHue, paletteHue } from "../colors.ts";

const props = defineProps<{ breakdowns: Record<AxisId, Breakdown> }>();

const axes = Object.keys(AXIS_LABELS) as AxisId[];
const axis = ref<AxisId>("category");

const current = computed(() => props.breakdowns[axis.value]);
const hueOf = (key: string, i: number) =>
    axis.value === "category" ? categoryHue(key, i) : paletteHue(i);

const pct = (x: number) => (x * 100).toFixed(x > 0 && x < 0.01 ? 2 : 1) + "%";
const maxShare = computed(() =>
    Math.max(current.value.free, ...current.value.entries.map((e) => e.share)),
);
const hovered = ref<string | null>(null);
</script>

<template>
    <div class="tabs" role="tablist">
        <button
            v-for="a in axes"
            :key="a"
            role="tab"
            :aria-selected="axis === a"
            :class="{ on: axis === a }"
            @click="axis = a"
        >
            {{ AXIS_LABELS[a] }}
        </button>
    </div>

    <div class="stack" @mouseleave="hovered = null">
        <div
            v-for="(e, i) in current.entries"
            :key="e.key"
            class="seg field"
            :class="{ dim: hovered && hovered !== e.key }"
            :style="{ width: e.share * 100 + '%', '--h': hueOf(e.key, i) }"
            :title="`${e.key}: ${pct(e.share)}`"
            @mouseenter="hovered = e.key"
        />
        <div
            class="seg free-hatch"
            :class="{ dim: hovered && hovered !== 'free' }"
            :style="{ width: current.free * 100 + '%' }"
            :title="`free: ${pct(current.free)}`"
            @mouseenter="hovered = 'free'"
        />
    </div>

    <table class="tbl">
        <thead>
            <tr>
                <th class="left">group</th>
                <th>space</th>
                <th class="barcol"></th>
                <th>instrs</th>
                <th class="left">members</th>
            </tr>
        </thead>
        <tbody>
            <tr
                v-for="(e, i) in current.entries"
                :key="e.key"
                :class="{ hl: hovered === e.key }"
                @mouseenter="hovered = e.key"
                @mouseleave="hovered = null"
            >
                <td class="left key">
                    <span class="sw field" :style="{ '--h': hueOf(e.key, i) }" />{{ e.key }}
                </td>
                <td class="num mono">{{ pct(e.share) }}</td>
                <td class="barcol">
                    <span class="hbar field" :style="{ width: (e.share / maxShare) * 100 + '%', '--h': hueOf(e.key, i) }" />
                </td>
                <td class="num mono">{{ e.count }}</td>
                <td class="left members mono">{{ e.instructions.join("  ") }}</td>
            </tr>
            <tr :class="{ hl: hovered === 'free' }" @mouseenter="hovered = 'free'" @mouseleave="hovered = null">
                <td class="left key"><span class="sw free-hatch" />free</td>
                <td class="num mono">{{ pct(current.free) }}</td>
                <td class="barcol">
                    <span class="hbar free-hatch" :style="{ width: (current.free / maxShare) * 100 + '%' }" />
                </td>
                <td class="num mono muted">–</td>
                <td></td>
            </tr>
        </tbody>
    </table>
</template>

<style scoped>
.tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 10px 0 14px;
}
.tabs button {
    font: inherit;
    font-size: 13.5px;
    padding: 4px 12px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--muted);
    cursor: pointer;
}
.tabs button.on {
    background: var(--text);
    color: var(--bg);
    border-color: var(--text);
}
.stack {
    display: flex;
    height: 28px;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid var(--border);
}
.seg {
    min-width: 0;
    height: 100%;
    box-shadow: inset -1px 0 0 var(--surface);
    transition: opacity 0.1s;
}
.dim {
    opacity: 0.35;
}
.tbl {
    width: 100%;
    border-collapse: collapse;
    margin-top: 14px;
    font-size: 13.5px;
}
.tbl th {
    font-weight: 500;
    font-size: 12px;
    color: var(--muted);
    text-align: right;
    padding: 0 8px 6px;
}
.tbl td {
    padding: 5px 8px;
    border-top: 1px solid var(--border);
    vertical-align: top;
}
.left {
    text-align: left !important;
}
.num {
    text-align: right;
    white-space: nowrap;
}
.key {
    white-space: nowrap;
    font-weight: 500;
}
.sw {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 3px;
    margin-right: 8px;
}
.barcol {
    width: 22%;
}
.hbar {
    display: block;
    height: 10px;
    border-radius: 3px;
    margin-top: 5px;
    min-width: 2px;
}
.members {
    font-size: 12.5px;
    color: var(--muted);
}
tr.hl td {
    background: var(--surface-2);
}
</style>
