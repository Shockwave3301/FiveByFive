import { useRef, useState } from 'react'
import css from './App.module.css'
import { downloadBackup, shareBackup, workoutsSinceBackup } from './backup'
import { EXERCISES, isSkipped, isSuccess, nextReps, usesSmallJumps } from './program'
import type { ExerciseLog, Workout } from './program'
import { parseData } from './storage'
import type { Data } from './storage'
import { Confirm, WeightInput, WorkSets, formatSets } from './ui'

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

const countWorkouts = (count: number) => `${count} ${count === 1 ? 'workout' : 'workouts'}`

interface HistoryProps {
  data: Data
  onEdit: (workout: Workout) => void
  onDelete: (date: string) => void
  onBackedUp: (time: string) => void
  onImport: (data: Data) => void
}

export function History({ data, onEdit, onDelete, onBackedUp, onImport }: HistoryProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  /** Date of the workout being edited. */
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Workout | null>(null)
  const [importing, setImporting] = useState<Data | null>(null)
  const [message, setMessage] = useState('')

  async function share() {
    const time = await shareBackup(data)
    if (time) onBackedUp(time)
  }

  async function readFile(input: HTMLInputElement) {
    const file = input.files?.[0]
    if (!file) return
    setMessage('')
    try {
      setImporting(parseData(await file.text()))
    } catch {
      setMessage('That file is not a valid Five by Five backup. Nothing was changed.')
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
            {editing !== workout.date && (
              <button
                aria-label={`Edit workout ${workout.type}, ${formatDate(workout.date)}`}
                onClick={() => setEditing(workout.date)}
              >
                Edit
              </button>
            )}
          </header>
          {editing === workout.date ? (
            <Editor
              data={data}
              workout={workout}
              onSave={(edited) => {
                onEdit(edited)
                setEditing(null)
              }}
              onCancel={() => setEditing(null)}
              onDelete={() => setDeleting(workout)}
            />
          ) : (
            <ul>
              {workout.exercises.map((log) => (
                <LogLine key={log.exercise} log={log} />
              ))}
            </ul>
          )}
        </article>
      ))}

      <p className={css.backup}>
        {data.backedUpAt
          ? `Last backup ${formatDate(data.backedUpAt)}. ${countWorkouts(workoutsSinceBackup(data))} since then.`
          : 'No backup yet. Your workouts are only on this phone.'}
      </p>
      <button className={css.primary} onClick={() => void share()}>
        Back up
      </button>
      <div className={css.row}>
        <button className={css.secondary} onClick={() => onBackedUp(downloadBackup(data))}>
          Export
        </button>
        <button className={css.secondary} onClick={() => fileInput.current?.click()}>
          Import
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".json,.txt,application/json,text/plain"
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
            setEditing(null)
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

interface EditorProps {
  data: Data
  workout: Workout
  onSave: (workout: Workout) => void
  onCancel: () => void
  onDelete: () => void
}

function Editor({ data, workout, onSave, onCancel, onDelete }: EditorProps) {
  const [logs, setLogs] = useState(workout.exercises)

  const change = (index: number, changes: Partial<ExerciseLog>) =>
    setLogs(logs.map((log, i) => (i === index ? { ...log, ...changes } : log)))

  return (
    <div className={css.editor}>
      {logs.map(({ exercise, weight, sets }, i) => (
        <section key={exercise}>
          <h3>{EXERCISES[exercise].name}</h3>
          <WeightInput
            exercise={exercise}
            weight={weight}
            smallJumps={usesSmallJumps(data, exercise)}
            onChange={(changed) => change(i, { weight: changed })}
          />
          <WorkSets
            exercise={exercise}
            sets={sets}
            onTap={(tapped) =>
              change(i, { sets: sets.map((reps, j) => (j === tapped ? nextReps(reps) : reps)) })
            }
          />
        </section>
      ))}
      <div className={css.row}>
        <button className={css.secondary} onClick={onCancel}>
          Cancel
        </button>
        <button
          className={css.primary}
          disabled={logs.every((log) => isSkipped(log.sets))}
          onClick={() => onSave({ ...workout, exercises: logs })}
        >
          Save
        </button>
      </div>
      <button className={css.delete} onClick={onDelete}>
        Delete workout
      </button>
    </div>
  )
}

function LogLine({ log: { exercise, weight, sets } }: { log: ExerciseLog }) {
  const skipped = isSkipped(sets)
  const failed = !skipped && !isSuccess(sets)
  return (
    <li className={failed ? css.failed : skipped ? css.skipped : undefined}>
      {EXERCISES[exercise].name} {weight} kg:{' '}
      {skipped ? 'skipped' : <b>{formatSets(sets)}</b>}
      {failed && <em>✕ failed</em>}
    </li>
  )
}
