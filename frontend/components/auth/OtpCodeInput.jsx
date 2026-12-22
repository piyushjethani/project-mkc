'use client';

import { useRef } from 'react';

/**
 * Accessible 6-digit OTP input grid with paste, backspace, and arrow navigation.
 */
export default function OtpCodeInput({ value = '', onChange, disabled = false }) {
  const inputsRef = useRef([]);
  const digits = String(value || '').replace(/\D/g, '').slice(0, 6).padEnd(6, ' ').split('');

  const updateAt = (index, char) => {
    const arr = String(value || '').replace(/\D/g, '').slice(0, 6).split('');
    while (arr.length < 6) arr.push('');
    arr[index] = char;
    onChange(arr.join('').replace(/\s+/g, ''));
  };

  const handleChange = (index, e) => {
    const raw = e.target.value.replace(/\D/g, '');
    if (!raw) {
      updateAt(index, '');
      return;
    }
    if (raw.length > 1) {
      const merged = raw.slice(0, 6);
      onChange(merged);
      const focusIdx = Math.min(5, merged.length - 1);
      inputsRef.current[focusIdx]?.focus();
      return;
    }
    updateAt(index, raw);
    if (index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      const current = digits[index]?.trim();
      if (!current && index > 0) {
        e.preventDefault();
        updateAt(index - 1, '');
        inputsRef.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData?.getData('text')?.replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    const focusIdx = Math.min(5, Math.max(0, pasted.length - 1));
    inputsRef.current[focusIdx]?.focus();
  };

  return (
    <div className="grid grid-cols-6 gap-2 sm:gap-2.5" onPaste={handlePaste}>
      {digits.map((d, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          disabled={disabled}
          value={d.trim()}
          onChange={(e) => handleChange(idx, e)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          aria-label={`OTP digit ${idx + 1}`}
          className="h-12 sm:h-13 w-full text-center font-mono text-lg font-bold rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#B5533C]/40 focus:border-[#B5533C] disabled:opacity-50 transition-all"
        />
      ))}
    </div>
  );
}
