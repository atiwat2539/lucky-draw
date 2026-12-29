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
    'bg-gradient-to-r from-[#7E96C4] via-[#A995CE] to-[#E59EA8] text-white hover:from-[#6D85B6] hover:via-[#9882C2] hover:to-[#DA8A96] focus-visible:ring-[#92A8D1] shadow-md shadow-[#92A8D1]/30 hover:shadow-lg hover:shadow-[#C5B4E3]/40',
  secondary:
    'bg-[#EFE9F7] text-[#5E4E82] hover:bg-[#E5DBF4] focus-visible:ring-[#C5B4E3]',
  danger:
    'bg-gradient-to-r from-[#E38B94] to-[#D47380] text-white hover:from-[#D67882] hover:to-[#C46270] focus-visible:ring-[#F7CAC9] shadow-sm shadow-[#E38B94]/25',
  ghost:
    'bg-transparent text-[#575269] hover:bg-[#F3EEF9] hover:text-[#6B5A8E] focus-visible:ring-[#C5B4E3]',
  outline:
    'border border-[#E3DCF0] bg-white/90 text-[#4C475E] hover:border-[#C5B4E3] hover:bg-[#F8F4FC] hover:text-[#6B5A8E] focus-visible:ring-[#92A8D1] shadow-2xs',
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
