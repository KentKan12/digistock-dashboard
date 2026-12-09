'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Package,
  Truck,
  ShoppingCart,
  Users,
  MessageSquareWarning,
  UserCheck,
  Search,
} from 'lucide-react';
import OverviewModule from './OverviewModule';
import InventoryModule from './InventoryModule';
import SuppliersModule from './SuppliersModule';
import OrdersModule from './OrdersModule';
import CustomersModule from './CustomersModule';
import ReviewsModule from './ReviewsModule';
import CustomerSimulationModule from './CustomerSimulationModule';
import { formatDateTimeID, formatNumber, formatRupiah } from '@/lib/format';

const ADMIN_MODULES = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { id: 'inventory', label: 'Stok & Katalog SKU', icon: Package },
  { id: 'suppliers', label: 'Supplier & Gudang', icon: Truck },
  { id: 'orders', label: 'Pesanan (Orders)', icon: ShoppingCart },
  { id: 'customers', label: 'Pelanggan (Customers)', icon: Users },
  { id: 'reviews', label: 'Review & Komplain', icon: MessageSquareWarning },
];

const SIMULATION_MODULES = [
  { id: 'simulation', label: 'Simulasi Pelanggan', icon: UserCheck },
];

const ALL_MODULES = [...ADMIN_MODULES, ...SIMULATION_MODULES];

