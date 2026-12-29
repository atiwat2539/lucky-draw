// Lightweight Web Audio API sound synthesizer for Lucky Draw Stage
// Zero external audio files needed — works offline and with instant zero-latency playback.

let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null

  if (!audioCtx) {
    audioCtx = new Ctx()
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume()
  }
  return audioCtx
}

/**
 * Crisp playful slot-reel tick sound played during the draw spin.
 */
export function playTickSound(step = 0): void {
  const ctx = getAudioContext()
  if (!ctx) return

  try {
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    // Gentle festive pitch bounce across pentatonic steps
    const notes = [587.33, 659.25, 783.99, 880.0, 1046.5]
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(notes[step % notes.length], now)

    gain.gain.setValueAtTime(0.001, now)
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.start(now)
    osc.stop(now + 0.06)
  } catch {
    // Ignore audio errors on restricted environments
  }
}

/**
 * Celebratory holiday chime fanfare played when a winner or mystery prize is revealed.
 */
export function playWinnerFanfare(): void {
  const ctx = getAudioContext()
  if (!ctx) return

  try {
    const now = ctx.currentTime
    // C5 -> E5 -> G5 -> C6 -> E6 bright chime arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.09
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = idx === notes.length - 1 ? 'sine' : 'triangle'
      osc.frequency.setValueAtTime(freq, start)

      const duration = idx === notes.length - 1 ? 0.65 : 0.28
      gain.gain.setValueAtTime(0.001, start)
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(start)
      osc.stop(start + duration + 0.02)
    })
  } catch {
    // Ignore audio errors
  }
}
