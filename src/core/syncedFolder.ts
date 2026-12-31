/**
 * Feature-detected wrapper around the File System Access API so Chromium users
 * can write backups straight into a locally synced cloud folder (Google Drive,
 * Dropbox, iCloud) without any server account.
 */
export function isFileSystemAccessSupported(): boolean {
  return typeof window !== "undefined" && "showSaveFilePicker" in window;
}

interface SaveFilePickerOptions {
  suggestedName?: string;
  types?: { description: string; accept: Record<string, string[]> }[];
}

interface FileSystemAccessWindow extends Window {
  showSaveFilePicker: (options?: SaveFilePickerOptions) => Promise<FileSystemFileHandle>;
}

export async function saveJsonToSyncedFolder(
  data: unknown,
  suggestedName: string
): Promise<"saved" | "cancelled"> {
  if (!isFileSystemAccessSupported()) {
    throw new Error("File System Access API is not supported in this browser.");
  }

  const win = window as unknown as FileSystemAccessWindow;
  let handle: FileSystemFileHandle;
  try {
    handle = await win.showSaveFilePicker({
      suggestedName,
      types: [
        {
          description: "JSON backup",
          accept: { "application/json": [".json"] },
        },
      ],
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return "cancelled";
    }
    throw err;
  }

  const writable = await handle.createWritable();
  try {
    await writable.write(JSON.stringify(data, null, 2));
  } finally {
    await writable.close();
  }
  return "saved";
}
