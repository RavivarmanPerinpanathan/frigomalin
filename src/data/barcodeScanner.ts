export interface BarcodeDetection {
  rawValue: string;
}

export type BarcodeVideoPreview = Pick<HTMLVideoElement, 'srcObject' | 'play' | 'pause'>;

export interface BarcodeDetectorLike {
  detect(source: BarcodeVideoPreview): Promise<BarcodeDetection[]>;
}

interface BarcodeDetectorConstructor {
  new(options: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats(): Promise<string[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: BarcodeDetectorConstructor;
  }
}

export class BarcodeDetectorUnavailableError extends Error {
  constructor() {
    super('BarcodeDetector is unavailable or does not support product barcode formats.');
    this.name = 'BarcodeDetectorUnavailableError';
  }
}

export interface BarcodeScanOptions {
  video: BarcodeVideoPreview;
  signal: AbortSignal;
  requestCamera?: () => Promise<MediaStream>;
  createDetector?: () => BarcodeDetectorLike | undefined | Promise<BarcodeDetectorLike | undefined>;
  wait?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
}

const PRODUCT_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

function makeAbortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

function withAbort<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(makeAbortError());
  }

  return new Promise<T>((resolve, reject) => {
    const cleanup = (): void => signal.removeEventListener('abort', onAbort);
    const onAbort = (): void => {
      cleanup();
      reject(makeAbortError());
    };

    signal.addEventListener('abort', onAbort, { once: true });
    operation.then(
      value => {
        cleanup();
        resolve(value);
      },
      error => {
        cleanup();
        reject(error);
      },
    );
  });
}

async function createNativeDetector(): Promise<BarcodeDetectorLike | undefined> {
  if (typeof window === 'undefined' || !window.BarcodeDetector) {
    return undefined;
  }

  const supportedFormats = await window.BarcodeDetector.getSupportedFormats();
  const formats = PRODUCT_FORMATS.filter(format => supportedFormats.includes(format));
  if (formats.length === 0) {
    return undefined;
  }

  const nativeDetector = new window.BarcodeDetector({ formats });
  return {
    detect: source => nativeDetector.detect(source as HTMLVideoElement),
  };
}

function waitForNextFrame(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(makeAbortError());
      return;
    }

    const timeout = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, milliseconds);
    const abort = (): void => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      reject(makeAbortError());
    };
    signal.addEventListener('abort', abort, { once: true });
  });
}

function isBarcode(value: string): boolean {
  return /^\d{8,14}$/.test(value);
}

function stopStream(stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export async function scanBarcodeFromCamera({
  video,
  signal,
  requestCamera = () => navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' } },
    audio: false,
  }),
  createDetector = createNativeDetector,
  wait = waitForNextFrame,
}: BarcodeScanOptions): Promise<string> {
  const detector = await withAbort(Promise.resolve(createDetector()), signal);
  if (!detector) {
    throw new BarcodeDetectorUnavailableError();
  }

  const cameraRequest = requestCamera().then(stream => {
    if (signal.aborted) {
      stopStream(stream);
      throw makeAbortError();
    }
    return stream;
  });
  const stream = await withAbort(cameraRequest, signal);

  try {
    video.srcObject = stream;
    await withAbort(video.play(), signal);

    while (!signal.aborted) {
      const detections = await withAbort(detector.detect(video), signal);
      const barcode = detections.find(detection => isBarcode(detection.rawValue));
      if (barcode) {
        return barcode.rawValue;
      }
      await wait(120, signal);
    }

    throw makeAbortError();
  } finally {
    video.pause();
    video.srcObject = null;
    stopStream(stream);
  }
}
