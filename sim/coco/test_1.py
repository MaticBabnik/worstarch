from itertools import pairwise as pw
from pathlib import Path

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import ClockCycles, RisingEdge

ROOT = Path(__file__).resolve().parents[2]

@cocotb.test()
async def blinks_every_10_cycles(dut):
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())

    dut.nrst.value = 0
    await ClockCycles(dut.clk, 2)
    dut.nrst.value = 1
    assert int(dut.led.value) == 0

    prev = int(dut.led.value)
    toggles = []
    for cycle in range(100):
        await RisingEdge(dut.clk)
        now = int(dut.led.value)
        if now != prev:
            toggles.append(cycle)
            prev = now

    gaps = {b - a for a, b in pw(toggles)}
    assert gaps == {10}, f"toggle gaps {gaps}, toggles at {toggles}"


def test_top():
    from cocotb_tools.runner import get_runner

    runner = get_runner("verilator")
    runner.build(
        sources=[ROOT / "rtl/top.sv"],
        hdl_toplevel="top",
        waves=True,
        build_dir=ROOT / "build/sim_top",
    )
    runner.test(hdl_toplevel="top", test_module="test_1", waves=True)