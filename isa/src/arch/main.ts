// The architecture definition: registers + instruction list.

import {
    categorize,
    createRpar,
    createInst,
    defineArch,
    par,
    subBlock,
    type Layout,
    type SpecialReg,
    type TInstruction,
    type TRegister,
} from "../isa/lib.ts";

export const REGFILE = {
    r0: { names: ["r0"], index: 0 },
    r1: { names: ["r1"], index: 1 },
    r2: { names: ["r2"], index: 2 },
    r3: { names: ["r3"], index: 3 },
    r4: { names: ["r4"], index: 4 },
    r5: { names: ["r5"], index: 5 },
    r6: { names: ["r6"], index: 6 },
    r7: { names: ["r7"], index: 7 },
    r8: { names: ["r8"], index: 8 },
    r9: { names: ["r9"], index: 9 },
    r10: { names: ["r10"], index: 10 },
    r11: { names: ["r11"], index: 11 },
    r12: { names: ["r12"], index: 12 },
    r13: { names: ["r13"], index: 13 },
    r14: { names: ["r14"], index: 14 },
    r15: { names: ["r15", "sp"], index: 15 },
} as const satisfies Record<string, TRegister>;

export const SPECIALREGS = {
    pc: { names: ["pc"] },
    lr: { names: ["lr"] },
} as const satisfies Record<string, TRegister>;

export const REGISTERS: Record<string, TRegister> = {
    ...REGFILE,
    ...SPECIALREGS,
};

const rpar = createRpar(REGFILE);

/** Non-register state an instruction's behaviour may refer to. */
export const STATE = ["ie", "epc", "estatus"] as const;

// Behaviour keys are checked: an instruction's own register operands,
// any register name (sp, lr, pc, ...) or a STATE entry.
const inst = createInst<
    (typeof REGFILE)[keyof typeof REGFILE]["names"][number] | "pc" | "lr" | (typeof STATE)[number]
>();

const ALU_SHIFT = [
    ["shl", "<<"],
    ["shr", ">>"],
    ["sar", "a>>"],
] as const;

// shift/rotate by immediate (rotate only exists in the immediate form)
const ALU_SHIFT_I = [...ALU_SHIFT, ["ror", "rotr"]] as const;

const ALU_BIN = [
    ["add", "+"],
    ["sub", "-"],
    ["and", "&"],
    ["orr", "|"],
    ["xor", "^"],
    ...ALU_SHIFT,
    ["mul", "*"],
    ["div", "/"],
    ["rem", "%"],
] as const;

const ALU_UN = [
    ["not", "~"],
    ["neg", "-"],
] as const;

const ALU_UN_SPECIAL = ["bswap", "clz", "ctz"];

// Special registers for mfs/mts. Thread mode may read lr and pc and write nothing;
// everything else needs handler mode (else: privilege fault).
export const SPECIAL_REGS: SpecialReg[] = [
    { index: 0, name: "lr", threadRead: true, writable: true, description: "link register" },
    { index: 1, name: "tsp", threadRead: false, writable: true, description: "thread-mode sp (banked)" },
    { index: 2, name: "epc", threadRead: false, writable: true, description: "trap return address" },
    { index: 3, name: "estatus", threadRead: false, writable: true, description: "{ie, handler} before the trap" },
    { index: 4, name: "cause", threadRead: false, writable: false, description: "trap cause = vector index" },
    { index: 5, name: "pc", threadRead: true, writable: false, description: "address of this instruction" },
];

const SREG = par(
    "S",
    4,
    "Special register",
    Object.fromEntries(SPECIAL_REGS.map((r) => [r.index, r.name])),
);

const COND = par("cond", 3, "Condition", [
    "eq",
    "ne",
    "lt",
    "ge",
    "ltu",
    "geu",
    "tnz",
    "tz",
]);

