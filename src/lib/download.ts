export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // Safari starts the download asynchronously; revoking right away would cancel it.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Opens the system file picker. Resolves with an empty array when it is dismissed. */
export function pickFiles(accept: string, multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.hidden = true;
    const finish = () => {
      input.remove();
      resolve([...(input.files ?? [])]);
    };
    input.onchange = finish;
    input.oncancel = finish;
    // Safari ignores the choice when the input is not part of the page.
    document.body.append(input);
    input.click();
  });
}
