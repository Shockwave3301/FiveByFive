import { useEffect, useRef } from 'react'
import css from './App.module.css'
import { EXERCISES, STEP } from './program'
import type { ExerciseId } from './program'

interface WeightInputProps {
  exercise: ExerciseId
  weight: number
  onChange: (weight: number) => void
}

/** Minus and plus buttons around a weight that can also be typed. */
export function WeightInput({ exercise, weight, onChange }: WeightInputProps) {
  const { name, min } = EXERCISES[exercise]

  function commit(input: HTMLInputElement) {
    const typed = parseFloat(input.value.replace(',', '.'))
    const valid = Number.isFinite(typed) ? Math.max(min, Math.round(typed / STEP) * STEP) : weight
    input.value = String(valid)
    if (valid !== weight) onChange(valid)
  }

  return (
    <div className={css.weightInput}>
      <button
        aria-label={`${name}: ${STEP} kg less`}
        disabled={weight <= min}
        onClick={() => onChange(weight - STEP)}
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
      <button aria-label={`${name}: ${STEP} kg more`} onClick={() => onChange(weight + STEP)}>
        +
      </button>
    </div>
  )
}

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
