import { cn } from '@/lib/utils'
import { Label as LabelPrimitive } from '@radix-ui/react-label'

export const Label = ({ className, ...props }: React.ComponentProps<typeof LabelPrimitive>) => (
  <LabelPrimitive className={cn('text-sm font-medium text-gray-700', className)} {...props} />
)
