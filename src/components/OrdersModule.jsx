'use client';

import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { formatDateTimeID, formatNumber, formatRupiah } from '@/lib/format';

const PAYMENT_METHODS = ['QRIS', 'GoPay', 'OVO', 'BCA VA', 'Credit Card'];

export default function OrdersModule({ initialFilter, notify }) {
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);

  const [q, setQ] = useState(initialFilter?.q || '');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [page, setPage] = useState(1);

  const [selectedOrder, setSelectedOrder] = useState(null);

  useEffect(() => {
    if (initialFilter?.q !== undefined) {
      setQ(initialFilter.q);
      setPage(1);
    }
  }, [initialFilter]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (q) sp.set('q', q);
      if (paymentFilter) sp.set('payment_method', paymentFilter);
      sp.set('page', String(page));
      sp.set('limit', '10');
      const res = await fetch(`/api/orders?${sp.toString()}`);
      const json = await res.json();
      if (json.ok) {
        setOrders(json.data.items || []);
        setPagination(json.data.pagination || { page: 1, total: 0, totalPages: 1 });
      } else {
        notify('error', json.error || 'Gagal memuat riwayat pesanan.');
      }
    } catch {
      notify('error', 'Gagal memuat pesanan.');
    } finally {
      setLoading(false);
    }
  }, [q, paymentFilter, page, notify]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return (
    <div className="space-y-4">
      <div className="bg-[#787878] border border-[#525252] rounded-lg p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-block bg-[#E5E7EB] text-gray-900 font-digi-heading font-bold text-base px-4 py-1.5 rounded-md border border-gray-400">
              Riwayat Pesanan ({formatNumber(pagination.total)} transaksi)
            </span>
            <span className="bg-white/90 text-gray-700 text-[11px] font-semibold px-2.5 py-1 rounded border border-gray-300">
              Read-Only Audit Trail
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
              placeholder="Cari Order ID, Nama Pelanggan, Kota..."
              className="bg-white px-3 py-1.5 border border-gray-400 rounded text-xs"
            />
            <select
              value={paymentFilter}
              onChange={(e) => {
                setPaymentFilter(e.target.value);
                setPage(1);
              }}
              className="bg-white px-3 py-1.5 border border-gray-400 rounded text-xs"
            >
              <option value="">Semua Metode Bayar</option>
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-3">
          {orders.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-300 p-8 text-center text-xs text-gray-500">
              {loading ? 'Memuat riwayat pesanan...' : 'Tidak ada pesanan ditemukan.'}
            </div>
          ) : (
            orders.map((ord) => (
              <div
                key={ord.order_id}
                onClick={() => setSelectedOrder(ord)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setSelectedOrder(ord);
                }}
                className="bg-white rounded-xl border border-gray-300 hover:border-[#76B947] p-4 shadow-xs space-y-2.5 transition cursor-pointer"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-2.5">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-mono font-bold text-sm text-gray-900">
                      {ord.order_id}
                    </span>
                    <span className="text-gray-500">{formatDateTimeID(ord.order_date)}</span>
                    <span className="font-semibold text-gray-800">
                      {ord.full_name} ({ord.customer_id})
                    </span>
                    <span className="bg-[#EBF5E2] border border-[#76B947] text-gray-900 px-2 py-0.5 rounded font-semibold">
                      {ord.membership_tier} (-{ord.discount_pct}%)
                    </span>
                    <span className="text-gray-600">
                      Kirim: {ord.street_address}, {ord.city_name}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="bg-gray-100 border border-gray-300 text-gray-800 px-2.5 py-1 rounded text-xs font-semibold">
                      Bayar: {ord.payment_method}
                    </span>
                    <span className="font-bold text-base text-gray-900">
                      {formatRupiah(ord.net_total)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedOrder(ord);
                      }}
                      className="btn-digi-update text-xs px-2.5 py-1 rounded cursor-pointer"
                    >
                      Lihat Detail
                    </button>
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  {(ord.items || []).map((it) => (
                    <div
                      key={`${ord.order_id}-${it.sku_id}`}
                      className="flex items-center justify-between gap-4 text-gray-800"
                    >
                      <div className="truncate">
                        &bull; <span className="font-medium">{it.product_title}</span> —{' '}
                        <span className="text-gray-600">{it.variant_name}</span>{' '}
                        <strong className="text-gray-900">(x{it.quantity})</strong>{' '}
                        <span className="font-mono text-[11px] text-gray-500">[{it.sku_id}]</span>
                      </div>
                      <div className="font-semibold whitespace-nowrap">
                        {formatRupiah(Number(it.unit_price) * Number(it.quantity))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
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

      {/* Modal Detail Pesanan */}
      {selectedOrder && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="bg-white rounded-xl border border-gray-400 max-w-2xl w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gray-200 pb-3">
              <div>
                <h3 className="font-digi-heading text-lg font-bold text-gray-900">
                  Detail Pesanan {selectedOrder.order_id}
                </h3>
                <p className="text-gray-500 mt-0.5">
                  Tanggal Transaksi: {formatDateTimeID(selectedOrder.order_date)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 rounded hover:bg-gray-100 text-gray-600 cursor-pointer"
                aria-label="Tutup modal detail pesanan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50 p-3.5 rounded-lg border border-gray-200">
              <div>
                <div className="text-gray-500 font-semibold">Pelanggan</div>
                <div className="font-bold text-gray-900 mt-0.5">
                  {selectedOrder.full_name} ({selectedOrder.customer_id})
                </div>
                <div className="text-gray-600">{selectedOrder.email}</div>
                <div className="mt-1">
                  <span className="bg-[#EBF5E2] border border-[#76B947] text-gray-900 px-2 py-0.5 rounded font-semibold">
                    Tier {selectedOrder.membership_tier} (Diskon {selectedOrder.discount_pct}%)
                  </span>
                </div>
              </div>
              <div>
                <div className="text-gray-500 font-semibold">Alamat Pengiriman &amp; Pembayaran</div>
                <div className="font-semibold text-gray-900 mt-0.5">
                  {selectedOrder.street_address}
                </div>
                <div className="text-gray-700">
                  {selectedOrder.city_name}, {selectedOrder.region}
                </div>
                <div className="mt-1 font-semibold text-gray-800">
                  Metode Bayar:{' '}
                  <span className="bg-white border border-gray-300 px-2 py-0.5 rounded">
                    {selectedOrder.payment_method}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-gray-900 mb-2">
                Rincian Item Pembelian ({(selectedOrder.items || []).length} SKU)
              </h4>
              <div className="border border-gray-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-100 border-b border-gray-200 text-gray-700">
                      <th className="py-2 px-3">SKU</th>
                      <th className="py-2 px-3">Produk &amp; Varian</th>
                      <th className="py-2 px-3 text-right">Harga Satuan Historis</th>
                      <th className="py-2 px-3 text-center">Qty</th>
                      <th className="py-2 px-3 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {(selectedOrder.items || []).map((it) => (
                      <tr key={it.sku_id}>
                        <td className="py-2 px-3 font-mono font-semibold">{it.sku_id}</td>
                        <td className="py-2 px-3">
                          <div className="font-semibold text-gray-900">{it.product_title}</div>
                          <div className="text-gray-500">{it.variant_name}</div>
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          {formatRupiah(it.unit_price)}
                        </td>
                        <td className="py-2 px-3 text-center font-bold">{it.quantity}</td>
                        <td className="py-2 px-3 text-right font-bold whitespace-nowrap">
                          {formatRupiah(Number(it.unit_price) * Number(it.quantity))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-[#EBF5E2] border border-[#76B947] rounded-lg p-3.5 space-y-1">
              <div className="flex justify-between">
                <span>Subtotal Kotor:</span>
                <span className="font-semibold">{formatRupiah(selectedOrder.gross_total)}</span>
              </div>
              <div className="flex justify-between text-green-900">
                <span>
                  Diskon Tier {selectedOrder.membership_tier} ({selectedOrder.discount_pct}%):
                </span>
                <span className="font-semibold">
                  -{formatRupiah(selectedOrder.discount_amount)}
                </span>
              </div>
              <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-[#76B947]">
                <span>Total Dibayar:</span>
                <span>{formatRupiah(selectedOrder.net_total)}</span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="btn-digi-primary px-5 py-2 rounded cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
