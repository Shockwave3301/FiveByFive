import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newDraft, parseData } from '../src/storage.ts'

// Data exactly as the first release saved it. If this stops being valid, an update of the app
// would lose the workouts that are already on the phone.
const first = () => ({
  schemaVersion: 1,
  starts: { squat: 60, bench: 20, press: 20, row: 30, deadlift: 40 },
  history: [
    {
      date: '2026-12-22T10:04:21.298Z',
      type: 'A',
      exercises: [
        { exercise: 'squat', weight: 62.5, sets: [5, 4, 2, 0, null] },
        { exercise: 'bench', weight: 20, sets: [5, 5, 5, 5, 5] },
        { exercise: 'row', weight: 30, sets: [null, null, null, null, null] },
      ],
    },
  ],
  draft: {
    type: 'B',
    exercises: [
      { weight: 62.5, sets: [5, null, null, null, null], warmupsDone: ['20-0'] },
      { weight: null, sets: [null, null, null, null, null], warmupsDone: [] },
      { weight: null, sets: [null], warmupsDone: [] },
    ],
  },
})

const accepts = (data) => assert.deepEqual(parseData(JSON.stringify(data)), data)
const rejects = (change) => {
  const data = first()
  change(data)
  assert.throws(() => parseData(JSON.stringify(data)))
}

test('data from the first release is still valid', () => {
  accepts(first())
  accepts({ ...first(), draft: null })
  accepts({ ...first(), history: [] })
})

test('data with every later field is valid', () => {
  const draft = { ...newDraft('B'), restEndsAt: 1_798_000_000_000 }
  draft.exercises[0].warmupsHidden = true
  draft.exercises[1].weight = 23.5
  accepts({ ...first(), draft, backedUpAt: '2026-12-25T10:00:00.000Z', smallPressJumps: true })
})

test('damaged data is rejected', () => {
  assert.throws(() => parseData('nope'))
  assert.throws(() => parseData('{}'))
  rejects((data) => (data.schemaVersion = 2))
  rejects((data) => delete data.starts.row)
  rejects((data) => (data.history[0].exercises[0].weight = 61))
  rejects((data) => (data.history[0].exercises[0].sets = [5, 5, 5, 5, 6]))
  rejects((data) => (data.history[0].date = 'yesterday'))
  rejects((data) => data.history.push(data.history[0]))
  rejects((data) => data.draft.exercises.pop())
  rejects((data) => (data.backedUpAt = 5))
  rejects((data) => (data.smallPressJumps = 'yes'))
})
