'use client';

import { useState } from 'react';
import FolderTabs from './FolderTabs';
import { FollowupStatusBadge, RatingBadge } from './RatingBadge';
import { formatDateTimeID, formatNumber, formatRupiah } from '@/lib/format';

export default function OverviewModule({ data, loading, onRefresh, onNavigateModule }) {
  const [activeTab, setActiveTab] = useState('urgent');

  const lowStockItems = data?.lowStockItems || [];
  const lowRatingReviews = data?.lowRatingReviews || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center py-2">
        <div className="bg-[#76B947] text-black font-digi-heading text-2xl sm:text-3xl font-extrabold px-10 py-3 rounded-full shadow-xs border border-[#528c2b]">
          Welcome to DigiStock
        </div>
      </div>

      <FolderTabs
        tabs={[
          { id: 'urgent', label: 'Stok Menipis & Reorder' },
          { id: 'reviews', label: 'Review Rating Rendah (<= 3)' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      >
        {activeTab === 'urgent' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-block bg-[#E5E7EB] text-gray-900 font-digi-heading font-bold text-base px-4 py-1.5 rounded-md border border-gray-400">
                Prioritas Stok Menipis (&le; 15 Unit)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onRefresh}
                  className="bg-white hover:bg-gray-100 text-gray-900 text-xs font-semibold px-3 py-1.5 rounded border border-gray-400 cursor-pointer"
                >
                  {loading ? 'Memuat...' : 'Refresh Data'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule('inventory', { lowStock: true })}
                  className="btn-digi-primary text-xs px-3.5 py-1.5 rounded cursor-pointer"
                >
                  Kelola Semua Stok Menipis &rarr;
                </button>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-300 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-200 text-gray-700 font-semibold">
                    <th className="py-2.5 px-3">SKU ID</th>
                    <th className="py-2.5 px-3">Produk &amp; Varian</th>
                    <th className="py-2.5 px-3">Kategori</th>
                    <th className="py-2.5 px-3 text-right">Stok</th>
                    <th className="py-2.5 px-3 text-right">Harga</th>
                    <th className="py-2.5 px-3">Supplier Tercepat &amp; Lead Time</th>
                    <th className="py-2.5 px-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {lowStockItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-gray-500">
                        {loading ? 'Memuat data stok menipis...' : 'Tidak ada SKU stok menipis.'}
                      </td>
                    </tr>
                  ) : (
                    lowStockItems.map((item) => (
                      <tr key={item.sku_id} className="hover:bg-gray-50">
                        <td className="py-2.5 px-3 font-mono font-semibold text-gray-800 whitespace-nowrap">
                          {item.sku_id}
                        </td>
                        <td className="py-2.5 px-3 max-w-xs">
                          <div className="font-semibold text-gray-900 truncate" title={item.title}>
                            {item.title}
                          </div>
                          <div className="text-gray-600">{item.variant_name}</div>
                        </td>
                        <td className="py-2.5 px-3 text-gray-700">{item.category_name}</td>
                        <td className="py-2.5 px-3 text-right font-bold">
                          <span
                            className={`px-2 py-0.5 rounded-full ${
                              Number(item.variant_stock) === 0
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {formatNumber(item.variant_stock)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                          {formatRupiah(item.variant_price)}
                        </td>
                        <td className="py-2.5 px-3">
                          {item.supplier_name ? (
                            <div className="flex items-center flex-wrap gap-1.5">
                              <span className="font-semibold text-gray-900">
                                {item.supplier_name}
                              </span>
                              {item.warehouse_code && (
                                <span className="font-mono text-[11px] bg-gray-100 border border-gray-300 text-gray-800 px-1.5 py-0.5 rounded whitespace-nowrap">
                                  {item.warehouse_code}
                                </span>
                              )}
                              <span className="bg-[#EBF5E2] border border-[#76B947] text-gray-900 px-1.5 py-0.5 rounded font-semibold whitespace-nowrap">
                                {item.lead_time_days} hari
                              </span>
                            </div>
                          ) : (
                            <span className="text-gray-400 italic">Belum ada supplier</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateModule('inventory', { q: item.sku_id, lowStock: false })
                            }
                            className="btn-digi-update text-xs px-2.5 py-1 rounded cursor-pointer"
                          >
                            Restock / Update
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-block bg-[#E5E7EB] text-gray-900 font-digi-heading font-bold text-base px-4 py-1.5 rounded-md border border-gray-400">
                Ulasan Rating Rendah Terbaru (&le; 3)
              </span>
              <button
                type="button"
                onClick={() => onNavigateModule('reviews', { lowRating: true })}
                className="btn-digi-primary text-xs px-3.5 py-1.5 rounded cursor-pointer"
              >
                Tindak Lanjut Semua Komplain &rarr;
              </button>
            </div>

            <div className="bg-white rounded-xl border border-gray-300 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-200 text-gray-700 font-semibold">
                    <th className="py-2.5 px-3">Review ID</th>
                    <th className="py-2.5 px-3">Order &amp; Pelanggan</th>
                    <th className="py-2.5 px-3">Produk / SKU</th>
                    <th className="py-2.5 px-3 text-center">Rating</th>
                    <th className="py-2.5 px-3">Tag Ulasan</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Tanggal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {lowRatingReviews.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-gray-500">
                        {loading ? 'Memuat ulasan...' : 'Belum ada ulasan rating rendah.'}
                      </td>
                    </tr>
                  ) : (
                    lowRatingReviews.map((rev) => (
                      <tr key={rev.review_id} className="hover:bg-gray-50">
                        <td className="py-2.5 px-3 font-mono font-semibold">{rev.review_id}</td>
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
                        <td className="py-2.5 px-3">
                          <FollowupStatusBadge status={rev.followup_status} />
                        </td>
                        <td className="py-2.5 px-3 text-gray-600 whitespace-nowrap">
                          {formatDateTimeID(rev.review_date)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </FolderTabs>
    </div>
  );
}
