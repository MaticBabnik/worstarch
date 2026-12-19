module top(
    input logic clk,
    input logic nrst,

    output logic led
);

logic [31:0] counter;

always_ff @(posedge clk) begin
    if (!nrst) begin
        counter <= 0;
        led <= 0;
    end else if (counter >= 9) begin
        counter <= 0;
        led <= ~led;
    end else begin
        counter <= counter + 1;
    end
end

endmodule
