top := "top"

lint:
    verilator --lint-only -Wall -f rtl/files.f --top-module {{top}}

# sim:
#     verilator --cc --exe --build -f rtl/files.f sim/verilator/tb_top.cpp -Mdir build

test filter="":
    pytest sim/coco -k "{{filter}}"

clean:
    rm -fr build