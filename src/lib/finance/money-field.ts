const round2 = (n: number) => Math.round(n * 100) / 100

/** A stored ₹ amount as text for a field shown in the display currency. */
export const inrToField = (inr: number, convert: (inr: number) => number) => String(round2(convert(inr)))

/**
 * The ₹ amount to store for what's in the field. An untouched prefill keeps its exact ₹ value: converting
 * the rounded text back would leave a few paise unsettled.
 */
export function fieldToInr(text: string, toInr: (n: number) => number, prefilledInr?: number | null, convert?: (inr: number) => number): number {
  if (prefilledInr != null && convert && text === inrToField(prefilledInr, convert)) return prefilledInr
  return round2(toInr(parseFloat(text)))
}
