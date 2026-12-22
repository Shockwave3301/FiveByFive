import { useEffect, useState } from 'react'
import css from './App.module.css'
import { History } from './History'
import { EXERCISES, EXERCISE_IDS, isSkipped, nextType } from './program'
import type { Weights, Workout } from './program'
import { load, save } from './storage'
import type { Data } from './storage'
import { WeightInput } from './ui'
import { RestTimer, Summary, WorkoutScreen } from './Workout'

type Tab = 'Workout' | 'History'

export function App() {
  const [data, setData] = useState(load)
  const [saveFailed, setSaveFailed] = useState(false)
  const [tab, setTab] = useState<Tab>('Workout')
  /** Date of the workout just saved, while its summary is showing. */
  const [justSaved, setJustSaved] = useState<string | null>(null)

  // Keep up with changes made in another window, so that neither overwrites the other.
  useEffect(() => {
    const reload = () => setData(load())
    window.addEventListener('storage', reload)
    return () => window.removeEventListener('storage', reload)
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab, justSaved])

  useScreenOn(Boolean(data?.draft))

  function update(next: Data) {
    setData(next)
    try {
      save(next)
      setSaveFailed(false)
    } catch {
      setSaveFailed(true)
    }
  }

  const warning = saveFailed && (
    <p role="alert" className={css.warning}>
      Your last change could not be saved on this phone. Free up some space, then try again.
    </p>
  )

  if (!data) {
    return (
      <>
        {warning}
        <Setup
          onStart={(starts) => update({ schemaVersion: 1, starts, history: [], draft: null })}
        />
      </>
    )
  }

  function finish(workout: Workout) {
    update({ ...data!, history: [...data!.history, workout], draft: null })
    setJustSaved(workout.date)
  }

  function remove(date: string) {
    const history = data!.history.filter((workout) => workout.date !== date)
    const { draft } = data!
    // The next workout may now be the other one. Keep the draft only if it still fits,
    // or if sets have already been done in it.
    const keep =
      draft &&
      (draft.type === nextType(history) || !draft.exercises.every(({ sets }) => isSkipped(sets)))
    update({ ...data!, history, draft: keep ? draft : null })
  }

  const saved = data.history.at(-1)
  const { draft } = data

  return (
    <>
      {warning}
      <main>
        {tab === 'History' ? (
          <History
            data={data}
            onDelete={remove}
            onImport={(imported) => {
              setJustSaved(null)
              update(imported)
            }}
          />
        ) : saved && saved.date === justSaved ? (
          <Summary data={data} saved={saved} onContinue={() => setJustSaved(null)} />
        ) : (
          <WorkoutScreen
            data={data}
            onDraft={(draft) => update({ ...data, draft })}
            onFinish={finish}
          />
        )}
      </main>
      <footer className={css.bottom}>
        {draft?.restEndsAt !== undefined && (
          <RestTimer
            endsAt={draft.restEndsAt}
            onChange={(restEndsAt) => update({ ...data, draft: { ...draft, restEndsAt } })}
          />
        )}
        <nav className={css.tabs}>
          {(['Workout', 'History'] as const).map((name) => (
            <button
              key={name}
              aria-current={tab === name ? 'page' : undefined}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ))}
        </nav>
      </footer>
    </>
  )
}

/** Stops the phone from locking its screen while `active` is true. */
function useScreenOn(active: boolean) {
  useEffect(() => {
    if (!active) return
    let stopped = false
    let lock: WakeLockSentinel | undefined

    async function request() {
      if (document.visibilityState !== 'visible') return
      try {
        lock = await navigator.wakeLock?.request('screen')
        if (stopped) void lock?.release()
      } catch {
        // Refused, for example by battery saver. The app works the same without it.
      }
    }

    void request()
    // The browser drops the lock whenever the app is hidden, so ask again on return.
    document.addEventListener('visibilitychange', request)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [active])
}

function Setup({ onStart }: { onStart: (starts: Weights) => void }) {
  const [starts, setStarts] = useState(
    () => Object.fromEntries(EXERCISE_IDS.map((id) => [id, EXERCISES[id].start])) as Weights,
  )

  return (
    <main className={css.setup}>
      <h1>Starting weights</h1>
      <p>In kg, including the 20 kg bar.</p>
      {EXERCISE_IDS.map((id) => (
        <section key={id}>
          <h2>{EXERCISES[id].name}</h2>
          <WeightInput
            exercise={id}
            weight={starts[id]}
            onChange={(weight) => setStarts({ ...starts, [id]: weight })}
          />
        </section>
      ))}
      <button className={css.primary} onClick={() => onStart(starts)}>
        Start workout A
      </button>
    </main>
  )
}
