'use client';

import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { FollowupStatusBadge, RatingBadge } from './RatingBadge';
import { formatDateTimeID, formatNumber, formatRupiah } from '@/lib/format';

export default function CustomersModule({ initialFilter, notify }) {
  const [customers, setCustomers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);

  const [q, setQ] = useState(initialFilter?.q || '');
  const [tierFilter, setTierFilter] = useState('');
  const [page, setPage] = useState(1);
  const [tiers, setTiers] = useState([]);

  // Modal Detail Pelanggan
  const [detailData, setDetailData] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    if (initialFilter?.q !== undefined) {
      setQ(initialFilter.q);
      setPage(1);
    }
  }, [initialFilter]);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (q) sp.set('q', q);
      if (tierFilter) sp.set('tier', tierFilter);
      sp.set('page', String(page));
      sp.set('limit', '15');

      const [cRes, mRes] = await Promise.all([
        fetch(`/api/customers?${sp.toString()}`),
        fetch('/api/masters'),
      ]);
      const cJson = await cRes.json();
      const mJson = await mRes.json();

      if (cJson.ok) {
        setCustomers(cJson.data.items || []);
        setPagination(cJson.data.pagination || { page: 1, total: 0, totalPages: 1 });
      }
      if (mJson.ok) {
        setTiers(mJson.data.membership_tiers || []);
      }
    } catch {
      notify('error', 'Gagal memuat daftar pelanggan.');
    } finally {
      setLoading(false);
    }
  }, [q, tierFilter, page, notify]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  async function openDetailModal(customerId) {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/customers/${encodeURIComponent(customerId)}`);
      const json = await res.json();
      if (json.ok) {
        setDetailData(json.data);
      } else {
        notify('error', json.error || 'Gagal memuat detail pelanggan.');
      }
    } catch {
      notify('error', 'Gagal mengambil detail pelanggan.');
    } finally {
      setLoadingDetail(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-[#787878] border border-[#525252] rounded-lg p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-block bg-[#E5E7EB] text-gray-900 font-digi-heading font-bold text-base px-4 py-1.5 rounded-md border border-gray-400">
              Daftar Pelanggan &amp; Multi-Alamat ({formatNumber(pagination.total)})
            </span>
            <span className="bg-white/90 text-gray-700 text-[11px] font-semibold px-2.5 py-1 rounded border border-gray-300">
              Read-Only Direktori
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Cari ID, Nama, Email..."
              className="bg-white px-3 py-1.5 border border-gray-400 rounded text-xs"
            />
            <select
              value={tierFilter}
              onChange={(e) => {
                setTierFilter(e.target.value);
                setPage(1);
              }}
              className="bg-white px-3 py-1.5 border border-gray-400 rounded text-xs"
            >
              <option value="">Semua Tier</option>
              {tiers.map((t) => (
                <option key={t.tier_name} value={t.tier_name}>
                  {t.tier_name} ({t.discount_pct}%)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-300 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-100 border-b border-gray-200 text-gray-700 font-semibold">
                <th className="py-2.5 px-3">Customer ID</th>
                <th className="py-2.5 px-3">Nama &amp; Email</th>
                <th className="py-2.5 px-3">Tier</th>
                <th className="py-2.5 px-3">Multi-Telepon</th>
                <th className="py-2.5 px-3">Multi-Alamat</th>
                <th className="py-2.5 px-3 text-center">Order / Review</th>
                <th className="py-2.5 px-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-gray-500">
                    {loading ? 'Memuat daftar pelanggan...' : 'Tidak ada pelanggan ditemukan.'}
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.customer_id} className="hover:bg-gray-50">
                    <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                      {c.customer_id}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-gray-900">{c.full_name}</div>
                      <div className="text-gray-500">{c.email}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="bg-[#EBF5E2] border border-[#76B947] px-2 py-0.5 rounded font-semibold">
                        {c.membership_tier} ({c.discount_pct}%)
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-gray-700">{c.phones || '-'}</td>
                    <td className="py-2.5 px-3 text-gray-700 max-w-xs">
                      {(c.address_list || []).map((a) => (
                        <div key={a.address_id} className="truncate">
                          &bull; {a.street_address}, {a.city_name}
                        </div>
                      ))}
                    </td>
                    <td className="py-2.5 px-3 text-center font-semibold whitespace-nowrap">
                      {c.order_count} / {c.review_count}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openDetailModal(c.customer_id)}
                        className="btn-digi-update text-xs px-3 py-1 rounded cursor-pointer"
                      >
                        Detail / Riwayat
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

      {/* Modal Detail Pelanggan */}
      {(loadingDetail || detailData) && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setDetailData(null)}
        >
          <div
            className="bg-white rounded-xl border border-gray-400 max-w-3xl w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            {loadingDetail && !detailData ? (
              <div className="py-8 text-center text-gray-500">Memuat detail pelanggan...</div>
            ) : (
              detailData && (
                <>
                  <div className="flex items-start justify-between border-b border-gray-200 pb-3">
                    <div>
                      <h3 className="font-digi-heading text-lg font-bold text-gray-900">
                        {detailData.customer.full_name} ({detailData.customer.customer_id})
                      </h3>
                      <p className="text-gray-600 mt-0.5">
                        {detailData.customer.email} &bull;{' '}
                        <span className="bg-[#EBF5E2] border border-[#76B947] px-2 py-0.5 rounded font-semibold text-gray-900">
                          {detailData.customer.membership_tier} (Diskon {detailData.customer.discount_pct}%)
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailData(null)}
                      className="p-1.5 rounded hover:bg-gray-100 text-gray-600 cursor-pointer"
                      aria-label="Tutup modal detail pelanggan"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="bg-gray-50 p-3.5 rounded-lg border border-gray-200">
                      <div className="font-bold text-gray-800 mb-1.5">
                        Daftar Nomor Telepon ({detailData.phones.length})
                      </div>
                      {detailData.phones.length === 0 ? (
                        <p className="text-gray-400 italic">Tidak ada nomor telepon.</p>
                      ) : (
                        <ul className="space-y-1 text-gray-800 font-mono">
                          {detailData.phones.map((ph) => (
                            <li key={ph}>&bull; {ph}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="bg-gray-50 p-3.5 rounded-lg border border-gray-200">
                      <div className="font-bold text-gray-800 mb-1.5">
                        Multi-Alamat ({detailData.addresses.length})
                      </div>
                      {detailData.addresses.length === 0 ? (
                        <p className="text-gray-400 italic">Tidak ada alamat terdaftar.</p>
                      ) : (
                        <ul className="space-y-1 text-gray-800">
                          {detailData.addresses.map((a) => (
                            <li key={a.address_id}>
                              &bull; {a.street_address}, <strong>{a.city_name}</strong> ({a.region})
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="border border-gray-200 rounded-lg p-3.5">
                      <h4 className="font-bold text-gray-900 mb-2">
                        Riwayat Pesanan ({detailData.orders.length})
                      </h4>
                      {detailData.orders.length === 0 ? (
                        <p className="text-gray-400 italic">Belum pernah melakukan pesanan.</p>
                      ) : (
                        <div className="divide-y divide-gray-200 max-h-60 overflow-y-auto">
                          {detailData.orders.map((o) => (
                            <div key={o.order_id} className="py-2 flex items-start justify-between gap-2">
                              <div>
                                <div className="font-mono font-bold text-gray-900">{o.order_id}</div>
                                <div className="text-gray-500">
                                  {formatDateTimeID(o.order_date)} &bull; {o.city_name} ({o.payment_method})
                                </div>
                              </div>
                              <div className="text-right whitespace-nowrap">
                                <div className="font-bold text-gray-900">
                                  {formatRupiah(o.net_total)}
                                </div>
                                {o.discount_amount > 0 && (
                                  <div className="text-[10px] text-green-700">
                                    Hemat {formatRupiah(o.discount_amount)}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="border border-gray-200 rounded-lg p-3.5">
                      <h4 className="font-bold text-gray-900 mb-2">
                        Riwayat Ulasan ({detailData.reviews.length})
                      </h4>
                      {detailData.reviews.length === 0 ? (
                        <p className="text-gray-400 italic">Belum pernah mengirim ulasan.</p>
                      ) : (
                        <div className="divide-y divide-gray-200 max-h-60 overflow-y-auto">
                          {detailData.reviews.map((r) => (
                            <div key={r.review_id} className="py-2 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-bold text-gray-900">
                                  {r.review_id} ({r.order_id})
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <RatingBadge score={r.rating_score} />
                                  <FollowupStatusBadge status={r.followup_status} />
                                </div>
                              </div>
                              <div className="text-gray-700 truncate" title={r.product_title}>
                                {r.product_title} — {r.variant_name}
                              </div>
                              {r.tags && <div className="text-[11px] text-gray-500">{r.tags}</div>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end pt-2 border-t border-gray-200">
                    <button
                      type="button"
                      onClick={() => setDetailData(null)}
                      className="btn-digi-primary px-5 py-2 rounded cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
