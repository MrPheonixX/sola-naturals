import React from 'react';

export const Spinner: React.FC<{ label?: string; className?: string }> = ({
  label = 'جارٍ التحميل...',
  className = '',
}) => {
  return (
    <div className={`flex flex-col items-center justify-center gap-3 py-12 ${className}`}>
      <div
        className="h-8 w-8 animate-spin rounded-full border-[3px] border-[#5F7464]/25 border-t-[#2F3B31]"
        aria-hidden="true"
      />
      <p className="text-sm text-[#646D65]">{label}</p>
    </div>
  );
};
