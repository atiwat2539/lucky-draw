import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'purple'

const variants: Record<BadgeVariant, string> = {
  default: 'bg-slate-100/90 text-slate-700 ring-slate-200/80',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200/90',
  warning: 'bg-amber-50 text-amber-800 ring-amber-200/90',
  danger: 'bg-rose-50 text-rose-700 ring-rose-200/90',
  info: 'bg-sky-50 text-sky-700 ring-sky-200/90',
  purple: 'bg-gradient-to-r from-violet-50 to-pink-50 text-violet-700 ring-violet-200/90',
}

export function Badge({
  children,
  variant = 'default',
  className,
}: {
  children: ReactNode
  variant?: BadgeVariant
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-3 py-0.5 text-xs font-medium ring-1 ring-inset',
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  )
}

export function Card({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'rounded-3xl border border-violet-100/90 bg-white/90 shadow-sm shadow-violet-950/[0.04] backdrop-blur-sm transition-shadow duration-200 hover:shadow-md hover:shadow-violet-950/[0.06]',
        className
      )}
    >
      {children}
    </div>
  )
}
