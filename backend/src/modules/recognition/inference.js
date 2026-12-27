import { Worker } from 'node:worker_threads';

const workers = new Map();
let nextId = 0;
const retryAfter = new Map();

function startWorker(task) {
  const worker = new Worker(new URL('./recognition.worker.js', import.meta.url), { workerData: task });
  const pending = new Map();
  const state = { worker, pending, stop };
  function stop(error) {
    if (workers.get(task) !== state) return;
    workers.delete(task);
    retryAfter.set(task, Date.now() + 5_000);
    for (const finish of pending.values()) finish(error);
    void worker.terminate();
  }
  worker.on('message', ({ id, result, error }) => {
    if (error && task !== 'text-embedding') retryAfter.set(task, Date.now() + 5_000);
    pending.get(id)?.(error && new Error(error), result);
  });
  worker.on('error', stop);
  worker.on('exit', () => stop(new Error('Recognition worker stopped')));
  worker.unref();
  return state;
}

function runInference(workerKey, task, payload, timeoutMs = 25_000) {
  if (Date.now() < (retryAfter.get(workerKey) || 0)) {
    return Promise.reject(new Error('Recognition model is retried shortly'));
  }
  if (!workers.has(workerKey)) workers.set(workerKey, startWorker(workerKey));
  const { worker, pending, stop } = workers.get(workerKey);
  if (pending.size >= 8) return Promise.reject(new Error('Recognition worker is busy'));

  return new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => stop(new Error('Recognition model timed out')), timeoutMs);
    pending.set(id, (error, result) => {
      clearTimeout(timer);
      pending.delete(id);
      if (error) reject(error);
      else resolve(result);
    });
    try {
      worker.postMessage({ id, task, ...payload });
    } catch (error) {
      pending.get(id)(error);
    }
  });
}

export const classifyImage = pixels => runInference('category', 'category', { pixels });
export const embedImage = pixels => runInference('clip', 'embedding', { pixels }, 25_000);
export const embedTexts = (texts, { localOnly = false, timeoutMs = 45_000 } = {}) =>
  runInference('clip', 'text-embedding', { texts, localOnly }, timeoutMs);
export async function embedText(text, timeoutMs = 15_000) {
  const [vector] = await embedTexts([text], { timeoutMs });
  return vector;
}
