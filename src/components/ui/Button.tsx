import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/utils/cn'

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline'
type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-violet-600 via-fuchsia-500 to-pink-500 text-white hover:from-violet-700 hover:via-fuchsia-600 hover:to-pink-600 focus-visible:ring-fuchsia-400 shadow-md shadow-fuchsia-500/20 hover:shadow-lg hover:shadow-fuchsia-500/30',
  secondary:
    'bg-violet-100/80 text-violet-800 hover:bg-violet-200/80 focus-visible:ring-violet-400',
  danger:
    'bg-gradient-to-r from-rose-500 to-pink-600 text-white hover:from-rose-600 hover:to-pink-700 focus-visible:ring-rose-400 shadow-sm shadow-rose-500/20',
  ghost: 'bg-transparent text-slate-700 hover:bg-violet-50 hover:text-violet-700 focus-visible:ring-violet-300',
  outline:
    'border border-violet-200/90 bg-white/90 text-slate-700 hover:border-violet-300 hover:bg-violet-50/60 hover:text-violet-800 focus-visible:ring-violet-400 shadow-2xs',
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8.5 px-3.5 text-xs gap-1.5 rounded-xl',
  md: 'h-10 px-4.5 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-6 text-base gap-2.5 rounded-2xl',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', loading, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(
          'inline-flex cursor-pointer items-center justify-center font-medium transition-all duration-200 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100',
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        {children}
      </button>
    )
  }
)

Button.displayName = 'Button'
