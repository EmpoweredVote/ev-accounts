/**
 * Small helpers for the jsdom tests of the sign-up screens (no testing-library in this package).
 * Test files using it must start with `// @vitest-environment jsdom`.
 */
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export interface Mounted { container: HTMLElement; root: Root; unmount: () => void }
const mounted: Mounted[] = [];

export async function mount(node: ReactNode, route = '/'): Promise<Mounted> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => { root.render(<MemoryRouter initialEntries={[route]}>{node}</MemoryRouter>); });
  const m = { container, root, unmount: () => act(() => root.unmount()) };
  mounted.push(m);
  return m;
}

export async function cleanup() {
  for (const m of mounted.splice(0)) { await act(async () => m.root.unmount()); m.container.remove(); }
  document.body.innerHTML = '';
}

export const text = (m: Mounted) => m.container.textContent ?? '';

export async function flush(times = 4) {
  for (let i = 0; i < times; i++) await act(async () => { await Promise.resolve(); });
}

export async function type(el: HTMLInputElement | null, value: string) {
  if (!el) throw new Error('input not found');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

export async function click(el: Element | null) {
  if (!el) throw new Error('element not found');
  await act(async () => { (el as HTMLElement).click(); await Promise.resolve(); });
}

export async function blur(el: HTMLElement | null) {
  if (!el) throw new Error('element not found');
  await act(async () => { el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); el.blur?.(); await Promise.resolve(); });
}

export async function submit(form: HTMLFormElement | null) {
  if (!form) throw new Error('form not found');
  await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await Promise.resolve(); });
  await flush();
}

export const byId = <T extends HTMLElement = HTMLInputElement>(m: Mounted, id: string) => m.container.querySelector<T>(`#${id}`);
export const button = (m: Mounted, label: RegExp | string) =>
  Array.from(m.container.querySelectorAll('button, a')).find((b) => (typeof label === 'string' ? b.textContent === label : label.test(b.textContent ?? ''))) ?? null;

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
