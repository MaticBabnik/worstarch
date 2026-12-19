# Open the elaborated (RTL, pre-synthesis) design in the GUI with its schematic.
# usage: vivado -mode gui -source fpga/elab.tcl -tclargs <part> <top>
lassign $argv part top
source [file join [file dirname [info script]] sources.tcl]
synth_design -rtl {*}[synth_opts $top $part $incs]
show_schematic [concat [get_cells] [get_ports]]
