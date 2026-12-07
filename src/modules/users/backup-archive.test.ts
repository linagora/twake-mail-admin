// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { backupArchiveError } from "./backup-archive";

const ZIP_HEADER = [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00];
const EMPTY_ZIP = [0x50, 0x4b, 0x05, 0x06, ...new Array(18).fill(0)];

const fileOf = (bytes: number[] | string, name: string, type = "") => new File([typeof bytes === "string" ? bytes : new Uint8Array(bytes)], name, { type });

describe("backup archive check", () => {
  it("accepts a ZIP archive", async () => {
    expect(await backupArchiveError(fileOf(ZIP_HEADER, "backup.zip", "application/zip"))).toBeNull();
  });

  it("accepts a ZIP archive without entries", async () => {
    expect(await backupArchiveError(fileOf(EMPTY_ZIP, "backup.zip"))).toBeNull();
  });

  it("reads the content, not the name: a renamed archive is accepted", async () => {
    expect(await backupArchiveError(fileOf(ZIP_HEADER, "backup.bin"))).toBeNull();
  });

  it("refuses a file named .zip that is not a ZIP archive", async () => {
    expect(await backupArchiveError(fileOf("From: bob@example.com", "backup.zip", "application/zip")))
      .toBe("users.tasks.restoreBackup.notZip");
  });

  it("refuses a file too short to be a ZIP archive", async () => {
    expect(await backupArchiveError(fileOf([0x50, 0x4b], "backup.zip"))).toBe("users.tasks.restoreBackup.notZip");
  });

  it("refuses an empty file", async () => {
    expect(await backupArchiveError(fileOf([], "backup.zip"))).toBe("users.tasks.restoreBackup.emptyArchive");
  });
});