export default function DashboardShell({ user, onLogout }) {
  const [activeModule, setActiveModule] = useState('overview');
  const [moduleFilter, setModuleFilter] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);
  const [loadingDash, setLoadingDash] = useState(true);
  const [clockStr, setClockStr] = useState('');

  // Global Quick Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);

  // Toast Notification
  const [toast, setToast] = useState(null);

  const notify = useCallback((type, message) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const update = () => setClockStr(formatDateTimeID(new Date()));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoadingDash(true);
    try {
      const res = await fetch('/api/dashboard');
      const json = await res.json();
      if (json.ok) {
        setDashboardData(json.data);
      }
    } catch {
      // ignore
    } finally {
      setLoadingDash(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleGlobalSearch(e) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const json = await res.json();
      if (json.ok) {
        setSearchResults(json.data);
      }
    } catch {
      notify('error', 'Gagal menjalankan pencarian.');
    } finally {
      setSearching(false);
    }
  }

  function navigateToModule(moduleId, filter = null) {
    setActiveModule(moduleId);
    setModuleFilter(filter ? { ...filter, _ts: Date.now() } : null);
    setSearchResults(null);
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    onLogout();
  }

  const activeModuleLabel =
    ALL_MODULES.find((m) => m.id === activeModule)?.label || 'Dashboard Overview';
  const kpis = dashboardData?.kpis || {
    totalSkus: 0,
    lowStockCount: 0,
    totalOrders: 0,
    lowRatingCount: 0,
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F4F6]">
      {/* Top Utility Bar (#262626) */}
      <div className="bg-[#262626] text-gray-200 text-xs px-5 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-black">
        <div className="flex items-center gap-2">
          <span className="text-gray-400">DigiStock Operations</span>
          <span className="text-gray-500">/</span>
          <span className="bg-[#76B947] text-black font-bold px-2.5 py-0.5 rounded">
            {activeModuleLabel}
          </span>
        </div>
        <div className="font-medium text-gray-300">
          Role: <strong className="text-white">Admin Operasional &amp; Inventaris</strong> | Modul:{' '}
          <strong className="text-[#76B947]">{activeModuleLabel}</strong>
        </div>
      </div>

      {/* Main Header */}
      <header className="bg-white border-b border-gray-300 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-digi-heading text-2xl sm:text-3xl font-extrabold text-black tracking-tight">
            DigiStock
          </span>
          <span className="hidden sm:inline-block text-xs bg-gray-100 border border-gray-300 px-2.5 py-1 rounded text-gray-600 font-medium">
            Internal Operations &amp; Inventory Control
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs sm:text-sm">
          <span className="text-gray-800 font-medium">
            {clockStr} | Admin Operasional &amp; Inventaris :{' '}
            <strong className="text-gray-900">{user?.name || 'Hanshen'}</strong>
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="btn-digi-delete text-xs px-4 py-2 rounded-md cursor-pointer"
          >
            Log Out
          </button>
        </div>
      </header>

      {/* Main Body: Left Sidebar + Workspace */}
      <div className="flex-1 flex flex-col md:flex-row">
        {/* Left Sidebar */}
        <aside className="w-full md:w-64 bg-white border-b md:border-b-0 md:border-r border-gray-300 flex flex-col shrink-0">
          <nav className="divide-y divide-gray-200 border-b border-gray-200">
            {ADMIN_MODULES.map((mod) => {
              const Icon = mod.icon;
              const isActive = activeModule === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => navigateToModule(mod.id, null)}
                  className={`w-full px-4 py-3.5 flex items-center gap-3 text-left font-digi-heading text-sm font-bold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#76B947] text-black'
                      : 'bg-white text-gray-900 hover:bg-gray-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{mod.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Horizontal Divider + Customer Simulation Menu */}
          <div className="border-t border-gray-300 mt-3 pt-2">
            <div className="px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
              Menu Pengujian
            </div>
            <nav className="border-t border-b border-gray-200">
              {SIMULATION_MODULES.map((mod) => {
                const Icon = mod.icon;
                const isActive = activeModule === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => navigateToModule(mod.id, null)}
                    className={`w-full px-4 py-3.5 flex items-center gap-3 text-left font-digi-heading text-sm font-bold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#76B947] text-black'
                        : 'bg-white text-gray-900 hover:bg-gray-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{mod.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 p-5 space-y-4 overflow-x-hidden">
          {/* 4 Interactive KPI Summary Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => navigateToModule('inventory', { lowStock: false, q: '' })}
              className="bg-white border border-gray-300 hover:border-[#76B947] rounded-xl p-4 text-left shadow-xs transition cursor-pointer"
            >
              <div className="text-xs font-semibold text-gray-500">Total SKU Varian</div>
              <div className="text-2xl font-bold text-gray-900 mt-1">
                {loadingDash && !dashboardData ? '...' : formatNumber(kpis.totalSkus)}
              </div>
              <div className="text-[11px] text-[#4d7c2b] font-semibold mt-1">
                Klik untuk buka Katalog SKU &rarr;
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateToModule('inventory', { lowStock: true, q: '' })}
              className="bg-white border border-gray-300 hover:border-amber-500 rounded-xl p-4 text-left shadow-xs transition cursor-pointer"
            >
              <div className="text-xs font-semibold text-gray-500">Stok Menipis (&le; 15)</div>
              <div className="text-2xl font-bold text-amber-700 mt-1">
                {loadingDash && !dashboardData ? '...' : formatNumber(kpis.lowStockCount)}
              </div>
              <div className="text-[11px] text-amber-700 font-semibold mt-1">
                Filter SKU perlu restock &rarr;
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateToModule('orders', { q: '' })}
              className="bg-white border border-gray-300 hover:border-[#76B947] rounded-xl p-4 text-left shadow-xs transition cursor-pointer"
            >
              <div className="text-xs font-semibold text-gray-500">Total Pesanan</div>
              <div className="text-2xl font-bold text-gray-900 mt-1">
                {loadingDash && !dashboardData ? '...' : formatNumber(kpis.totalOrders)}
              </div>
              <div className="text-[11px] text-[#4d7c2b] font-semibold mt-1">
                Lihat riwayat pesanan &rarr;
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateToModule('reviews', { lowRating: true, q: '' })}
              className="bg-white border border-gray-300 hover:border-[#D9534F] rounded-xl p-4 text-left shadow-xs transition cursor-pointer"
            >
              <div className="text-xs font-semibold text-gray-500">Review Rating Rendah (&le; 3)</div>
              <div className="text-2xl font-bold text-[#D9534F] mt-1">
                {loadingDash && !dashboardData ? '...' : formatNumber(kpis.lowRatingCount)}
              </div>
              <div className="text-[11px] text-[#D9534F] font-semibold mt-1">
                Tindak lanjuti komplain &rarr;
              </div>
            </button>
          </section>

          {/* Search Bar */}
          <section className="bg-white border border-gray-400 rounded-xl p-4 shadow-xs relative">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-digi-heading text-sm sm:text-base font-bold text-gray-900">
                Cari SKU, Produk, Pesanan, Pelanggan, atau Supplier
              </h2>
              {searchResults && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchResults(null);
                    setSearchQuery('');
                  }}
                  className="text-xs border border-gray-300 px-2.5 py-1 rounded hover:bg-gray-100 cursor-pointer"
                >
                  Tutup Hasil
                </button>
              )}
            </div>
            <form onSubmit={handleGlobalSearch} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Ketik SKU ID, Product ID, Nama Barang, ORD-00001, Nama Pelanggan, atau Supplier..."
                  className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-[#76B947]"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="btn-digi-primary text-xs px-5 py-2 rounded-md cursor-pointer"
              >
                {searching ? 'Mencari...' : 'Cari'}
              </button>
            </form>

            {searchResults && (
              <div className="mt-3 pt-3 border-t border-gray-200 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="bg-gray-50 p-2.5 rounded border border-gray-200">
                  <div className="font-bold mb-1.5">SKU &amp; Produk ({searchResults.skus.length})</div>
                  {searchResults.skus.length === 0 ? (
                    <span className="text-gray-400">Tidak ditemukan</span>
                  ) : (
                    <div className="space-y-1.5">
                      {searchResults.skus.map((s) => (
                        <button
                          key={s.sku_id}
                          type="button"
                          onClick={() =>
                            navigateToModule('inventory', { q: s.sku_id, lowStock: false })
                          }
                          className="block w-full text-left hover:bg-white p-1 rounded cursor-pointer"
                        >
                          <div className="font-mono font-bold">{s.sku_id}</div>
                          <div className="truncate text-gray-700">{s.title}</div>
                          <div className="text-gray-500">
                            {formatRupiah(s.variant_price)} | Stok: {s.variant_stock}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-gray-50 p-2.5 rounded border border-gray-200">
                  <div className="font-bold mb-1.5">Pesanan ({searchResults.orders.length})</div>
                  {searchResults.orders.length === 0 ? (
                    <span className="text-gray-400">Tidak ditemukan</span>
                  ) : (
                    <div className="space-y-1.5">
                      {searchResults.orders.map((o) => (
                        <button
                          key={o.order_id}
                          type="button"
                          onClick={() => navigateToModule('orders', { q: o.order_id })}
                          className="block w-full text-left hover:bg-white p-1 rounded cursor-pointer"
                        >
                          <div className="font-mono font-bold">{o.order_id}</div>
                          <div className="text-gray-700">
                            {o.full_name} ({o.payment_method})
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-gray-50 p-2.5 rounded border border-gray-200">
                  <div className="font-bold mb-1.5">
                    Pelanggan ({searchResults.customers.length})
                  </div>
                  {searchResults.customers.length === 0 ? (
                    <span className="text-gray-400">Tidak ditemukan</span>
                  ) : (
                    <div className="space-y-1.5">
                      {searchResults.customers.map((c) => (
                        <button
                          key={c.customer_id}
                          type="button"
                          onClick={() => navigateToModule('customers', { q: c.customer_id })}
                          className="block w-full text-left hover:bg-white p-1 rounded cursor-pointer"
                        >
                          <div className="font-bold">
                            {c.full_name} ({c.customer_id})
                          </div>
                          <div className="text-gray-500">{c.email}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-gray-50 p-2.5 rounded border border-gray-200">
                  <div className="font-bold mb-1.5">Supplier ({searchResults.suppliers.length})</div>
                  {searchResults.suppliers.length === 0 ? (
                    <span className="text-gray-400">Tidak ditemukan</span>
                  ) : (
                    <div className="space-y-1.5">
                      {searchResults.suppliers.map((sup) => (
                        <button
                          key={sup.supplier_id}
                          type="button"
                          onClick={() => navigateToModule('suppliers', { q: sup.supplier_id })}
                          className="block w-full text-left hover:bg-white p-1 rounded cursor-pointer"
                        >
                          <div className="font-mono font-bold">{sup.supplier_id}</div>
                          <div className="text-gray-700">{sup.supplier_name}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Active Module Content */}
          <section>
            {activeModule === 'overview' && (
              <OverviewModule
                data={dashboardData}
                loading={loadingDash}
                onRefresh={loadDashboard}
                onNavigateModule={navigateToModule}
              />
            )}
            {activeModule === 'inventory' && (
              <InventoryModule
                initialFilter={moduleFilter}
                onDataChanged={loadDashboard}
                notify={notify}
              />
            )}
            {activeModule === 'suppliers' && (
              <SuppliersModule
                initialFilter={moduleFilter}
                onDataChanged={loadDashboard}
                notify={notify}
              />
            )}
            {activeModule === 'orders' && (
              <OrdersModule initialFilter={moduleFilter} notify={notify} />
            )}
            {activeModule === 'customers' && (
              <CustomersModule initialFilter={moduleFilter} notify={notify} />
            )}
            {activeModule === 'reviews' && (
              <ReviewsModule
                initialFilter={moduleFilter}
                onDataChanged={loadDashboard}
                notify={notify}
              />
            )}
            {activeModule === 'simulation' && (
              <CustomerSimulationModule onDataChanged={loadDashboard} notify={notify} />
            )}
          </section>
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg shadow-lg border text-xs font-semibold max-w-md ${
            toast.type === 'error'
              ? 'bg-red-50 border-[#D9534F] text-[#b52b27]'
              : 'bg-[#EBF5E2] border-[#76B947] text-gray-900'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
