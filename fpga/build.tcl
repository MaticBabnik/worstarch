# Non-project Vivado flow.
# usage: vivado -mode batch -source fpga/build.tcl -tclargs <part> <top> <outdir> <synth|bit>

if {[llength $argv] != 4} {
    puts "usage: -tclargs <part> <top> <outdir> <synth|bit>"
    exit 1
}
lassign $argv part top outdir stage

if {$part eq ""} {
    puts "ERROR: no FPGA part set (set `part` in the justfile)"
    exit 1
}

set outdir [file normalize $outdir]
file mkdir $outdir
source [file join [file dirname [info script]] sources.tcl]

proc timing_reports {outdir stage} {
    # summary (+ .rpx: open in the GUI via Reports > Timing > Open... for clickable paths)
    report_timing_summary -max_paths 10 -report_unconstrained \
        -file $outdir/${stage}_timing.rpt -rpx $outdir/${stage}_timing.rpx
    # 10 worst setup paths, with every cell/net on the path
    report_timing -delay_type max -max_paths 10 -nworst 1 -sort_by slack -input_pins \
        -file $outdir/${stage}_timing_setup.rpt
    report_timing -delay_type min -max_paths 10 -nworst 1 -sort_by slack \
        -file $outdir/${stage}_timing_hold.rpt
    report_utilization -hierarchical -file $outdir/${stage}_util_hier.rpt
    report_utilization -file $outdir/${stage}_util.rpt
}

# --- synth ---
synth_design {*}[synth_opts $top $part $incs]
write_checkpoint -force $outdir/post_synth.dcp
timing_reports $outdir post_synth
# constraint/clocking sanity checks (missing constraints, CDC, bad clocking)
report_methodology -file $outdir/post_synth_methodology.rpt

if {$stage eq "synth"} { exit 0 }

if {![llength $xdcs]} {
    puts "ERROR: no fpga/*.xdc found; can't place & route without pin constraints"
    exit 1
}

# --- impl ---
opt_design
place_design
phys_opt_design
write_checkpoint -force $outdir/post_place.dcp

route_design
write_checkpoint -force $outdir/post_route.dcp
timing_reports $outdir post_route
report_clock_utilization -file $outdir/post_route_clocks.rpt
report_drc               -file $outdir/post_route_drc.rpt
report_power             -file $outdir/post_route_power.rpt

if {[get_property SLACK [get_timing_paths -max_paths 1 -nworst 1 -setup]] < 0} {
    puts "CRITICAL WARNING: timing not met, see $outdir/post_route_timing.rpt"
}

write_bitstream -force $outdir/$top.bit
puts "bitstream: $outdir/$top.bit"
