import { useMemo } from 'react'

const CONFETTI_COLORS = [
  '#f472b6', // pink
  '#a78bfa', // violet
  '#38bdf8', // sky
  '#fbbf24', // amber
  '#34d399', // emerald
  '#fb7185', // rose
  '#fde047', // yellow
]

interface ConfettiPiece {
  id: number
  left: number
  delay: number
  duration: number
  color: string
  size: number
  isCircle: boolean
}

export function ConfettiBurst({ active }: { active: boolean }) {
  const pieces = useMemo<ConfettiPiece[]>(() => {
    return Array.from({ length: 42 }, (_, i) => ({
      id: i,
      left: ((i * 23 + 7) % 96) + 2,
      delay: ((i * 17) % 12) * 0.06,
      duration: 2.2 + ((i * 13) % 10) * 0.14,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      size: 7 + (i % 6),
      isCircle: i % 3 === 0,
    }))
  }, [])

  if (!active) return null

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {pieces.map((p) => (
        <span
          key={p.id}
          className="animate-confetti absolute -top-3 block"
          style={{
            left: `${p.left}%`,
            width: `${p.size}px`,
            height: p.isCircle ? `${p.size}px` : `${p.size * 1.6}px`,
            borderRadius: p.isCircle ? '9999px' : '3px',
            backgroundColor: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
          }}
        />
      ))}
    </div>
  )
}
