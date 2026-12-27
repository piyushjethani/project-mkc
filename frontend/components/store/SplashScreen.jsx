'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';

export default function SplashScreen() {
  const [show, setShow] = useState(true);
  const [dismissing, setDismissing] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem('mc_splash_seen') === '1') {
        setDismissing(true);
        setShow(false);
        return;
      }
    } catch {}

    const timer = setTimeout(() => {
      try {
        window.sessionStorage.setItem('mc_splash_seen', '1');
      } catch {}
      setDismissing(true);
      setShow(false);
    }, 2200);

    return () => clearTimeout(timer);
  }, []);

  const handleDismiss = () => {
    try {
      window.sessionStorage.setItem('mc_splash_seen', '1');
    } catch {}
    setDismissing(true);
    setShow(false);
  };

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: 'easeInOut' }}
          onClick={handleDismiss}
          className={`fixed inset-0 z-50 flex items-center justify-center bg-[#030303] px-6 select-none ${
            dismissing ? 'pointer-events-none' : 'cursor-pointer'
          }`}
          aria-label="Muskan Collection Welcome Splash Screen"
        >
          <div className="w-full max-w-md flex flex-col items-center text-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.75, ease: [0.2, 0.7, 0.2, 1] }}
              className="w-full flex flex-col items-center"
            >
              {/* Official Muskan Collection Since 2002 Emblem */}
              <div className="relative w-60 h-60 sm:w-72 sm:h-72 rounded-full bg-[#FFFDF9] border border-[#D4AF37]/40 p-6 flex items-center justify-center shadow-[0_0_50px_rgba(212,175,55,0.18)]">
                <Image
                  src="/logo/muskan-logo.webp"
                  alt="Muskan Collection — Since 2002"
                  width={900}
                  height={747}
                  priority
                  className="w-full h-full object-contain"
                  sizes="288px"
                />
              </div>

              {/* Subtle Champagne Hairline Progress */}
              <div className="w-32 h-[1.5px] bg-[#2a241c] overflow-hidden relative mt-4 rounded-full">
                <motion.div
                  initial={{ x: '-100%' }}
                  animate={{ x: '100%' }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="w-1/2 h-full bg-[#B69A69]"
                />
              </div>

              <p className="font-serif italic text-[#DDD6CA]/85 text-sm sm:text-base mt-4 tracking-wide">
                &ldquo;Elegance in Every Thread&rdquo;
              </p>
            </motion.div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleDismiss();
              }}
              className="mt-6 cap text-xs tracking-[0.26em] text-[#B69A69] hover:text-[#FFFFFF] border-b border-transparent hover:border-[#B69A69] pb-0.5 transition-colors"
            >
              Enter Atelier
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
