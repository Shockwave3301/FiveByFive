import { EXERCISES, EXERCISE_IDS, STEP, TARGET_REPS, WORKOUTS, isSkipped } from './program'
import type { ExerciseId, Reps, Weights, Workout, WorkoutType } from './program'

/** One exercise of the workout in progress, in the order given by WORKOUTS. */
export interface DraftExercise {
  /** null means "use the weight worked out from history". */
  weight: number | null
  sets: Reps[]
  /** Keys of the ticked warm-up sets. */
  warmupsDone: string[]
}

export interface Draft {
  type: WorkoutType
  exercises: DraftExercise[]
  /** When the current rest ends, in ms since 1970. Missing when not resting. */
  restEndsAt?: number
}

export interface Data {
  schemaVersion: 1
  starts: Weights
  /** In the order saved, oldest first. */
  history: Workout[]
  /** The workout in progress, or null if nothing has been tapped yet. */
  draft: Draft | null
}

const KEY = 'five-by-five'

export function newDraft(type: WorkoutType): Draft {
  return {
    type,
    exercises: WORKOUTS[type].map((id) => ({
      weight: null,
      sets: Array<Reps>(EXERCISES[id].sets).fill(null),
      warmupsDone: [],
    })),
  }
}

export function load(): Data | null {
  const text = localStorage.getItem(KEY)
  if (text === null) return null
  try {
    return parseData(text)
  } catch {
    // Starting over would overwrite this, so keep a copy that can still be rescued.
    localStorage.setItem(`${KEY}-unreadable`, text)
    return null
  }
}

export function save(data: Data) {
  localStorage.setItem(KEY, JSON.stringify(data))
}

/** Reads saved or exported JSON. Throws if any part of it isn't valid. */
export function parseData(text: string): Data {
  const data: unknown = JSON.parse(text)
  if (!isData(data)) throw new Error('Not valid Five by Five data')
  return data
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isWeight(value: unknown, id: ExerciseId): boolean {
  return typeof value === 'number' && value >= EXERCISES[id].min && value % STEP === 0
}

function isSets(value: unknown, id: ExerciseId): value is Reps[] {
  return (
    Array.isArray(value) &&
    value.length === EXERCISES[id].sets &&
    value.every(
      (reps) => reps === null || (Number.isInteger(reps) && reps >= 0 && reps <= TARGET_REPS),
    )
  )
}

/** Checks the type and that there is one valid entry for each of its exercises. */
function hasExercises(
  value: Record<string, unknown>,
  isValid: (entry: Record<string, unknown>, id: ExerciseId) => boolean,
): boolean {
  if (value.type !== 'A' && value.type !== 'B') return false
  const ids = WORKOUTS[value.type]
  const entries = value.exercises
  return (
    Array.isArray(entries) &&
    entries.length === ids.length &&
    ids.every((id, i) => isObject(entries[i]) && isValid(entries[i], id))
  )
}

function isWorkout(value: unknown): value is Workout {
  return (
    isObject(value) &&
    typeof value.date === 'string' &&
    !Number.isNaN(Date.parse(value.date)) &&
    hasExercises(
      value,
      (log, id) => log.exercise === id && isWeight(log.weight, id) && isSets(log.sets, id),
    ) &&
    (value as unknown as Workout).exercises.some((log) => !isSkipped(log.sets))
  )
}

function isDraft(value: unknown): value is Draft {
  return (
    isObject(value) &&
    (value.restEndsAt === undefined || Number.isFinite(value.restEndsAt)) &&
    hasExercises(
      value,
      (entry, id) =>
        (entry.weight === null || isWeight(entry.weight, id)) &&
        isSets(entry.sets, id) &&
        Array.isArray(entry.warmupsDone) &&
        entry.warmupsDone.every((key) => typeof key === 'string'),
    )
  )
}

function isData(value: unknown): value is Data {
  if (!isObject(value) || value.schemaVersion !== 1) return false
  const { starts, history, draft } = value
  return (
    isObject(starts) &&
    EXERCISE_IDS.every((id) => isWeight(starts[id], id)) &&
    Array.isArray(history) &&
    history.every(isWorkout) &&
    new Set(history.map((workout) => workout.date)).size === history.length &&
    (draft === null || isDraft(draft))
  )
}
