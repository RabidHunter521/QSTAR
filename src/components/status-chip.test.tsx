// @vitest-environment node
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { StatusChip } from "./status-chip";

describe("StatusChip", () => {
  it.each([
    ["draft", "chip-draft"],
    ["submitted", "chip-info"],
    ["returned", "chip-warn"],
    ["approved", "chip-ok"],
    ["locked", "chip-solid"],
    ["published", "chip-solid"],
  ])("maps %s to %s", (status, expectedClass) => {
    const html = renderToStaticMarkup(<StatusChip status={status}>Label</StatusChip>);
    expect(html).toContain(expectedClass);
    expect(html).toContain("Label");
  });

  it("falls back to chip-draft for unknown statuses", () => {
    const html = renderToStaticMarkup(<StatusChip status="whatever">X</StatusChip>);
    expect(html).toContain("chip-draft");
  });
});
