<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import type { Row } from "../../src/proc/pack.ts";
import { spaceShare } from "../../src/proc/stats.ts";
import { categoryHue, groupHue, groupOf } from "../colors.ts";

const props = defineProps<{ rows: Row[]; categories?: string[] }>();

type Layout = "prefix" | "category";
type ColorBy = "category" | "format";
const layout = ref<Layout>("prefix");
const colorBy = ref<ColorBy>("category");

// Layout is computed in a W×1 box so squarified tiles come out square on screen.
const ASPECT = 2.2;

type Rect = { x: number; y: number; w: number; h: number };
type Tile = { row: Row; rect: Rect; label: string; share: number };
type Frame = { key: string; rect: Rect };

const catIndex = computed(() => new Map((props.categories ?? []).map((c, i) => [c, i] as const)));

function hueOf(row: Row): number | null {
    if (row.free) return null;
    if (colorBy.value === "format") return groupHue(groupOf(row.mnemonic));
    const c = row.category ?? "";
    return categoryHue(c, catIndex.value.get(c) ?? 0);
}

// --- prefix map: each opcode bit halves the remaining box, alternating x and y.
// The tile for a prefix is exactly the set of encodings that start with it.
function prefixRect(prefix: string): Rect {
    const r = { x: 0, y: 0, w: ASPECT, h: 1 };
    [...prefix].forEach((bit, i) => {
        if (i % 2 === 0) {
            r.w /= 2;
            if (bit === "1") r.x += r.w;
        } else {
            r.h /= 2;
            if (bit === "1") r.y += r.h;
        }
    });
    return r;
}

// --- squarified treemap (Bruls, Huizing, van Wijk)
function squarify<T>(items: { v: number; d: T }[], box: Rect): { d: T; rect: Rect }[] {
    const total = items.reduce((s, i) => s + i.v, 0);
    if (total <= 0) return [];
    const scale = (box.w * box.h) / total;
    let rest = items
        .filter((i) => i.v > 0)
        .sort((a, b) => b.v - a.v)
        .map((i) => ({ d: i.d, a: i.v * scale }));
    let { x, y, w, h } = box;
    const out: { d: T; rect: Rect }[] = [];

    while (rest.length) {
        const side = Math.min(w, h);
        const worst = (row: { a: number }[]) => {
            const s = row.reduce((t, r) => t + r.a, 0);
            const mx = Math.max(...row.map((r) => r.a));
            const mn = Math.min(...row.map((r) => r.a));
            return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
        };
        const row = [rest[0]!];
        let i = 1;
        while (i < rest.length && worst([...row, rest[i]!]) <= worst(row)) row.push(rest[i++]!);
        rest = rest.slice(i);

        const s = row.reduce((t, r) => t + r.a, 0);
        if (w >= h) {
            const cw = s / h;
            let yy = y;
            for (const it of row) {
                const ih = it.a / cw;
                out.push({ d: it.d, rect: { x, y: yy, w: cw, h: ih } });
                yy += ih;
            }
            x += cw;
            w -= cw;
        } else {
            const rh = s / w;
            let xx = x;
            for (const it of row) {
                const iw = it.a / rh;
                out.push({ d: it.d, rect: { x: xx, y, w: iw, h: rh } });
                xx += iw;
            }
            y += rh;
            h -= rh;
        }
    }
    return out;
}

