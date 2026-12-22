import { useEffect, useReducer, useState } from 'react'
import css from './App.module.css'
import {
  EXERCISES,
  REST_EXTRA_SECONDS,
  REST_SECONDS,
  TARGET_REPS,
  WORKOUTS,
  isSkipped,
  nextType,
  nextWeight,
  warmups,
} from './program'
import type { ExerciseId, NextWeight, Reps, Workout } from './program'
import { newDraft } from './storage'
import type { Data, Draft, DraftExercise } from './storage'
import { Confirm, WeightInput } from './ui'

interface WorkoutScreenProps {
  data: Data
  onDraft: (draft: Draft) => void
  onFinish: (workout: Workout) => void
}

export function WorkoutScreen({ data, onDraft, onFinish }: WorkoutScreenProps) {
  const [confirming, setConfirming] = useState(false)
  const draft = data.draft ?? newDraft(nextType(data.history))

  const logs = draft.exercises.map(({ weight, sets }, i) => {
    const exercise = WORKOUTS[draft.type][i]
    return {
      exercise,
      weight: weight ?? nextWeight(data.history, exercise, data.starts).weight,
      sets,
    }
  })
  const allSets = logs.flatMap((log) => log.sets)
  const untouched = allSets.filter((reps) => reps === null).length

  function change(index: number, changes: Partial<DraftExercise>, rest: Pick<Draft, 'restEndsAt'> = {}) {
    const exercises = draft.exercises.map((entry, i) =>
      i === index ? { ...entry, ...changes } : entry,
    )
    onDraft({ ...draft, exercises, ...rest })
  }

  function tapSet(index: number, setIndex: number) {
    const { weight, sets } = logs[index]
    const current = sets[setIndex]
    const next = current === null ? TARGET_REPS : current === 0 ? null : current - 1
    // Fix the weight too: it is now the weight these reps were done with.
    const changes = { weight, sets: sets.map((reps, i) => (i === setIndex ? next : reps)) }

    // Finishing a set starts a rest, unless it was the last one. Correcting its reps doesn't.
    if (current === null && untouched > 1) {
      change(index, changes, { restEndsAt: Date.now() + REST_SECONDS * 1000 })
    } else if (current === null || next === null) {
      change(index, changes, { restEndsAt: undefined })
    } else {
      change(index, changes)
    }
  }

  const finish = () =>
    onFinish({ date: new Date().toISOString(), type: draft.type, exercises: logs })

  return (
    <>
      <h1>Workout {draft.type}</h1>
      {logs.map((log, i) => (
        <ExerciseCard
          key={log.exercise}
          exercise={log.exercise}
          weight={log.weight}
          sets={log.sets}
          warmupsDone={draft.exercises[i].warmupsDone}
          onChange={(changes) => change(i, changes)}
          onTapSet={(setIndex) => tapSet(i, setIndex)}
        />
      ))}
      <button
        className={css.primary}
        disabled={untouched === allSets.length}
        onClick={() => (untouched > 0 ? setConfirming(true) : finish())}
      >
        Finish workout
      </button>
      {confirming && (
        <Confirm
          title="Finish workout?"
          text={`${untouched} ${untouched === 1 ? 'set is' : 'sets are'} still untouched. An exercise with only some sets done counts as failed. One with no sets done is skipped.`}
          action="Finish"
          onConfirm={finish}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  )
}

interface ExerciseCardProps {
  exercise: ExerciseId
  weight: number
  sets: Reps[]
  warmupsDone: string[]
  onChange: (changes: Partial<DraftExercise>) => void
  onTapSet: (setIndex: number) => void
}

function ExerciseCard({
  exercise,
  weight,
  sets,
  warmupsDone,
  onChange,
  onTapSet,
}: ExerciseCardProps) {
  const [editing, setEditing] = useState(false)
  const { name } = EXERCISES[exercise]
  const warmupSets = warmups(exercise, weight).flatMap((step) =>
    Array.from({ length: step.sets }, (_, i) => ({ ...step, key: `${step.weight}-${i}` })),
  )

  function tapWarmup(key: string) {
    onChange({
      warmupsDone: warmupsDone.includes(key)
        ? warmupsDone.filter((done) => done !== key)
        : [...warmupsDone, key],
    })
  }

  return (
    <section className={css.exercise}>
      <header>
        <h2>
          {name}
          <small>
            {sets.length}×{TARGET_REPS}
          </small>
        </h2>
        <button
          className={css.weight}
          aria-label={`${name}: ${weight} kg, change weight`}
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
        >
          {weight}
          <small>kg</small>
        </button>
      </header>

      {editing && (
        <WeightInput
          exercise={exercise}
          weight={weight}
          onChange={(changed) => onChange({ weight: changed })}
        />
      )}

      {warmupSets.length > 0 ? (
        <details open>
          <summary>Warm-up</summary>
          <div className={css.sets}>
            {warmupSets.map((set) => (
              <button
                key={set.key}
                className={css.warmup}
                aria-label={`Warm-up ${set.weight} kg, ${set.reps} reps`}
                aria-pressed={warmupsDone.includes(set.key)}
                onClick={() => tapWarmup(set.key)}
              >
                <span>{set.weight}</span>
                <small>×{set.reps}</small>
              </button>
            ))}
          </div>
        </details>
      ) : (
        <p>No warm-up at this weight</p>
      )}

      <div className={css.sets}>
        {sets.map((reps, i) => (
          <button
            key={i}
            className={css.set}
            data-reps={reps ?? 'untouched'}
            aria-label={`${name} set ${i + 1}: ${reps === null ? 'untouched' : `${reps} ${reps === 1 ? 'rep' : 'reps'}`}`}
            onClick={() => onTapSet(i)}
          >
            {reps}
          </button>
        ))}
      </div>
    </section>
  )
}

interface RestTimerProps {
  endsAt: number
  /** Called with the new end time, or undefined to stop resting. */
  onChange: (endsAt: number | undefined) => void
}

export function RestTimer({ endsAt, onChange }: RestTimerProps) {
  const [, redraw] = useReducer((count: number) => count + 1, 0)
  const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
  const over = seconds === 0

  useEffect(() => {
    if (endsAt <= Date.now()) return
    const interval = setInterval(() => {
      redraw()
      if (endsAt <= Date.now()) {
        clearInterval(interval)
        navigator.vibrate?.([300, 150, 300])
      }
    }, 250)
    return () => clearInterval(interval)
  }, [endsAt])

  return (
    <section className={css.rest} data-over={over} aria-label="Rest timer">
      <strong role={over ? 'status' : 'timer'}>
        {over ? 'Rest over' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}
      </strong>
      <button
        aria-label={`Add ${REST_EXTRA_SECONDS} seconds of rest`}
        onClick={() => onChange(Math.max(endsAt, Date.now()) + REST_EXTRA_SECONDS * 1000)}
      >
        +{REST_EXTRA_SECONDS} s
      </button>
      <button onClick={() => onChange(undefined)}>{over ? 'Close' : 'Skip'}</button>
    </section>
  )
}

const CHANGE_LABELS: Record<NextWeight['change'], string> = {
  start: 'Starting weight',
  up: '↑ Goes up',
  repeat: '= Repeats',
  deload: '↓ Deloads',
}

interface SummaryProps {
  data: Data
  saved: Workout
  onContinue: () => void
}

export function Summary({ data, saved, onContinue }: SummaryProps) {
  return (
    <>
      <h1>Workout {saved.type} saved</h1>
      <p>Next time you do these exercises:</p>
      <ul className={css.summary}>
        {saved.exercises.map(({ exercise, sets }) => {
          const { weight, change } = nextWeight(data.history, exercise, data.starts)
          return (
            <li key={exercise}>
              <div>
                <h2>{EXERCISES[exercise].name}</h2>
                <span data-change={change}>
                  {isSkipped(sets) && 'Skipped. '}
                  {CHANGE_LABELS[change]}
                </span>
              </div>
              <strong>
                {weight}
                <small>kg</small>
              </strong>
            </li>
          )
        })}
      </ul>
      <button className={css.primary} onClick={onContinue}>
        Show workout {nextType(data.history)}
      </button>
    </>
  )
}
