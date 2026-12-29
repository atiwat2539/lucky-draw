import { useMemo } from 'react'

interface Snowflake {
  id: number
  left: number
  size: number
  duration: number
  delay: number
  symbol: string
}

const FAIRY_BULBS = [
  '#E86A75', // Christmas Holly Red (Pastel)
  '#F8D77E', // Warm Champagne Gold
  '#6EC49B', // Christmas Pine Mint
  '#FFFFFF', // Snow White
  '#F4A5AE', // Berry Blush
  '#F6C270', // Candlelight Gold
]

export function FestiveBackdrop({
  density = 'subtle',
  showLights = true,
  darkMode = false,
}: {
  density?: 'subtle' | 'festive'
  showLights?: boolean
  darkMode?: boolean
}) {
  const snowflakes = useMemo<Snowflake[]>(() => {
    const count = density === 'festive' ? 28 : 14
    const symbols = ['❄', '❅', '✦', '•']
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: ((i * 37 + 11) % 96) + 2,
      size: density === 'festive' ? 11 + (i % 4) * 4 : 9 + (i % 3) * 3,
      duration: 9 + ((i * 7) % 9),
      delay: -((i * 1.3) % 12),
      symbol: symbols[i % symbols.length],
    }))
  }, [density])

  return (
    <div
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Twinkling Christmas & New Year Fairy Lights String */}
      {showLights && (
        <div className="absolute inset-x-0 top-0 flex justify-around px-4 pt-1">
          {Array.from({ length: 18 }, (_, i) => {
            const color = FAIRY_BULBS[i % FAIRY_BULBS.length]
            return (
              <div key={i} className="flex flex-col items-center">
                <span
                  className="block h-2 w-0.5 rounded-full"
                  style={{ backgroundColor: darkMode ? 'rgba(255,255,255,0.25)' : 'rgba(146,168,209,0.35)' }}
                />
                <span
                  className="animate-twinkle block h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor: color,
                    boxShadow: `0 0 10px ${color}, 0 0 18px ${color}`,
                    animationDelay: `${(i % 6) * 0.35}s`,
                  }}
                />
              </div>
            )
          })}
        </div>
      )}

      {/* Gentle Falling Snowflakes */}
      {snowflakes.map((s) => (
        <span
          key={s.id}
          className="animate-snowfall absolute -top-6 select-none"
          style={{
            left: `${s.left}%`,
            fontSize: `${s.size}px`,
            animationDuration: `${s.duration}s`,
            animationDelay: `${s.delay}s`,
            color: darkMode ? 'rgba(255, 255, 255, 0.72)' : 'rgba(146, 168, 209, 0.5)',
            textShadow: darkMode
              ? '0 0 8px rgba(255,255,255,0.6)'
              : '0 0 6px rgba(255,255,255,0.9)',
          }}
        >
          {s.symbol}
        </span>
      ))}
    </div>
  )
}
