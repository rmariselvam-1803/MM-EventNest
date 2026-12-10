interface SkeletonLoaderProps {
  variant?: 'grid' | 'detail' | 'table';
}

export function SkeletonLoader({ variant = 'grid' }: SkeletonLoaderProps) {
  if (variant === 'table') {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading records">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-14 rounded-2xl skeleton-shimmer" />
        ))}
      </div>
    );
  }

  if (variant === 'detail') {
    return (
      <div className="max-w-6xl mx-auto px-6 py-12 space-y-8" aria-busy="true" aria-label="Loading page">
        <div className="h-72 rounded-3xl skeleton-shimmer" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="h-80 rounded-3xl skeleton-shimmer" />
          <div className="h-80 rounded-3xl skeleton-shimmer" />
          <div className="h-80 rounded-3xl skeleton-shimmer" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-12 space-y-8" aria-busy="true" aria-label="Loading content">
      <div className="h-10 w-64 rounded-xl skeleton-shimmer" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="bg-white rounded-3xl p-5 space-y-4 luxury-shadow">
            <div className="h-48 rounded-2xl skeleton-shimmer" />
            <div className="h-6 w-3/4 rounded-lg skeleton-shimmer" />
            <div className="h-4 w-full rounded-lg skeleton-shimmer" />
            <div className="h-10 w-1/2 rounded-xl skeleton-shimmer" />
          </div>
        ))}
      </div>
    </div>
  );
}
