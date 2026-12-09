export function formatRupiah(amount) {
  const num = Number(amount || 0);
  return `Rp ${num.toLocaleString('id-ID')}`;
}

export function formatNumber(val) {
  const num = Number(val || 0);
  return num.toLocaleString('id-ID');
}

export function formatDateTimeID(dateInput) {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(
    d.getHours()
  )}.${pad(d.getMinutes())}.${pad(d.getSeconds())}`;
}
