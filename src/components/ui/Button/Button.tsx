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
        variantClass = 'bg-primary-blue text-white shadow-md hover:-translate-y-[2px] hover:shadow-lg hover:opacity-90';
        break;
      case 'secondary':
        variantClass = 'bg-surface-paper text-slate-heading border border-border-strong hover:bg-gray-100 hover:-translate-y-[2px]';
        break;
      case 'outline':
        variantClass = 'bg-transparent text-slate-body border border-border-strong hover:bg-surface-paper';
        break;
      case 'ghost':
        variantClass = 'bg-transparent text-slate-body hover:bg-surface-paper';
        break;
    }

    const baseClass = 'inline-flex items-center justify-center px-6 py-3 font-semibold rounded-xl transition duration-200 cursor-pointer border-none text-[0.95rem] active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none';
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
