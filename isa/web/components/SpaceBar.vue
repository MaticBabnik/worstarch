<script setup lang="ts">
import { computed, ref } from "vue";
import type { Row } from "../../src/proc/pack.ts";
import { spaceShare } from "../../src/proc/stats.ts";
import { groupHue, groupOf } from "../colors.ts";

const props = defineProps<{ rows: Row[] }>();

// Order blocks by prefix value so the bar is a true map of the code space.
const blocks = computed(() => {
    const out = props.rows.map((r) => {
        const share = spaceShare(r);
        const start = parseInt(r.prefix || "0", 2) * share;
        return {
            row: r,
            share,
            start,
            label: r.free ? "free" : r.mnemonic,
            group: r.free ? null : groupOf(r.mnemonic),
        };
    });
    return out.sort((a, b) => a.start - b.start);
});

const groups = computed(() => {
    const totals = new Map<string, number>();
    for (const b of blocks.value) {
        if (!b.group) continue;
        totals.set(b.group, (totals.get(b.group) ?? 0) + b.share);
    }
    const free = blocks.value.filter((b) => !b.group).reduce((s, b) => s + b.share, 0);
    return { list: [...totals.entries()].sort((a, b) => b[1] - a[1]), free };
});

const hover = ref<(typeof blocks.value)[number] | null>(null);
const pct = (x: number) => (x * 100).toFixed(x < 0.01 ? 2 : 1) + "%";
</script>

<template>
    <div class="bar" @mouseleave="hover = null">
        <div
            v-for="b in blocks"
            :key="b.row.prefix + b.label"
            class="blk"
            :class="b.group ? 'field' : 'free-hatch'"
            :style="{ width: b.share * 100 + '%', '--h': b.group ? groupHue(b.group) : 0 }"
            @mouseenter="hover = b"
        />
    </div>
    <div class="info mono">
        <template v-if="hover">
            <strong>{{ hover.label }}</strong>
            <span class="muted"> prefix </span>{{ hover.row.prefix }}
            <span class="muted"> · {{ hover.row.prefix.length }} bits · </span>{{ pct(hover.share) }}
            <span v-if="!hover.row.free" class="muted"> · {{ hover.row.params || "no operands" }}</span>
        </template>
        <span v-else class="muted">Hover a block for details.</span>
    </div>
    <ul class="legend">
        <li v-for="[g, share] in groups.list" :key="g">
            <span class="sw field" :style="{ '--h': groupHue(g) }" />
            <code>{{ g === "<none>" ? "no operands" : "." + g }}</code>
            <span class="muted">{{ pct(share) }}</span>
        </li>
        <li>
            <span class="sw free-hatch" />
            <span>free</span>
            <span class="muted">{{ pct(groups.free) }}</span>
        </li>
    </ul>
</template>

<style scoped>
.bar {
    display: flex;
    height: 44px;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid var(--border);
}
.blk {
    min-width: 0;
    height: 100%;
    box-shadow: inset -1px 0 0 var(--surface);
}
.blk:hover {
    filter: brightness(0.85);
}
.info {
    min-height: 1.6em;
    margin: 8px 0 4px;
    font-size: 13.5px;
    overflow-wrap: anywhere;
}
.legend {
    list-style: none;
    padding: 0;
    margin: 8px 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    font-size: 13.5px;
}
.legend li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}
.sw {
    width: 12px;
    height: 12px;
    border-radius: 3px;
    display: inline-block;
}
</style>
