// Library-style building blocks for describing an ISA.
// Nothing in here knows about a specific architecture.

/** What an operand field encodes. */
export type FieldKind = "reg" | "imm" | "enum";

export type TArg<
    TTag extends string = string,
    TSize extends number = number,
    TKind extends FieldKind = FieldKind,
> = {
    tag: TTag;
    size: TSize;
    kind: TKind;
    description?: string;
    values?: Record<number, string>;

    _special?: "_reg";
};

/** How an instruction touches a register or piece of state. */
export type RegAccess =
    | "read" //   value is used
    | "set" //    value is overwritten without being read
    | "update"; // read, then written (e.g. Rl = Rl + Rr, sp -= 4)

export type MemWidth = 8 | 16 | 32;
/** Memory access, e.g. "read-32", "write-8". */
export type MemAccess = `${"read" | "write"}-${MemWidth}`;

/**
 * Behaviour as written in an arch file. Keys are the instruction's register
 * operand tags (Rd, Rl, ...) or special registers / state (sp, lr, pc, ie, ...).
 */
export type BehaviorSpec<K extends string = string> = { [P in K]?: RegAccess } & {
    mem?: MemAccess;
    special?: string[];
};

/** Normalized behaviour stored on an instruction. */
export type Behavior = {
    regs: Record<string, RegAccess>;
    mem?: { dir: "read" | "write"; width: MemWidth };
    special: string[];
};

export type TInstruction = {
    name: string;
    args: TArg[];
    description?: string;
    category?: string;
    behavior?: Behavior;
};

export type TRegister = {
    names: string[];
    description?: string;
    // number = index in regfile, undefined means not general
    index?: number;
};

/** Fixed placements and grouping for opcode allocation. */
export type Layout = {
    /** mnemonic -> exact opcode bits (length must equal the opcode length) */
    pins?: Record<string, string>;
    /** instructions allocated as one contiguous, aligned block, in this order */
    families?: string[][];
};

/**
 * Pins a list of instructions to consecutive slots of a block:
 * `names[k]` gets `prefix + k` (k written with `slotBits` bits).
 * `null` entries leave a slot empty.
 */
export function subBlock(
    prefix: string,
    slotBits: number,
    names: (string | null)[],
): Record<string, string> {
    if (names.length > 1 << slotBits)
        throw new Error(`subBlock ${prefix}: ${names.length} entries don't fit in ${slotBits} bits`);
    const out: Record<string, string> = {};
    names.forEach((n, k) => {
        if (n !== null) out[n] = prefix + k.toString(2).padStart(slotBits, "0");
    });
    return out;
}

/** A register reachable only through mfs/mts, addressed by a small index. */
export type SpecialReg = {
    index: number;
    name: string;
    description?: string;
    /** readable by mfs from thread mode (otherwise: privilege fault) */
    threadRead: boolean;
    /** writable by mts (handler mode only; thread-mode mts always faults) */
    writable: boolean;
};

export type Arch = {
    name: string;
    /** instruction width in bits */
    width: number;
    registers: Record<string, TRegister>;
    instructions: TInstruction[];
    /** display order of categories (optional) */
    categories?: string[];
    /** implicit non-register state behaviours may refer to (ie, epc, ...) */
    state?: string[];
    /** pins and families for opcode allocation */
    layout?: Layout;
    /** registers accessed via mfs/mts */
    specialRegs?: SpecialReg[];
};

/** Validates the arch description and returns it unchanged. */
export function defineArch(arch: Arch): Arch {
    const regNames = new Set(Object.values(arch.registers).flatMap((r) => r.names));
    const state = new Set(arch.state ?? []);

    for (const i of arch.instructions) {
        const b = i.behavior;
        if (!b) continue;
        const regArgs = i.args.filter((a) => a.kind === "reg").map((a) => a.tag);
        const otherArgs = i.args.filter((a) => a.kind !== "reg").map((a) => a.tag);

        for (const key of Object.keys(b.regs)) {
            if (regArgs.includes(key) || regNames.has(key) || state.has(key)) continue;
            const why = otherArgs.includes(key)
                ? `"${key}" is not a register operand`
                : `"${key}" is neither an operand, a register nor declared state`;
            throw new Error(`${i.name}: behavior: ${why}`);
        }
        for (const tag of regArgs) {
            if (!(tag in b.regs))
                throw new Error(`${i.name}: behavior doesn't say how operand ${tag} is used`);
        }
    }
    return arch;
}

/**
 * Plain parameter. Without `values` it's an immediate; with `values`
 * (e.g. condition codes) it's an enumeration.
 */
export function par<TTag extends string, TSize extends number>(
    tag: TTag,
    size: TSize,
    description?: string,
    values?: Record<number, string>,
): TArg<TTag, TSize, "imm" | "enum"> {
    return {
        tag,
        size,
        kind: values ? "enum" : "imm",
        ...(description ? { description } : {}),
        ...(values ? { values } : {}),
    };
}

/** Returns a register-parameter constructor bound to a register file. */
export function createRpar(regfile: Record<string, TRegister>) {
    return function rpar<TTag extends string, TSize extends number>(
        tag: TTag,
        size: TSize,
        description?: string,
    ): TArg<TTag, TSize, "reg"> {
        return {
            tag,
            size,
            kind: "reg",
            ...(description ? { description } : {}),
            // field value -> register name, for every register the field can address
            values: Object.fromEntries(
                Object.values(regfile).flatMap((x) =>
                    x.index !== undefined && x.index < 1 << size && x.names[0]
                        ? [[x.index, x.names[0]] as const]
                        : [],
                ),
            ),
        };
    };
}

function normalizeBehavior(spec: BehaviorSpec): Behavior {
    const { mem, special, ...regs } = spec;
    const out: Behavior = { regs: regs as Record<string, RegAccess>, special: special ?? [] };
    if (mem) {
        const [dir, width] = mem.split("-") as ["read" | "write", string];
        out.mem = { dir, width: Number(width) as MemWidth };
    }
    return out;
}

/**
 * Returns an instruction constructor whose behaviour keys are type-checked:
 * an instruction may only name its own register operands or `Implicit`
 * (the arch's special registers / state).
 */
export function createInst<Implicit extends string>() {
    return function inst<const A extends readonly TArg[]>(
        name: string,
        args: A,
        desc?: string,
        behavior?: BehaviorSpec<
            Extract<A[number], { kind: "reg" }>["tag"] | Implicit
        >,
    ): TInstruction {
        return {
            name,
            args: [...args],
            description: desc,
            ...(behavior ? { behavior: normalizeBehavior(behavior as BehaviorSpec) } : {}),
        };
    };
}

/** Untyped variant: behaviour keys are not checked at compile time. */
export const inst = createInst<string>();

/** Base mnemonic: everything before the first '.' ("cmp:lt.rr" -> "cmp:lt"). */
export function baseName(name: string): string {
    return name.split(".")[0] ?? name;
}

/**
 * Assigns categories by base mnemonic without reordering the list
 * (order matters for prefix allocation). Throws on uncategorized instructions.
 */
export function categorize(
    instrs: TInstruction[],
    categories: Record<string, string[]>,
): TInstruction[] {
    const lookup = new Map<string, string>();
    for (const [cat, bases] of Object.entries(categories)) {
        for (const b of bases) {
            if (lookup.has(b)) throw new Error(`"${b}" is in two categories`);
            lookup.set(b, cat);
        }
    }
    return instrs.map((i) => {
        const cat = lookup.get(baseName(i.name));
        if (!cat) throw new Error(`no category for "${i.name}" (base "${baseName(i.name)}")`);
        return { ...i, category: cat };
    });
}
