import { Link, type LinkProps } from '@tanstack/react-router'
import { motion } from 'motion/react'
import { Icon, type IconName } from '@/components/ui/icon'
import { spring } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { Panel } from './panel'

type Tab = { to: LinkProps['to']; label: string; icon: IconName }

const tabs: Tab[] = [
  { to: '/', label: '세계', icon: 'world' },
  { to: '/today', label: '오늘', icon: 'today' },
  { to: '/growth', label: '성장', icon: 'growth' },
  { to: '/records', label: '기록', icon: 'records' },
  { to: '/people', label: '사람들', icon: 'people' },
]

/** 한 번에 하나만 열리므로 탭을 붙이고, 선택 표시가 고른 탭으로 미끄러진다. */
export function TabBar() {
  return (
    <Panel padding="none" className="p-1.5">
      <nav aria-label="주요 화면" className="grid grid-cols-5">
        {tabs.map(({ to, label, icon }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: true }}
            className="rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
          >
            {({ isActive }) => (
              <span
                className={cn(
                  'relative isolate flex min-h-15 flex-col items-center justify-center gap-0.5 text-base transition-colors duration-200',
                  isActive ? 'text-parchment' : 'text-ink-soft hover:text-ink',
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="current-tab"
                    transition={spring}
                    className="absolute inset-0 -z-10 rounded-2xl bg-moss"
                  />
                )}
                <motion.span
                  animate={isActive ? { y: -1, scale: 1.12 } : { y: 0, scale: 1 }}
                  transition={spring}
                >
                  <Icon name={icon} tone={isActive ? 'paper' : 'muted'} />
                </motion.span>
                {label}
              </span>
            )}
          </Link>
        ))}
      </nav>
    </Panel>
  )
}
