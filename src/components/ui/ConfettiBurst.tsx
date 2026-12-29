import { useMemo } from 'react'

// Pantone Pastel Christmas & New Year Confetti Swatches
const CONFETTI_COLORS = [
  '#F7CAC9', // Rose Quartz
  '#92A8D1', // Serenity
  '#FFBE98', // Peach Fuzz
  '#C5B4E3', // Digital Lavender
  '#A7E3CE', // Pine Mint
  '#F6E2A3', // Champagne Gold
  '#FFFFFF', // Snow White
]

interface ConfettiPiece {
  id: number
  left: number
  delay: number
  duration: number
  color: string
  size: number
  shape: 'circle' | 'ribbon' | 'star'
}

export function ConfettiBurst({ active }: { active: boolean }) {
  const pieces = useMemo<ConfettiPiece[]>(() => {
    const shapes: Array<'circle' | 'ribbon' | 'star'> = ['ribbon', 'circle', 'star']
    return Array.from({ length: 54 }, (_, i) => ({
      id: i,
      left: ((i * 19 + 5) % 96) + 2,
      delay: ((i * 13) % 14) * 0.055,
      duration: 2.3 + ((i * 11) % 10) * 0.14,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      size: 8 + (i % 6),
      shape: shapes[i % shapes.length],
    }))
  }, [])

  if (!active) return null

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
      aria-hidden="true"
    >
      {pieces.map((p) =>
        p.shape === 'star' ? (
          <span
            key={p.id}
            className="animate-confetti absolute -top-4 select-none"
            style={{
              left: `${p.left}%`,
              fontSize: `${p.size + 6}px`,
              color: p.color,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
              textShadow: `0 0 8px ${p.color}`,
            }}
          >
            ✦
          </span>
        ) : (
          <span
            key={p.id}
            className="animate-confetti absolute -top-3 block"
            style={{
              left: `${p.left}%`,
              width: `${p.size}px`,
              height: p.shape === 'circle' ? `${p.size}px` : `${p.size * 1.7}px`,
              borderRadius: p.shape === 'circle' ? '9999px' : '3px',
              backgroundColor: p.color,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
            }}
          />
        )
      )}
    </div>
  )
}
