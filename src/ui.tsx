import { useEffect, useRef } from 'react'
import css from './App.module.css'
import { EXERCISES, SMALL_JUMP, STEP } from './program'
import type { ExerciseId, Reps } from './program'

interface WeightInputProps {
  exercise: ExerciseId
  weight: number
  /** Allow weights between the usual 2.5 kg steps. */
  smallJumps?: boolean
  onChange: (weight: number) => void
}

/** Minus and plus buttons around a weight that can also be typed. */
export function WeightInput({ exercise, weight, smallJumps, onChange }: WeightInputProps) {
  const { name, min } = EXERCISES[exercise]
  const step = smallJumps ? SMALL_JUMP : STEP
  const typedStep = smallJumps ? 0.5 : STEP
  // Without small jumps, also step from an in-between weight to the next multiple of 2.5.
  const less = smallJumps ? weight - step : Math.ceil(weight / step) * step - step
  const more = smallJumps ? weight + step : Math.floor(weight / step) * step + step

  function commit(input: HTMLInputElement) {
    const typed = parseFloat(input.value.replace(',', '.'))
    const valid =
      Number.isFinite(typed) && typed !== weight
        ? Math.max(min, Math.round(typed / typedStep) * typedStep)
        : weight
    input.value = String(valid)
    if (valid !== weight) onChange(valid)
  }

  return (
    <div className={css.weightInput}>
      <button
        aria-label={`${name}: ${step} kg less`}
        disabled={weight <= min}
        onClick={() => onChange(Math.max(min, less))}
      >
        −
      </button>
      <input
        key={weight}
        aria-label={`${name} weight in kg`}
        inputMode="decimal"
        maxLength={5}
        defaultValue={weight}
        onFocus={(event) => event.target.select()}
        onBlur={(event) => commit(event.target)}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      />
      <button aria-label={`${name}: ${step} kg more`} onClick={() => onChange(more)}>
        +
      </button>
    </div>
  )
}

interface WorkSetsProps {
  exercise: ExerciseId
  sets: Reps[]
  onTap: (index: number) => void
}

export function WorkSets({ exercise, sets, onTap }: WorkSetsProps) {
  return (
    <div className={css.sets}>
      {sets.map((reps, i) => {
        const state = reps === null ? 'untouched' : `${reps} ${reps === 1 ? 'rep' : 'reps'}`
        return (
          <button
            key={i}
            className={css.set}
            data-reps={reps ?? 'untouched'}
            aria-label={`${EXERCISES[exercise].name} set ${i + 1}: ${state}`}
            onClick={() => onTap(i)}
          >
            {reps}
          </button>
        )
      })}
    </div>
  )
}

/** Reps per set, such as "5 5 5 4 –". */
export const formatSets = (sets: Reps[]) => sets.map((reps) => reps ?? '–').join(' ')

interface ConfirmProps {
  title: string
  text: string
  action: string
  onConfirm: () => void
  onCancel: () => void
}

export function Confirm({ title, text, action, onConfirm, onCancel }: ConfirmProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  return (
    <dialog ref={ref} className={css.dialog} aria-labelledby="confirm-title" onClose={onCancel}>
      <h2 id="confirm-title">{title}</h2>
      <p>{text}</p>
      <div className={css.row}>
        <button className={css.secondary} onClick={onCancel}>
          Cancel
        </button>
        <button className={css.primary} onClick={onConfirm}>
          {action}
        </button>
      </div>
    </dialog>
  )
}
