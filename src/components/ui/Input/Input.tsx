import React, { InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  leftAddon?: React.ReactNode;
  rightAddon?: React.ReactNode;
  hasError?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className = '', leftAddon, rightAddon, hasError, ...props }, ref) => {
    
    return (
      <div 
        className={`flex items-center w-full bg-secondary border rounded-lg overflow-hidden transition-colors shadow-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 ${
          hasError ? 'border-red-500' : 'border-[var(--border-strong)]'
        } ${className}`}
      >
        {leftAddon && (
          <div className="pl-4 pr-3 py-3.5 flex items-center text-[var(--text-secondary)] border-r border-[var(--border-light)]">
            {leftAddon}
          </div>
        )}
        <input 
          ref={ref} 
          className="flex-1 bg-transparent border-none px-4 py-3.5 text-foreground text-base focus:outline-none focus:ring-0" 
          {...props} 
        />
        {rightAddon && (
          <div className="pr-4 flex items-center text-[var(--text-secondary)]">
            {rightAddon}
          </div>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
