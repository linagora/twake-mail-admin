// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
const confirm = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => confirm }));

import { useDiscardGuard } from "./staged-changes";

const onClose = vi.fn();

const requestCloseWith = (changeCount: number) =>
  renderHook(() => useDiscardGuard(changeCount, onClose)).result.current;

describe("useDiscardGuard", () => {
  beforeEach(() => {
    confirm.mockReset();
    onClose.mockReset();
  });

  it("closes at once, without asking and synchronously, when nothing would be lost", () => {
    expect(requestCloseWith(0)()).toBeUndefined();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("returns no promise when it asks, so that onClick and onOpenChange can take it", async () => {
    confirm.mockResolvedValue(true);

    expect(requestCloseWith(2)()).toBeUndefined();

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ destructive: true }));
  });

  it("keeps the dialog open when the operator keeps editing", async () => {
    confirm.mockResolvedValue(false);

    requestCloseWith(1)();

    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(onClose).not.toHaveBeenCalled();
  });
});
