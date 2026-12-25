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
 * Weights are multiples of 2.5 and percentages are whole numbers, so
 * `weight * percent` is exact and no floating-point error can creep in.
 */
function percentOf(weight: number, percent: number): number {
  return Math.floor((weight * percent) / (100 * STEP)) * STEP
}

export const isSkipped = (sets: Reps[]) => sets.every((reps) => reps === null)
export const isSuccess = (sets: Reps[]) => sets.every((reps) => reps === TARGET_REPS)

/** `history` is always in the order the workouts were saved, oldest first. */
export function nextType(history: Workout[]): WorkoutType {
  return history.at(-1)?.type === 'A' ? 'B' : 'A'
}

export interface NextWeight {
  weight: number
  change: 'start' | 'up' | 'repeat' | 'deload'
}

export function nextWeight(history: Workout[], exercise: ExerciseId, starts: Weights): NextWeight {
  const { increment, min } = EXERCISES[exercise]
  const performed = history
    .flatMap((workout) => workout.exercises)
    .filter((log) => log.exercise === exercise && !isSkipped(log.sets))
    .reverse()

  const last = performed[0]
  if (!last) return { weight: starts[exercise], change: 'start' }
  if (isSuccess(last.sets)) return { weight: last.weight + increment, change: 'up' }

  const streakEnd = performed.findIndex((log) => log.weight !== last.weight || isSuccess(log.sets))
  const failures = streakEnd === -1 ? performed.length : streakEnd
  if (failures >= 3) {
    const weight = Math.max(min, percentOf(last.weight, 90))
    // At the minimum there is nothing to take off, so it is just a repeat.
    if (weight < last.weight) return { weight, change: 'deload' }
  }
  return { weight: last.weight, change: 'repeat' }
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
