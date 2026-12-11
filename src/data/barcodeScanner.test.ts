import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BarcodeDetectorUnavailableError,
  scanBarcodeFromCamera,
  type BarcodeDetectorLike,
} from './barcodeScanner';

function createStream(onStop: () => void): MediaStream {
  return {
    getTracks: () => [{ stop: onStop }],
  } as MediaStream;
}

function createVideo() {
  return {
    srcObject: null as MediaStream | null,
    play: async () => undefined,
    pause: () => undefined,
  };
}

test('BarcodeDetector indisponible ne demande pas l’accès caméra', async () => {
  const controller = new AbortController();
  let cameraRequested = false;

  await assert.rejects(
    scanBarcodeFromCamera({
      video: createVideo(),
      signal: controller.signal,
      requestCamera: async () => {
        cameraRequested = true;
        return createStream(() => undefined);
      },
      createDetector: () => undefined,
    }),
    BarcodeDetectorUnavailableError,
  );
  assert.equal(cameraRequested, false);
});

test('un refus caméra est propagé pour afficher le repli manuel', async () => {
  const permissionError = new DOMException('Permission refusée', 'NotAllowedError');

  await assert.rejects(
    scanBarcodeFromCamera({
      video: createVideo(),
      signal: new AbortController().signal,
      requestCamera: async () => {
        throw permissionError;
      },
      createDetector: () => ({ detect: async () => [] }),
    }),
    error => error === permissionError,
  );
});

test('arrête toutes les pistes après détection d’un code', async () => {
  const controller = new AbortController();
  const video = createVideo();
  let stoppedTracks = 0;
  const detections: BarcodeDetectorLike = {
    detect: async () => [{ rawValue: '03017620422003' }],
  };

  const result = await scanBarcodeFromCamera({
    video,
    signal: controller.signal,
    requestCamera: async () => createStream(() => { stoppedTracks += 1; }),
    createDetector: () => detections,
  });

  assert.equal(result, '03017620422003');
  assert.equal(stoppedTracks, 1);
  assert.equal(video.srcObject, null);
});

test('ignore les valeurs détectées qui ne sont pas un code numérique valide', async () => {
  const controller = new AbortController();
  let callCount = 0;
  let stoppedTracks = 0;
  const detections: BarcodeDetectorLike = {
    detect: async () => {
      callCount += 1;
      if (callCount === 1) {
        return [{ rawValue: 'not-a-barcode' }];
      }

      controller.abort();
      return [];
    },
  };

  await assert.rejects(
    scanBarcodeFromCamera({
      video: createVideo(),
      signal: controller.signal,
      requestCamera: async () => createStream(() => { stoppedTracks += 1; }),
      createDetector: () => detections,
      wait: async () => undefined,
    }),
    error => error instanceof DOMException && error.name === 'AbortError',
  );
  assert.equal(callCount, 2);
  assert.equal(stoppedTracks, 1);
});
