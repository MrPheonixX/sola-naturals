import React from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';

type AlertTone = 'info' | 'success' | 'warning' | 'error';

const TONE_STYLES: Record<AlertTone, string> = {
  info: 'bg-[#EFE9DF] border-[#5F7464]/30 text-[#232B24]',
  success: 'bg-[#2F6B48]/10 border-[#2F6B48]/30 text-[#1F4A31]',
  warning: 'bg-[#B08D57]/12 border-[#B08D57]/40 text-[#6F5323]',
  error: 'bg-[#9B3B3B]/10 border-[#9B3B3B]/30 text-[#7E2C2C]',
};

const TONE_ICONS: Record<AlertTone, React.ReactNode> = {
  info: <Info className="h-5 w-5 shrink-0 text-[#5F7464]" />,
  success: <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2F6B48]" />,
  warning: <TriangleAlert className="h-5 w-5 shrink-0 text-[#A66E24]" />,
  error: <AlertCircle className="h-5 w-5 shrink-0 text-[#9B3B3B]" />,
};

interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

export const Alert: React.FC<AlertProps> = ({
  tone = 'info',
  title,
  children,
  className = '',
}) => {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-xl border p-4 text-sm leading-relaxed ${TONE_STYLES[tone]} ${className}`}
    >
      {TONE_ICONS[tone]}
      <div className="min-w-0 flex-1">
        {title && <p className="mb-1 font-bold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
};
