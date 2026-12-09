'use client';

import { useCallback, useEffect, useState } from 'react';
import { FollowupStatusBadge, RatingBadge } from './RatingBadge';
import { formatDateTimeID, formatNumber } from '@/lib/format';

const FOLLOWUP_STATUSES = ['Belum Ditindaklanjuti', 'Sedang Diproses', 'Selesai'];

export default function ReviewsModule({ initialFilter, onDataChanged, notify }) {
  const [reviews, setReviews] = useState([]);
  const [availableTags, setAvailableTags] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);

  const [q, setQ] = useState(initialFilter?.q || '');
  const [ratingFilter, setRatingFilter] = useState(
    initialFilter?.lowRating ? 'low' : initialFilter?.rating || ''
  );
  const [statusFilter, setStatusFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [page, setPage] = useState(1);

  // Follow-up & Admin Reply Modal (status + admin_note only)
  const [editingReview, setEditingReview] = useState(null);
  const [editForm, setEditForm] = useState({
    followup_status: 'Belum Ditindaklanjuti',
    admin_note: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialFilter) {
      if (initialFilter.q !== undefined) setQ(initialFilter.q);
      if (initialFilter.lowRating) {
        setRatingFilter('low');
      } else if (initialFilter.rating !== undefined) {
        setRatingFilter(String(initialFilter.rating));
      }
      setPage(1);
    }
  }, [initialFilter]);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (q) sp.set('q', q);
      if (ratingFilter === 'low') {
        sp.set('lowRating', '1');
      } else if (ratingFilter) {
        sp.set('rating', ratingFilter);
      }
      if (statusFilter) sp.set('followup_status', statusFilter);
      if (tagFilter) sp.set('tag', tagFilter);
      sp.set('page', String(page));
      sp.set('limit', '15');

      const res = await fetch(`/api/reviews?${sp.toString()}`);
      const json = await res.json();
      if (json.ok) {
        setReviews(json.data.items || []);
        setAvailableTags(json.data.tags || []);
        setPagination(json.data.pagination || { page: 1, total: 0, totalPages: 1 });
      } else {
        notify('error', json.error || 'Gagal memuat ulasan.');
      }
    } catch {
      notify('error', 'Gagal memuat ulasan.');
    } finally {
      setLoading(false);
    }
  }, [q, ratingFilter, statusFilter, tagFilter, page, notify]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  function openFollowup(rev) {
    const normalized =
      rev.followup_status === 'Resolved' || rev.followup_status === 'Selesai'
        ? 'Selesai'
        : rev.followup_status === 'In Progress' || rev.followup_status === 'Sedang Diproses'
        ? 'Sedang Diproses'
        : 'Belum Ditindaklanjuti';

    setEditingReview(rev);
    setEditForm({
      followup_status: normalized,
      admin_note: rev.admin_note || '',
    });
  }

  async function handleSaveFollowup(e) {
    e.preventDefault();
    if (!editingReview) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(editingReview.review_id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          followup_status: editForm.followup_status,
          admin_note: editForm.admin_note,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Gagal menyimpan tindak lanjut.');
        return;
      }
      notify('success', `Balasan & tindak lanjut ${editingReview.review_id} disimpan.`);
      setEditingReview(null);
      await loadReviews();
      onDataChanged?.();
    } catch {
      notify('error', 'Gagal memperbarui tindak lanjut ulasan.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-[#787878] border border-[#525252] rounded-lg p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-block bg-[#E5E7EB] text-gray-900 font-digi-heading font-bold text-base px-4 py-1.5 rounded-md border border-gray-400">
            Ulasan &amp; Komplain ({formatNumber(pagination.total)})
          </span>

          {/* Quick Rating Filter Pills: Semua Rating, Rating 1 - Rating 5 */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: '', label: 'Semua Rating' },
              { id: '1', label: 'Rating 1' },
              { id: '2', label: 'Rating 2' },
              { id: '3', label: 'Rating 3' },
              { id: '4', label: 'Rating 4' },
              { id: '5', label: 'Rating 5' },
            ].map((opt) => (
              <button
                key={opt.id || 'all'}
                type="button"
                onClick={() => {
                  setRatingFilter(opt.id);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition cursor-pointer ${
                  ratingFilter === opt.id
                    ? 'bg-[#76B947] text-black border-[#4d7c2b]'
                    : 'bg-white text-gray-800 border-gray-300 hover:bg-gray-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white p-3 rounded-lg border border-gray-300 grid grid-cols-1 md:grid-cols-5 gap-2 text-xs">
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Cari Review ID, Order ID, SKU, Pelanggan..."
            className="px-3 py-1.5 border border-gray-300 rounded"
          />
          <select
            aria-label="Filter Skor Rating"
            value={ratingFilter}
            onChange={(e) => {
              setRatingFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 border border-gray-300 rounded bg-white"
          >
            <option value="">Semua Rating</option>
            <option value="low">Rating Rendah (&le; 3)</option>
            <option value="1">Rating 1</option>
            <option value="2">Rating 2</option>
            <option value="3">Rating 3</option>
            <option value="4">Rating 4</option>
            <option value="5">Rating 5</option>
          </select>
          <select
            aria-label="Filter Status Tindak Lanjut"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 border border-gray-300 rounded bg-white"
          >
            <option value="">Semua Status Penanganan</option>
            {FOLLOWUP_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter Tag Ulasan"
            value={tagFilter}
            onChange={(e) => {
              setTagFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 border border-gray-300 rounded bg-white"
          >
            <option value="">Semua Tag Ulasan</option>
            {availableTags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setQ('');
              setRatingFilter('');
              setStatusFilter('');
              setTagFilter('');
              setPage(1);
            }}
            className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded font-semibold cursor-pointer"
          >
            Reset Filter
          </button>
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-gray-300 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-100 border-b border-gray-200 text-gray-700 font-semibold">
                <th className="py-2.5 px-3">Review ID</th>
                <th className="py-2.5 px-3">Order &amp; Pelanggan</th>
                <th className="py-2.5 px-3">Produk / SKU</th>
                <th className="py-2.5 px-3 text-center">Rating</th>
                <th className="py-2.5 px-3">Tag Ulasan</th>
                <th className="py-2.5 px-3">Status &amp; Balasan Admin</th>
                <th className="py-2.5 px-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {reviews.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-gray-500">
                    {loading ? 'Memuat ulasan...' : 'Tidak ada ulasan yang sesuai filter.'}
                  </td>
                </tr>
              ) : (
                reviews.map((rev) => (
                  <tr key={rev.review_id} className="hover:bg-gray-50">
                    <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                      <div>{rev.review_id}</div>
                      <div className="text-[10px] text-gray-400 font-sans">
                        {formatDateTimeID(rev.review_date)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-gray-900">{rev.order_id}</div>
                      <div className="text-gray-600">{rev.customer_name}</div>
                    </td>
                    <td className="py-2.5 px-3 max-w-xs">
                      <div className="font-medium text-gray-900 truncate" title={rev.product_title}>
                        {rev.product_title}
                      </div>
                      <div className="text-gray-500">
                        {rev.variant_name} ({rev.sku_id})
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <RatingBadge score={rev.rating_score} />
                    </td>
                    <td className="py-2.5 px-3 text-gray-700">{rev.tags || '-'}</td>
                    <td className="py-2.5 px-3 max-w-xs">
                      <FollowupStatusBadge status={rev.followup_status} />
                      {rev.admin_note && (
                        <div className="text-gray-700 mt-1 italic">{rev.admin_note}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openFollowup(rev)}
                        className="btn-digi-update text-xs px-3 py-1 rounded cursor-pointer"
                      >
                        Tindak Lanjuti / Balas
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between bg-white px-4 py-2.5 rounded-lg border border-gray-300 text-xs">
          <span>
            Halaman <strong>{pagination.page}</strong> dari{' '}
            <strong>{formatNumber(pagination.totalPages)}</strong>
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 border border-gray-300 rounded bg-white disabled:opacity-40 cursor-pointer"
            >
              &laquo; Prev
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 border border-gray-300 rounded bg-white disabled:opacity-40 cursor-pointer"
            >
              Next &raquo;
            </button>
          </div>
        </div>
      </div>

      {/* Modal Tindak Lanjut & Balasan Admin (tanpa ubah rating/tag asli pelanggan) */}
      {editingReview && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-gray-400 max-w-md w-full p-6 shadow-xl">
            <h3 className="font-digi-heading text-lg font-bold text-gray-900 mb-3">
              Tindak Lanjuti / Balas {editingReview.review_id}
            </h3>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 mb-4 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-gray-900">
                  {editingReview.customer_name} ({editingReview.order_id})
                </span>
                <RatingBadge score={editingReview.rating_score} />
              </div>
              <div className="text-gray-700 truncate">{editingReview.product_title}</div>
              <div className="text-gray-500">Tag Pelanggan: {editingReview.tags || '-'}</div>
            </div>

            <form onSubmit={handleSaveFollowup} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Status Penanganan</label>
                <select
                  value={editForm.followup_status}
                  onChange={(e) => setEditForm({ ...editForm, followup_status: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded bg-white"
                >
                  {FOLLOWUP_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Balasan / Catatan Admin</label>
                <textarea
                  rows={3}
                  value={editForm.admin_note}
                  onChange={(e) => setEditForm({ ...editForm, admin_note: e.target.value })}
                  placeholder="Catat tindak lanjut atau balasan untuk pelanggan..."
                  className="w-full px-3 py-2 border border-gray-300 rounded"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setEditingReview(null)}
                  className="px-4 py-2 border border-gray-300 rounded font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-digi-primary px-5 py-2 rounded cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Tindak Lanjut'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
