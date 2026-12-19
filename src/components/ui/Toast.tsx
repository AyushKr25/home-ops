import { Toaster as SonnerToaster, toast } from 'sonner'

export { toast }

export function Toaster() {
  return (
    <SonnerToaster
      position="top-right"
      theme="light"
      toastOptions={{
        classNames: {
          toast: 'rounded-lg border border-gray-200 bg-white shadow-lg',
          description: 'text-gray-600',
          actionButton: 'bg-primary-600 hover:bg-primary-700',
          cancelButton: 'bg-gray-100 hover:bg-gray-200',
        },
      }}
    />
  )
}

export function showSuccess(message: string, options?: { description?: string }) {
  return toast.success(message, options)
}

export function showError(message: string, options?: { description?: string }) {
  return toast.error(message, options)
}

export function showInfo(message: string, options?: { description?: string }) {
  return toast.info(message, options)
}

export function showWarning(message: string, options?: { description?: string }) {
  return toast.warning(message, options)
}

export function showPromise<T>(
  promise: Promise<T>,
  messages: { loading: string; success: string; error: string },
  options?: { description?: string },
) {
  // @ts-ignore - sonner types may vary
  return toast.promise(promise, messages, options)
}
