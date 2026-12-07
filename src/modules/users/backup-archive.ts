/**
 * The checks made on a mailboxes backup before it is uploaded: WebAdmin answers 400 to an
 * empty body or to anything that is not a ZIP archive, so neither is ever sent.
 */

/** Why a picked file cannot be restored, as an i18n key; null when it can. */
export type BackupArchiveError = "users.tasks.restoreBackup.emptyArchive" | "users.tasks.restoreBackup.notZip";

// A ZIP starts with a local file header, or with the end of central directory of an archive without entries
const ZIP_SIGNATURES: readonly (readonly number[])[] = [
  [0x50, 0x4b, 0x03, 0x04],
  [0x50, 0x4b, 0x05, 0x06],
];

const SIGNATURE_LENGTH = 4;

const startsWithZipSignature = (header: Uint8Array): boolean =>
  ZIP_SIGNATURES.some((signature) => signature.every((byte, index) => header[index] === byte));

const readHeader = (file: Blob): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file.slice(0, SIGNATURE_LENGTH));
  });

/** Checks the content, not the name: a renamed archive is fine, a `.zip` that is not one is refused. */
export async function backupArchiveError(file: Blob): Promise<BackupArchiveError | null> {
  if (file.size === 0) return "users.tasks.restoreBackup.emptyArchive";
  return startsWithZipSignature(await readHeader(file)) ? null : "users.tasks.restoreBackup.notZip";
}
