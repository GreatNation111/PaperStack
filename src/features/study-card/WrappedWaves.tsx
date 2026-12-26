import { useId } from 'react';
import { colors, edge, login } from '@/app/components/paperWaves';

/** The identical layered gradient vectors used in PaperStack's auth animation,
 * reframed and rotated as the Wrapped campaign's full-bleed artwork. */
export function WrappedWaves({ className = '', variant = 'intro' }: {className?: string; variant?: string}) {
  const id = useId().replace(/:/g,'');
  return <svg className={className} data-wave={variant} viewBox="0 0 400 850" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>{colors.slice(0,7).map(([a,b],i)=><linearGradient key={i} id={id+i} x1="0" y1="0" x2="1" y2=".45"><stop stopColor={a}/><stop offset="1" stopColor={b}/></linearGradient>)}</defs>
    {login.slice(0,7).map((row,i)=><path key={i} d={edge(row)} fill={'url(#'+id+i+')'}/>)}
  </svg>;
}
