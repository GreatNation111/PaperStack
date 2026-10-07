import React, { useRef, useState, useEffect, useCallback, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';

interface LiftableStatCardProps {
  children: ReactNode;
  onClick: () => void;
  className?: string;
}

export function LiftableStatCard({ children, onClick, className = '' }: LiftableStatCardProps) {
  const cardRef = useRef<HTMLButtonElement>(null);
  const [lifted, setLifted] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const isLongPressRef = useRef(false);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Block scrolling when lifted
  useEffect(() => {
    if (!lifted) return;
    const preventScroll = (e: TouchEvent) => {
      e.preventDefault();
    };
    document.addEventListener('touchmove', preventScroll, { passive: false });
    return () => {
      document.removeEventListener('touchmove', preventScroll);
    };
  }, [lifted]);

  const cancel = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  }, []);

  const release = useCallback((e?: React.PointerEvent) => {
    cancel();
    if (lifted) {
      // Re-measure before animating back just in case the window resized
      if (cardRef.current) {
         setRect(cardRef.current.getBoundingClientRect());
      }
      setLifted(false);
      // Suppress the click that follows a pointerup if it was a long press
      if (e) e.preventDefault();
    }
  }, [cancel, lifted]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return; // Only left click
    
    cancel();
    isLongPressRef.current = false;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    
    // Set timer
    timerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      if (cardRef.current) {
        setRect(cardRef.current.getBoundingClientRect());
      }
      window.getSelection()?.removeAllRanges();
      setLifted(true);
    }, 380);
  }, [cancel]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (lifted) return;
    if (startPosRef.current) {
      const dx = e.clientX - startPosRef.current.x;
      const dy = e.clientY - startPosRef.current.y;
      // If moved more than 8px, cancel (scrolling)
      if (Math.sqrt(dx * dx + dy * dy) > 8) {
        cancel();
      }
    }
  }, [lifted, cancel]);

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    release(e);
  }, [release]);

  const onPointerCancel = useCallback(() => {
    release();
  }, [release]);

  const onPointerLeave = useCallback(() => {
    if (!lifted) cancel();
  }, [lifted, cancel]);

  const onContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
  }, []);

  const onSelectStart = useCallback((e: React.SyntheticEvent) => {
    e.preventDefault();
  }, []);

  const handleClick = useCallback((e: React.MouseEvent) => {
    if (isLongPressRef.current) {
      e.preventDefault();
      e.stopPropagation();
      isLongPressRef.current = false;
      return;
    }
    onClick();
  }, [onClick]);

  const cardStyle: React.CSSProperties = {
    WebkitUserSelect: 'none',
    userSelect: 'none',
    WebkitTouchCallout: 'none',
    WebkitTapHighlightColor: 'transparent',
    touchAction: 'pan-y',
    visibility: lifted ? 'hidden' : 'visible'
  };

  // Safe clamping for the portal to avoid clipping off-screen
  // We use scale 1.07. So the card will grow by 3.5% on each side.
  // We don't necessarily need to modify left/top, but we can just let it scale from center.
  
  return (
    <>
      <button
        ref={cardRef}
        onClick={handleClick}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={onPointerLeave}
        onContextMenu={onContextMenu}
        onSelect={onSelectStart}
        className={className}
        style={cardStyle}
      >
        {children}
      </button>

      {/* Portal for the lifted clone */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {lifted && rect && (
            <div className="fixed inset-0 z-50 pointer-events-none">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="absolute inset-0"
                style={{
                  backgroundColor: 'rgba(0,0,0,0.35)',
                  backdropFilter: 'blur(18px) saturate(1.1)',
                  WebkitBackdropFilter: 'blur(18px) saturate(1.1)'
                }}
              />
              <motion.div
                initial={{ scale: 1, y: 0, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}
                animate={{ 
                  scale: 1.07, 
                  y: -6, 
                  boxShadow: '0 24px 60px rgba(0,0,0,0.55)' 
                }}
                exit={{ 
                  scale: 1, 
                  y: 0, 
                  boxShadow: '0 1px 3px rgba(0,0,0,0.1)' 
                }}
                transition={{ type: "spring", stiffness: 420, damping: lifted ? 30 : 34, mass: 0.8 }}
                style={{
                  position: 'fixed',
                  top: rect.top,
                  left: rect.left,
                  width: rect.width,
                  height: rect.height,
                  willChange: 'transform, opacity',
                  // Mirror the base classes from the button so it looks exactly the same
                }}
                className={className.replace('hover:border-[#4F46E5]/30', '')} // Remove hover state for clone
              >
                {children}
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
