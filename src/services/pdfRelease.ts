/** Frees PDF documents without pulling the PDF module into the main bundle. */
let release: (() => void) | null = null;
export const registerPdfRelease = (fn: () => void) => {
  release = fn;
};
export const releasePdfs = () => release?.();
