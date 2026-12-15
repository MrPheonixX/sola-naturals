import React from 'react';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<Variant, string> = {
  primary:
    'bg-[#2F3B31] text-[#FAF7F2] hover:bg-[#4A5D4E] focus-visible:ring-[#5F7464] border border-transparent',
  secondary:
    'bg-[#5F7464] text-[#FAF7F2] hover:bg-[#4A5D4E] focus-visible:ring-[#5F7464] border border-transparent',
  outline:
    'bg-transparent text-[#232B24] border border-[#232B24]/25 hover:bg-[#EFE9DF] focus-visible:ring-[#5F7464]',
  ghost:
    'bg-transparent text-[#232B24] hover:bg-[#EFE9DF] border border-transparent focus-visible:ring-[#5F7464]',
  danger:
    'bg-[#9B3B3B] text-[#FAF7F2] hover:bg-[#7E2C2C] focus-visible:ring-[#9B3B3B] border border-transparent',
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg',
  md: 'px-5 py-2.5 text-sm rounded-xl',
  lg: 'px-7 py-3.5 text-base rounded-xl',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  ...rest
}) => {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading && (
        <span
          className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
};
