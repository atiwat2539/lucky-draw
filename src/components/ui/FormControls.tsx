import {
  forwardRef,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { cn } from '@/utils/cn'

interface BaseFieldProps {
  label?: string
  error?: string
  hint?: string
}

const fieldBaseClass =
  'block w-full rounded-xl border border-[#E5DDF0] bg-white/95 px-3.5 py-2.5 text-sm text-[#3D3A4B] placeholder:text-[#9D97AD] transition-colors focus:border-[#92A8D1] focus:outline-none focus:ring-3 focus:ring-[#C5B4E3]/30 disabled:bg-[#F4F1F8] disabled:text-[#8A8499]'

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & BaseFieldProps
>(({ label, error, hint, className, id, ...props }, ref) => {
  const inputId = id ?? props.name
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-[#4D4861]">
          {label}
          {props.required && <span className="ml-0.5 text-[#E08A95]">*</span>}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        className={cn(
          fieldBaseClass,
          error && 'border-[#E38B94] focus:border-[#D47380] focus:ring-[#F7CAC9]/40',
          className
        )}
        {...props}
      />
      {hint && !error && <p className="text-xs text-[#7D778F]">{hint}</p>}
      {error && <p className="text-xs text-[#C46270]">{error}</p>}
    </div>
  )
})
Input.displayName = 'Input'

export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & BaseFieldProps
>(({ label, error, hint, className, id, children, ...props }, ref) => {
  const selectId = id ?? props.name
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={selectId} className="block text-sm font-medium text-[#4D4861]">
          {label}
          {props.required && <span className="ml-0.5 text-[#E08A95]">*</span>}
        </label>
      )}
      <select
        ref={ref}
        id={selectId}
        className={cn(
          fieldBaseClass,
          error && 'border-[#E38B94] focus:border-[#D47380] focus:ring-[#F7CAC9]/40',
          className
        )}
        {...props}
      >
        {children}
      </select>
      {hint && !error && <p className="text-xs text-[#7D778F]">{hint}</p>}
      {error && <p className="text-xs text-[#C46270]">{error}</p>}
    </div>
  )
})
Select.displayName = 'Select'

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & BaseFieldProps
>(({ label, error, hint, className, id, ...props }, ref) => {
  const areaId = id ?? props.name
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={areaId} className="block text-sm font-medium text-[#4D4861]">
          {label}
          {props.required && <span className="ml-0.5 text-[#E08A95]">*</span>}
        </label>
      )}
      <textarea
        ref={ref}
        id={areaId}
        className={cn(
          fieldBaseClass,
          error && 'border-[#E38B94] focus:border-[#D47380] focus:ring-[#F7CAC9]/40',
          className
        )}
        {...props}
      />
      {hint && !error && <p className="text-xs text-[#7D778F]">{hint}</p>}
      {error && <p className="text-xs text-[#C46270]">{error}</p>}
    </div>
  )
})
Textarea.displayName = 'Textarea'