// Category per base mnemonic (the part before the first '.').
export const CATEGORIES = {
    move: ["mov"],
    alu: [
        ...ALU_BIN.map(([n]) => n),
        "ror",
        ...ALU_UN.map(([n]) => n),
        ...ALU_UN_SPECIAL,
        "sex:h",
        "sex:b",
        "zex:h",
        "zex:b",
        "inc",
    ],
    compare: ["cmp:lt", "cmp:ltu"],
    memory: ["lol", "lo", "st", "loh", "sth", "lob", "stb"],
    stack: ["push", "pop", "push:lr", "pop:lr"],
    control: ["call", "ret", "jmp", "bez", "bnz", "skip", "pop:pc"],
    system: ["trp", "nop", "ien", "icl", "iret", "wfi", "sys", "brk", "mfs", "mts"],
};

const rawInstructions = [
    inst("trp", [], "permanently undefined: always traps (illegal instruction)", {
        special: ["trap", "illegal"],
    }),
    inst("nop", [], "no operation", {}),

    inst("mov.ri", [rpar("Rd", 4), par("Imm", 8)], "Rd = Imm", { Rd: "set" }),
    inst(
        "lol.ri",
        [rpar("Rd", 4), par("Imm", 8)],
        "Rd = Mem[ (pc&(~3)) + signExtend(imm) * 4]",
        { Rd: "set", pc: "read", mem: "read-32" },
    ),
    inst("mov.rr", [rpar("Rd", 4), rpar("Rs", 4)], "Rd = Rs", { Rd: "set", Rs: "read" }),

    ...ALU_BIN.map(([name, op]) =>
        inst(`${name}.rr`, [rpar("Rl", 4), rpar("Rr", 4)], `Rl = Rl ${op} Rr`, {
            Rl: "update",
            Rr: "read",
        }),
    ),

    ...ALU_SHIFT_I.map(([name, op]) =>
        inst(`${name}.ri`, [rpar("Rl", 4), par("Imm", 5)], `Rl = Rl ${op} Imm`, {
            Rl: "update",
        }),
    ),

    ...ALU_UN.map(([name, op]) =>
        inst(`${name}.r`, [rpar("R", 4)], `R = ${op}R`, { R: "update" }),
    ),

    ...ALU_UN_SPECIAL.map((name) =>
        inst(`${name}.r`, [rpar("R", 4)], `R = ${name}(R)`, { R: "update" }),
    ),

    inst(
        "lo.rrr",
        [rpar("Rd", 4), rpar("Ra", 4), rpar("Ro", 4)],
        "Rd = Mem[Ra + Ro]",
        { Rd: "set", Ra: "read", Ro: "read", mem: "read-32" },
    ),
    inst(
        "st.rrr",
        [rpar("Rs", 4), rpar("Ra", 4), rpar("Ro", 4)],
        "Mem[Ra + Ro] = Rs",
        { Rs: "read", Ra: "read", Ro: "read", mem: "write-32" },
    ),

    inst(
        "lo.rri",
        [rpar("Rd", 4), rpar("Ra", 4), par("Imm", 5)],
        "Rd = Mem[Ra + 4*Imm]",
        { Rd: "set", Ra: "read", mem: "read-32" },
    ),
    inst(
        "st.rri",
        [rpar("Rs", 4), rpar("Ra", 4), par("Imm", 5)],
        "Mem[Ra + 4*Imm] = Rs",
        { Rs: "read", Ra: "read", mem: "write-32" },
    ),

    inst("loh.rr", [rpar("Rd", 4), rpar("Ra", 4)], "Rd = Mem[Ra] (16 bit)", {
        Rd: "set",
        Ra: "read",
        mem: "read-16",
    }),
    inst("sth.rr", [rpar("Rs", 4), rpar("Ra", 4)], "Mem[Ra] = Rs (16 bit)", {
        Rs: "read",
        Ra: "read",
        mem: "write-16",
    }),

    inst("lob.rr", [rpar("Rd", 4), rpar("Ra", 4)], "Rd = Mem[Ra] (8 bit)", {
        Rd: "set",
        Ra: "read",
        mem: "read-8",
    }),
    inst("stb.rr", [rpar("Rs", 4), rpar("Ra", 4)], "Mem[Ra] = Rs (8 bit)", {
        Rs: "read",
        Ra: "read",
        mem: "write-8",
    }),

    inst("sex:h.r", [rpar("R", 4)], "R = signExtend16(R)", { R: "update" }),
    inst("sex:b.r", [rpar("R", 4)], "R = signExtend8(R)", { R: "update" }),

    inst("zex:h.r", [rpar("R", 4)], "R = zeroExtend16(R)", { R: "update" }),
    inst("zex:b.r", [rpar("R", 4)], "R = zeroExtend8(R)", { R: "update" }),

    inst("inc.ri", [rpar("R", 4), par("Imm", 7)], "R = R + signExtend(Imm)", {
        R: "update",
    }),

    inst("call.r", [rpar("Ra", 4)], "lr = pc+2, pc = Ra", {
        Ra: "read",
        lr: "set",
        pc: "update",
        special: ["call"],
    }),
    inst(
        "call.i",
        [par("Imm", 10)],
        "lr = pc+2; pc = (pc & ~3) + signExtend(imm) * 4",
        { lr: "set", pc: "update", special: ["call"] },
    ),

    inst("ret", [], "pc = lr", { lr: "read", pc: "set", special: ["return"] }),

    inst("push.r", [rpar("R", 4)], "sp -= 4; Mem[sp] = R", {
        R: "read",
        sp: "update",
        mem: "write-32",
    }),
    inst("pop.r", [rpar("R", 4)], "R = Mem[sp]; sp += 4", {
        R: "set",
        sp: "update",
        mem: "read-32",
    }),

    inst("push:lr", [], "sp -= 4; Mem[sp] = lr", {
        lr: "read",
        sp: "update",
        mem: "write-32",
    }),
    inst("pop:lr", [], "lr = Mem[sp]; sp += 4", {
        lr: "set",
        sp: "update",
        mem: "read-32",
    }),

    inst("pop:pc", [], "pc = Mem[sp]; sp += 4", {
        pc: "set",
        sp: "update",
        mem: "read-32",
        special: ["return"],
    }),

    inst("jmp.i", [par("Imm", 10)], "pc += signExtend(Imm) * 2", { pc: "update" }),
    inst("jmp.r", [rpar("R", 4)], "pc = R", { R: "read", pc: "set" }),

    inst("bez.rr", [rpar("Rc", 4), rpar("Ra", 4)], "if (!Rc) {pc = Ra}", {
        Rc: "read",
        Ra: "read",
        pc: "update",
        special: ["conditional"],
    }),
    inst("bnz.rr", [rpar("Rc", 4), rpar("Ra", 4)], "if (Rc) {pc = Ra}", {
        Rc: "read",
        Ra: "read",
        pc: "update",
        special: ["conditional"],
    }),
    inst(
        "bez.ri",
        [rpar("Rc", 4), par("Imm", 7)],
        "if (!Rc) {+= signExtend(Imm) * 2}",
        { Rc: "read", pc: "update", special: ["conditional"] },
    ),
    inst(
        "bnz.ri",
        [rpar("Rc", 4), par("Imm", 7)],
        "if (Rc) {+= signExtend(Imm) * 2}",
        { Rc: "read", pc: "update", special: ["conditional"] },
    ),

    inst("cmp:lt.rr", [rpar("Rl", 4), rpar("Rr", 4)], "Rl = Rl < Rr", {
        Rl: "update",
        Rr: "read",
    }),
    inst("cmp:ltu.rr", [rpar("Rl", 4), rpar("Rr", 4)], "Rl = Rl < Rr", {
        Rl: "update",
        Rr: "read",
    }),
    inst(
        "cmp:lt.ri",
        [rpar("Rl", 4), par("Imm", 7)],
        "Rl = Rl < signExtend(Imm)",
        { Rl: "update" },
    ),
    inst("cmp:ltu.ri", [rpar("Rl", 4), par("Imm", 7)], "Rl = Rl < Imm", {
        Rl: "update",
    }),

    inst(
        "skip.rrc",
        [rpar("Rl", 4), rpar("Rr", 4), COND],
        "Skip next if (Rl COND Rr)",
        { Rl: "read", Rr: "read", pc: "update", special: ["conditional", "skip"] },
    ),
    inst(
        "skip.ric",
        [rpar("Rl", 4), par("Imm", 4), COND],
        "Skip next if (Rl COND szex(Imm))... Note (szex is sex/zex based on COND)",
        { Rl: "read", pc: "update", special: ["conditional", "skip"] },
    ),

    inst("ien.r", [rpar("R", 4)], "if (R) enables interrupts", {
        R: "read",
        ie: "set",
    }),
    inst(
        "icl.r",
        [rpar("R", 4)],
        "disables interrupts (places previous value into R)",
        { R: "set", ie: "update" },
    ),
    inst("iret", [], "return from interrupt", {
        pc: "set",
        epc: "read",
        estatus: "read",
        ie: "set",
        special: ["trap-return", "serializing"],
    }),
    inst("wfi", [], "wait for interrupt", { special: ["wait"] }),
    inst("sys.i", [par("Imm", 8)], "Syscall", {
        special: ["trap", "syscall"],
    }),
    inst("brk", [], "Breakpoint", { special: ["trap", "breakpoint"] }),

    inst(
        "mfs.rs",
        [rpar("Rd", 4), SREG],
        "Rd = special[S]  (thread mode: only lr, pc; else privilege fault)",
        { Rd: "set", special: ["sreg-read", "privileged"] },
    ),
    inst(
        "mts.sr",
        [rpar("Rs", 4), SREG],
        "special[S] = Rs  (handler mode only; read-only S faults)",
        { Rs: "read", special: ["sreg-write", "privileged"] },
    ),
] satisfies TInstruction[];

