import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'purple'

const variants: Record<BadgeVariant, string> = {
  default: 'bg-[#F2F0F5] text-[#5B566B] ring-[#E2DEE9]',
  success: 'bg-[#E7F7F0] text-[#3B7D67] ring-[#BEEAD8]',
  warning: 'bg-[#FFF3E6] text-[#A86239] ring-[#FFD8BC]',
  danger: 'bg-[#FCEBED] text-[#B25461] ring-[#F5C7CE]',
  info: 'bg-[#EAF0FA] text-[#4C6899] ring-[#C7D7F0]',
  purple: 'bg-gradient-to-r from-[#F2ECFA] to-[#FDEEEF] text-[#6E5B96] ring-[#DECFE8]',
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
        'rounded-3xl border border-[#ECE4F0] bg-white/88 shadow-sm shadow-[#92A8D1]/10 backdrop-blur-sm transition-shadow duration-200 hover:shadow-md hover:shadow-[#C5B4E3]/15',
        className
      )}
    >
      {children}
    </div>
  )
}
