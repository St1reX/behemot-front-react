import { Progress as ProgressPrimitive } from '@base-ui/react/progress'
import { cn } from '@/lib/utils'

function Progress({ className, children, value, ...props }: ProgressPrimitive.Root.Props) {
  return (
    <ProgressPrimitive.Root value={value} data-slot="progress" className={cn('flex flex-wrap gap-3', className)} {...props}>
      {children}
      <ProgressPrimitive.Track data-slot="progress-track" className="relative flex h-2 w-full items-center overflow-hidden rounded-full bg-muted">
        <ProgressPrimitive.Indicator data-slot="progress-indicator" className="h-full bg-primary transition-all motion-reduce:transition-none data-indeterminate:w-1/3 data-indeterminate:animate-pulse motion-reduce:animate-none" />
      </ProgressPrimitive.Track>
    </ProgressPrimitive.Root>
  )
}

export { Progress }
