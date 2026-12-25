import { useEffect, useReducer, useState } from 'react'
import css from './App.module.css'
import { BACKUP_EVERY, workoutsSinceBackup } from './backup'
import {
  EXERCISES,
  REST_EXTRA_SECONDS,
  REST_SECONDS,
  TARGET_REPS,
  WORKOUTS,
  isSkipped,
  lastLog,
  nextReps,
  nextType,
  nextWeight,
  platesPerSide,
  usesSmallJumps,
  warmups,
  weightAfterBreak,
} from './program'
import type { ExerciseId, ExerciseLog, NextWeight, Reps, Workout } from './program'
import { newDraft } from './storage'
import type { Data, Draft, DraftExercise } from './storage'
import { Confirm, WeightInput, WorkSets, formatSets } from './ui'

interface WorkoutScreenProps {
  data: Data
  onDraft: (draft: Draft) => void
  onSmallPressJumps: (on: boolean) => void
  onFinish: (workout: Workout) => void
}

export function WorkoutScreen({
  data,
  onDraft,
  onSmallPressJumps,
  onFinish,
}: WorkoutScreenProps) {
  const [confirming, setConfirming] = useState(false)
  const draft = data.draft ?? newDraft(nextType(data.history))

  const logs = draft.exercises.map(({ weight, sets }, i) => {
    const exercise = WORKOUTS[draft.type][i]
    return {
      exercise,
      weight: weight ?? nextWeight(data, exercise).weight,
      sets,
    }
  })
  const allSets = logs.flatMap((log) => log.sets)
  const untouched = allSets.filter((reps) => reps === null).length

  // Weights already chosen or used today are left alone. Answering the offer fixes the weights,
  // which also makes it go away.
  const now = Date.now()
  const lighter = logs.map(({ exercise, weight }, i) =>
    draft.exercises[i].weight === null
      ? weightAfterBreak(data.history, exercise, weight, now)
      : null,
  )

  function answerBreak(goLighter: boolean) {
    const exercises = draft.exercises.map((entry, i) =>
      lighter[i] === null
        ? entry
        : { ...entry, weight: goLighter ? lighter[i] : logs[i].weight },
    )
    onDraft({ ...draft, exercises })
  }

  function change(index: number, changes: Partial<DraftExercise>, rest: Pick<Draft, 'restEndsAt'> = {}) {
    const exercises = draft.exercises.map((entry, i) =>
      i === index ? { ...entry, ...changes } : entry,
    )
    onDraft({ ...draft, exercises, ...rest })
  }

  function tapSet(index: number, setIndex: number) {
    const { weight, sets } = logs[index]
    const current = sets[setIndex]
    const next = nextReps(current)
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
      {lighter.some((weight) => weight !== null) && (
        <section className={css.notice}>
          <h2>Back after a break?</h2>
          <p>You last did these two weeks ago or more. You could start lighter:</p>
          <ul>
            {logs.map(
              ({ exercise, weight }, i) =>
                lighter[i] !== null && (
                  <li key={exercise}>
                    {EXERCISES[exercise].name}: {weight} → <b>{lighter[i]} kg</b>
                  </li>
                ),
            )}
          </ul>
          <div className={css.row}>
            <button className={css.secondary} onClick={() => answerBreak(false)}>
              Keep
            </button>
            <button className={css.primary} onClick={() => answerBreak(true)}>
              Go lighter
            </button>
          </div>
        </section>
      )}
      {logs.map((log, i) => (
        <ExerciseCard
          key={log.exercise}
          exercise={log.exercise}
          weight={log.weight}
          sets={log.sets}
          last={lastLog(data.history, log.exercise)}
          smallJumps={usesSmallJumps(data, log.exercise)}
          warmupsDone={draft.exercises[i].warmupsDone}
          warmupsHidden={draft.exercises[i].warmupsHidden ?? false}
          onChange={(changes) => change(i, changes)}
          onTapSet={(setIndex) => tapSet(i, setIndex)}
          onSmallJumps={onSmallPressJumps}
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
  last: ExerciseLog | undefined
  smallJumps: boolean
  warmupsDone: string[]
  warmupsHidden: boolean
  onChange: (changes: Partial<DraftExercise>) => void
  onTapSet: (setIndex: number) => void
  onSmallJumps: (on: boolean) => void
}

function ExerciseCard({
  exercise,
  weight,
  sets,
  last,
  smallJumps,
  warmupsDone,
  warmupsHidden,
  onChange,
  onTapSet,
  onSmallJumps,
}: ExerciseCardProps) {
  const [editing, setEditing] = useState(false)
  const { name } = EXERCISES[exercise]
  const plates = platesPerSide(weight)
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
        <>
          <WeightInput
            exercise={exercise}
            weight={weight}
            smallJumps={smallJumps}
            onChange={(changed) => onChange({ weight: changed })}
          />
          {exercise === 'press' && (
            <label className={css.option}>
              <input
                type="checkbox"
                checked={smallJumps}
                onChange={(event) => onSmallJumps(event.target.checked)}
              />
              <span>
                Go up 1 kg at a time
                <small>Needs 0.5 and 1 kg plates</small>
              </span>
            </label>
          )}
        </>
      )}

      <p className={css.facts}>
        {plates && (
          <span>
            {plates.length > 0 ? (
              <>
                Per side <b>{plates.join(' + ')}</b>
              </>
            ) : (
              'Empty bar'
            )}
          </span>
        )}
        {last && (
          <span>
            Last {last.weight} kg: <b>{formatSets(last.sets)}</b>
          </span>
        )}
      </p>

      {warmupSets.length > 0 ? (
        <details
          open={!warmupsHidden}
          onToggle={(event) => {
            const hidden = !event.currentTarget.open
            if (hidden !== warmupsHidden) onChange({ warmupsHidden: hidden })
          }}
        >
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
        <p className={css.noWarmup}>No warm-up at this weight</p>
      )}

      <WorkSets exercise={exercise} sets={sets} onTap={onTapSet} />
    </section>
  )
}

/** Three short beeps. Made from scratch, so there is no sound file to load. */
function beep() {
  const audio = new AudioContext()
  for (const start of [0, 0.25, 0.5]) {
    const time = audio.currentTime + start
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.frequency.value = 880
    // Fade in and out quickly, because a sudden start or stop clicks.
    volume.gain.setValueAtTime(0, time)
    volume.gain.linearRampToValueAtTime(0.6, time + 0.01)
    volume.gain.setValueAtTime(0.6, time + 0.14)
    volume.gain.linearRampToValueAtTime(0, time + 0.15)
    tone.connect(volume).connect(audio.destination)
    tone.start(time)
    tone.stop(time + 0.15)
  }
  setTimeout(() => void audio.close(), 1500)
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
        beep()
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
  onBackup: () => void
  onContinue: () => void
}

export function Summary({ data, saved, onBackup, onContinue }: SummaryProps) {
  const unsaved = workoutsSinceBackup(data)
  return (
    <>
      <h1>Workout {saved.type} saved</h1>
      <p>Next time you do these exercises:</p>
      <ul className={css.summary}>
        {saved.exercises.map(({ exercise, sets }) => {
          const { weight, change } = nextWeight(data, exercise)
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
      {unsaved >= BACKUP_EVERY && (
        <section className={css.notice}>
          <h2>Time for a backup</h2>
          <p>
            {unsaved} workouts are only on this phone. Save a copy somewhere else, such as Google
            Drive.
          </p>
          <button className={css.secondary} onClick={onBackup}>
            Back up now
          </button>
        </section>
      )}
      <button className={css.primary} onClick={onContinue}>
        Show workout {nextType(data.history)}
      </button>
    </>
  )
}
