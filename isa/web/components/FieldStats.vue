<script setup lang="ts">
import { computed } from "vue";
import type { PartStat } from "../../src/proc/stats.ts";
import { fieldHue } from "../colors.ts";

const props = defineProps<{ parts: PartStat[]; width: number }>();

const sorted = computed(() =>
    [...props.parts].sort(
        (a, b) => b.positions.length - a.positions.length || b.count - a.count,
    ),
);

// For each field: which bits it ever occupies, per distinct position.
function lanes(p: PartStat) {
    return p.positions.map((lsb) => {
        const msb = lsb + p.width - 1;
        return Array.from({ length: props.width }, (_, i) => {
            const bit = props.width - 1 - i;
            return bit >= lsb && bit <= msb;
        });
    });
}
</script>

<template>
    <ul class="list">
        <li v-for="p in sorted" :key="p.key" class="item">
            <div class="top">
                <code class="name field" :style="{ '--h': fieldHue(p.paramName) }">{{ p.paramName }}</code>
                <span class="mono muted">{{ p.width }} bit · used {{ p.count }}×</span>
                <span v-if="p.positions.length > 1" class="tag warn">
                    {{ p.positions.length }} positions
                </span>
                <span v-else class="tag ok">fixed</span>
            </div>
            <div class="lanes">
                <div v-for="(lane, li) in lanes(p)" :key="li" class="lane">
                    <span
                        v-for="(on, i) in lane"
                        :key="i"
                        class="b"
                        :class="[on ? 'field' : 'off', { nib: i % 4 === 0 && i !== 0 }]"
                        :style="on ? { '--h': fieldHue(p.paramName) } : undefined"
                    />
                    <span class="mono muted lsb">[{{ p.positions[li]! + p.width - 1 }}:{{ p.positions[li] }}]</span>
                </div>
            </div>
            <details>
                <summary class="muted">{{ p.instructions.length }} instructions</summary>
                <p class="mono instrs">{{ p.instructions.join("  ") }}</p>
            </details>
        </li>
    </ul>
</template>

<style scoped>
.list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
}
.item {
    border-top: 1px solid var(--border);
    padding-top: 12px;
}
.item:first-child {
    border-top: 0;
    padding-top: 0;
}
.top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    font-size: 13.5px;
}
.name {
    padding: 1px 8px;
    border-radius: 4px;
    font-weight: 600;
}
.tag {
    font-size: 12px;
    border-radius: 999px;
    padding: 1px 8px;
    font-weight: 500;
}
.tag.warn {
    color: var(--warn);
    background: var(--warn-bg);
}
.tag.ok {
    color: var(--ok);
    border: 1px solid currentColor;
}
.lanes {
    margin-top: 8px;
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.lane {
    display: flex;
    align-items: center;
    gap: 1px;
}
.b {
    width: 14px;
    height: 12px;
    border-radius: 2px;
    flex: 0 0 auto;
}
.b.off {
    background: var(--surface-2);
}
.b.nib {
    margin-left: 4px;
}
.lsb {
    margin-left: 10px;
    font-size: 12px;
}
details {
    margin-top: 6px;
    font-size: 13px;
}
summary {
    cursor: pointer;
}
.instrs {
    margin: 6px 0 0;
    font-size: 12.5px;
    overflow-wrap: anywhere;
}
</style>
