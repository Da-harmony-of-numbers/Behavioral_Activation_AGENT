import { motion } from 'motion/react'
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui'
import * as React from 'react'
import { spring } from '@/lib/motion'
import { cn } from '@/lib/utils'

const GroupId = React.createContext('')

/** 하나만 선택한다. 버튼을 항상 붙이고, 선택 표시가 고른 칸으로 미끄러진다. */
function RadioGroup({
  className,
  orientation = 'vertical',
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  const id = React.useId()
  return (
    <GroupId.Provider value={id}>
      <RadioGroupPrimitive.Root
        data-slot="radio-group"
        orientation={orientation}
        data-direction={orientation}
        className={cn(
          'group/radio surface-cut relative flex w-full rounded-2xl [--surface-depth:var(--color-parchment-edge)] [--surface-lift:3px] [--surface:var(--color-paper)] data-[direction=vertical]:flex-col',
          className,
        )}
        {...props}
      />
    </GroupId.Provider>
  )
}

/**
 * 화살표 키 이동과 선택 상태는 Radix가 처리한다.
 * 폼 안에서는 Radix가 버튼 뒤에 숨은 input을 넣으므로 first/last가 아니라
 * first-of-type/last-of-type을 쓴다.
 */
function RadioItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  const group = React.useContext(GroupId)
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-item"
      className={cn(
        'relative isolate min-h-12 flex-1 rounded-2xl px-3 py-2.5 text-lg leading-snug text-ink transition-colors duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-55 data-[state=checked]:text-parchment data-[state=checked]:focus-visible:ring-glow data-[state=unchecked]:hover:text-moss-deep',
        'group-data-[direction=horizontal]/radio:px-1 group-data-[direction=horizontal]/radio:text-center group-data-[direction=vertical]/radio:px-4 group-data-[direction=vertical]/radio:text-left',
        className,
      )}
      {...props}
    >
      {/* 칸 안쪽에 조금 작게 넣어서 첫 칸과 마지막 칸에서도 모서리가 둥글다. */}
      <RadioGroupPrimitive.Indicator asChild>
        <motion.span
          layoutId={`${group}-picked`}
          transition={spring}
          className="absolute inset-1 -z-10 rounded-xl bg-moss"
        />
      </RadioGroupPrimitive.Indicator>
      {children}
    </RadioGroupPrimitive.Item>
  )
}

export { RadioGroup, RadioItem }
