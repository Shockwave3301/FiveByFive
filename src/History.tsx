import { useRef, useState } from 'react'
import css from './App.module.css'
import { EXERCISES, isSkipped, isSuccess } from './program'
import type { ExerciseLog, Workout } from './program'
import { parseData } from './storage'
import type { Data } from './storage'
import { Confirm } from './ui'

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

const countWorkouts = (count: number) => `${count} ${count === 1 ? 'workout' : 'workouts'}`

function exportData(data: Data) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = `five-by-five-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

interface HistoryProps {
  data: Data
  onDelete: (date: string) => void
  onImport: (data: Data) => void
}

export function History({ data, onDelete, onImport }: HistoryProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [deleting, setDeleting] = useState<Workout | null>(null)
  const [importing, setImporting] = useState<Data | null>(null)
  const [message, setMessage] = useState('')

  async function readFile(input: HTMLInputElement) {
    const file = input.files?.[0]
    if (!file) return
    setMessage('')
    try {
      setImporting(parseData(await file.text()))
    } catch {
      setMessage('That file is not a valid Five by Five export. Nothing was changed.')
    }
    input.value = '' // so that the same file can be picked again
  }

  return (
    <>
      <h1>History</h1>
      {data.history.length === 0 && <p>No workouts saved yet.</p>}
      {data.history.toReversed().map((workout) => (
        <article key={workout.date} className={css.entry}>
          <header>
            <h2>
              {formatDate(workout.date)} <b>{workout.type}</b>
            </h2>
            <button
              aria-label={`Delete workout ${workout.type}, ${formatDate(workout.date)}`}
              onClick={() => setDeleting(workout)}
            >
              Delete
            </button>
          </header>
          <ul>
            {workout.exercises.map((log) => (
              <LogLine key={log.exercise} log={log} />
            ))}
          </ul>
        </article>
      ))}

      <div className={css.row}>
        <button className={css.secondary} onClick={() => exportData(data)}>
          Export
        </button>
        <button className={css.secondary} onClick={() => fileInput.current?.click()}>
          Import
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        aria-label="Import file"
        hidden
        onChange={(event) => void readFile(event.target)}
      />
      <p role="status">{message}</p>

      {deleting && (
        <Confirm
          title="Delete workout?"
          text={`Workout ${deleting.type} from ${formatDate(deleting.date)} will be gone for good. Your next weights will be worked out without it.`}
          action="Delete"
          onConfirm={() => {
            onDelete(deleting.date)
            setDeleting(null)
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
      {importing && (
        <Confirm
          title="Replace all data?"
          text={`Everything in the app (${countWorkouts(data.history.length)}) will be replaced by the file (${countWorkouts(importing.history.length)}).`}
          action="Replace"
          onConfirm={() => {
            onImport(importing)
            setImporting(null)
            setMessage(`Imported ${countWorkouts(importing.history.length)}.`)
          }}
          onCancel={() => setImporting(null)}
        />
      )}
    </>
  )
}

function LogLine({ log: { exercise, weight, sets } }: { log: ExerciseLog }) {
  const skipped = isSkipped(sets)
  const failed = !skipped && !isSuccess(sets)
  return (
    <li className={failed ? css.failed : skipped ? css.skipped : undefined}>
      {EXERCISES[exercise].name} {weight} kg:{' '}
      {skipped ? 'skipped' : <b>{sets.map((reps) => reps ?? '–').join(' ')}</b>}
      {failed && <em>✕ failed</em>}
    </li>
  )
}
