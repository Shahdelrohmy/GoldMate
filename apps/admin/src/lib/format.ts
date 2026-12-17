// Display helpers only (no business math).
export const egp = (piasters: number) => (piasters / 100).toLocaleString('en-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const dateTime = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
