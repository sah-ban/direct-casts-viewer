interface FileSystemEntryLike {
  isFile: boolean
  isDirectory: boolean
  name: string
  fullPath: string
  file?: (success: (file: File) => void, error?: (err: unknown) => void) => void
  createReader?: () => {
    readEntries: (
      success: (entries: FileSystemEntryLike[]) => void,
      error?: (err: unknown) => void,
    ) => void
  }
}

async function readEntryFiles(entry: FileSystemEntryLike): Promise<File[]> {
  if (entry.isFile && entry.file) {
    return new Promise((resolve, reject) => {
      entry.file!(
        (file) => {
          const relPath = entry.fullPath.replace(/^\/+/, '')
          try {
            Object.defineProperty(file, 'webkitRelativePath', {
              value: relPath,
              configurable: true,
            })
          } catch {
            // Some browsers lock webkitRelativePath; fall back silently
          }
          resolve([file])
        },
        (err) => reject(err),
      )
    })
  }

  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader()
    const allEntries: FileSystemEntryLike[] = []

    const readBatch = (): Promise<FileSystemEntryLike[]> =>
      new Promise((resolve, reject) => {
        reader.readEntries(resolve, reject)
      })

    while (true) {
      const batch = await readBatch()
      if (batch.length === 0) break
      allEntries.push(...batch)
    }

    const nested = await Promise.all(allEntries.map(readEntryFiles))
    return nested.flat()
  }

  return []
}

/**
 * Extracts either a single .zip File or a dropped directory tree of Files from a Drop event.
 */
export async function extractDroppedInput(
  dataTransfer: DataTransfer,
): Promise<{ kind: 'zip'; file: File } | { kind: 'files'; files: File[] } | null> {
  const items = Array.from(dataTransfer.items ?? [])
  const entries: FileSystemEntryLike[] = items
    .map((item) => {
      const fn = (item as unknown as { webkitGetAsEntry?: () => FileSystemEntryLike | null })
        .webkitGetAsEntry
      return typeof fn === 'function' ? fn.call(item) : null
    })
    .filter((entry): entry is FileSystemEntryLike => entry !== null)

  if (entries.length > 0 && entries.some((e) => e.isDirectory)) {
    const nested = await Promise.all(entries.map(readEntryFiles))
    const files = nested.flat()
    return files.length > 0 ? { kind: 'files', files } : null
  }

  const files = Array.from(dataTransfer.files ?? [])
  if (files.length === 0) return null

  const zipFile = files.find((f) => f.name.toLowerCase().endsWith('.zip'))
  if (zipFile) {
    return { kind: 'zip', file: zipFile }
  }

  return { kind: 'files', files }
}
