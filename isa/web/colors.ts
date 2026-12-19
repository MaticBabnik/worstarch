// Stable hues for operand fields and instruction groups.
// Lightness/saturation come from CSS (theme-aware); only the hue is chosen here.

const FIELD_HUES: Record<string, number> = {
    Rd: 205,
    Rs: 175,
    Rl: 230,
    Rr: 265,
    Ra: 145,
    Ro: 120,
    Rc: 300,
    R: 195,
    Imm: 35,
    cond: 340,
    S: 55,
};

function hashHue(s: string): number {
    let h = 0;
    for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return h % 360;
}

export function fieldHue(name: string): number {
    return FIELD_HUES[name] ?? hashHue(name);
}

const GROUP_HUES: Record<string, number> = {
    rr: 215,
    ri: 35,
    r: 165,
    rrr: 270,
    rri: 300,
    i: 95,
    rrc: 345,
    ric: 15,
    "<none>": 0,
};

export function groupHue(group: string): number {
    return GROUP_HUES[group] ?? hashHue(group);
}

export function groupOf(mnemonic: string): string {
    return mnemonic.split(".")[1] ?? "<none>";
}

const CATEGORY_HUES: Record<string, number> = {
    move: 190,
    alu: 215,
    compare: 265,
    memory: 35,
    stack: 95,
    control: 345,
    system: 145,
};

export function categoryHue(cat: string, i = 0): number {
    return CATEGORY_HUES[cat] ?? paletteHue(i);
}

const PALETTE = [215, 35, 150, 280, 0, 190, 95, 330, 55, 250];

export function paletteHue(i: number): number {
    return PALETTE[i % PALETTE.length]!;
}
