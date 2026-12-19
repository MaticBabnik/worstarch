# WorstArch soft core implementation

doesn't do much for now.. Will be a 5 stage risc-like CPU one day...

## Dependencies

A GNU/Linux system is assumed. Oh you run windows? womp womp get a real OS.

```sh
uv              # for cocotb... somewhat modern python too
bun             # web stuff, might be needed for asm/disasm
just            # command runner
gcc >=16        # future tooling
verilator       # for cocotb & other testbenches
vivado 2025.2   # expected on path or pointed at by VIVADO env var; only needed for FPGA
```

might offer a nix flake one day but good luck with vivado :)

![chud branch predictor bottom text](doc/branchpredictor.webp)
