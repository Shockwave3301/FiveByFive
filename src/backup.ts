import type { Data } from './storage'

/** How many workouts to save before suggesting a backup. */
export const BACKUP_EVERY = 5

export function workoutsSinceBackup({ history, backedUpAt }: Data): number {
  if (!backedUpAt) return history.length
  const since = Date.parse(backedUpAt)
  return history.filter(({ date }) => Date.parse(date) > since).length
}

function backupFile(data: Data, backedUpAt: string, extension: 'json' | 'txt') {
  return new File(
    [JSON.stringify({ ...data, backedUpAt }, null, 2)],
    `five-by-five-${backedUpAt.slice(0, 10)}.${extension}`,
    { type: extension === 'json' ? 'application/json' : 'text/plain' },
  )
}

/** Saves a backup in the phone's downloads. Returns the time of the backup. */
export function downloadBackup(data: Data): string {
  const backedUpAt = new Date().toISOString()
  const file = backupFile(data, backedUpAt, 'json')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  return backedUpAt
}

/**
 * Opens the phone's share sheet, or downloads the backup where sharing files isn't possible.
 * Returns the time of the backup, or null if the share sheet was closed.
 */
export async function shareBackup(data: Data): Promise<string | null> {
  const backedUpAt = new Date().toISOString()
  // Android's share sheet doesn't accept .json files.
  const files = [backupFile(data, backedUpAt, 'txt')]
  if (!navigator.canShare?.({ files })) return downloadBackup(data)
  try {
    await navigator.share({ files })
    return backedUpAt
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null
    return downloadBackup(data)
  }
}
