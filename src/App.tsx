import { useEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import css from './App.module.css'
import { History } from './History'
import { shareBackup } from './backup'
import { EXERCISES, EXERCISE_IDS, isSkipped, nextType } from './program'
import type { Weights, Workout } from './program'
import { load, save } from './storage'
import type { Data } from './storage'
import { WeightInput } from './ui'
import { RestTimer, Summary, WorkoutScreen } from './Workout'

type Tab = 'Workout' | 'History'

export function App() {
  const [data, setData] = useState(load)
  /** The same data, but current even in code that has been waiting for something. */
  const latest = useRef(data)
  const [saveFailed, setSaveFailed] = useState(false)
  const [tab, setTab] = useState<Tab>('Workout')
  /** Date of the workout just saved, while its summary is showing. */
  const [justSaved, setJustSaved] = useState<string | null>(null)

  // Keep up with changes made in another window, so that neither overwrites the other.
  useEffect(() => {
    const reload = () => {
      latest.current = load()
      setData(latest.current)
    }
    window.addEventListener('storage', reload)
    return () => window.removeEventListener('storage', reload)
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab, justSaved])

  useScreenOn(Boolean(data?.draft))

  function replace(next: Data) {
    latest.current = next
    setData(next)
    try {
      save(next)
      setSaveFailed(false)
    } catch {
      setSaveFailed(true)
    }
  }

  const update = (changes: Partial<Data>) => replace({ ...latest.current!, ...changes })

  const notices = (
    <>
      {saveFailed && (
        <p role="alert" className={css.warning}>
          Your last change could not be saved on this phone. Free up some space, then try again.
        </p>
      )}
      <UpdateNotice />
    </>
  )

  if (!data) {
    return (
      <>
        {notices}
        <Setup
          onStart={(starts) => replace({ schemaVersion: 1, starts, history: [], draft: null })}
        />
      </>
    )
  }

  function finish(workout: Workout) {
    update({ history: [...data!.history, workout], draft: null })
    setJustSaved(workout.date)
  }

  function edit(edited: Workout) {
    const history = data!.history.map((old) => (old.date === edited.date ? edited : old))
    update({ history })
  }

  function remove(date: string) {
    const history = data!.history.filter((workout) => workout.date !== date)
    const { draft } = data!
    // The next workout may now be the other one. Keep the draft only if it still fits,
    // or if sets have already been done in it.
    const keep =
      draft &&
      (draft.type === nextType(history) || !draft.exercises.every(({ sets }) => isSkipped(sets)))
    update({ history, draft: keep ? draft : null })
  }

  const saved = data.history.at(-1)
  const { draft } = data

  return (
    <>
      {notices}
      <main>
        {tab === 'History' ? (
          <History
            data={data}
            onEdit={edit}
            onDelete={remove}
            onBackedUp={(backedUpAt) => update({ backedUpAt })}
            onImport={(imported) => {
              setJustSaved(null)
              replace(imported)
            }}
          />
        ) : saved && saved.date === justSaved ? (
          <Summary
            data={data}
            saved={saved}
            onBackup={async () => {
              const backedUpAt = await shareBackup(data)
              if (backedUpAt) update({ backedUpAt })
            }}
            onContinue={() => setJustSaved(null)}
          />
        ) : (
          <WorkoutScreen
            data={data}
            onDraft={(draft) => update({ draft })}
            onSmallPressJumps={(smallPressJumps) => update({ smallPressJumps })}
            onFinish={finish}
          />
        )}
      </main>
      <footer className={css.bottom}>
        {draft?.restEndsAt !== undefined && (
          <RestTimer
            endsAt={draft.restEndsAt}
            onChange={(restEndsAt) => update({ draft: { ...draft, restEndsAt } })}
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

/** Offers to reload when a new version of the app has been downloaded. */
function UpdateNotice() {
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // An installed app can stay open for days, so look for a new version on every return.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration?.update().catch(() => {})
      })
    },
  })

  if (!ready) return null
  return (
    <div role="status" className={css.update}>
      <span>Update ready</span>
      <button onClick={() => void updateServiceWorker()}>Reload</button>
    </div>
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
