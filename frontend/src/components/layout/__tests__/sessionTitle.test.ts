import { initialSessionTitle } from "../sessionTitle";

describe("initialSessionTitle", () => {
  it("normalizes whitespace and keeps a useful title within 40 characters", () => {
    expect(initialSessionTitle("  Test   a strategy with a long   multi-line prompt ")).toBe("Test a strategy with a long multi-line…");
  });

  it("uses the translated fallback instead of a raw one-word title", () => {
    expect(initialSessionTitle("hi", [], "New conversation")).toBe("New conversation");
  });

  it("uses attachment names when the prompt is empty", () => {
    expect(initialSessionTitle("", ["report.pdf"])).toBe("report.pdf");
  });
});
