import { requireOptionalNativeModule } from 'expo-modules-core';
import type { ExtractedManualPage } from '../data/types';

type NativeManualExtractor = {
  getPdfPageCount: (fileUri: string) => Promise<number>;
  closePdf: (fileUri: string) => Promise<void>;
  extractPdfPage: (
    fileUri: string,
    pageNumber: number,
  ) => Promise<ExtractedManualPage>;
};

const nativeExtractor =
  requireOptionalNativeModule<NativeManualExtractor>('ANCUAVManualExtractor');

export function isNativePdfExtractorAvailable() {
  return nativeExtractor !== null;
}

export async function getPdfPageCount(fileUri: string) {
  if (!nativeExtractor) {
    throw new Error(
      'PDF analysis requires the ANC UAV iOS native app build. Expo Go and browser preview cannot run the local OCR engine.',
    );
  }
  return nativeExtractor.getPdfPageCount(fileUri);
}

export async function extractPdfPage(fileUri: string, pageNumber: number) {
  if (!nativeExtractor) {
    throw new Error(
      'PDF analysis requires the ANC UAV iOS native app build. Expo Go and browser preview cannot run the local OCR engine.',
    );
  }
  return nativeExtractor.extractPdfPage(fileUri, pageNumber);
}

export async function closePdf(fileUri: string) {
  if (nativeExtractor) await nativeExtractor.closePdf(fileUri);
}
