import { motion } from 'motion/react';
import { Lock, Crown, BellRing, ChevronRight, Sparkles } from 'lucide-react';

interface PremiumLockProps {
    children: React.ReactNode;
    isPremium: boolean;
    type?: 'premium' | 'coming_soon';
    featureName: string;
    onAction?: () => void;
    compact?: boolean;
}

export function PremiumLock({ children, isPremium, type = 'premium', featureName, onAction, compact = false }: PremiumLockProps) {
    if (isPremium && type === 'premium') {
        return <>{children}</>;
    }

    const isComingSoon = type === 'coming_soon';
    
    // Adaptive heights and margins based on compact mode
    const maskMaxHeight = compact ? '160px' : '260px';
    const negativeMargin = compact ? '-mt-12' : '-mt-20';

    return (
        <div className="relative overflow-hidden rounded-[2rem] group border border-border/50 shadow-sm bg-card/10">
            {/* Content Layer - Clipped, non-interactive, and smoothly faded to transparent at the bottom */}
            <div 
                className="select-none pointer-events-none w-full overflow-hidden"
                style={{
                    maxHeight: maskMaxHeight,
                    WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.9) 30%, rgba(0,0,0,0) 95%)',
                    maskImage: 'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.9) 30%, rgba(0,0,0,0) 95%)'
                }}
            >
                {/* We wrap children in a div that prevents them from collapsing their margins outside the mask */}
                <div className="pb-8">
                    {children}
                </div>
            </div>

            {/* Paywall Overlay - Normal document flow, pulled up over the faded area. 
                Because it's in the normal flow (not absolute), it will NEVER get cut off. */}
            <div className={`relative z-10 flex flex-col items-center text-center ${negativeMargin} ${compact ? 'px-4 pb-5' : 'px-6 lg:px-10 pb-8'}`}>
                
                {/* Decorative background elements that only glow around the lock */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[150%] h-[150%] pointer-events-none opacity-40 z-[-1]">
                    <div className="absolute top-1/4 left-1/4 w-[50%] h-[50%] bg-primary/20 blur-[40px] rounded-full animate-pulse" />
                    <div className="absolute bottom-1/4 right-1/4 w-[50%] h-[50%] bg-accent/20 blur-[40px] rounded-full animate-pulse [animation-delay:2s]" />
                </div>

                <motion.div
                    initial={{ scale: 0.95, opacity: 0, y: 10 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    transition={{ type: 'spring', damping: 20 }}
                    className="flex flex-col items-center w-full max-w-[280px]"
                >
                    {/* Icon Shield Container */}
                    <div className={`relative ${compact ? 'mb-3' : 'mb-5'}`}>
                        <div className={`${compact ? 'w-10 h-10' : 'w-14 h-14 lg:w-16 lg:h-16'} rounded-2xl lg:rounded-3xl flex items-center justify-center rotate-3 group-hover:rotate-6 transition-transform duration-500 shadow-xl overflow-visible ${isComingSoon
                            ? 'bg-indigo-500/10 text-indigo-500 border border-indigo-500/20'
                            : 'bg-primary/10 text-primary border border-primary/20'
                            }`}>
                            {isComingSoon ? (
                                <BellRing className={`${compact ? 'w-4 h-4' : 'w-6 h-6 lg:w-8 lg:h-8'}`} strokeWidth={1.5} />
                            ) : (
                                <Lock className={`${compact ? 'w-4 h-4' : 'w-6 h-6 lg:w-8 lg:h-8'}`} strokeWidth={1.5} />
                            )}
                        </div>
                        {/* Floating sparkle */}
                        <motion.div
                            animate={{
                                scale: [1, 1.2, 1],
                                rotate: [0, 90, 0]
                            }}
                            transition={{ duration: 4, repeat: Infinity }}
                            className={`absolute text-primary ${compact ? '-top-0.5 -right-0.5' : '-top-1 -right-1'}`}
                        >
                            <Sparkles className={`${compact ? 'w-3 h-3' : 'w-4 h-4 lg:w-5 lg:h-5'}`} />
                        </motion.div>
                    </div>

                    <div className={`${compact ? 'space-y-0 mb-3' : 'space-y-1 mb-5'}`}>
                        <h3 className={`${compact ? 'text-sm' : 'text-lg'} font-black text-foreground tracking-tight uppercase drop-shadow-sm`}>
                            {isComingSoon ? 'Coming soon' : 'Pro'}
                        </h3>
                        <p className={`text-foreground/80 ${compact ? 'text-[10px]' : 'text-xs'} font-bold leading-relaxed uppercase tracking-widest drop-shadow-sm`}>
                            {isComingSoon
                                ? `${featureName} is on the way.`
                                : featureName}
                        </p>
                    </div>

                    <button
                        onClick={onAction}
                        className={`group/btn w-full ${compact ? 'h-10' : 'h-14'} rounded-xl lg:rounded-2xl flex items-center justify-center px-6 gap-3 text-[10px] font-black uppercase tracking-[0.2em] transition-all relative overflow-hidden active:scale-95 ${isComingSoon
                            ? 'bg-indigo-500 text-white shadow-xl shadow-indigo-500/20'
                            : 'bg-primary text-primary-foreground shadow-xl shadow-primary/25 hover:shadow-primary/40'
                            }`}
                    >
                        {/* Shine effect */}
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent -translate-x-full group-hover/btn:translate-x-full transition-transform duration-1000" />

                        {isComingSoon ? (
                            <>
                                <BellRing className="w-4 h-4" strokeWidth={2.5} />
                                <span>Notify Me</span>
                            </>
                        ) : (
                            <>
                                <Crown className="w-4 h-4" strokeWidth={2.5} />
                                <span>Get Pro</span>
                                <ChevronRight className="w-4 h-4 ml-auto opacity-50 group-hover/btn:translate-x-1 transition-transform" />
                            </>
                        )}
                    </button>

                    {!isComingSoon && !compact && (
                        <p className="mt-5 text-[9px] font-black text-secondary uppercase tracking-widest opacity-50">
                            3 months · pay once, use all semester
                        </p>
                    )}
                </motion.div>
            </div>
        </div>
    );
}
