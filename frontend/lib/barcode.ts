const GENERATED_BARCODE = /^PRD(\d{6})$/;

/** Returns the next free PRD###### code based on the barcodes already in use. */
export function nextGeneratedBarcode(
  existingBarcodes: Iterable<string>,
  options: { exclude?: string | null } = {},
): string {
  const exclude = options.exclude?.trim().toLowerCase();
  const codes = new Set<string>();
  let max = 100000;
  for (const raw of existingBarcodes) {
    const barcode = (raw ?? "").trim();
    if (!barcode || (exclude && barcode.toLowerCase() === exclude)) continue;
    codes.add(barcode.toLowerCase());
    const match = GENERATED_BARCODE.exec(barcode);
    if (match) max = Math.max(max, Number(match[1]));
  }
  let next = max + 1;
  let candidate = `PRD${String(next).padStart(6, "0")}`;
  while (codes.has(candidate.toLowerCase())) {
    next += 1;
    candidate = `PRD${String(next).padStart(6, "0")}`;
  }
  return candidate;
}
