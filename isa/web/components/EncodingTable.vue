<script setup lang="ts">
import { computed, ref } from "vue";
import type { InstructionPart, Row } from "../../src/proc/pack.ts";
import { fieldHue } from "../colors.ts";
import { effectsOf } from "../../src/proc/stats.ts";

const props = defineProps<{ rows: Row[]; width: number }>();

const query = ref("");
const showFree = ref(true);

type Cell = { ch: string; kind: "prefix" | "field" | "dontcare"; name?: string; first: boolean };

function cellsOf(row: Row): Cell[] {
    const cells: Cell[] = [];
    for (const part of row.enc as InstructionPart[]) {
        for (let i = 0; i < part.width; i++) {
            const ch = part.string[i] ?? "?";
            if ("paramName" in part) {
                cells.push({ ch, kind: "field", name: part.paramName, first: i === 0 });
            } else if (ch === "?") {
                cells.push({ ch: "", kind: "dontcare", first: i === 0 });
            } else {
                cells.push({ ch, kind: "prefix", first: i === 0 });
            }
        }
    }
    while (cells.length < props.width) cells.push({ ch: "", kind: "dontcare", first: false });
    return cells;
}

const visible = computed(() => {
    const q = query.value.trim().toLowerCase();
    return props.rows
        .filter((r) => showFree.value || !r.free)
        .filter((r) => {
            if (!q) return true;
            if (r.free) return "free".includes(q) || r.prefix.startsWith(q);
            return (
                r.mnemonic.toLowerCase().includes(q) ||
                r.desc.toLowerCase().includes(q) ||
                r.prefix.startsWith(q)
            );
        })
        .map((r) => ({ row: r, cells: cellsOf(r), fx: r.free ? undefined : effectsOf(r.behavior) }));
});

const bitIdx = computed(() => Array.from({ length: props.width }, (_, i) => props.width - 1 - i));
</script>

<template>
    <div class="controls">
        <input v-model="query" type="search" placeholder="Filter by mnemonic, description or prefix…" />
        <label class="toggle"><input v-model="showFree" type="checkbox" /> show free blocks</label>
        <span class="muted count">{{ visible.length }} rows</span>
    </div>

    <div class="scroll">
        <table>
            <thead>
                <tr>
                    <th v-for="b in bitIdx" :key="b" class="bitno mono" :class="{ nib: b % 4 === 3 && b !== width - 1 }">
                        {{ b }}
                    </th>
                    <th class="left">mnemonic</th>
                    <th class="left">operands</th>
                    <th class="left">effects</th>
                    <th class="left">semantics</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="{ row, cells, fx } in visible" :key="row.prefix + (row.free ? 'f' : row.mnemonic)" :class="{ freerow: row.free }">
                    <td
                        v-for="(c, i) in cells"
                        :key="i"
                        class="bit mono"
                        :class="[
                            c.kind === 'prefix' ? 'pfx' : c.kind === 'field' ? 'field' : 'free-hatch',
                            { nib: (width - 1 - i) % 4 === 3 && i !== 0, start: c.first },
                        ]"
                        :style="c.kind === 'field' ? { '--h': fieldHue(c.name!) } : undefined"
                        :title="c.kind === 'field' ? c.name : c.kind === 'prefix' ? 'opcode' : 'unallocated'"
                    >
                        {{ c.ch }}
                    </td>
                    <td class="mono mn">{{ row.free ? "free" : row.mnemonic }}</td>
                    <td class="mono ops">{{ row.free ? "" : row.params }}</td>
                    <td class="fx">
                        <template v-if="fx">
                            <span v-if="fx.reads.length" class="fxc rd mono" title="reads">↓ {{ fx.reads.join(" ") }}</span>
                            <span v-if="fx.writes.length" class="fxc wr mono" title="writes">↑ {{ fx.writes.join(" ") }}</span>
                            <span v-if="fx.mem" class="fxc mem mono" title="memory access">{{ fx.mem }}</span>
                            <span v-for="t in fx.special" :key="t" class="fxc tag mono">{{ t }}</span>
                        </template>
                    </td>
                    <td class="desc">{{ row.free ? `${row.prefix.length}-bit prefix block` : row.desc }}</td>
                </tr>
            </tbody>
        </table>
    </div>
</template>

<style scoped>
.controls {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
    align-items: center;
    margin: 10px 0 12px;
}
.controls input[type="search"] {
    flex: 1 1 260px;
}
.count {
    font-size: 13px;
}
.scroll {
    overflow-x: auto;
}
table {
    border-collapse: separate;
    border-spacing: 0;
    width: max-content;
    min-width: 100%;
    font-size: 13.5px;
}
th {
    font-weight: 500;
    color: var(--muted);
    font-size: 12px;
    padding: 0 0 6px;
}
th.left {
    text-align: left;
    padding-left: 14px;
}
.bitno {
    width: 22px;
    text-align: center;
}
td {
    padding: 0;
    border-bottom: 2px solid var(--surface);
}
.bit {
    width: 22px;
    min-width: 22px;
    height: 24px;
    text-align: center;
    font-size: 12.5px;
    font-weight: 500;
}
.bit.pfx {
    background: var(--prefix-bg);
    color: var(--prefix-text);
}
.bit.start {
    box-shadow: inset 1px 0 0 var(--surface);
}
.nib {
    border-left: 3px solid var(--surface);
}
.mn {
    padding-left: 14px;
    font-weight: 600;
    white-space: nowrap;
}
.ops {
    padding-left: 14px;
    color: var(--muted);
    white-space: nowrap;
}
.desc {
    padding-left: 14px;
    min-width: 220px;
    max-width: 520px;
}
.fx {
    padding-left: 14px;
    white-space: nowrap;
}
.fxc {
    display: inline-block;
    font-size: 11.5px;
    padding: 0 6px;
    margin-right: 4px;
    border-radius: 4px;
    line-height: 18px;
}
.fxc.rd {
    --h: 205;
    background: hsl(var(--h) var(--field-s) var(--field-l));
    color: hsl(var(--h) 40% var(--field-text-l));
}
.fxc.wr {
    --h: 25;
    background: hsl(var(--h) var(--field-s) var(--field-l));
    color: hsl(var(--h) 40% var(--field-text-l));
}
.fxc.mem {
    border: 1px solid var(--border);
    color: var(--text);
}
.fxc.tag {
    color: var(--muted);
    border: 1px dashed var(--border);
}
.freerow .mn,
.freerow .desc {
    color: var(--muted);
    font-weight: 400;
}
tbody tr:hover td.mn,
tbody tr:hover td.ops,
tbody tr:hover td.desc {
    background: var(--surface-2);
}
</style>
