<script setup lang="ts">
import type { SpecialReg, TRegister } from "../../src/isa/lib.ts";

defineProps<{ registers: Record<string, TRegister>; specialRegs?: SpecialReg[] }>();
</script>

<template>
    <div class="grid">
        <div
            v-for="(r, key) in registers"
            :key="key"
            class="reg"
            :class="{ special: typeof r.index !== 'number' }"
        >
            <span class="mono name">{{ r.names.join(" / ") }}</span>
            <span class="mono muted where">{{ typeof r.index === "number" ? `#${r.index}` : "special" }}</span>
        </div>
    </div>

    <template v-if="specialRegs?.length">
        <h3 class="sub">Special registers <span class="muted">(mfs / mts)</span></h3>
        <table class="sregs">
            <thead>
                <tr>
                    <th>S</th>
                    <th class="l">name</th>
                    <th>thread read</th>
                    <th>handler write</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="r in specialRegs" :key="r.index">
                    <td class="mono">{{ r.index }}</td>
                    <td class="l">
                        <span class="mono name">{{ r.name }}</span>
                        <span v-if="r.description" class="muted desc"> {{ r.description }}</span>
                    </td>
                    <td :class="r.threadRead ? 'yes' : 'no'">{{ r.threadRead ? "yes" : "fault" }}</td>
                    <td :class="r.writable ? 'yes' : 'no'">{{ r.writable ? "yes" : "read-only" }}</td>
                </tr>
            </tbody>
        </table>
        <p class="muted note">Thread-mode <code>mts</code> always raises a privilege fault.</p>
    </template>
</template>

<style scoped>
.sub {
    font-size: 14px;
    margin: 18px 0 8px;
}
.sregs {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
}
.sregs th {
    font-weight: 500;
    font-size: 12px;
    color: var(--muted);
    text-align: center;
    padding: 0 6px 6px;
}
.sregs td {
    border-top: 1px solid var(--border);
    padding: 5px 6px;
    text-align: center;
}
.sregs .l {
    text-align: left;
}
.sregs .desc {
    font-size: 12px;
}
.sregs .yes {
    color: var(--ok);
}
.sregs .no {
    color: var(--muted);
}
.note {
    font-size: 12.5px;
    margin: 8px 0 0;
}
.grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    gap: 6px;
    margin-top: 10px;
}
.reg {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 6px;
    padding: 6px 9px;
    border-radius: 6px;
    background: var(--surface-2);
    font-size: 13px;
}
.reg.special {
    background: transparent;
    border: 1px dashed var(--border);
}
.name {
    font-weight: 600;
}
.where {
    font-size: 11.5px;
}
</style>
