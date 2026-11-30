import { useId } from 'react'
import type * as React from 'react'
import { Label } from '@/components/ui/label'

type FieldProps = {
  label: string
  hint?: string
  error?: string
  /** 입력 요소에 그대로 펼쳐 넣을 접근성 속성을 받는다. */
  children: (props: {
    id: string
    'aria-describedby': string | undefined
    'aria-invalid': boolean
  }) => React.ReactNode
}

/** 라벨·도움말·오류를 입력과 연결한다. */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        'aria-describedby': note ? `${id}-note` : undefined,
        'aria-invalid': !!error,
      })}
      {note && (
        <p
          id={`${id}-note`}
          role={error ? 'alert' : undefined}
          className={error ? 'text-sm text-clay-deep' : 'text-sm text-ink-soft'}
        >
          {note}
        </p>
      )}
    </div>
  )
}
