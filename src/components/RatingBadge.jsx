'use client';

export function RatingBadge({ score }) {
  const num = Number(score);
  let colorClass = 'bg-gray-100 text-gray-700 border border-gray-300';
  if (num <= 2) {
    colorClass = 'bg-red-100 text-red-700 border border-red-300';
  } else if (num === 3) {
    colorClass = 'bg-amber-100 text-amber-800 border border-amber-300';
  } else if (num >= 4) {
    colorClass = 'bg-green-100 text-green-700 border border-green-300';
  }

  return (
    <span
      className={`inline-flex items-center justify-center min-w-[2rem] px-2.5 py-0.5 rounded-full text-xs font-bold ${colorClass}`}
    >
      {num}
    </span>
  );
}

export function FollowupStatusBadge({ status }) {
  const normalized =
    status === 'Resolved' || status === 'Selesai'
      ? 'Selesai'
      : status === 'In Progress' || status === 'Sedang Diproses'
      ? 'Sedang Diproses'
      : 'Belum Ditindaklanjuti';

  let colorClass = 'bg-red-100 text-red-700 border border-red-300';
  if (normalized === 'Selesai') {
    colorClass = 'bg-green-100 text-green-700 border border-green-300';
  } else if (normalized === 'Sedang Diproses') {
    colorClass = 'bg-amber-100 text-amber-800 border border-amber-300';
  }

  return (
    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${colorClass}`}>
      {normalized}
    </span>
  );
}
