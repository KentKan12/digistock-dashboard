'use client';

import { useCallback, useEffect, useState } from 'react';
import FolderTabs from './FolderTabs';
import { formatNumber } from '@/lib/format';

const STANDARD_WAREHOUSE_CODES = ['WH-JKT', 'WH-SBY', 'WH-DPS', 'WH-MKS'];

const WAREHOUSE_BADGE_STYLES = {
  'WH-JKT': 'bg-blue-100 text-blue-800 border-blue-300',
  'WH-SBY': 'bg-emerald-100 text-emerald-800 border-emerald-300',
  'WH-DPS': 'bg-amber-100 text-amber-800 border-amber-300',
  'WH-MKS': 'bg-purple-100 text-purple-800 border-purple-300',
};

function WarehouseCodeBadge({ code }) {
  const cls = WAREHOUSE_BADGE_STYLES[code] || 'bg-gray-100 text-gray-800 border-gray-300';
  return (
    <span
      className={`inline-block font-mono text-[11px] font-bold px-2 py-0.5 rounded border whitespace-nowrap ${cls}`}
    >
      {code}
    </span>
  );
}

export default function SuppliersModule({ initialFilter, onDataChanged, notify }) {
  const [activeTab, setActiveTab] = useState('list');
  const [suppliers, setSuppliers] = useState([]);
  const [allSuppliersList, setAllSuppliersList] = useState([]);
  const [skuMappings, setSkuMappings] = useState([]);
  const [warehouseMappings, setWarehouseMappings] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(false);

  // Tab 1 filters
  const [q, setQ] = useState(initialFilter?.q || '');
  const [warehouseFilter, setWarehouseFilter] = useState('');

  // Tab 2 filters
  const [mapSupplierFilter, setMapSupplierFilter] = useState('');
  const [mapWarehouseFilter, setMapWarehouseFilter] = useState('');
  const [mapSkuQuery, setMapSkuQuery] = useState('');
  const [multiOnly, setMultiOnly] = useState(false);

  // Tab 1 Create / Edit Supplier Modal
  const [showModal, setShowModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [supForm, setSupForm] = useState({
    supplier_id: '',
    supplier_name: '',
    warehouse_codes: [],
  });

  // Tab 2 Mapping forms
  const [skuMapForm, setSkuMapForm] = useState({
    supplier_id: 'SUP-001',
    warehouse_code: 'WH-JKT',
    sku_id: '',
    warehouse_stock: '15',
    lead_time_days: '3',
  });
  const [skuAutoQuery, setSkuAutoQuery] = useState('');
  const [skuAutoOptions, setSkuAutoOptions] = useState([]);
  const [skuAutoOpen, setSkuAutoOpen] = useState(false);

  const [whMapForm, setWhMapForm] = useState({
    supplier_id: 'SUP-001',
    warehouse_code: 'WH-JKT',
  });

  // Tab 2 Quick Edit Modal for (supplier_id, warehouse_code, sku_id)
  const [editingMapping, setEditingMapping] = useState(null);
  const [editMapForm, setEditMapForm] = useState({
    warehouse_stock: '0',
    lead_time_days: '1',
  });
  const [savingEditMap, setSavingEditMap] = useState(false);

  useEffect(() => {
    if (initialFilter?.q !== undefined) setQ(initialFilter.q);
  }, [initialFilter]);

  // Load masters + unfiltered supplier list for form dropdowns
  const loadMasters = useCallback(async () => {
    try {
      const [mRes, sAllRes] = await Promise.all([fetch('/api/masters'), fetch('/api/suppliers')]);
      const mJson = await mRes.json();
      const sAllJson = await sAllRes.json();
      if (mJson.ok) {
        setWarehouses(mJson.data.warehouses || []);
      }
      if (sAllJson.ok) {
        setAllSuppliersList(sAllJson.data.suppliers || []);
      }
    } catch {
      // ignore
    }
  }, []);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (activeTab === 'list') {
        if (q) sp.set('q', q);
        if (warehouseFilter) sp.set('warehouse_code', warehouseFilter);
      } else {
        if (mapSupplierFilter) sp.set('supplier_id', mapSupplierFilter);
        if (mapWarehouseFilter) sp.set('warehouse_code', mapWarehouseFilter);
        if (mapSkuQuery.trim()) sp.set('sku_q', mapSkuQuery.trim());
        if (multiOnly) sp.set('multiOnly', '1');
      }
      const sRes = await fetch(`/api/suppliers?${sp.toString()}`);
      const sJson = await sRes.json();
      if (sJson.ok) {
        if (activeTab === 'list') {
          setSuppliers(sJson.data.suppliers || []);
        }
        setSkuMappings(sJson.data.skuMappings || []);
        setWarehouseMappings(sJson.data.warehouseMappings || []);
      }
    } catch {
      notify('error', 'Gagal memuat data supplier & pemetaan gudang.');
    } finally {
      setLoading(false);
    }
  }, [
    activeTab,
    q,
    warehouseFilter,
    mapSupplierFilter,
    mapWarehouseFilter,
    mapSkuQuery,
    multiOnly,
    notify,
  ]);

  useEffect(() => {
    loadMasters();
  }, [loadMasters]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  // Autocomplete SKU search in Tab 2
  useEffect(() => {
    if (activeTab !== 'mapping') return;
    const timer = setTimeout(async () => {
      try {
        const sp = new URLSearchParams();
        if (skuAutoQuery.trim()) sp.set('q', skuAutoQuery.trim());
        sp.set('inStockFirst', '1');
        sp.set('limit', '15');
        const res = await fetch(`/api/inventory?${sp.toString()}`);
        const json = await res.json();
        if (json.ok) {
          setSkuAutoOptions(json.data.items || []);
        }
      } catch {
        // ignore
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [activeTab, skuAutoQuery]);

  // When selecting a supplier in Form 1, prefer its first mapped warehouse
  function handleFormSupplierChange(nextSupId) {
    const found = allSuppliersList.find((s) => s.supplier_id === nextSupId);
    const firstWh = found?.warehouse_codes?.split(',').filter(Boolean)[0] || 'WH-JKT';
    setSkuMapForm((prev) => ({
      ...prev,
      supplier_id: nextSupId,
      warehouse_code: firstWh,
    }));
  }

  function openCreate() {
    setEditingSupplier(null);
    setSupForm({ supplier_id: '', supplier_name: '', warehouse_codes: [] });
    setShowModal(true);
  }

  function openEdit(s) {
    setEditingSupplier(s);
    setSupForm({
      supplier_id: s.supplier_id,
      supplier_name: s.supplier_name,
      warehouse_codes: s.warehouse_codes ? s.warehouse_codes.split(',').filter(Boolean) : [],
    });
    setShowModal(true);
  }

  async function handleSaveSupplier(e) {
    e.preventDefault();
    try {
      const url = editingSupplier
        ? `/api/suppliers/${encodeURIComponent(editingSupplier.supplier_id)}`
        : '/api/suppliers';
      const method = editingSupplier ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(supForm),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Gagal menyimpan supplier.');
        return;
      }
      notify('success', editingSupplier ? 'Supplier diperbarui.' : 'Supplier ditambahkan.');
      setShowModal(false);
      await Promise.all([loadMasters(), loadSuppliers()]);
      onDataChanged?.();
    } catch {
      notify('error', 'Gagal menyimpan data supplier.');
    }
  }

  async function handleDeleteSupplier(supplierId) {
    if (!window.confirm(`Hapus supplier ${supplierId}?`)) return;
    try {
      const res = await fetch(`/api/suppliers/${encodeURIComponent(supplierId)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Supplier gagal dihapus.');
        return;
      }
      notify('success', `Supplier ${supplierId} dihapus.`);
      await Promise.all([loadMasters(), loadSuppliers()]);
      onDataChanged?.();
    } catch {
      notify('error', 'Gagal menghapus supplier.');
    }
  }

  async function handleAddSkuMapping(e) {
    e.preventDefault();
    if (!skuMapForm.sku_id.trim()) {
      notify('error', 'Pilih atau ketik SKU ID terlebih dahulu.');
      return;
    }
    try {
      const res = await fetch('/api/suppliers/mapping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'sku',
          supplier_id: skuMapForm.supplier_id,
          warehouse_code: skuMapForm.warehouse_code,
          sku_id: skuMapForm.sku_id.trim(),
          warehouse_stock: Number(skuMapForm.warehouse_stock),
          lead_time_days: Number(skuMapForm.lead_time_days),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Gagal menyimpan stok & lead time SKU per gudang.');
        return;
      }
      notify(
        'success',
        `Pemetaan ${skuMapForm.supplier_id} @ ${skuMapForm.warehouse_code} untuk SKU ${skuMapForm.sku_id} tersimpan. Total stok SKU sinkron: ${formatNumber(
          json.data.total_variant_stock
        )} unit.`
      );
      setSkuMapForm((prev) => ({ ...prev, sku_id: '' }));
      setSkuAutoQuery('');
      await Promise.all([loadMasters(), loadSuppliers()]);
      onDataChanged?.();
    } catch {
      notify('error', 'Gagal menyimpan pemetaan SKU per gudang.');
    }
  }

  function openEditMappingModal(m) {
    setEditingMapping(m);
    setEditMapForm({
      warehouse_stock: String(m.warehouse_stock),
      lead_time_days: String(m.lead_time_days),
    });
  }

  async function handleUpdateMapping(e) {
    e.preventDefault();
    if (!editingMapping) return;
    setSavingEditMap(true);
    try {
      const res = await fetch('/api/suppliers/mapping', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplier_id: editingMapping.supplier_id,
          warehouse_code: editingMapping.warehouse_code,
          sku_id: editingMapping.sku_id,
          warehouse_stock: Number(editMapForm.warehouse_stock),
          lead_time_days: Number(editMapForm.lead_time_days),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Gagal memperbarui stok gudang.');
        return;
      }
      notify(
        'success',
        `Stok ${editingMapping.sku_id} di ${editingMapping.warehouse_code} diperbarui menjadi ${editMapForm.warehouse_stock} unit (Total stok SKU sinkron: ${formatNumber(
          json.data.total_variant_stock
        )} unit).`
      );
      setEditingMapping(null);
      await Promise.all([loadMasters(), loadSuppliers()]);
      onDataChanged?.();
    } catch {
      notify('error', 'Gagal memperbarui pemetaan SKU.');
    } finally {
      setSavingEditMap(false);
    }
  }

  async function handleAddWhMapping(e) {
    e.preventDefault();
    try {
      const res = await fetch('/api/suppliers/mapping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'warehouse', ...whMapForm }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Gagal memetakan gudang.');
        return;
      }
      notify('success', `Relasi ${whMapForm.supplier_id} ↔ ${whMapForm.warehouse_code} tersimpan.`);
      await Promise.all([loadMasters(), loadSuppliers()]);
    } catch {
      notify('error', 'Gagal menyimpan pemetaan gudang.');
    }
  }

  async function handleDeleteMapping(type, payload) {
    const label =
      type === 'sku'
        ? `pemetaan SKU ${payload.sku_id} pada ${payload.supplier_id} @ ${payload.warehouse_code}`
        : `relasi gudang ${payload.supplier_id} ↔ ${payload.warehouse_code}`;
    if (!window.confirm(`Hapus ${label}?`)) return;
    try {
      const res = await fetch('/api/suppliers/mapping', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, ...payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Gagal menghapus pemetaan.');
        return;
      }
      notify('success', 'Pemetaan dihapus dan stok SKU disinkronkan.');
      await Promise.all([loadMasters(), loadSuppliers()]);
      onDataChanged?.();
    } catch {
      notify('error', 'Gagal menghapus pemetaan.');
    }
  }

  function toggleWarehouseCode(code) {
    setSupForm((prev) => {
      const exists = prev.warehouse_codes.includes(code);
      return {
        ...prev,
        warehouse_codes: exists
          ? prev.warehouse_codes.filter((c) => c !== code)
          : [...prev.warehouse_codes, code],
      };
    });
  }

  const filterWarehouseCodes = Array.from(
    new Set([...STANDARD_WAREHOUSE_CODES, ...warehouses.map((w) => w.warehouse_code)])
  );

  const selectedFormSupplierObj = allSuppliersList.find(
    (s) => s.supplier_id === skuMapForm.supplier_id
  );
  const connectedWhSet = new Set(
    (selectedFormSupplierObj?.warehouse_codes || '').split(',').filter(Boolean)
  );

  return (
    <div className="space-y-4">
      <FolderTabs
        tabs={[
          { id: 'list', label: 'Performa & Daftar Supplier' },
          { id: 'mapping', label: 'Pemetaan SKU & Gudang' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      >
        {/* ================= TAB 1: RINGKAS (DIPERTAHANKAN + whitespace-nowrap) ================= */}
        {activeTab === 'list' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-block bg-[#E5E7EB] text-gray-900 font-digi-heading font-bold text-base px-4 py-1.5 rounded-md border border-gray-400">
                Performa Supplier &amp; Gudang ({suppliers.length})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Cari supplier atau kota..."
                  className="bg-white px-3 py-1.5 border border-gray-400 rounded text-xs"
                />
                <select
                  aria-label="Filter Kode Gudang"
                  value={warehouseFilter}
                  onChange={(e) => setWarehouseFilter(e.target.value)}
                  className="bg-white px-3 py-1.5 border border-gray-400 rounded text-xs font-semibold"
                >
                  <option value="">Semua Gudang</option>
                  {filterWarehouseCodes.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={openCreate}
                  className="btn-digi-primary text-xs px-4 py-2 rounded cursor-pointer"
                >
                  + Supplier Baru
                </button>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-300 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-200 text-gray-700 font-semibold">
                    <th className="py-2.5 px-3">Supplier ID</th>
                    <th className="py-2.5 px-3">Nama Supplier</th>
                    <th className="py-2.5 px-3">Gudang &amp; Kota</th>
                    <th className="py-2.5 px-3 text-right">SKU Dipasok</th>
                    <th className="py-2.5 px-3 text-right">Stok Menipis</th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">
                      Lead Time (Min / Avg)
                    </th>
                    <th className="py-2.5 px-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {suppliers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-gray-500">
                        {loading
                          ? 'Memuat supplier...'
                          : 'Tidak ada supplier yang sesuai filter gudang/pencarian.'}
                      </td>
                    </tr>
                  ) : (
                    suppliers.map((s) => (
                      <tr key={s.supplier_id} className="hover:bg-gray-50">
                        <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                          {s.supplier_id}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-gray-900">
                          {s.supplier_name}
                        </td>
                        <td className="py-2.5 px-3 text-gray-700">
                          {s.warehouse_summary || <span className="text-gray-400">-</span>}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">
                          {formatNumber(s.total_skus)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold ${
                              Number(s.low_stock_skus) > 0
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {formatNumber(s.low_stock_skus)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          {s.min_lead_time !== null ? (
                            <span className="inline-block whitespace-nowrap bg-[#EBF5E2] border border-[#76B947] px-2.5 py-0.5 rounded font-semibold">
                              {s.min_lead_time}h / {s.avg_lead_time}h
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEdit(s)}
                              className="btn-digi-update text-xs px-2.5 py-1 rounded cursor-pointer"
                            >
                              Update
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSupplier(s.supplier_id)}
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
          </div>
        ) : (
          /* ================= TAB 2: ARSITEKTUR STOK PER GUDANG & MULTI-GUDANG ================= */
          <div className="space-y-4">
            {/* Top 2 Forms */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              {/* Form 1: Pemetaan SKU + Stok Gudang + Lead Time */}
              <form
                onSubmit={handleAddSkuMapping}
                className="lg:col-span-2 bg-white p-4 rounded-xl border border-gray-300 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-digi-heading font-bold text-base text-gray-900">
                      Pemetaan Stok &amp; Lead Time SKU per Gudang
                    </h4>
                    <p className="text-[11px] text-gray-500">
                      Setiap gudang menyimpan stok dan lead time tersendiri; total stok varian
                      otomatis disinkronkan dari jumlah seluruh gudang.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Supplier</label>
                    <select
                      required
                      value={skuMapForm.supplier_id}
                      onChange={(e) => handleFormSupplierChange(e.target.value)}
                      className="w-full px-2.5 py-2 border border-gray-300 rounded bg-white"
                    >
                      {allSuppliersList.map((s) => (
                        <option key={s.supplier_id} value={s.supplier_id}>
                          {s.supplier_id} - {s.supplier_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Kode Gudang</label>
                    <select
                      required
                      value={skuMapForm.warehouse_code}
                      onChange={(e) =>
                        setSkuMapForm({ ...skuMapForm, warehouse_code: e.target.value })
                      }
                      className="w-full px-2.5 py-2 border border-gray-300 rounded bg-white"
                    >
                      {warehouses.map((w) => (
                        <option key={w.warehouse_code} value={w.warehouse_code}>
                          {w.warehouse_code} ({w.city_name})
                          {connectedWhSet.has(w.warehouse_code) ? ' ✓' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="relative md:col-span-1">
                    <label className="block font-semibold text-gray-700 mb-1">
                      SKU ID / Cari Produk
                    </label>
                    <input
                      type="text"
                      required
                      value={skuAutoQuery || skuMapForm.sku_id}
                      onFocus={() => setSkuAutoOpen(true)}
                      onBlur={() => setTimeout(() => setSkuAutoOpen(false), 180)}
                      onChange={(e) => {
                        setSkuAutoQuery(e.target.value);
                        setSkuMapForm({ ...skuMapForm, sku_id: e.target.value });
                        setSkuAutoOpen(true);
                      }}
                      placeholder="Ketik SKU / Produk..."
                      autoComplete="off"
                      className="w-full px-2.5 py-2 border border-gray-300 rounded"
                    />
                    {skuAutoOpen && skuAutoOptions.length > 0 && (
                      <div className="absolute left-0 right-0 sm:w-80 top-full mt-1 bg-white border border-gray-400 rounded-lg shadow-lg max-h-56 overflow-y-auto z-30 divide-y divide-gray-100">
                        {skuAutoOptions.map((item) => (
                          <button
                            key={item.sku_id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setSkuMapForm((prev) => ({ ...prev, sku_id: item.sku_id }));
                              setSkuAutoQuery(item.sku_id);
                              setSkuAutoOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-[#EBF5E2] cursor-pointer"
                          >
                            <div className="font-mono font-bold text-gray-900">{item.sku_id}</div>
                            <div className="truncate text-gray-700">{item.title}</div>
                            <div className="text-[11px] text-gray-500">
                              {item.variant_name} &bull; Total Stok: {formatNumber(item.variant_stock)}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Stok Gudang</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={skuMapForm.warehouse_stock}
                      onChange={(e) =>
                        setSkuMapForm({ ...skuMapForm, warehouse_stock: e.target.value })
                      }
                      className="w-full px-2.5 py-2 border border-gray-300 rounded"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Lead Time (Hari)
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={skuMapForm.lead_time_days}
                      onChange={(e) =>
                        setSkuMapForm({ ...skuMapForm, lead_time_days: e.target.value })
                      }
                      className="w-full px-2.5 py-2 border border-gray-300 rounded"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="btn-digi-primary px-5 py-2 rounded cursor-pointer"
                  >
                    Simpan / Update Stok &amp; Lead Time Gudang
                  </button>
                </div>
              </form>

              {/* Form 2: Hubungkan Supplier <-> Gudang */}
              <form
                onSubmit={handleAddWhMapping}
                className="bg-white p-4 rounded-xl border border-gray-300 space-y-3 text-xs flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div>
                    <h4 className="font-digi-heading font-bold text-base text-gray-900">
                      Hubungkan Supplier &harr; Gudang
                    </h4>
                    <p className="text-[11px] text-gray-500">
                      1 supplier dapat memasok ke lebih dari 1 gudang wilayah sekaligus.
                    </p>
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Supplier</label>
                    <select
                      required
                      value={whMapForm.supplier_id}
                      onChange={(e) => setWhMapForm({ ...whMapForm, supplier_id: e.target.value })}
                      className="w-full px-2.5 py-2 border border-gray-300 rounded bg-white"
                    >
                      {allSuppliersList.map((s) => (
                        <option key={s.supplier_id} value={s.supplier_id}>
                          {s.supplier_id} - {s.supplier_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Gudang Tujuan</label>
                    <select
                      required
                      value={whMapForm.warehouse_code}
                      onChange={(e) =>
                        setWhMapForm({ ...whMapForm, warehouse_code: e.target.value })
                      }
                      className="w-full px-2.5 py-2 border border-gray-300 rounded bg-white"
                    >
                      {warehouses.map((w) => (
                        <option key={w.warehouse_code} value={w.warehouse_code}>
                          {w.warehouse_code} ({w.city_name}, {w.region})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full btn-digi-primary px-4 py-2 rounded cursor-pointer"
                >
                  + Hubungkan ke Gudang
                </button>
              </form>
            </div>

            {/* Filter Toolbar Tab 2 */}
            <div className="bg-white p-3 rounded-xl border border-gray-300 flex flex-wrap items-center gap-2 text-xs">
              <input
                type="text"
                value={mapSkuQuery}
                onChange={(e) => setMapSkuQuery(e.target.value)}
                placeholder="Cari SKU ID, Produk, Varian, atau Supplier..."
                className="flex-1 min-w-[200px] px-3 py-1.5 border border-gray-300 rounded"
              />
              <select
                aria-label="Filter Supplier Pemetaan"
                value={mapSupplierFilter}
                onChange={(e) => setMapSupplierFilter(e.target.value)}
                className="px-3 py-1.5 border border-gray-300 rounded bg-white"
              >
                <option value="">Semua Supplier</option>
                {allSuppliersList.map((s) => (
                  <option key={s.supplier_id} value={s.supplier_id}>
                    {s.supplier_id} — {s.supplier_name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter Gudang Pemetaan"
                value={mapWarehouseFilter}
                onChange={(e) => setMapWarehouseFilter(e.target.value)}
                className="px-3 py-1.5 border border-gray-300 rounded bg-white font-semibold"
              >
                <option value="">Semua Gudang</option>
                {filterWarehouseCodes.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
              <label className="bg-gray-50 border border-gray-300 rounded px-3 py-1.5 font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={multiOnly}
                  onChange={(e) => setMultiOnly(e.target.checked)}
                  className="accent-[#76B947]"
                />
                Hanya SKU Multi-Gudang
              </label>
              <button
                type="button"
                onClick={() => {
                  setMapSupplierFilter('');
                  setMapWarehouseFilter('');
                  setMapSkuQuery('');
                  setMultiOnly(false);
                }}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded font-semibold cursor-pointer"
              >
                Reset
              </button>
            </div>

            {/* Tables Grid */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
              {/* Tabel Stok & Lead Time SKU per Gudang */}
              <div className="xl:col-span-2 bg-white rounded-xl border border-gray-300 overflow-hidden">
                <div className="px-4 py-2.5 bg-gray-100 border-b border-gray-200 flex items-center justify-between text-xs">
                  <span className="font-bold text-gray-900">
                    Distribusi Stok &amp; Lead Time SKU per Gudang ({skuMappings.length} baris)
                  </span>
                  <span className="text-[11px] text-gray-500">
                    Total Stok SKU = SUM(Stok Gudang)
                  </span>
                </div>
                <div className="max-h-[430px] overflow-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-gray-50 border-b border-gray-200 z-10">
                      <tr className="text-gray-700 font-semibold">
                        <th className="py-2.5 px-3">Supplier</th>
                        <th className="py-2.5 px-3">Gudang</th>
                        <th className="py-2.5 px-3">SKU &amp; Produk</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Stok Gudang</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Total SKU</th>
                        <th className="py-2.5 px-3 text-center whitespace-nowrap">Lead Time</th>
                        <th className="py-2.5 px-3 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {skuMappings.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-gray-500">
                            {loading
                              ? 'Memuat pemetaan stok gudang...'
                              : 'Tidak ada data pemetaan SKU sesuai filter.'}
                          </td>
                        </tr>
                      ) : (
                        skuMappings.map((m) => (
                          <tr
                            key={`${m.supplier_id}-${m.warehouse_code}-${m.sku_id}`}
                            className="hover:bg-gray-50"
                          >
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="font-mono font-bold text-gray-900">
                                {m.supplier_id}
                              </div>
                              <div className="text-[11px] text-gray-500 max-w-[140px] truncate">
                                {m.supplier_name}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <WarehouseCodeBadge code={m.warehouse_code} />
                              <div className="text-[10px] text-gray-500 mt-0.5">{m.city_name}</div>
                            </td>
                            <td className="py-2.5 px-3 max-w-[230px]">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono font-bold text-gray-900">
                                  {m.sku_id}
                                </span>
                                {Number(m.sku_warehouse_count) > 1 && (
                                  <span className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap">
                                    {m.sku_warehouse_count} Gudang
                                  </span>
                                )}
                              </div>
                              <div
                                className="text-gray-700 truncate font-medium"
                                title={m.product_title}
                              >
                                {m.product_title}
                              </div>
                              <div className="text-[11px] text-gray-500 truncate">
                                {m.variant_name}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full font-bold ${
                                  Number(m.warehouse_stock) === 0
                                    ? 'bg-red-100 text-red-700'
                                    : Number(m.warehouse_stock) <= 10
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-[#EBF5E2] text-green-900'
                                }`}
                              >
                                {formatNumber(m.warehouse_stock)}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-gray-900 whitespace-nowrap">
                              {formatNumber(m.total_variant_stock)}
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <span className="inline-block whitespace-nowrap bg-gray-100 border border-gray-300 px-2 py-0.5 rounded font-semibold">
                                {m.lead_time_days} hari
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <div className="inline-flex gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditMappingModal(m)}
                                  className="btn-digi-update text-[11px] px-2 py-0.5 rounded cursor-pointer"
                                >
                                  Update
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteMapping('sku', {
                                      supplier_id: m.supplier_id,
                                      warehouse_code: m.warehouse_code,
                                      sku_id: m.sku_id,
                                    })
                                  }
                                  className="btn-digi-delete text-[11px] px-2 py-0.5 rounded cursor-pointer"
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
              </div>

              {/* Tabel Relasi Gudang per Supplier */}
              <div className="bg-white rounded-xl border border-gray-300 overflow-hidden">
                <div className="px-4 py-2.5 bg-gray-100 border-b border-gray-200 font-bold text-xs text-gray-900">
                  Relasi Gudang Aktif ({warehouseMappings.length} tautan)
                </div>
                <div className="max-h-[430px] overflow-y-auto divide-y divide-gray-200 text-xs">
                  {warehouseMappings.length === 0 ? (
                    <div className="p-6 text-center text-gray-500">Tidak ada relasi gudang.</div>
                  ) : (
                    warehouseMappings.map((w) => (
                      <div
                        key={`${w.supplier_id}-${w.warehouse_code}`}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-gray-50"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-bold text-gray-900">
                              {w.supplier_id}
                            </span>
                            <span className="text-gray-400">&rarr;</span>
                            <WarehouseCodeBadge code={w.warehouse_code} />
                          </div>
                          <div className="text-[11px] text-gray-600 mt-0.5">
                            {w.city_name}, {w.region} &bull;{' '}
                            <strong>{formatNumber(w.sku_count)} SKU</strong> &bull;{' '}
                            <span className="text-green-800 font-semibold">
                              {formatNumber(w.warehouse_total_stock)} unit
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteMapping('warehouse', {
                              supplier_id: w.supplier_id,
                              warehouse_code: w.warehouse_code,
                            })
                          }
                          className="btn-digi-delete text-[10px] px-2 py-1 rounded shrink-0 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </FolderTabs>

      {/* Modal Create / Edit Supplier (Tab 1) */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-gray-400 max-w-md w-full p-6 shadow-xl">
            <h3 className="font-digi-heading text-lg font-bold mb-4">
              {editingSupplier
                ? `Update Supplier ${editingSupplier.supplier_id}`
                : 'Tambah Supplier Baru'}
            </h3>
            <form onSubmit={handleSaveSupplier} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Supplier ID</label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingSupplier)}
                  placeholder="SUP-051"
                  value={supForm.supplier_id}
                  onChange={(e) => setSupForm({ ...supForm, supplier_id: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded disabled:bg-gray-100"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Nama Supplier</label>
                <input
                  type="text"
                  required
                  value={supForm.supplier_name}
                  onChange={(e) => setSupForm({ ...supForm, supplier_name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Gudang Terhubung</label>
                <div className="grid grid-cols-2 gap-2">
                  {warehouses.map((w) => (
                    <label
                      key={w.warehouse_code}
                      className="flex items-center gap-2 border border-gray-300 rounded px-2.5 py-1.5 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={supForm.warehouse_codes.includes(w.warehouse_code)}
                        onChange={() => toggleWarehouseCode(w.warehouse_code)}
                        className="accent-[#76B947]"
                      />
                      <span>
                        {w.warehouse_code} ({w.city_name})
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button type="submit" className="btn-digi-primary px-5 py-2 rounded cursor-pointer">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Stok & Lead Time per Gudang (Tab 2) */}
      {editingMapping && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-gray-400 max-w-md w-full p-6 shadow-xl">
            <h3 className="font-digi-heading text-lg font-bold text-gray-900 mb-3">
              Update Stok &amp; Lead Time Gudang
            </h3>
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 mb-4 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-gray-900">
                  {editingMapping.supplier_id} — {editingMapping.supplier_name}
                </span>
                <WarehouseCodeBadge code={editingMapping.warehouse_code} />
              </div>
              <div className="font-mono text-gray-800 font-semibold">{editingMapping.sku_id}</div>
              <div className="text-gray-600 truncate">{editingMapping.product_title}</div>
              <div className="text-[11px] text-gray-500">{editingMapping.variant_name}</div>
            </div>
            <form onSubmit={handleUpdateMapping} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Stok Gudang</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editMapForm.warehouse_stock}
                    onChange={(e) =>
                      setEditMapForm({ ...editMapForm, warehouse_stock: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Lead Time (Hari)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editMapForm.lead_time_days}
                    onChange={(e) =>
                      setEditMapForm({ ...editMapForm, lead_time_days: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setEditingMapping(null)}
                  className="px-4 py-2 border border-gray-300 rounded font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEditMap}
                  className="btn-digi-primary px-5 py-2 rounded cursor-pointer"
                >
                  {savingEditMap ? 'Menyimpan...' : 'Simpan & Sinkronkan Stok'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
