import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  WORKOUTS,
  isValidWeight,
  lastLog,
  nextReps,
  nextType,
  nextWeight,
  platesPerSide,
  warmups,
  weightAfterBreak,
} from '../src/program.ts'

const starts = { squat: 20, bench: 20, press: 20, row: 30, deadlift: 40 }
const DONE = [5, 5, 5, 5, 5]
const FAILED = [5, 5, 5, 5, 4]
const PARTIAL = [5, 5, null, null, null]
const SKIPPED = [null, null, null, null, null]

/** A history of one exercise, from [weight, sets] pairs, oldest first. */
const history = (exercise, ...logs) =>
  logs.map(([weight, sets], i) => ({
    date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
    type: 'A',
    exercises: [{ exercise, weight, sets }],
  }))

const next = (exercise, logs, options) => {
  const { weight, change } = nextWeight(
    { starts, history: history(exercise, ...logs), ...options },
    exercise,
  )
  return `${weight} ${change}`
}

test('workouts alternate, starting with A', () => {
  assert.equal(nextType([]), 'A')
  assert.equal(nextType([{ type: 'A' }]), 'B')
  assert.equal(nextType([{ type: 'A' }, { type: 'B' }]), 'A')
  assert.deepEqual(WORKOUTS.B, ['squat', 'press', 'deadlift'])
})

test('tapping a set goes from untouched down to 0 and back', () => {
  const seen = [null]
  for (let i = 0; i < 7; i++) seen.push(nextReps(seen.at(-1)))
  assert.deepEqual(seen, [null, 5, 4, 3, 2, 1, 0, null])
})

test('starting weight until an exercise has been done', () => {
  assert.equal(next('squat', []), '20 start')
  assert.equal(next('squat', [[20, SKIPPED]]), '20 start')
})

test('success adds the increment', () => {
  assert.equal(next('squat', [[20, DONE]]), '22.5 up')
  assert.equal(next('deadlift', [[40, [5]]]), '45 up')
})

test('failure repeats, and the third in a row deloads', () => {
  assert.equal(next('squat', [[60, FAILED]]), '60 repeat')
  assert.equal(next('squat', [[60, FAILED], [60, PARTIAL]]), '60 repeat')
  for (const [from, to] of [[100, 90], [60, 52.5], [22.5, 20]]) {
    assert.equal(next('squat', [[from, FAILED], [from, FAILED], [from, FAILED]]), `${to} deload`)
  }
  assert.equal(next('squat', [[20, FAILED], [20, FAILED], [20, FAILED]]), '20 repeat')
})

test('only failures in a row at the same weight count, and skipping is ignored', () => {
  assert.equal(next('squat', [[60, FAILED], [62.5, FAILED], [60, FAILED], [60, FAILED]]), '60 repeat')
  assert.equal(next('squat', [[60, FAILED], [60, FAILED], [60, DONE], [60, FAILED]]), '60 repeat')
  assert.equal(
    next('squat', [[60, FAILED], [60, SKIPPED], [60, FAILED], [60, FAILED], [60, SKIPPED]]),
    '52.5 deload',
  )
})

test('small jumps apply to Overhead Press only', () => {
  const small = { smallPressJumps: true }
  assert.equal(next('press', [[22.5, DONE]], small), '23.5 up')
  assert.equal(next('bench', [[22.5, DONE]], small), '25 up')
  assert.equal(next('press', [[22.5, DONE]]), '25 up')
  // Turned off again at an in-between weight: back to a multiple of 2.5.
  assert.equal(next('press', [[23.5, DONE]]), '25 up')
  assert.equal(next('press', [[23.5, FAILED], [23.5, FAILED], [23.5, FAILED]], small), '20 deload')
})

test('valid weights', () => {
  assert.ok(isValidWeight('squat', 22.5) && isValidWeight('press', 23.5))
  assert.ok(!isValidWeight('squat', 23.5) && !isValidWeight('row', 27.5) && !isValidWeight('press', 23.3))
})

test('the last result skips workouts where the exercise was skipped', () => {
  const log = lastLog(history('squat', [60, FAILED], [60, SKIPPED]), 'squat')
  assert.deepEqual([log.weight, log.sets], [60, FAILED])
  assert.equal(lastLog([], 'squat'), undefined)
})

test('a lighter weight is offered after two weeks', () => {
  const logs = history('squat', [100, DONE])
  const after = (days, planned = 100) =>
    weightAfterBreak(logs, 'squat', planned, Date.parse(logs[0].date) + days * 86_400_000)
  assert.equal(after(13.9), null)
  assert.equal(after(14), 90)
  assert.equal(after(28), 80)
  assert.equal(after(60, 20), null)
  assert.equal(weightAfterBreak([], 'squat', 100, Date.now()), null)
})

test('warm-ups', () => {
  const list = (exercise, weight) =>
    warmups(exercise, weight).map((step) => `${step.weight} ${step.sets}x${step.reps}`).join(', ')
  assert.equal(list('squat', 20), '')
  assert.equal(list('squat', 22.5), '20 1x5')
  assert.equal(list('squat', 30), '20 1x5, 25 1x2')
  assert.equal(list('squat', 40), '20 2x5, 27.5 1x3, 32.5 1x2')
  assert.equal(list('squat', 60), '20 2x5, 30 1x5, 40 1x3, 50 1x2')
  assert.equal(list('deadlift', 40), '')
  assert.equal(list('deadlift', 100), '50 1x5, 70 1x3, 85 1x2')
})

test('plates add up to the weight', () => {
  assert.deepEqual(platesPerSide(20), [])
  assert.deepEqual(platesPerSide(62.5), [20, 1.25])
  assert.deepEqual(platesPerSide(140), [25, 25, 10])
  assert.deepEqual(platesPerSide(23), [1, 0.5])
  assert.equal(platesPerSide(20.5), null)
  const sum = (plates) => plates.reduce((total, plate) => total + plate, 0)
  for (let weight = 20; weight <= 300; weight += 2.5) {
    const plates = platesPerSide(weight)
    assert.equal(20 + 2 * sum(plates), weight)
    assert.ok(plates.every((plate) => plate >= 1.25), `${weight} needs only ordinary plates`)
  }
  // Every weight that 1 kg jumps can lead to.
  for (let start = 20; start < 60; start += 2.5) {
    for (let i = 0; i < 20; i++) assert.ok(platesPerSide(start + i))
  }
})
