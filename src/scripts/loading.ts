/*
 * Avanzamento del caricamento della prima schermata.
 * Ogni pezzo che serve per vederla (font, immagini, il pupo 3D...) apre un compito
 * con un peso e lo fa avanzare da 0 a 1; il preloader legge la media pesata.
 * Nessun timer finto: l'unico tempo è il limite di sicurezza di ogni compito,
 * scaduto il quale il compito si chiude da solo (una risorsa bloccata non deve
 * lasciare il preloader appeso).
 *
 * Lo stato sta sulla finestra: script in chunk diversi vedono lo stesso registro.
 */

interface Task {
  weight: number;
  value: number;
  release?: () => void;
}

interface LoadingState {
  tasks: Map<string, Task>;
  listeners: Set<() => void>;
}

declare global {
  interface Window {
    __loading?: LoadingState;
  }
}

const TASK_TIMEOUT = 15_000;

const state = (): LoadingState =>
  (window.__loading ??= { tasks: new Map(), listeners: new Set() });

const emit = () => {
  for (const listener of state().listeners) listener();
};

export interface LoadTask {
  progress(value: number): void;
  done(): void;
}

export function loadTask(
  name: string,
  weight = 1,
  timeout = TASK_TIMEOUT,
): LoadTask {
  const task: Task = { weight, value: 0 };
  state().tasks.get(name)?.release?.();
  state().tasks.set(name, task);
  emit();

  const timer = window.setTimeout(() => {
    if (task.value < 1)
      console.warn(`Caricamento: "${name}" non risponde, si va avanti`);
    set(1);
  }, timeout);

  task.release = () => window.clearTimeout(timer);

  function set(value: number) {
    if (task.value >= 1) return;
    task.value = Math.max(task.value, Math.min(1, value));
    if (task.value >= 1) window.clearTimeout(timer);
    emit();
  }

  return { progress: set, done: () => set(1) };
}

export function withLimit<T>(
  job: Promise<T>,
  what: string,
  limit = TASK_TIMEOUT,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new Error(`Caricamento: "${what}" non risponde`)),
      limit,
    );
    job.then(resolve, reject).finally(() => window.clearTimeout(timer));
  });
}

export function expectTask(name: string, weight = 1) {
  if (state().tasks.has(name)) return;
  const place = loadTask(name, weight);
  // a pagina letta ogni script di partenza ha girato: chi non ha preso il suo posto non arriverà
  document.addEventListener("DOMContentLoaded", place.done, { once: true });
}

export function loadProgress() {
  let sum = 0;
  let total = 0;
  for (const { weight, value } of state().tasks.values()) {
    sum += weight * value;
    total += weight;
  }
  return total ? sum / total : 0;
}

export function onLoadProgress(listener: () => void) {
  state().listeners.add(listener);
  return () => state().listeners.delete(listener);
}
