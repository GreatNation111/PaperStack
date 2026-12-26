import { useId } from 'react';
import { login, colors, edge } from './paperWaves';

export function PlannerWaves() {
  const id = useId();
  return (
    <svg className="folio-waves" viewBox="0 0 400 205" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        {colors.map(([a,b],i) => (
          <linearGradient id={id+i} key={i}>
            <stop stopColor={a}/><stop offset="1" stopColor={b}/>
          </linearGradient>
        ))}
        <linearGradient id={id+'veil'}>
          <stop stopColor="#19165e"/><stop offset=".60" stopColor="#211c79" stopOpacity=".84"/>
          <stop offset=".82" stopColor="#181450" stopOpacity=".58"/>
          <stop offset="1" stopColor="#241d78" stopOpacity=".12"/>
        </linearGradient>
      </defs>
      {login.slice(0,7).map((row,i) => <path key={i} d={edge(row)} fill={'url(#'+id+i+')'}/>)}
      <path fill={'url(#'+id+'veil)'} d="M0 0H400V205H0Z"/>
    </svg>
  );
}
