// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import ReservedHint from "./reserved-hint";

afterEach(cleanup);

const TEXT = "This user belongs to another domain";

const reservation = (container: HTMLElement) => container.querySelector("[data-reserved-text]")!;

describe("reserved hint", () => {
  it("shows the text, with its id and class, over the reserved room", () => {
    const { container } = render(<ReservedHint show text={TEXT} id="hint" className="text-orange-600" />);

    const hint = screen.getByText(TEXT);
    expect(hint.id).toBe("hint");
    expect(hint.className).toContain("text-orange-600");
    expect(hint.className).toContain("row-start-1");
    expect(reservation(container).className).toContain("row-start-1");
  });

  it("keeps the room of the hidden text without exposing it", () => {
    const { container } = render(<ReservedHint show={false} text={TEXT} id="hint" />);

    expect(screen.queryByText(TEXT)).toBeNull();
    expect(document.getElementById("hint")).toBeNull();
    const room = reservation(container);
    expect(room.getAttribute("data-reserved-text")).toBe(TEXT);
    expect(room.getAttribute("aria-hidden")).toBe("true");
    expect(room.className).toContain("invisible");
    expect(room.className).toContain("before:content-[attr(data-reserved-text)]");
  });
});
