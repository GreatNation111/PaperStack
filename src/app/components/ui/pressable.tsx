import type { ButtonHTMLAttributes } from 'react';
import { cn } from './utils';

/**
 * Shared pressable control. The press (scale, dim, spring back) lives on the
 * `pressable` class so every button can use the same feel.
 */
export function Pressable({
    className,
    type = 'button',
    ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
    return <button type={type} className={cn('pressable', className)} {...props} />;
}
