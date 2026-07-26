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
        className={`flex items-center w-full bg-surface-main rounded-lg overflow-hidden transition-colors shadow-sm focus-within:border-primary-blue focus-within:ring-2 focus-within:ring-primary-blue/20 border ${hasError ? 'border-red-500' : 'border-border-strong'
          } ${className}`}
      >
        {leftAddon && (
          <div className="pl-4 pr-3 py-3.5 flex items-center text-slate-body border-r border-border-strong/50">
            {leftAddon}
          </div>
        )}
        <input
          ref={ref}
          className="flex-1 bg-transparent border-none px-4 py-3.5 text-slate-heading text-base focus:outline-none focus:ring-0 placeholder:text-slate-muted"
          {...props}
        />
        {rightAddon && (
          <div className="pr-4 flex items-center text-slate-muted">
            {rightAddon}
          </div>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
