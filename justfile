top := "top"

# FPGA part: Nexys A7-100T (must match fpga/*.xdc)
part := "xc7a100tcsg324-1"
# vivado binary; override with VIVADO=/path/to/vivado if it isn't on PATH
vivado := env("VIVADO", "vivado")
vivado_out := "build/vivado"
vivado_flags := "-mode batch -nojournal -log " + vivado_out + "/vivado.log -tempDir " + vivado_out + "/.Xil"

lint:
    verilator --lint-only -Wall -f rtl/files.f --top-module {{top}}

# sim:
#     verilator --cc --exe --build -f rtl/files.f sim/verilator/tb_top.cpp -Mdir build

test filter="":
    pytest sim/coco -k "{{filter}}"

clean:
    rm -fr build

_vivado-check:
    @command -v {{vivado}} >/dev/null || { echo "vivado not found: source <install>/Vivado/<ver>/settings64.sh or set VIVADO=/path/to/vivado"; exit 1; }
    @mkdir -p {{vivado_out}}

# synthesize only (no xdc needed)
synth: _vivado-check
    {{vivado}} {{vivado_flags}} -source fpga/build.tcl -tclargs "{{part}}" {{top}} {{vivado_out}} synth

# full flow -> build/vivado/<top>.bit
bit: _vivado-check
    {{vivado}} {{vivado_flags}} -source fpga/build.tcl -tclargs "{{part}}" {{top}} {{vivado_out}} bit

# flash the bitstream over JTAG
program: _vivado-check
    {{vivado}} {{vivado_flags}} -source fpga/program.tcl -tclargs {{vivado_out}}/{{top}}.bit

# open the elaborated (RTL) design + schematic in the GUI
elab: _vivado-check
    {{vivado}} -mode gui -nojournal -log {{vivado_out}}/elab.log -tempDir {{vivado_out}}/.Xil -source fpga/elab.tcl -tclargs "{{part}}" {{top}} &

# open a checkpoint in the GUI: stage = synth | place | route
open stage="route": _vivado-check
    {{vivado}} -nojournal -log {{vivado_out}}/gui.log -tempDir {{vivado_out}}/.Xil {{vivado_out}}/post_{{stage}}.dcp &

# print timing + utilization summary of the last run: stage = synth | route
timing stage="route":
    @grep -A 8 'Design Timing Summary' {{vivado_out}}/post_{{stage}}_timing.rpt | tail -n +5
    @echo
    @grep -A 14 '^1\. Slice Logic' {{vivado_out}}/post_{{stage}}_util.rpt | grep -E '^\| (Slice LUTs|Slice Registers|LUT as Logic|Register as Flip Flop)'
    @echo
    @echo "worst setup paths: {{vivado_out}}/post_{{stage}}_timing_setup.rpt"
