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
  /** Ferma il limite di sicurezza (il compito è stato riaperto da chi lo svolge) */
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

/** Limite di sicurezza per un singolo compito */
const TASK_TIMEOUT = 15_000;

const state = (): LoadingState =>
  (window.__loading ??= { tasks: new Map(), listeners: new Set() });

const emit = () => {
  for (const listener of state().listeners) listener();
};

export interface LoadTask {
  /** Avanzamento del compito, 0..1 (non torna mai indietro) */
  progress(value: number): void;
  done(): void;
}

/** Apre un compito di caricamento. */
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

/** Un file che non dà né errore né risposta: passato il limite vale come non arrivato, e chi
 *  lo aspettava non lo riceve più nemmeno se arriva dopo */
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

/** Tiene il posto a un compito che un altro script aprirà tra poco. */
export function expectTask(name: string, weight = 1) {
  if (!state().tasks.has(name)) loadTask(name, weight);
}

/** Media pesata di tutti i compiti aperti, 0..1 */
export function loadProgress() {
  let sum = 0;
  let total = 0;
  for (const { weight, value } of state().tasks.values()) {
    sum += weight * value;
    total += weight;
  }
  return total ? sum / total : 0;
}

/** Avvisa a ogni passo avanti. Restituisce la funzione per smettere di ascoltare. */
export function onLoadProgress(listener: () => void) {
  state().listeners.add(listener);
  return () => state().listeners.delete(listener);
}
