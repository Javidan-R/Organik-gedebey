'use client'

import { useEffect } from 'react'
import { reportClientError } from '@/lib/client-errors'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[app/error]', error)
    reportClientError(error, { digest: error.digest })
  }, [error])

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
      <div className="max-w-md w-full bg-ui-surface rounded-ui shadow-lg border border-ui-line p-8 text-center">
        <h2 className="text-2xl font-bold text-red-600 mb-3">Xəta baş verdi</h2>
        <p className="text-gray-600 mb-6">
          Gözlənilməz bir problem yarandı. Zəhmət olmasa yenidən cəhd edin.
        </p>
        <button
          onClick={reset}
          className="px-6 py-3 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 transition-colors"
        >
          Yenidən cəhd et
        </button>
      </div>
    </div>
  )
}
