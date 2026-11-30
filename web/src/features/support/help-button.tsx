import { Link } from '@tanstack/react-router'
import { Icon } from '@/components/ui/icon'

/** 연락처를 보여주기만 한다. 활동 제안을 멈출지는 지원 화면에서 따로 고른다. */
export function HelpButton() {
  return (
    <Link
      to="/support"
      className="surface-glass flex min-h-11 items-center gap-1.5 rounded-full px-4 text-lg text-ink outline-none transition-transform duration-200 hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring active:scale-95 motion-reduce:transform-none"
    >
      <Icon name="help" tone="ember" />
      도움
    </Link>
  )
}