export const instructions = categorize(rawInstructions, CATEGORIES);

// Opcode layout.
// 0000_0000 is the "misc" block:
//   0000_0000_0000_xxxx  zero-operand ops, xxxx = sub-op  (0x0000 = trp, 0x0001 = nop)
//   0000_0000_ssss_RRRR  one-register ops, ssss = 1..15, register in [3:0]
export const LAYOUT: Layout = {
    pins: {
        ...subBlock("000000000000", 4, [
            "trp", // 0x0000: zeroed memory traps
            "nop", // 0x0001
            "ret",
            "push:lr",
            "pop:lr",
            "pop:pc",
            "iret",
            "wfi",
            "brk",
        ]),
        ...subBlock("00000000", 4, [
            null, // sub-op 0 = zero-operand group above
            "not.r",
            "neg.r",
            "bswap.r",
            "clz.r",
            "ctz.r",
            "sex:h.r",
            "sex:b.r",
            "zex:h.r",
            "zex:b.r",
            "call.r",
            "push.r",
            "pop.r",
            "jmp.r",
            "ien.r",
            "icl.r",
        ]),
    },
    families: [
        ["shl.ri", "shr.ri", "sar.ri", "ror.ri"],
        // reg-reg ALU + compare: one block, function = low bits of the opcode
        [...ALU_BIN.map(([n]) => `${n}.rr`), "cmp:lt.rr", "cmp:ltu.rr"],
        ["loh.rr", "sth.rr", "lob.rr", "stb.rr"],
        ["bez.rr", "bnz.rr"],
        ["mfs.rs", "mts.sr"],
    ],
};

export const arch = defineArch({
    name: "worstArch",
    width: 16,
    registers: REGISTERS,
    instructions,
    categories: Object.keys(CATEGORIES),
    state: [...STATE],
    layout: LAYOUT,
    specialRegs: SPECIAL_REGS,
});

export default arch;
