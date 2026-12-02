import { useEffect, useRef, type ReactNode } from 'react';
import { stepLabel } from './copy';

export const INPUT_CLASS =
  'w-full px-4 py-3 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-ev-yellow focus:border-transparent';
export const BUTTON_CLASS =
  'w-full py-3 px-4 bg-ev-yellow hover:bg-ev-yellow/90 disabled:opacity-60 text-ev-black font-semibold rounded-xl text-sm transition-colors';
export const LINK_CLASS = 'text-ev-teal dark:text-ev-teal-light hover:underline font-medium';

/**
 * The heading of a step. Focus moves here on every step change (D19, D29, D39) so a screen reader starts at the
 * new heading. "Step N of M" is real text, not an image or a visual-only bar.
 */
export function StepHeading({ heading, step }: { heading: string; step?: { n: number; total: number } }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus(); }, [heading]);
  return (
    <div className="text-center">
      {step && <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">{stepLabel(step.n, step.total)}</p>}
      <h1 ref={ref} tabIndex={-1} className="text-xl font-bold tracking-tight text-gray-900 dark:text-white outline-none">
        {heading}
      </h1>
    </div>
  );
}

/** An error, announced the moment it appears (role="alert") and tied to its field by id. */
export function ErrorText({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="text-sm text-red-700 dark:text-ev-red">
      {children}
    </p>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-xl text-red-700 dark:text-ev-red text-sm">
      {children}
    </div>
  );
}

export function Label({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
      {children}
    </label>
  );
}

export function Help({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
      {children}
    </p>
  );
}
