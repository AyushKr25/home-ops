export function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-spin rounded-full h-10 w-10 border-3 border-primary-600 border-t-transparent" />
        <p className="text-gray-600">Loading HomeOps...</p>
      </div>
    </div>
  )
}
