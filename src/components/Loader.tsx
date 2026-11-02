// The app's one loading indicator: four dots that trade places around a square.

export function Dots({ small = false }: { small?: boolean }) {
  return (
    <span className={`loader-dots${small ? ' loader-dots-sm' : ''}`} aria-hidden>
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}

// A block loader with an optional caption, for a section that is waiting for data.
export default function Loader({ label = 'Loading', className = '' }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={`loader ${className}`}>
      <Dots />
      <span>{label}…</span>
    </div>
  )
}

// A whole screen waiting for data.
export function PageLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="container-page">
      <Loader label={label} className="min-h-[50vh]" />
    </div>
  )
}