const tiles = computed<{ tiles: Tile[]; frames: Frame[] }>(() => {
    const mk = (row: Row, rect: Rect): Tile => ({
        row,
        rect,
        label: row.free ? "free" : row.mnemonic,
        share: spaceShare(row),
    });

    if (layout.value === "prefix") {
        const nibbles = new Set(props.rows.map((r) => r.prefix.slice(0, 4).padEnd(4, "0")));
        return {
            tiles: props.rows.map((r) => mk(r, prefixRect(r.prefix))),
            frames: [...nibbles].map((n) => ({ key: n, rect: prefixRect(n) })),
        };
    }

    // category → instruction; all free blocks form one group at the end
    const groups = new Map<string, Row[]>();
    for (const r of props.rows) {
        const key = r.free ? "free" : (r.category ?? "?");
        groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    const outer = squarify(
        [...groups].map(([k, rs]) => ({ v: rs.reduce((s, r) => s + spaceShare(r), 0), d: [k, rs] as const })),
        { x: 0, y: 0, w: ASPECT, h: 1 },
    );
    const out: Tile[] = [];
    const frames: Frame[] = [];
    for (const { d: [k, rs], rect } of outer) {
        frames.push({ key: k, rect });
        for (const t of squarify(rs.map((r) => ({ v: spaceShare(r), d: r })), rect)) out.push(mk(t.d, t.rect));
    }
    return { tiles: out, frames };
});

const pos = (r: Rect) => ({
    left: (r.x / ASPECT) * 100 + "%",
    top: r.y * 100 + "%",
    width: (r.w / ASPECT) * 100 + "%",
    height: r.h * 100 + "%",
});

// Pixel size of the map, to decide which tiles get a label.
const box = ref<HTMLElement | null>(null);
const px = ref(1000);
let ro: ResizeObserver | undefined;
onMounted(() => {
    ro = new ResizeObserver(([e]) => (px.value = e!.contentRect.width));
    if (box.value) ro.observe(box.value);
});
onBeforeUnmount(() => ro?.disconnect());

function labelLevel(r: Rect): 0 | 1 | 2 {
    const w = (r.w / ASPECT) * px.value;
    const h = (r.h / ASPECT) * px.value;
    if (w >= 56 && h >= 34) return 2;
    if (w >= 38 && h >= 15) return 1;
    return 0;
}

const hover = ref<Tile | null>(null);
const pct = (x: number) => (x * 100).toFixed(x < 0.01 ? 2 : 1) + "%";

const legend = computed(() => {
    const totals = new Map<string, { hue: number; share: number }>();
    let free = 0;
    for (const r of props.rows) {
        if (r.free) {
            free += spaceShare(r);
            continue;
        }
        const key = colorBy.value === "format" ? groupOf(r.mnemonic) : (r.category ?? "?");
        const e = totals.get(key) ?? { hue: hueOf(r)!, share: 0 };
        e.share += spaceShare(r);
        totals.set(key, e);
    }
    const list = [...totals].map(([k, v]) => ({ key: k, ...v }));
    if (colorBy.value === "category" && props.categories)
        list.sort((a, b) => (catIndex.value.get(a.key) ?? 99) - (catIndex.value.get(b.key) ?? 99));
    else list.sort((a, b) => b.share - a.share);
    return { list, free };
});
</script>

<template>
    <div class="controls">
        <div class="seg" role="group" aria-label="Layout">
            <span class="muted">layout</span>
            <button :class="{ on: layout === 'prefix' }" @click="layout = 'prefix'">by prefix</button>
            <button :class="{ on: layout === 'category' }" @click="layout = 'category'">by category</button>
        </div>
        <div class="seg" role="group" aria-label="Color">
            <span class="muted">color</span>
            <button :class="{ on: colorBy === 'category' }" @click="colorBy = 'category'">category</button>
            <button :class="{ on: colorBy === 'format' }" @click="colorBy = 'format'">operand format</button>
        </div>
    </div>

    <div ref="box" class="map" :style="{ aspectRatio: ASPECT }" @mouseleave="hover = null">
        <div
            v-for="t in tiles.tiles"
            :key="t.row.prefix + t.label"
            class="tile"
            :class="[t.row.free ? 'free-hatch' : 'field', { hot: hover === t }]"
            :style="{ ...pos(t.rect), '--h': hueOf(t.row) ?? 0 }"
            @mouseenter="hover = t"
        >
            <template v-if="labelLevel(t.rect) > 0">
                <span class="mn mono" :class="{ freelbl: t.row.free }">{{ t.label }}</span>
                <span v-if="labelLevel(t.rect) > 1" class="sh mono">{{ t.row.prefix }}</span>
            </template>
        </div>
        <div v-for="f in tiles.frames" :key="'f' + f.key" class="frame" :style="pos(f.rect)">
            <span v-if="layout === 'prefix'" class="flbl mono">{{ f.key }}</span>
        </div>
    </div>

    <div class="info mono">
        <template v-if="hover">
            <strong>{{ hover.label }}</strong>
            <span class="muted"> prefix </span>{{ hover.row.prefix }}
            <span class="muted"> · {{ hover.row.prefix.length }} bits · </span>{{ pct(hover.share) }}
            <template v-if="!hover.row.free">
                <span class="muted"> · {{ hover.row.params || "no operands" }} · </span>
                <span class="muted">{{ hover.row.desc }}</span>
            </template>
        </template>
        <span v-else class="muted">Hover a tile for details.</span>
    </div>

    <ul class="legend">
        <li v-for="g in legend.list" :key="g.key">
            <span class="sw field" :style="{ '--h': g.hue }" />
            <code v-if="colorBy === 'format'">{{ g.key === "<none>" ? "no operands" : "." + g.key }}</code>
            <span v-else>{{ g.key }}</span>
            <span class="muted">{{ pct(g.share) }}</span>
        </li>
        <li>
            <span class="sw free-hatch" />
            <span>free</span>
            <span class="muted">{{ pct(legend.free) }}</span>
        </li>
    </ul>
</template>

<style scoped>
.controls {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 22px;
    margin: 4px 0 12px;
}
.seg {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
}
.seg .muted {
    margin-right: 4px;
}
.seg button {
    font: inherit;
    padding: 3px 10px;
    border-radius: 6px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--muted);
    cursor: pointer;
}
.seg button.on {
    background: var(--prefix-bg);
    border-color: var(--prefix-bg);
    color: var(--prefix-text);
}
.map {
    position: relative;
    width: 100%;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid var(--border);
}
.tile {
    position: absolute;
    box-shadow: inset 0 0 0 1px var(--surface);
    overflow: hidden;
    padding: 2px 5px;
    display: flex;
    flex-direction: column;
    line-height: 1.25;
}
.tile.hot {
    filter: brightness(0.85);
}
.mn {
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
}
.freelbl {
    color: var(--muted);
    font-weight: 400;
}
.sh {
    font-size: 10.5px;
    opacity: 0.75;
    white-space: nowrap;
}
.frame {
    position: absolute;
    box-shadow: inset 0 0 0 2px var(--surface);
    pointer-events: none;
}
.flbl {
    position: absolute;
    right: 4px;
    bottom: 2px;
    font-size: 10px;
    color: var(--muted);
    opacity: 0.8;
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
