'use client';

export default function FolderTabs({ tabs, activeTab, onTabChange, children }) {
  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-end gap-0.5 pl-1">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`px-5 py-2.5 text-sm font-digi-heading font-bold rounded-t-lg border-t border-l border-r transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#D1D5DB] text-black border-[#6B7280] relative z-10 -mb-px pb-3'
                  : 'bg-[#9CA3AF] text-gray-900 border-[#6B7280] hover:bg-[#B0B7C0]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div className="bg-[#787878] border border-[#525252] rounded-b-lg rounded-tr-lg p-4 shadow-sm">
        {children}
      </div>
    </div>
  );
}
