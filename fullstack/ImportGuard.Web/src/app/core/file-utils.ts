export async function readFileText(file: File): Promise<string> {
  if (/\.xlsx?$/i.test(file.name)) {
    throw new Error('The validator accepts CSV, TSV and TXT files. Save the sheet as CSV first.');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = decodeText(bytes);
  if (looksBinary(text)) {
    throw new Error('This looks like a binary file, not CSV or TSV text. Export it as CSV or TSV first.');
  }
  return text;
}

function decodeText(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes);
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }

  // UTF-16 without a byte-order mark: NUL bytes line up on one byte lane.
  // Require a reasonable sample so a short binary blob is not mistaken for UTF-16.
  const sample = bytes.subarray(0, Math.min(bytes.length, 4096));
  if (sample.length >= 64) {
    let evenNul = 0;
    let oddNul = 0;
    for (let i = 0; i < sample.length; i++) {
      if (sample[i] !== 0) continue;
      if (i % 2 === 0) evenNul++;
      else oddNul++;
    }
    if (oddNul > sample.length * 0.2 && oddNul > evenNul * 3) {
      return new TextDecoder('utf-16le').decode(bytes);
    }
    if (evenNul > sample.length * 0.2 && evenNul > oddNul * 3) {
      return new TextDecoder('utf-16be').decode(bytes);
    }
  }

  return new TextDecoder('utf-8').decode(bytes);
}

function looksBinary(text: string): boolean {
  if (!text) return false;
  const sample = text.slice(0, 40000);
  let bad = 0;
  for (const ch of sample) {
    const code = ch.codePointAt(0) ?? 0;
    if ((code < 9 || (code > 13 && code < 32) || code === 127)) bad++;
  }
  return bad > 0 && bad / sample.length > 0.01;
}

export function downloadText(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function displaySize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
