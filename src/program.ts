// The rules of the program: exercises, progression and warm-ups. No interface code here.

export type ExerciseId = 'squat' | 'bench' | 'press' | 'row' | 'deadlift'
export type WorkoutType = 'A' | 'B'
/** Reps done in one work set, or null if the set is untouched. */
export type Reps = number | null

export interface ExerciseLog {
  exercise: ExerciseId
  weight: number
  sets: Reps[]
}

export interface Workout {
  /** ISO time of saving. Also identifies the workout. */
  date: string
  type: WorkoutType
  exercises: ExerciseLog[]
}

export type Weights = Record<ExerciseId, number>

interface Exercise {
  name: string
  sets: number
  start: number
  increment: number
  min: number
  /** Whether warm-ups begin with the empty bar. */
  barWarmup: boolean
}

export const TARGET_REPS = 5
export const STEP = 2.5
export const SMALL_JUMP = 1
export const REST_SECONDS = 180
export const REST_EXTRA_SECONDS = 30
const BAR = 20

export const EXERCISES: Record<ExerciseId, Exercise> = {
  squat: { name: 'Squat', sets: 5, start: 20, increment: 2.5, min: 20, barWarmup: true },
  bench: { name: 'Bench Press', sets: 5, start: 20, increment: 2.5, min: 20, barWarmup: true },
  press: { name: 'Overhead Press', sets: 5, start: 20, increment: 2.5, min: 20, barWarmup: true },
  row: { name: 'Barbell Row', sets: 5, start: 30, increment: 2.5, min: 30, barWarmup: false },
  deadlift: { name: 'Deadlift', sets: 1, start: 40, increment: 5, min: 40, barWarmup: false },
}

export const EXERCISE_IDS = Object.keys(EXERCISES) as ExerciseId[]

export const WORKOUTS: Record<WorkoutType, ExerciseId[]> = {
  A: ['squat', 'bench', 'row'],
  B: ['squat', 'press', 'deadlift'],
}

/**
 * A percentage of a weight, rounded down to a multiple of 2.5.
 * Weights are multiples of 0.5 or 2.5 and percentages are whole numbers, so
 * `weight * percent` is exact and no floating-point error can creep in.
 */
function percentOf(weight: number, percent: number): number {
  return Math.floor((weight * percent) / (100 * STEP)) * STEP
}

export const isSkipped = (sets: Reps[]) => sets.every((reps) => reps === null)
export const isSuccess = (sets: Reps[]) => sets.every((reps) => reps === TARGET_REPS)

/** What a tap on a work set does: untouched, 5, 4, 3, 2, 1, 0, untouched. */
export function nextReps(reps: Reps): Reps {
  if (reps === null) return TARGET_REPS
  return reps === 0 ? null : reps - 1
}

/** Everything the next weights are worked out from. */
export interface Progress {
  starts: Weights
  /** In the order saved, oldest first. */
  history: Workout[]
  /** Overhead Press goes up by 1 kg instead of 2.5. */
  smallPressJumps?: boolean
}

export function nextType(history: Workout[]): WorkoutType {
  return history.at(-1)?.type === 'A' ? 'B' : 'A'
}

/** Every time the exercise was done, latest first. Skipped ones don't count. */
function performed(history: Workout[], exercise: ExerciseId) {
  return history
    .flatMap(({ date, exercises }) => exercises.map((log) => ({ ...log, date })))
    .filter((log) => log.exercise === exercise && !isSkipped(log.sets))
    .reverse()
}

export function lastLog(history: Workout[], exercise: ExerciseId): ExerciseLog | undefined {
  return performed(history, exercise)[0]
}

export interface NextWeight {
  weight: number
  change: 'start' | 'up' | 'repeat' | 'deload'
}

export function nextWeight(progress: Progress, exercise: ExerciseId): NextWeight {
  const { increment, min } = EXERCISES[exercise]
  const logs = performed(progress.history, exercise)

  const last = logs[0]
  if (!last) return { weight: progress.starts[exercise], change: 'start' }
  if (isSuccess(last.sets)) {
    const weight = usesSmallJumps(progress, exercise)
      ? last.weight + SMALL_JUMP
      : // Rounding only matters after small jumps were turned off again.
        percentOf(last.weight + increment, 100)
    return { weight, change: 'up' }
  }

  const streakEnd = logs.findIndex((log) => log.weight !== last.weight || isSuccess(log.sets))
  const failures = streakEnd === -1 ? logs.length : streakEnd
  if (failures >= 3) {
    const weight = Math.max(min, percentOf(last.weight, 90))
    // At the minimum there is nothing to take off, so it is just a repeat.
    if (weight < last.weight) return { weight, change: 'deload' }
  }
  return { weight: last.weight, change: 'repeat' }
}

export function usesSmallJumps(progress: Progress, exercise: ExerciseId): boolean {
  return exercise === 'press' && progress.smallPressJumps === true
}

/** Whether a weight can exist: a multiple of 2.5, or of 0.5 for Overhead Press. */
export function isValidWeight(exercise: ExerciseId, weight: number): boolean {
  return weight >= EXERCISES[exercise].min && weight % (exercise === 'press' ? 0.5 : STEP) === 0
}

const DAY = 24 * 60 * 60 * 1000

/**
 * A lighter weight to offer when the exercise was last done two weeks ago or more:
 * 90% of the planned weight, or 80% after four weeks. Null if there is nothing to offer.
 */
export function weightAfterBreak(
  history: Workout[],
  exercise: ExerciseId,
  planned: number,
  now: number,
): number | null {
  const last = performed(history, exercise)[0]
  if (!last) return null
  const days = (now - Date.parse(last.date)) / DAY
  if (days < 14) return null
  const weight = Math.max(EXERCISES[exercise].min, percentOf(planned, days < 28 ? 90 : 80))
  return weight < planned ? weight : null
}

// The 1 and 0.5 kg plates are only ever needed for small jumps.
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25, 1, 0.5]

/** The plates for each side of the bar, heaviest first, or null if they can't add up. */
export function platesPerSide(weight: number): number[] | null {
  function fill(rest: number, from: number): number[] | null {
    if (rest === 0) return []
    for (let i = from; i < PLATES.length; i++) {
      if (PLATES[i] > rest) continue
      const others = fill(rest - PLATES[i], i)
      if (others) return [PLATES[i], ...others]
    }
    return null
  }
  return fill((weight - BAR) / 2, 0)
}

export interface WarmupStep {
  weight: number
  sets: number
  reps: number
}

export function warmups(exercise: ExerciseId, workWeight: number): WarmupStep[] {
  const { min, barWarmup } = EXERCISES[exercise]
  // One bar set is enough when the bar is more than half of the work weight.
  const barSets = workWeight < 2 * BAR ? 1 : 2
  const steps: WarmupStep[] = [
    ...(barWarmup ? [{ weight: BAR, sets: barSets, reps: 5 }] : []),
    { weight: percentOf(workWeight, 50), sets: 1, reps: 5 },
    { weight: percentOf(workWeight, 70), sets: 1, reps: 3 },
    { weight: percentOf(workWeight, 85), sets: 1, reps: 2 },
  ]
  const kept: WarmupStep[] = []
  for (const step of steps) {
    const previous = kept.at(-1)?.weight ?? 0
    if (step.weight < workWeight && step.weight >= min && step.weight > previous) kept.push(step)
  }
  return kept
}
