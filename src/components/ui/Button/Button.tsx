import React, { ButtonHTMLAttributes } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  fullWidth?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className = '', variant = 'primary', fullWidth, children, ...props }, ref) => {
    let variantClass = '';
    switch (variant) {
      case 'primary':
        variantClass = 'bg-[var(--accent-gradient)] text-white shadow-[0_4px_14px_0_rgba(59,130,246,0.39)] hover:-translate-y-[2px] hover:shadow-[0_6px_20px_rgba(59,130,246,0.5)]';
        break;
      case 'secondary':
        variantClass = 'bg-secondary text-foreground border border-[var(--border-strong)] hover:bg-[var(--bg-tertiary)] hover:-translate-y-[2px]';
        break;
      case 'outline':
        variantClass = 'bg-transparent text-foreground border border-[var(--border-strong)] hover:bg-[var(--bg-tertiary)]';
        break;
      case 'ghost':
        variantClass = 'bg-transparent text-foreground hover:bg-[var(--bg-tertiary)]';
        break;
    }

    const baseClass = 'inline-flex items-center justify-center px-6 py-3 font-semibold rounded-full transition-all duration-200 cursor-pointer border-none text-[0.95rem]';
    const widthClass = fullWidth ? 'w-full' : '';

    return (
      <button
        ref={ref}
        className={`${baseClass} ${variantClass} ${widthClass} ${className}`.trim()}
        {...props}
      >
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
