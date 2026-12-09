'use client';

import { useCallback, useEffect, useState } from 'react';
import FolderTabs from './FolderTabs';
import { formatNumber, formatRupiah } from '@/lib/format';

export default function InventoryModule({ initialFilter, onDataChanged, notify }) {
  const [activeTab, setActiveTab] = useState('catalog');
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);

  const [q, setQ] = useState(initialFilter?.q || '');
  const [lowStock, setLowStock] = useState(Boolean(initialFilter?.lowStock));
  const [categoryId, setCategoryId] = useState('');
  const [shopId, setShopId] = useState('');
  const [page, setPage] = useState(1);

  const [masters, setMasters] = useState({
    categories: [],
    shops: [],
    cities: [],
    membership_tiers: [],
  });
  const [suppliersList, setSuppliersList] = useState([]);

  const [showSkuModal, setShowSkuModal] = useState(false);
  const [editingSku, setEditingSku] = useState(null);
  const [skuForm, setSkuForm] = useState({
    sku_id: '',
    product_id: '',
    title: '',
    category_id: '',
    shop_id: '',
    variant_name: '',
    variant_price: '',
    variant_stock: '',
    supplier_id: '',
    lead_time_days: '3',
  });
  const [savingSku, setSavingSku] = useState(false);

  const [masterEntity, setMasterEntity] = useState('category');
  const [masterForm, setMasterForm] = useState({
    category_name: '',
    parent_id: '',
    shop_id: '',
    shop_name: '',
    city_name: '',
    region: 'Jawa',
    tier_name: '',
    discount_pct: '0',
  });

  useEffect(() => {
    if (initialFilter) {
      if (initialFilter.q !== undefined) setQ(initialFilter.q);
      if (initialFilter.lowStock !== undefined) setLowStock(Boolean(initialFilter.lowStock));
      setPage(1);
    }
  }, [initialFilter]);

  const loadMasters = useCallback(async () => {
    try {
      const [mRes, sRes] = await Promise.all([fetch('/api/masters'), fetch('/api/suppliers')]);
      const mJson = await mRes.json();
      const sJson = await sRes.json();
      if (mJson.ok) setMasters(mJson.data);
      if (sJson.ok) setSuppliersList(sJson.data.suppliers || []);
    } catch {
      // ignore
    }
  }, []);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (q) sp.set('q', q);
      if (lowStock) sp.set('lowStock', '1');
      if (categoryId) sp.set('category_id', categoryId);
      if (shopId) sp.set('shop_id', shopId);
      sp.set('page', String(page));
      sp.set('limit', '15');

      const res = await fetch(`/api/inventory?${sp.toString()}`);
      const json = await res.json();
      if (json.ok) {
        setItems(json.data.items || []);
        setPagination(json.data.pagination || { page: 1, total: 0, totalPages: 1 });
      } else {
        notify('error', json.error || 'Gagal memuat inventaris SKU.');
      }
    } catch {
      notify('error', 'Gagal menghubungi endpoint inventaris.');
    } finally {
      setLoading(false);
    }
  }, [q, lowStock, categoryId, shopId, page, notify]);

  useEffect(() => {
    loadMasters();
  }, [loadMasters]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  function openCreateSku() {
    setEditingSku(null);
    setSkuForm({
      sku_id: `SKU-${Date.now().toString().slice(-6)}`,
      product_id: '',
      title: '',
      category_id: masters.categories[0]?.category_id ? String(masters.categories[0].category_id) : '',
      shop_id: masters.shops[0]?.shop_id || '',
      variant_name: '',
      variant_price: '100000',
      variant_stock: '25',
      supplier_id: '',
      lead_time_days: '3',
    });
    setShowSkuModal(true);
  }

  function openEditSku(item) {
    setEditingSku(item);
    setSkuForm({
      sku_id: item.sku_id,
      product_id: item.product_id,
      title: item.title,
      category_id: String(item.category_id),
      shop_id: item.shop_id,
      variant_name: item.variant_name,
      variant_price: String(item.variant_price),
      variant_stock: String(item.variant_stock),
      supplier_id: '',
      lead_time_days: '3',
    });
    setShowSkuModal(true);
  }

  async function handleSaveSku(e) {
    e.preventDefault();
    setSavingSku(true);
    try {
      const url = editingSku
        ? `/api/inventory/${encodeURIComponent(editingSku.sku_id)}`
        : '/api/inventory';
      const method = editingSku ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(skuForm),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Gagal menyimpan SKU.');
        return;
      }
      notify(
        'success',
        editingSku ? `SKU ${editingSku.sku_id} diperbarui.` : `SKU ${skuForm.sku_id} ditambahkan.`
      );
      setShowSkuModal(false);
      await loadInventory();
      onDataChanged?.();
    } catch {
      notify('error', 'Terjadi kesalahan saat menyimpan SKU.');
    } finally {
      setSavingSku(false);
    }
  }

  async function handleDeleteSku(skuId) {
    if (!window.confirm(`Hapus varian SKU ${skuId} secara permanen?`)) return;
    try {
      const res = await fetch(`/api/inventory/${encodeURIComponent(skuId)}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'SKU tidak dapat dihapus.');
        return;
      }
      notify('success', `SKU ${skuId} berhasil dihapus.`);
      await loadInventory();
      onDataChanged?.();
    } catch {
      notify('error', 'Gagal menghapus SKU.');
    }
  }

  async function handleSaveMaster(e) {
    e.preventDefault();
    try {
      const payload = { entity: masterEntity, action: 'create', ...masterForm };
      const res = await fetch('/api/masters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Gagal menambah data master.');
        return;
      }
      notify('success', `Data master ${masterEntity} berhasil ditambahkan.`);
      setMasterForm({
        category_name: '',
        parent_id: '',
        shop_id: '',
        shop_name: '',
        city_name: '',
        region: 'Jawa',
        tier_name: '',
        discount_pct: '0',
      });
      await loadMasters();
    } catch {
      notify('error', 'Gagal menghubungi API master.');
    }
  }

  async function handleDeleteMaster(entity, keys) {
    if (!window.confirm(`Hapus data master ${entity} ini?`)) return;
    try {
      const res = await fetch('/api/masters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity, action: 'delete', ...keys }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Data master masih digunakan tabel lain.');
        return;
      }
      notify('success', `Data master ${entity} berhasil dihapus.`);
      await loadMasters();
    } catch {
      notify('error', 'Gagal menghapus data master.');
    }
  }

  return (
    <div className="space-y-4">
      <FolderTabs
        tabs={[
          { id: 'catalog', label: 'Daftar Barang & SKU' },
          { id: 'masters', label: 'Data Master (Kategori, Toko, Kota, Tier)' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      >
        {activeTab === 'catalog' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-block bg-[#E5E7EB] text-gray-900 font-digi-heading font-bold text-base px-4 py-1.5 rounded-md border border-gray-400">
                Daftar Barang ({formatNumber(pagination.total)} SKU)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="bg-white border border-gray-400 rounded-md px-3 py-1.5 text-xs font-semibold flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lowStock}
                    onChange={(e) => {
                      setLowStock(e.target.checked);
                      setPage(1);
                    }}
                    className="accent-[#76B947]"
                  />
                  Hanya Stok Menipis (&le; 15)
                </label>
                <button
                  type="button"
                  onClick={openCreateSku}
                  className="btn-digi-primary text-xs px-4 py-2 rounded-md cursor-pointer"
                >
                  + Produk / Varian Baru
                </button>
              </div>
            </div>

            <div className="bg-white p-3 rounded-lg border border-gray-300 grid grid-cols-1 md:grid-cols-4 gap-2">
              <input
                type="text"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari SKU ID, Product ID, Judul, Varian..."
                className="px-3 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-2 focus:ring-[#76B947]"
              />
              <select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-1.5 border border-gray-300 rounded text-xs bg-white"
              >
                <option value="">Semua Kategori ({masters.categories.length})</option>
                {masters.categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    [L{c.level_no}] {c.category_name}
                  </option>
                ))}
              </select>
              <select
                value={shopId}
                onChange={(e) => {
                  setShopId(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-1.5 border border-gray-300 rounded text-xs bg-white"
              >
                <option value="">Semua Toko ({masters.shops.length})</option>
                {masters.shops.map((s) => (
                  <option key={s.shop_id} value={s.shop_id}>
                    {s.shop_name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setLowStock(false);
                  setCategoryId('');
                  setShopId('');
                  setPage(1);
                }}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded text-xs font-semibold cursor-pointer"
              >
                Reset Filter
              </button>
            </div>

            <div className="bg-white rounded-xl border border-gray-300 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-200 text-gray-700 font-semibold">
                    <th className="py-2.5 px-3">SKU / Product ID</th>
                    <th className="py-2.5 px-3">Nama Produk &amp; Varian</th>
                    <th className="py-2.5 px-3">Kategori</th>
                    <th className="py-2.5 px-3 text-right">Stock</th>
                    <th className="py-2.5 px-3 text-right">Harga</th>
                    <th className="py-2.5 px-3">Toko &amp; Supplier</th>
                    <th className="py-2.5 px-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-gray-500">
                        {loading ? 'Memuat daftar SKU...' : 'Tidak ada SKU yang cocok dengan filter.'}
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => (
                      <tr key={item.sku_id} className="hover:bg-gray-50">
                        <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                          <div className="font-bold text-gray-900">{item.sku_id}</div>
                          <div className="text-[11px] text-gray-500">PRD: {item.product_id}</div>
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
                              Number(item.variant_stock) <= 15
                                ? 'bg-red-100 text-red-800'
                                : 'bg-[#EBF5E2] text-green-900'
                            }`}
                          >
                            {formatNumber(item.variant_stock)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                          {formatRupiah(item.variant_price)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-gray-800">{item.shop_name}</div>
                          <div className="text-[11px] text-gray-500">
                            {item.supplier_names
                              ? `${item.supplier_names} (${item.min_lead_time}h)`
                              : 'Tanpa mapping supplier'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditSku(item)}
                              className="btn-digi-update text-xs px-2.5 py-1 rounded cursor-pointer"
                            >
                              Update
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSku(item.sku_id)}
                              className="btn-digi-delete text-xs px-2.5 py-1 rounded cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between bg-white px-4 py-2.5 rounded-lg border border-gray-300 text-xs">
              <span className="text-gray-700">
                Halaman <strong>{pagination.page}</strong> dari{' '}
                <strong>{formatNumber(pagination.totalPages)}</strong> ({formatNumber(pagination.total)} SKU)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 border border-gray-300 rounded bg-white hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                >
                  &laquo; Prev
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1 border border-gray-300 rounded bg-white hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                >
                  Next &raquo;
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-xl border border-gray-300 space-y-3">
              <h3 className="font-digi-heading font-bold text-base text-gray-900">
                Tambah Data Master
              </h3>
              <select
                value={masterEntity}
                onChange={(e) => setMasterEntity(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded text-xs font-semibold bg-white"
              >
                <option value="category">Kategori (categories)</option>
                <option value="shop">Toko (shops)</option>
                <option value="city">Kota (cities)</option>
                <option value="tier">Tier Membership (membership_tiers)</option>
              </select>

              <form onSubmit={handleSaveMaster} className="space-y-2.5 text-xs">
                {masterEntity === 'category' && (
                  <>
                    <input
                      type="text"
                      required
                      placeholder="Nama Kategori"
                      value={masterForm.category_name}
                      onChange={(e) =>
                        setMasterForm({ ...masterForm, category_name: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded"
                    />
                    <select
                      value={masterForm.parent_id}
                      onChange={(e) => setMasterForm({ ...masterForm, parent_id: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded bg-white"
                    >
                      <option value="">-- Root (Level 1) --</option>
                      {masters.categories
                        .filter((c) => c.level_no < 3)
                        .map((c) => (
                          <option key={c.category_id} value={c.category_id}>
                            [L{c.level_no}] {c.category_name}
                          </option>
                        ))}
                    </select>
                  </>
                )}

                {masterEntity === 'shop' && (
                  <>
                    <input
                      type="text"
                      required
                      placeholder="Shop ID (mis. 5248001)"
                      value={masterForm.shop_id}
                      onChange={(e) => setMasterForm({ ...masterForm, shop_id: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Nama Toko"
                      value={masterForm.shop_name}
                      onChange={(e) => setMasterForm({ ...masterForm, shop_name: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded"
                    />
                  </>
                )}

                {masterEntity === 'city' && (
                  <>
                    <input
                      type="text"
                      required
                      placeholder="Nama Kota (mis. Semarang)"
                      value={masterForm.city_name}
                      onChange={(e) => setMasterForm({ ...masterForm, city_name: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Region (mis. Jawa)"
                      value={masterForm.region}
                      onChange={(e) => setMasterForm({ ...masterForm, region: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded"
                    />
                  </>
                )}

                {masterEntity === 'tier' && (
                  <>
                    <input
                      type="text"
                      required
                      placeholder="Nama Tier (mis. Diamond)"
                      value={masterForm.tier_name}
                      onChange={(e) => setMasterForm({ ...masterForm, tier_name: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded"
                    />
                    <input
                      type="number"
                      min="0"
                      max="100"
                      required
                      placeholder="Diskon (%)"
                      value={masterForm.discount_pct}
                      onChange={(e) =>
                        setMasterForm({ ...masterForm, discount_pct: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded"
                    />
                  </>
                )}

                <button type="submit" className="w-full btn-digi-primary py-2 rounded cursor-pointer">
                  + Simpan Data Master
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-white p-3 rounded-xl border border-gray-300">
                <h4 className="font-bold text-xs text-gray-800 mb-2">
                  Kategori ({masters.categories.length})
                </h4>
                <div className="max-h-56 overflow-y-auto divide-y divide-gray-100 text-xs">
                  {masters.categories.map((c) => (
                    <div key={c.category_id} className="py-1.5 flex items-center justify-between gap-2">
                      <span>
                        <span className="text-gray-400 mr-1">L{c.level_no}</span>
                        {c.category_name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteMaster('category', { category_id: c.category_id })}
                        className="btn-digi-delete text-[10px] px-2 py-0.5 rounded cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white p-3 rounded-xl border border-gray-300 space-y-3">
                <div>
                  <h4 className="font-bold text-xs text-gray-800 mb-2">
                    Toko ({masters.shops.length})
                  </h4>
                  <div className="divide-y divide-gray-100 text-xs">
                    {masters.shops.map((s) => (
                      <div key={s.shop_id} className="py-1.5 flex items-center justify-between">
                        <span>
                          <strong>{s.shop_name}</strong> ({s.shop_id})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteMaster('shop', { shop_id: s.shop_id })}
                          className="btn-digi-delete text-[10px] px-2 py-0.5 rounded cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-xs text-gray-800 mb-2">
                    Membership Tiers ({masters.membership_tiers.length})
                  </h4>
                  <div className="divide-y divide-gray-100 text-xs">
                    {masters.membership_tiers.map((t) => (
                      <div key={t.tier_name} className="py-1.5 flex items-center justify-between">
                        <span>
                          <strong>{t.tier_name}</strong> — Diskon {t.discount_pct}%
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteMaster('tier', { tier_name: t.tier_name })}
                          className="btn-digi-delete text-[10px] px-2 py-0.5 rounded cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-xs text-gray-800 mb-2">
                    Kota ({masters.cities.length})
                  </h4>
                  <div className="max-h-32 overflow-y-auto divide-y divide-gray-100 text-xs">
                    {masters.cities.map((c) => (
                      <div key={c.city_id} className="py-1.5 flex items-center justify-between">
                        <span>
                          {c.city_name} ({c.region})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteMaster('city', { city_id: c.city_id })}
                          className="btn-digi-delete text-[10px] px-2 py-0.5 rounded cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </FolderTabs>

      {showSkuModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-gray-400 max-w-lg w-full p-6 shadow-xl">
            <h3 className="font-digi-heading text-lg font-bold text-gray-900 mb-4">
              {editingSku ? `Update SKU: ${editingSku.sku_id}` : 'Tambah Produk / Varian SKU Baru'}
            </h3>
            <form onSubmit={handleSaveSku} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">SKU ID</label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    disabled={Boolean(editingSku)}
                    value={skuForm.sku_id}
                    onChange={(e) => setSkuForm({ ...skuForm, sku_id: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Product ID</label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    disabled={Boolean(editingSku)}
                    placeholder="PRD-xxx atau ID eksisting"
                    value={skuForm.product_id}
                    onChange={(e) => setSkuForm({ ...skuForm, product_id: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded disabled:bg-gray-100"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Judul Produk</label>
                <input
                  type="text"
                  required
                  value={skuForm.title}
                  onChange={(e) => setSkuForm({ ...skuForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Kategori</label>
                  <select
                    required
                    value={skuForm.category_id}
                    onChange={(e) => setSkuForm({ ...skuForm, category_id: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded bg-white"
                  >
                    {masters.categories.map((c) => (
                      <option key={c.category_id} value={c.category_id}>
                        [L{c.level_no}] {c.category_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Toko</label>
                  <select
                    required
                    value={skuForm.shop_id}
                    onChange={(e) => setSkuForm({ ...skuForm, shop_id: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded bg-white"
                  >
                    {masters.shops.map((s) => (
                      <option key={s.shop_id} value={s.shop_id}>
                        {s.shop_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Nama Varian</label>
                <input
                  type="text"
                  required
                  value={skuForm.variant_name}
                  onChange={(e) => setSkuForm({ ...skuForm, variant_name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Harga (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={skuForm.variant_price}
                    onChange={(e) => setSkuForm({ ...skuForm, variant_price: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Stok</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={skuForm.variant_stock}
                    onChange={(e) => setSkuForm({ ...skuForm, variant_stock: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded"
                  />
                </div>
              </div>

              {!editingSku && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-semibold mb-1">Supplier (Opsional)</label>
                    <select
                      value={skuForm.supplier_id}
                      onChange={(e) => setSkuForm({ ...skuForm, supplier_id: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded bg-white"
                    >
                      <option value="">-- Tanpa Supplier --</option>
                      {suppliersList.map((s) => (
                        <option key={s.supplier_id} value={s.supplier_id}>
                          {s.supplier_id} - {s.supplier_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Lead Time (Hari)</label>
                    <input
                      type="number"
                      min="1"
                      value={skuForm.lead_time_days}
                      onChange={(e) => setSkuForm({ ...skuForm, lead_time_days: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowSkuModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded font-semibold hover:bg-gray-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingSku}
                  className="btn-digi-primary px-5 py-2 rounded cursor-pointer"
                >
                  {savingSku ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
