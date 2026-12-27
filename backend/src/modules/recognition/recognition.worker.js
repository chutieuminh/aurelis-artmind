import { parentPort, workerData } from 'node:worker_threads';

let modelPromise;
function loadModel() {
  modelPromise ??= (async () => {
    const [tf, mobilenet] = await Promise.all([
      import('@tensorflow/tfjs'), import('@tensorflow-models/mobilenet'),
    ]);
    await tf.setBackend('cpu');
    await tf.ready();
    return { tf, model: await mobilenet.load({ version: 2, alpha: 1.0 }) };
  })().catch((error) => {
    modelPromise = undefined;
    throw error;
  });
  return modelPromise;
}

parentPort.on('message', async ({ id, task: msgTask, pixels, texts, localOnly }) => {
  const task = msgTask || workerData;
  let input;
  let result;
  let error;
  try {
    if (task === 'embedding') {
      const { computeVisualEmbedding } = await import('./visualModel.js');
      result = await computeVisualEmbedding(pixels);
    } else if (task === 'text-embedding') {
      const { computeTextEmbeddings } = await import('./visualModel.js');
      result = await computeTextEmbeddings(texts, { localOnly });
    } else {
      const { tf, model } = await loadModel();
      input = tf.tensor3d(pixels, [224, 224, 3], 'int32');
      result = await model.classify(input, 5);
    }
  } catch (failure) {
    error = failure.message;
  } finally {
    input?.dispose();
  }
  parentPort.postMessage({ id, result, error });
});
