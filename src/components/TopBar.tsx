import { Download } from 'lucide-react';

export type WorkspaceSection = 'simulator' | 'architecture' | 'code' | 'permissions';

interface TopBarProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  onDownloadProject: () => void;
}

const NAV_ITEMS: { id: WorkspaceSection; label: string }[] = [
  { id: 'simulator', label: '互動實機模擬' },
  { id: 'architecture', label: '架構與流程' },
  { id: 'code', label: '核心程式碼' },
  { id: 'permissions', label: '權限與 APK' },
];

export function TopBar({
  activeSection,
  onSelectSection,
  onDownloadProject,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Brand icon + single-line wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('simulator')}
          className="inline-flex items-center gap-2.5 font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 cursor-pointer"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 108 108"
            aria-hidden="true"
            className="rounded-lg shadow-xs shrink-0"
          >
            <defs>
              <linearGradient id="cp-icon-bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#2563EB" />
                <stop offset="55%" stopColor="#1E3A8A" />
                <stop offset="100%" stopColor="#0F172A" />
              </linearGradient>
            </defs>
            <rect width="108" height="108" rx="24" fill="url(#cp-icon-bg)" />
            <circle cx="54" cy="54" r="25" fill="none" stroke="rgba(255,255,255,0.24)" strokeWidth="6" />
            <path d="M54 29 A25 25 0 1 1 30.8 63.6" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
            <polygon points="28,52 39,57 29,65.5" fill="#34D399" />
            <path d="M54 40 L54 54 L64.5 59.8" fill="none" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="54" cy="54" r="4.5" fill="#10B981" />
            <circle cx="54" cy="54" r="2" fill="#FFFFFF" />
          </svg>
          <span>CyclePulse Android</span>
        </button>

        {/* Zone 2: 4 single-line text nav links */}
        <nav
          aria-label="主要工作區導覽"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-4 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 ${
                  isActive
                    ? 'text-slate-950 font-semibold'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onDownloadProject}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>下載完整專案</span>
          </button>
        </div>
      </div>

      {/* Mobile compact navigation row (stays within 15% mobile sticky cap) */}
      <nav
        aria-label="行動版工作區切換"
        className="flex md:hidden border-t border-slate-200 bg-white px-2 overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex-1 min-h-[40px] px-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                isActive
                  ? 'border-blue-600 text-blue-700 font-semibold'
                  : 'border-transparent text-slate-600'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
