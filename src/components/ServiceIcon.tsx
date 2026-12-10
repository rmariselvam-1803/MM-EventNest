import { Heart, Compass, Music, Sparkles, Camera } from 'lucide-react';
import type { ServiceItem } from '../types';

interface ServiceIconProps {
  name: ServiceItem['iconName'];
  className?: string;
}

export function ServiceIcon({ name, className = 'w-5 h-5' }: ServiceIconProps) {
  switch (name) {
    case 'Heart':
      return <Heart className={className} aria-hidden="true" />;
    case 'Compass':
      return <Compass className={className} aria-hidden="true" />;
    case 'Music':
      return <Music className={className} aria-hidden="true" />;
    case 'Sparkles':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'Camera':
      return <Camera className={className} aria-hidden="true" />;
  }
}
