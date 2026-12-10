interface BrandLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ variant = 'light', size = 'md' }: BrandLogoProps) {
  const circleSizes = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
  };

  const wordmarkSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <span
        className={`${circleSizes[size]} rounded-full bg-[#1E1B4B] border-[1.5px] border-[#F5B841] flex items-center justify-center font-serif font-bold tracking-tight text-[#F5B841] shadow-sm shrink-0`}
        aria-hidden="true"
      >
        MM
      </span>
      <span
        className={`${wordmarkSizes[size]} font-serif font-bold tracking-tight ${
          variant === 'light' ? 'text-white' : 'text-[#1E1B4B]'
        }`}
      >
        Event<span className="text-[#F5B841]">Nest</span>
      </span>
    </span>
  );
}
