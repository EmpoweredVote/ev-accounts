/**
 * The few drawn icons the sign-up screens use. One stroke weight, `currentColor`, always hidden from screen readers
 * (the words beside each icon carry the meaning). No emoji: they render differently on every device.
 */
export const ICON = {
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  pin: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  lock: 'M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11M12 15v2.5',
  eyeOff: 'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a16 16 0 0 1-2.6 3.2M6.4 7.6C4.2 9.2 3 12 3 12s4 6 9 6a8.6 8.6 0 0 0 4-1',
  check: 'M5 12.5l4.5 4.5L19 7.5',
} as const;

export function Icon({ d, className = 'h-5 w-5' }: { d: string; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={d} />
    </svg>
  );
}

/** Four board members, two of them lit: "two of our four, acting together". Decorative; the sentence says it. */
export function TwoOfFour() {
  return (
    <span aria-hidden="true" className="inline-flex gap-1">
      {[true, true, false, false].map((on, i) => (
        <span key={i} className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${on ? 'bg-ev-teal text-white' : 'bg-gray-200 text-gray-400 dark:bg-gray-700 dark:text-gray-500'}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
            <path d={ICON.person} />
          </svg>
        </span>
      ))}
    </span>
  );
}
