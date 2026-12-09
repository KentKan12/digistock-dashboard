'use client';

import { useCallback, useEffect, useState } from 'react';
import FolderTabs from './FolderTabs';
import { formatDateTimeID, formatNumber, formatRupiah } from '@/lib/format';

const PAYMENT_METHODS = ['QRIS', 'GoPay', 'OVO', 'BCA VA', 'Credit Card'];
const PRESET_REVIEW_TAGS = [
  'Barang Original',
  'Packing Aman',
  'Pengiriman Cepat',
  'Respon Cepat',
  'Harga Bersaing',
];

export default function CustomerSimulationModule({ onDataChanged, notify }) {
  const [activeTab, setActiveTab] = useState('account');

  // Shared master data
  const [cities, setCities] = useState([]);
  const [tiers, setTiers] = useState([]);

  // ================= TAB 1: AKUN PELANGGAN (CRUD) =================
  const [customers, setCustomers] = useState([]);
  const [custPagination, setCustPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [custSearch, setCustSearch] = useState('');
  const [custPage, setCustPage] = useState(1);
  const [loadingCusts, setLoadingCusts] = useState(false);
  const [deleteErrorBanner, setDeleteErrorBanner] = useState('');

  const [showCustModal, setShowCustModal] = useState(false);
  const [editingCust, setEditingCust] = useState(null);
  const [savingCust, setSavingCust] = useState(false);
  const [custForm, setCustForm] = useState({
    customer_id: '',
    full_name: '',
    email: '',
    membership_tier: 'Silver',
    phones: [''],
    addresses: [{ street_address: '', city_id: '' }],
  });

  // ================= TAB 2: CHECKOUT PESANAN (AUTOCOMPLETE) =================
  const [custAutoQuery, setCustAutoQuery] = useState('');
  const [custAutoOptions, setCustAutoOptions] = useState([]);
  const [custAutoOpen, setCustAutoOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  const [addrAutoQuery, setAddrAutoQuery] = useState('');
  const [addrAutoOpen, setAddrAutoOpen] = useState(false);
  const [selectedAddress, setSelectedAddress] = useState(null);

  const [skuAutoQuery, setSkuAutoQuery] = useState('');
  const [skuAutoOptions, setSkuAutoOptions] = useState([]);
  const [skuAutoOpen, setSkuAutoOpen] = useState(false);
  const [selectedSku, setSelectedSku] = useState(null);
  const [itemQty, setItemQty] = useState(1);

  const [paymentMethod, setPaymentMethod] = useState('QRIS');
  const [cartItems, setCartItems] = useState([]);
  const [submittingCheckout, setSubmittingCheckout] = useState(false);
  const [lastCreatedOrder, setLastCreatedOrder] = useState(null);

  // ================= TAB 3: KIRIM REVIEW =================
  const [orderSearchQ, setOrderSearchQ] = useState('');
  const [recentOrders, setRecentOrders] = useState([]);
  const [selectedOrderForReview, setSelectedOrderForReview] = useState('');
  const [selectedSkuForReview, setSelectedSkuForReview] = useState('');
  const [ratingScore, setRatingScore] = useState(5);
  const [selectedTags, setSelectedTags] = useState(['Barang Original']);
  const [customTagText, setCustomTagText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [lastCreatedReview, setLastCreatedReview] = useState(null);

  // Load masters once
  useEffect(() => {
    fetch('/api/masters')
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          setCities(j.data.cities || []);
          setTiers(j.data.membership_tiers || []);
        }
      })
      .catch(() => {});
  }, []);

  // Load Tab 1 customers
  const loadTab1Customers = useCallback(async () => {
    setLoadingCusts(true);
    try {
      const sp = new URLSearchParams();
      if (custSearch) sp.set('q', custSearch);
      sp.set('page', String(custPage));
      sp.set('limit', '12');
      const res = await fetch(`/api/customers?${sp.toString()}`);
      const json = await res.json();
      if (json.ok) {
        setCustomers(json.data.items || []);
        setCustPagination(json.data.pagination || { page: 1, total: 0, totalPages: 1 });
      }
    } catch {
      notify('error', 'Gagal memuat daftar pelanggan.');
    } finally {
      setLoadingCusts(false);
    }
  }, [custSearch, custPage, notify]);

  useEffect(() => {
    if (activeTab === 'account') {
      loadTab1Customers();
    }
  }, [activeTab, loadTab1Customers]);

  // Tab 2 Autocomplete: Customer live search
  const fetchCustAuto = useCallback(async (keyword) => {
    try {
      const sp = new URLSearchParams();
      if (keyword) sp.set('q', keyword);
      sp.set('limit', '15');
      const res = await fetch(`/api/customers?${sp.toString()}`);
      const json = await res.json();
      if (json.ok) {
        setCustAutoOptions(json.data.items || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'checkout') return;
    const timer = setTimeout(() => {
      fetchCustAuto(custAutoQuery.trim());
    }, 150);
    return () => clearTimeout(timer);
  }, [activeTab, custAutoQuery, fetchCustAuto]);

  // Tab 2 Autocomplete: SKU live search (prioritize in-stock variants first for checkout)
  const fetchSkuAuto = useCallback(async (keyword) => {
    try {
      const sp = new URLSearchParams();
      if (keyword) sp.set('q', keyword);
      sp.set('inStockFirst', '1');
      sp.set('limit', '20');
      const res = await fetch(`/api/inventory?${sp.toString()}`);
      const json = await res.json();
      if (json.ok) {
        setSkuAutoOptions(json.data.items || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'checkout') return;
    const timer = setTimeout(() => {
      fetchSkuAuto(skuAutoQuery.trim());
    }, 150);
    return () => clearTimeout(timer);
  }, [activeTab, skuAutoQuery, fetchSkuAuto]);

  // Tab 3: Load orders with items for review selection
  const loadReviewOrders = useCallback(async () => {
    try {
      const sp = new URLSearchParams();
      if (orderSearchQ.trim()) sp.set('q', orderSearchQ.trim());
      sp.set('limit', '30');
      const res = await fetch(`/api/orders?${sp.toString()}`);
      const json = await res.json();
      if (json.ok) {
        const list = json.data.items || [];
        setRecentOrders(list);
        if (list.length > 0) {
          const exists = list.find((o) => o.order_id === selectedOrderForReview);
          const target = exists || list[0];
          setSelectedOrderForReview(target.order_id);
          const firstItem = target.items?.[0];
          if (!exists && firstItem) {
            setSelectedSkuForReview(firstItem.sku_id);
          }
        } else {
          setSelectedOrderForReview('');
          setSelectedSkuForReview('');
        }
      }
    } catch {
      // ignore
    }
  }, [orderSearchQ, selectedOrderForReview]);

  useEffect(() => {
    if (activeTab === 'review') {
      loadReviewOrders();
    }
  }, [activeTab, loadReviewOrders]);

  // ================= TAB 1 HANDLERS =================
  function openCreateCustomer() {
    setEditingCust(null);
    setDeleteErrorBanner('');
    setCustForm({
      customer_id: `CUST-${String(Date.now()).slice(-4)}`,
      full_name: '',
      email: '',
      membership_tier: tiers[0]?.tier_name || 'Silver',
      phones: ['08120000001'],
      addresses: [{ street_address: '', city_id: String(cities[0]?.city_id || '') }],
    });
    setShowCustModal(true);
  }

  function openEditCustomer(c) {
    setEditingCust(c);
    setDeleteErrorBanner('');
    const phoneArr = c.phones
      ? c.phones
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [''];
    setCustForm({
      customer_id: c.customer_id,
      full_name: c.full_name,
      email: c.email,
      membership_tier: c.membership_tier,
      phones: phoneArr.length > 0 ? phoneArr : [''],
      addresses:
        c.address_list?.length > 0
          ? c.address_list.map((a) => ({
              address_id: a.address_id,
              street_address: a.street_address,
              city_id: String(a.city_id),
            }))
          : [{ street_address: '', city_id: String(cities[0]?.city_id || '') }],
    });
    setShowCustModal(true);
  }

  async function handleSaveCustomer(e) {
    e.preventDefault();
    setSavingCust(true);
    try {
      const url = editingCust
        ? `/api/customers/${encodeURIComponent(editingCust.customer_id)}`
        : '/api/customers';
      const method = editingCust ? 'PUT' : 'POST';
      const cleanPhones = custForm.phones.map((p) => p.trim()).filter(Boolean);

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: custForm.customer_id,
          full_name: custForm.full_name,
          email: custForm.email,
          membership_tier: custForm.membership_tier,
          phones: cleanPhones,
          addresses: custForm.addresses,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Gagal menyimpan profil pelanggan.');
        return;
      }
      notify(
        'success',
        editingCust
          ? `Profil pelanggan ${custForm.customer_id} berhasil diperbarui.`
          : `Pelanggan baru ${custForm.customer_id} berhasil didaftarkan.`
      );
      setShowCustModal(false);
      await loadTab1Customers();
      onDataChanged?.();
    } catch {
      notify('error', 'Terjadi kesalahan saat menyimpan pelanggan.');
    } finally {
      setSavingCust(false);
    }
  }

  async function handleDeleteCustomer(c) {
    setDeleteErrorBanner('');
    if (
      !window.confirm(
        `Hapus akun pelanggan ${c.full_name} (${c.customer_id})? Jika pelanggan belum memiliki transaksi, telepon dan alamatnya ikut terhapus.`
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/customers/${encodeURIComponent(c.customer_id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        const msg = json.error || 'Penghapusan akun ditolak oleh constraint database.';
        setDeleteErrorBanner(msg);
        notify('error', msg);
        return;
      }
      notify(
        'success',
        `Akun ${c.customer_id} beserta telepon dan alamatnya berhasil dihapus dari database.`
      );
      await loadTab1Customers();
      onDataChanged?.();
    } catch {
      notify('error', 'Gagal menghapus akun pelanggan.');
    }
  }

  // ================= TAB 2 HANDLERS =================
  function handlePickCustomer(c) {
    setSelectedCustomer(c);
    setCustAutoQuery(`${c.customer_id} — ${c.full_name}`);
    setCustAutoOpen(false);
    // Reset address selection; auto-pick first if available or let user search
    setSelectedAddress(null);
    setAddrAutoQuery('');
    setAddrAutoOpen(true);
  }

  function handlePickAddress(a) {
    setSelectedAddress(a);
    setAddrAutoQuery(`${a.street_address}, ${a.city_name} (${a.region})`);
    setAddrAutoOpen(false);
  }

  function handlePickSku(sku) {
    setSelectedSku(sku);
    setSkuAutoQuery(`${sku.sku_id} — ${sku.title} (${sku.variant_name})`);
    setItemQty(1);
    setSkuAutoOpen(false);
  }

  function handleAddItemToCart() {
    if (!selectedSku) return;
    const qty = Math.max(1, Number(itemQty) || 1);
    if (Number(selectedSku.variant_stock) < qty) {
      notify(
        'error',
        `Stok SKU ${selectedSku.sku_id} tidak mencukupi (tersisa ${selectedSku.variant_stock}).`
      );
      return;
    }
    setCartItems((prev) => {
      const existing = prev.find((it) => it.sku_id === selectedSku.sku_id);
      if (existing) {
        const nextQty = existing.quantity + qty;
        if (nextQty > Number(selectedSku.variant_stock)) {
          notify(
            'error',
            `Total jumlah melebihi sisa stok SKU ${selectedSku.sku_id} (${selectedSku.variant_stock}).`
          );
          return prev;
        }
        return prev.map((it) =>
          it.sku_id === selectedSku.sku_id ? { ...it, quantity: nextQty } : it
        );
      }
      return [...prev, { ...selectedSku, quantity: qty }];
    });
    notify('success', `SKU ${selectedSku.sku_id} ditambahkan ke keranjang.`);
    setSelectedSku(null);
    setSkuAutoQuery('');
    setItemQty(1);
  }

  const filteredCustomerAddresses = (selectedCustomer?.address_list || []).filter((a) => {
    const kw = addrAutoQuery.trim().toLowerCase();
    if (!kw) return true;
    return (
      a.street_address.toLowerCase().includes(kw) ||
      a.city_name.toLowerCase().includes(kw) ||
      (a.region || '').toLowerCase().includes(kw)
    );
  });

  const discountPct = Number(selectedCustomer?.discount_pct || 0);
  const grossTotal = cartItems.reduce(
    (sum, it) => sum + Number(it.variant_price) * Number(it.quantity),
    0
  );
  const discountAmount = Math.round((grossTotal * discountPct) / 100);
  const netTotal = grossTotal - discountAmount;

  async function handleSubmitCheckout(e) {
    e.preventDefault();
    if (!selectedCustomer || !selectedAddress || cartItems.length === 0) {
      notify('error', 'Pilih pelanggan, alamat pengiriman, dan minimal 1 item SKU.');
      return;
    }
    setSubmittingCheckout(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: selectedCustomer.customer_id,
          shipping_address_id: Number(selectedAddress.address_id),
          payment_method: paymentMethod,
          items: cartItems.map((it) => ({
            sku_id: it.sku_id,
            quantity: Number(it.quantity),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Checkout pesanan gagal.');
        return;
      }
      setLastCreatedOrder(json.data);
      notify(
        'success',
        `Checkout berhasil! Pesanan ${json.data.order_id} tersimpan, diskon ${json.data.discount_pct}% diterapkan & stok otomatis berkurang.`
      );
      setCartItems([]);
      await fetchSkuAuto('');
      onDataChanged?.();
    } catch {
      notify('error', 'Terjadi kesalahan saat memproses checkout.');
    } finally {
      setSubmittingCheckout(false);
    }
  }

  // ================= TAB 3 HANDLERS =================
  const activeReviewOrder = recentOrders.find((o) => o.order_id === selectedOrderForReview);

  function togglePresetTag(tag) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  async function handleSubmitReview(e) {
    e.preventDefault();
    if (!selectedOrderForReview || !selectedSkuForReview) {
      notify('error', 'Pilih Order ID dan SKU yang dibeli dalam pesanan tersebut.');
      return;
    }
    const extraTags = customTagText
      .split(/[|,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const allTags = Array.from(new Set([...selectedTags, ...extraTags]));

    setSubmittingReview(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: selectedOrderForReview,
          sku_id: selectedSkuForReview,
          rating_score: Number(ratingScore),
          tags: allTags,
          followup_status: 'Belum Ditindaklanjuti',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        notify('error', json.error || 'Gagal mengirim ulasan.');
        return;
      }
      setLastCreatedReview(json.data);
      setCustomTagText('');
      notify(
        'success',
        `Ulasan ${json.data.review_id} (Rating ${json.data.rating_score}) berhasil dikirim dan masuk ke Review & Komplain.`
      );
      onDataChanged?.();
    } catch {
      notify('error', 'Gagal menghubungi endpoint ulasan.');
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-gray-300 rounded-xl p-4 shadow-xs">
        <h2 className="font-digi-heading text-lg font-bold text-gray-900">
          Simulasi Pelanggan
        </h2>
        <p className="text-xs text-gray-600 mt-0.5">
          Gunakan panel pengujian ini untuk menyimulasikan aksi sisi pelanggan (Registrasi/Update/Hapus
          Akun, Checkout Pesanan, dan Kirim Review). Seluruh perubahan langsung tersimpan ke database
          dan memperbarui menu Admin secara real-time.
        </p>
      </div>

      <FolderTabs
        tabs={[
          { id: 'account', label: '1. Simulasi Akun Pelanggan' },
          { id: 'checkout', label: '2. Simulasi Checkout Pesanan' },
          { id: 'review', label: '3. Simulasi Kirim Review' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      >
        {/* ================= TAB 1: AKUN PELANGGAN ================= */}
        {activeTab === 'account' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-block bg-[#E5E7EB] text-gray-900 font-digi-heading font-bold text-base px-4 py-1.5 rounded-md border border-gray-400">
                Kelola Akun Pelanggan ({formatNumber(custPagination.total)})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={custSearch}
                  onChange={(e) => {
                    setCustSearch(e.target.value);
                    setCustPage(1);
                  }}
                  placeholder="Cari ID, nama, atau email..."
                  className="bg-white px-3 py-1.5 border border-gray-400 rounded text-xs"
                />
                <button
                  type="button"
                  onClick={openCreateCustomer}
                  className="btn-digi-primary text-xs px-4 py-2 rounded cursor-pointer"
                >
                  + Registrasi Pelanggan Baru
                </button>
              </div>
            </div>

            {deleteErrorBanner && (
              <div className="bg-red-50 border border-[#D9534F] text-[#b52b27] rounded-lg p-3 text-xs font-medium flex items-start justify-between gap-2">
                <span>{deleteErrorBanner}</span>
                <button
                  type="button"
                  onClick={() => setDeleteErrorBanner('')}
                  className="font-bold underline shrink-0 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            )}

            <div className="bg-white rounded-xl border border-gray-300 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-200 text-gray-700 font-semibold">
                    <th className="py-2.5 px-3">Customer ID</th>
                    <th className="py-2.5 px-3">Nama &amp; Email</th>
                    <th className="py-2.5 px-3">Tier</th>
                    <th className="py-2.5 px-3">Telepon</th>
                    <th className="py-2.5 px-3">Alamat</th>
                    <th className="py-2.5 px-3 text-center">Transaksi</th>
                    <th className="py-2.5 px-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {customers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-gray-500">
                        {loadingCusts ? 'Memuat daftar pelanggan...' : 'Tidak ada pelanggan.'}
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
                        <td className="py-2.5 px-3 text-center font-semibold">
                          {c.order_count} order
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditCustomer(c)}
                              className="btn-digi-update text-xs px-2.5 py-1 rounded cursor-pointer"
                            >
                              Update Profil
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomer(c)}
                              className="btn-digi-delete text-xs px-2.5 py-1 rounded cursor-pointer"
                            >
                              Hapus Akun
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
              <span>
                Halaman <strong>{custPagination.page}</strong> dari{' '}
                <strong>{formatNumber(custPagination.totalPages)}</strong>
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={custPage <= 1}
                  onClick={() => setCustPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 border border-gray-300 rounded bg-white disabled:opacity-40 cursor-pointer"
                >
                  &laquo; Prev
                </button>
                <button
                  type="button"
                  disabled={custPage >= custPagination.totalPages}
                  onClick={() => setCustPage((p) => p + 1)}
                  className="px-3 py-1 border border-gray-300 rounded bg-white disabled:opacity-40 cursor-pointer"
                >
                  Next &raquo;
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: CHECKOUT PESANAN ================= */}
        {activeTab === 'checkout' && (
          <div className="space-y-4">
            {lastCreatedOrder && (
              <div className="bg-[#EBF5E2] border border-[#76B947] rounded-xl p-3.5 text-xs text-gray-900 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>Checkout Berhasil!</strong> Pesanan{' '}
                  <span className="font-mono font-bold">{lastCreatedOrder.order_id}</span> untuk{' '}
                  <strong>{lastCreatedOrder.customer_id}</strong> tersimpan dengan total{' '}
                  <strong>{formatRupiah(lastCreatedOrder.net_total)}</strong> (Diskon{' '}
                  {lastCreatedOrder.discount_pct}%). Stok varian otomatis berkurang.
                </div>
                <button
                  type="button"
                  onClick={() => setLastCreatedOrder(null)}
                  className="underline font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Left Column: 3 Searchable Autocomplete Selectors */}
              <div className="bg-white p-4 rounded-xl border border-gray-300 space-y-4 text-xs">
                <h3 className="font-digi-heading font-bold text-base text-gray-900">
                  1. Pilih Pelanggan, Alamat &amp; Produk (Autocomplete)
                </h3>

                {/* 1. Cari Pelanggan */}
                <div className="relative">
                  <label
                    className="block font-semibold text-gray-800 mb-1"
                    htmlFor="sim-customer-search"
                  >
                    Cari Pelanggan (Nama, Email, atau Customer ID)
                  </label>
                  <input
                    id="sim-customer-search"
                    type="text"
                    value={custAutoQuery}
                    onFocus={() => setCustAutoOpen(true)}
                    onBlur={() => setTimeout(() => setCustAutoOpen(false), 180)}
                    onChange={(e) => {
                      setCustAutoQuery(e.target.value);
                      setSelectedCustomer(null);
                      setSelectedAddress(null);
                      setAddrAutoQuery('');
                      setCustAutoOpen(true);
                    }}
                    placeholder="Ketik sebagian nama, email, atau CUST-..."
                    autoComplete="off"
                    className="w-full px-3 py-2 border border-gray-400 rounded-md focus:outline-none focus:ring-2 focus:ring-[#76B947]"
                  />
                  {selectedCustomer && (
                    <div className="mt-1 text-[11px] text-green-800 font-semibold">
                      Terpilih: {selectedCustomer.full_name} ({selectedCustomer.customer_id}) &bull;{' '}
                      Tier {selectedCustomer.membership_tier} (Diskon {selectedCustomer.discount_pct}
                      %)
                    </div>
                  )}
                  {custAutoOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-gray-400 rounded-lg shadow-lg max-h-56 overflow-y-auto z-30 divide-y divide-gray-100">
                      {custAutoOptions.length === 0 ? (
                        <div className="p-3 text-gray-500">Pelanggan tidak ditemukan.</div>
                      ) : (
                        custAutoOptions.map((c) => (
                          <button
                            key={c.customer_id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handlePickCustomer(c);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-[#EBF5E2] transition cursor-pointer"
                          >
                            <div className="font-bold text-gray-900">
                              {c.customer_id} — {c.full_name}
                            </div>
                            <div className="text-[11px] text-gray-600">
                              {c.email} &bull; {c.membership_tier} ({c.discount_pct}%)
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Cari Alamat Pengiriman */}
                <div className="relative">
                  <label
                    className="block font-semibold text-gray-800 mb-1"
                    htmlFor="sim-address-search"
                  >
                    Cari Alamat Pengiriman Pelanggan
                  </label>
                  <input
                    id="sim-address-search"
                    type="text"
                    disabled={!selectedCustomer}
                    value={addrAutoQuery}
                    onFocus={() => setAddrAutoOpen(true)}
                    onBlur={() => setTimeout(() => setAddrAutoOpen(false), 180)}
                    onChange={(e) => {
                      setAddrAutoQuery(e.target.value);
                      setSelectedAddress(null);
                      setAddrAutoOpen(true);
                    }}
                    placeholder={
                      selectedCustomer
                        ? 'Klik atau ketik sebagian nama jalan / kota...'
                        : 'Pilih pelanggan terlebih dahulu'
                    }
                    autoComplete="off"
                    className="w-full px-3 py-2 border border-gray-400 rounded-md disabled:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-[#76B947]"
                  />
                  {selectedAddress && (
                    <div className="mt-1 text-[11px] text-green-800 font-semibold">
                      Alamat terpilih: {selectedAddress.street_address}, {selectedAddress.city_name}
                    </div>
                  )}
                  {addrAutoOpen && selectedCustomer && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-gray-400 rounded-lg shadow-lg max-h-48 overflow-y-auto z-30 divide-y divide-gray-100">
                      {filteredCustomerAddresses.length === 0 ? (
                        <div className="p-3 text-gray-500">
                          Tidak ada alamat cocok untuk pelanggan ini.
                        </div>
                      ) : (
                        filteredCustomerAddresses.map((a) => (
                          <button
                            key={a.address_id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handlePickAddress(a);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-[#EBF5E2] transition cursor-pointer"
                          >
                            <div className="font-semibold text-gray-900">{a.street_address}</div>
                            <div className="text-[11px] text-gray-600">
                              {a.city_name}, {a.region}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {/* 3. Cari & Tambah Produk / SKU */}
                <div className="relative pt-2 border-t border-gray-200">
                  <label
                    className="block font-semibold text-gray-800 mb-1"
                    htmlFor="sim-sku-search"
                  >
                    Cari &amp; Tambah Produk / SKU
                  </label>
                  <input
                    id="sim-sku-search"
                    type="text"
                    value={skuAutoQuery}
                    onFocus={() => setSkuAutoOpen(true)}
                    onBlur={() => setTimeout(() => setSkuAutoOpen(false), 180)}
                    onChange={(e) => {
                      setSkuAutoQuery(e.target.value);
                      setSelectedSku(null);
                      setSkuAutoOpen(true);
                    }}
                    placeholder='Ketik sebagian kata (mis. "iphone", "poco", "black", atau SKU ID)...'
                    autoComplete="off"
                    className="w-full px-3 py-2 border border-gray-400 rounded-md focus:outline-none focus:ring-2 focus:ring-[#76B947]"
                  />

                  {skuAutoOpen && (
                    <div className="absolute left-0 right-0 mt-1 bg-white border border-gray-400 rounded-lg shadow-lg max-h-60 overflow-y-auto z-30 divide-y divide-gray-100">
                      {skuAutoOptions.length === 0 ? (
                        <div className="p-3 text-gray-500">Produk / SKU tidak ditemukan.</div>
                      ) : (
                        skuAutoOptions.map((sku) => (
                          <button
                            key={sku.sku_id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handlePickSku(sku);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-[#EBF5E2] transition cursor-pointer"
                          >
                            <div className="font-bold text-gray-900 truncate">{sku.title}</div>
                            <div className="text-[11px] text-gray-600">
                              {sku.variant_name} &bull;{' '}
                              <span className="font-mono">{sku.sku_id}</span>
                            </div>
                            <div className="text-[11px] font-semibold mt-0.5 flex items-center justify-between">
                              <span className="text-gray-900">
                                {formatRupiah(sku.variant_price)}
                              </span>
                              <span
                                className={
                                  Number(sku.variant_stock) > 0
                                    ? 'text-green-700'
                                    : 'text-red-600'
                                }
                              >
                                Sisa Stok: {formatNumber(sku.variant_stock)}
                              </span>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  {selectedSku && (
                    <div className="mt-2 bg-[#EBF5E2] border border-[#76B947] rounded-md p-2.5 text-[11px]">
                      <div className="font-bold text-gray-900">{selectedSku.title}</div>
                      <div className="text-gray-700">
                        Varian: <strong>{selectedSku.variant_name}</strong> ({selectedSku.sku_id})
                      </div>
                      <div className="text-gray-800 font-semibold mt-0.5">
                        Harga: {formatRupiah(selectedSku.variant_price)} | Sisa Stok:{' '}
                        {formatNumber(selectedSku.variant_stock)}
                      </div>
                    </div>
                  )}

                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="w-24">
                      <label className="block text-[11px] font-semibold text-gray-600 mb-0.5">
                        Qty
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={selectedSku ? Math.max(1, Number(selectedSku.variant_stock)) : 99}
                        value={itemQty}
                        onChange={(e) => setItemQty(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-2.5 py-2 border border-gray-400 rounded text-center font-semibold"
                      />
                    </div>
                    <div className="flex-1 pt-4">
                      <button
                        type="button"
                        disabled={!selectedSku}
                        onClick={handleAddItemToCart}
                        className="w-full btn-digi-primary py-2 px-4 rounded-md text-xs cursor-pointer"
                      >
                        + Tambah Item
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Keranjang & Checkout */}
              <form
                onSubmit={handleSubmitCheckout}
                className="bg-white p-4 rounded-xl border border-gray-300 space-y-3 text-xs flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <h3 className="font-digi-heading font-bold text-base text-gray-900">
                    2. Keranjang &amp; Konfirmasi Checkout
                  </h3>

                  <div>
                    <label className="block font-semibold mb-1">Metode Pembayaran</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded bg-white"
                    >
                      {PAYMENT_METHODS.map((pm) => (
                        <option key={pm} value={pm}>
                          {pm}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="border-t border-gray-200 pt-3">
                    <div className="font-bold mb-2">Item di Keranjang ({cartItems.length} SKU)</div>
                    {cartItems.length === 0 ? (
                      <p className="text-gray-400 italic py-4 text-center border border-dashed border-gray-300 rounded">
                        Belum ada item di keranjang. Cari produk di sebelah kiri lalu klik + Tambah
                        Item.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-52 overflow-y-auto">
                        {cartItems.map((it) => (
                          <div
                            key={it.sku_id}
                            className="flex items-center justify-between gap-2 bg-gray-50 p-2.5 rounded border border-gray-200"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-gray-900 truncate">{it.title}</div>
                              <div className="text-[11px] text-gray-600">
                                {it.variant_name} ({it.sku_id})
                              </div>
                              <div className="text-[11px] font-semibold text-gray-800">
                                {formatRupiah(it.variant_price)} x {it.quantity} ={' '}
                                {formatRupiah(Number(it.variant_price) * Number(it.quantity))}
                              </div>
                            </div>
                            <input
                              type="number"
                              min="1"
                              max={it.variant_stock}
                              value={it.quantity}
                              onChange={(e) => {
                                const val = Math.max(1, Number(e.target.value) || 1);
                                setCartItems((prev) =>
                                  prev.map((x) =>
                                    x.sku_id === it.sku_id ? { ...x, quantity: val } : x
                                  )
                                );
                              }}
                              className="w-16 px-2 py-1 border border-gray-300 rounded text-center"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setCartItems((prev) => prev.filter((x) => x.sku_id !== it.sku_id))
                              }
                              className="btn-digi-delete text-[10px] px-2 py-1 rounded cursor-pointer"
                            >
                              Hapus
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t border-gray-200">
                  <div className="bg-[#EBF5E2] border border-[#76B947] rounded-lg p-3 space-y-1">
                    <div className="flex justify-between">
                      <span>Subtotal Kotor:</span>
                      <span>{formatRupiah(grossTotal)}</span>
                    </div>
                    <div className="flex justify-between text-green-900">
                      <span>
                        Diskon {selectedCustomer?.membership_tier || 'Tier'} ({discountPct}%):
                      </span>
                      <span>-{formatRupiah(discountAmount)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-sm pt-1 border-t border-[#76B947]">
                      <span>Total Bayar:</span>
                      <span>{formatRupiah(netTotal)}</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      submittingCheckout ||
                      !selectedCustomer ||
                      !selectedAddress ||
                      cartItems.length === 0
                    }
                    className="w-full btn-digi-primary py-2.5 rounded-md text-sm cursor-pointer"
                  >
                    {submittingCheckout ? 'Memproses Checkout...' : 'Checkout Pesanan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ================= TAB 3: SIMULASI KIRIM REVIEW ================= */}
        {activeTab === 'review' && (
          <div className="space-y-4">
            {lastCreatedReview && (
              <div className="bg-[#EBF5E2] border border-[#76B947] rounded-xl p-3.5 text-xs text-gray-900 flex items-center justify-between gap-2">
                <span>
                  <strong>Ulasan Terkirim!</strong> Review{' '}
                  <span className="font-mono font-bold">{lastCreatedReview.review_id}</span> untuk{' '}
                  <strong>{lastCreatedReview.order_id}</strong> ({lastCreatedReview.sku_id}) dengan
                  skor <strong>{lastCreatedReview.rating_score}</strong> telah masuk ke menu Review
                  &amp; Komplain.
                </span>
                <button
                  type="button"
                  onClick={() => setLastCreatedReview(null)}
                  className="underline font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            )}

            <form
              onSubmit={handleSubmitReview}
              className="bg-white p-5 rounded-xl border border-gray-300 max-w-2xl space-y-4 text-xs"
            >
              <div>
                <h3 className="font-digi-heading text-lg font-bold text-gray-900">
                  Simulasi Kirim Ulasan Pelanggan
                </h3>
                <p className="text-gray-500 mt-0.5">
                  Pilih Order ID yang sudah tercatat dan SKU yang dibeli di dalam pesanan tersebut
                  (menjamin integritas relasi order_items).
                </p>
              </div>

              <div>
                <label className="block font-semibold mb-1">Filter / Cari Order ID</label>
                <input
                  type="text"
                  value={orderSearchQ}
                  onChange={(e) => setOrderSearchQ(e.target.value)}
                  placeholder="Ketik ORD-00401 atau nama pelanggan..."
                  className="w-full px-3 py-2 border border-gray-300 rounded"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">1. Pilih Order ID</label>
                  <select
                    required
                    value={selectedOrderForReview}
                    onChange={(e) => {
                      const oid = e.target.value;
                      setSelectedOrderForReview(oid);
                      const found = recentOrders.find((o) => o.order_id === oid);
                      setSelectedSkuForReview(found?.items?.[0]?.sku_id || '');
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded bg-white"
                  >
                    {recentOrders.map((o) => (
                      <option key={o.order_id} value={o.order_id}>
                        {o.order_id} — {o.full_name} ({formatDateTimeID(o.order_date).split(',')[0]})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">
                    2. Pilih SKU yang Dibeli di Pesanan Ini
                  </label>
                  <select
                    required
                    value={selectedSkuForReview}
                    onChange={(e) => setSelectedSkuForReview(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded bg-white"
                  >
                    {(activeReviewOrder?.items || []).map((it) => (
                      <option key={it.sku_id} value={it.sku_id}>
                        {it.sku_id} — {it.variant_name} ({it.product_title.slice(0, 35)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-2">3. Pilih Skor Rating (1 – 5)</label>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((score) => {
                    const active = Number(ratingScore) === score;
                    const colorStyle =
                      score <= 2
                        ? active
                          ? 'bg-red-600 text-white border-red-700'
                          : 'bg-red-100 text-red-700 border-red-300'
                        : score === 3
                        ? active
                          ? 'bg-amber-500 text-white border-amber-600'
                          : 'bg-amber-100 text-amber-800 border-amber-300'
                        : active
                        ? 'bg-green-600 text-white border-green-700'
                        : 'bg-green-100 text-green-700 border-green-300';
                    return (
                      <button
                        key={score}
                        type="button"
                        onClick={() => setRatingScore(score)}
                        className={`px-4 py-1.5 rounded-full border text-xs font-bold transition cursor-pointer ${colorStyle}`}
                      >
                        Rating {score}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-2">4. Pilih / Ketik Tag Ulasan</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {PRESET_REVIEW_TAGS.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => togglePresetTag(tag)}
                        className={`px-3 py-1 rounded-full border text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-[#76B947] text-black border-[#4d7c2b]'
                            : 'bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={customTagText}
                  onChange={(e) => setCustomTagText(e.target.value)}
                  placeholder="Tag tambahan opsional (pisahkan dengan | atau koma, mis. Barang Rusak | Pengiriman Lambat)"
                  className="w-full px-3 py-2 border border-gray-300 rounded"
                />
              </div>

              <button
                type="submit"
                disabled={submittingReview || !selectedOrderForReview || !selectedSkuForReview}
                className="btn-digi-primary px-6 py-2.5 rounded-md text-sm cursor-pointer"
              >
                {submittingReview ? 'Mengirim Ulasan...' : 'Kirim Review'}
              </button>
            </form>
          </div>
        )}
      </FolderTabs>

      {/* Modal Registrasi / Update Profil Pelanggan (Tab 1) */}
      {showCustModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-gray-400 max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="font-digi-heading text-lg font-bold text-gray-900 mb-4">
              {editingCust
                ? `Update Profil Pelanggan ${editingCust.customer_id}`
                : 'Registrasi Pelanggan Baru'}
            </h3>
            <form onSubmit={handleSaveCustomer} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Customer ID</label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    disabled={Boolean(editingCust)}
                    value={custForm.customer_id}
                    onChange={(e) => setCustForm({ ...custForm, customer_id: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Membership Tier</label>
                  <select
                    value={custForm.membership_tier}
                    onChange={(e) => setCustForm({ ...custForm, membership_tier: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded bg-white"
                  >
                    {tiers.map((t) => (
                      <option key={t.tier_name} value={t.tier_name}>
                        {t.tier_name} ({t.discount_pct}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    value={custForm.full_name}
                    onChange={(e) => setCustForm({ ...custForm, full_name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={custForm.email}
                    onChange={(e) => setCustForm({ ...custForm, email: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded"
                  />
                </div>
              </div>

              {/* Dynamic Phones */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold">Nomor Telepon</label>
                  <button
                    type="button"
                    onClick={() =>
                      setCustForm((prev) => ({ ...prev, phones: [...prev.phones, ''] }))
                    }
                    className="text-green-800 font-bold hover:underline cursor-pointer"
                  >
                    + Tambah Telepon
                  </button>
                </div>
                {custForm.phones.map((ph, idx) => (
                  <div key={idx} className="flex gap-2">
                    <input
                      type="text"
                      required={idx === 0}
                      placeholder="0812xxxxxxxx"
                      value={ph}
                      onChange={(e) => {
                        const next = [...custForm.phones];
                        next[idx] = e.target.value;
                        setCustForm({ ...custForm, phones: next });
                      }}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded"
                    />
                    {custForm.phones.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setCustForm((prev) => ({
                            ...prev,
                            phones: prev.phones.filter((_, i) => i !== idx),
                          }))
                        }
                        className="btn-digi-delete px-2.5 rounded text-[11px] cursor-pointer"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Dynamic Multi-Addresses */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold">Multi-Alamat</label>
                  <button
                    type="button"
                    onClick={() =>
                      setCustForm((prev) => ({
                        ...prev,
                        addresses: [
                          ...prev.addresses,
                          { street_address: '', city_id: String(cities[0]?.city_id || '') },
                        ],
                      }))
                    }
                    className="text-green-800 font-bold hover:underline cursor-pointer"
                  >
                    + Tambah Alamat
                  </button>
                </div>
                {custForm.addresses.map((addr, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      required
                      placeholder="Jl. Melati No.1"
                      value={addr.street_address}
                      onChange={(e) => {
                        const next = [...custForm.addresses];
                        next[idx] = { ...next[idx], street_address: e.target.value };
                        setCustForm({ ...custForm, addresses: next });
                      }}
                      className="col-span-6 px-2.5 py-2 border border-gray-300 rounded"
                    />
                    <select
                      value={addr.city_id}
                      onChange={(e) => {
                        const next = [...custForm.addresses];
                        next[idx] = { ...next[idx], city_id: e.target.value };
                        setCustForm({ ...custForm, addresses: next });
                      }}
                      className="col-span-4 px-2 py-2 border border-gray-300 rounded bg-white"
                    >
                      {cities.map((ct) => (
                        <option key={ct.city_id} value={ct.city_id}>
                          {ct.city_name}
                        </option>
                      ))}
                    </select>
                    <div className="col-span-2 text-right">
                      {custForm.addresses.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setCustForm((prev) => ({
                              ...prev,
                              addresses: prev.addresses.filter((_, i) => i !== idx),
                            }))
                          }
                          className="btn-digi-delete px-2 py-1.5 rounded text-[10px] cursor-pointer"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowCustModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingCust}
                  className="btn-digi-primary px-5 py-2 rounded cursor-pointer"
                >
                  {savingCust ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
