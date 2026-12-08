// An opened `.imgly` file holds its images and fonts as engine buffers, gone after a reload: they are kept first.

interface ArchiveEngine {
  editor: {
    findAllTransientResources(): Array<{ URL: string }>;
    getBufferLength(uri: string): number;
    getBufferData(uri: string, offset: number, length: number): Uint8Array;
    getMimeType(uri: string): Promise<string>;
    relocateResource(currentUrl: string, relocatedUrl: string): void;
  };
}

/** Keeps each buffer the archive loaded with `keep`, which answers the kept file's uri, and points the design at it. */
export async function keepArchiveResources(
  engine: ArchiveEngine,
  keep: (bytes: Uint8Array, mimeType: string) => Promise<string>
): Promise<void> {
  const { editor } = engine;
  for (const { URL: uri } of editor.findAllTransientResources()) {
    if (!uri.startsWith('buffer:')) continue;
    const bytes = editor.getBufferData(uri, 0, editor.getBufferLength(uri));
    const mimeType = await editor
      .getMimeType(uri)
      .catch(() => 'application/octet-stream');
    editor.relocateResource(uri, await keep(bytes, mimeType));
  }
}
