const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const currencyDetailedFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrency(amount: number | undefined | null, detailed = false): string {
  const safe = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return detailed
    ? currencyDetailedFormatter.format(safe)
    : currencyFormatter.format(safe);
}

export function formatDateShort(dateStr: string | undefined): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatPercent(part: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((part / total) * 100)));
}

export function getMonthlySavingsNeeded(
  currentAmount: number,
  targetAmount: number,
  targetDate?: string | null
): number {
  const remaining = Math.max(0, targetAmount - currentAmount);
  if (remaining <= 0) return 0;
  let months = 6;
  if (targetDate) {
    const target = new Date(targetDate);
    if (!Number.isNaN(target.getTime())) {
      const now = new Date();
      const diffMonths =
        (target.getFullYear() - now.getFullYear()) * 12 +
        (target.getMonth() - now.getMonth());
      months = Math.max(1, diffMonths);
    }
  }
  return Math.ceil(remaining / months);
}
