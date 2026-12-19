# usage: vivado -mode batch -source fpga/program.tcl -tclargs <bitfile>
lassign $argv bit
open_hw_manager
connect_hw_server
open_hw_target
set dev [lindex [get_hw_devices -filter {PART =~ xc*}] 0]
current_hw_device $dev
set_property PROGRAM.FILE $bit $dev
program_hw_devices $dev
close_hw_manager
