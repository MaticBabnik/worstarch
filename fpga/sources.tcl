# Shared: read rtl/files.f + fpga/*.xdc. Sets $root, $srcs, $incs, $xdcs.

set root [file normalize [file join [file dirname [info script]] ..]]

proc read_filelist {f root} {
    set fh [open $f]
    set srcs {}
    set incs {}
    foreach line [split [read $fh] "\n"] {
        set line [string trim [regsub {//.*$} $line ""]]
        if {$line eq ""} continue
        if {[string match "+incdir+*" $line]} {
            foreach d [lrange [split $line +] 2 end] {
                if {$d ne ""} { lappend incs [file join $root $d] }
            }
            continue
        }
        # skip other tool flags (-Wno-..., +define+, ...)
        if {[string match "-*" $line] || [string match "+*" $line]} continue
        lappend srcs [file join $root $line]
    }
    close $fh
    return [list $srcs $incs]
}

lassign [read_filelist [file join $root rtl files.f] $root] srcs incs
read_verilog -sv $srcs

set xdcs [glob -nocomplain [file join $root fpga *.xdc]]
foreach x $xdcs { read_xdc $x }

proc synth_opts {top part incs} {
    set o [list -top $top -part $part]
    if {[llength $incs]} { lappend o -include_dirs $incs }
    return $o
}
