import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { Icon } from '@/components/ui/icon'

function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="top-center"
      offset={{ top: '7.5rem' }}
      mobileOffset={{ top: '7.5rem' }}
      containerAriaLabel="알림"
      icons={{
        success: <Icon name="done" className="size-7" />,
        error: <Icon name="close" tone="ember" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'surface-torn relative flex w-full items-center gap-3 rounded-panel px-5 py-4 font-sans text-sm text-ink [--surface-depth:var(--color-parchment-edge)] [--surface-edge:var(--color-paper)] [--surface:var(--color-parchment)]',
          icon: 'shrink-0',
          error: 'text-clay-deep',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
