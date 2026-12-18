import type { ExtractedManualPage } from '../data/types';

export function isNativePdfExtractorAvailable() {
  return false;
}

export async function getPdfPageCount(_fileUri: string): Promise<number> {
  throw new Error(
    'PDF analysis requires the ANC UAV iOS native app build. This preview cannot run the local OCR engine.',
  );
}

export async function extractPdfPage(
  _fileUri: string,
  _pageNumber: number,
): Promise<ExtractedManualPage> {
  throw new Error(
    'PDF analysis requires the ANC UAV iOS native app build. This preview cannot run the local OCR engine.',
  );
}

export async function closePdf(_fileUri: string): Promise<void> {}
