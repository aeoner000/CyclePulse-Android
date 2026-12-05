import { useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { KOTLIN_PROJECT_FILES } from '../data/kotlinProjectFiles';

interface CodeStudioViewProps {
  selectedFileId: string;
  onSelectFileId: (id: string) => void;
  onDownloadProject: () => void;
}

export function CodeStudioView({
  selectedFileId,
  onSelectFileId,
  onDownloadProject,
}: CodeStudioViewProps) {
  const [copiedFileId, setCopiedFileId] = useState<string | null>(null);

  const activeFile =
    KOTLIN_PROJECT_FILES.find((f) => f.id === selectedFileId) ?? KOTLIN_PROJECT_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setCopiedFileId(activeFile.id);
      window.setTimeout(() => setCopiedFileId(null), 2000);
    } catch {
      // Fallback copy if clipboard API is restricted
      const textarea = document.createElement('textarea');
      textarea.value = activeFile.code;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedFileId(activeFile.id);
      window.setTimeout(() => setCopiedFileId(null), 2000);
    }
  };

  const lines = activeFile.code.split('\n');

  return (
    <section
      aria-label="Kotlin 與 Jetpack Compose 核心原始碼"
      className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8"
    >
      <div className="mb-6 border-b border-slate-200 pb-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight">
            Kotlin + Jetpack Compose 逐步核心程式碼
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
            依照實作順序從「計時核心與背景服務」開始，一路完整涵蓋鎖屏喚醒、獨立提示音／震動控制、DataStore 多組預設集、權限引導頁與 Manifest 組態。
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadProject}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>匯出全部檔案 (.zip)</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar: Step-by-Step File Explorer */}
        <aside
          aria-label="原始碼步驟清單"
          className="lg:col-span-4 xl:col-span-3 bg-white rounded-2xl border border-slate-200 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              專案模組（依建置順序）
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {KOTLIN_PROJECT_FILES.length} 檔案
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {KOTLIN_PROJECT_FILES.map((file) => {
              const selected = file.id === activeFile.id;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => onSelectFileId(file.id)}
                  aria-current={selected ? 'true' : undefined}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        selected ? 'text-blue-700 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {String(file.stepNumber).padStart(2, '0')}
                    </span>
                    <span
                      className={`text-xs font-semibold truncate ${
                        selected ? 'text-blue-950' : 'text-slate-900'
                      }`}
                    >
                      {file.fileName}
                    </span>
                  </div>
                  <p className="mt-1 pl-6 text-[11px] text-slate-500 truncate">
                    {file.category}
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Code Viewer + Design Notes */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-4 min-w-0">
          {/* File Metadata & Design Rationale */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <FileCode2 className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
                  <span>
                    步驟 {String(activeFile.stepNumber).padStart(2, '0')} · {activeFile.category}
                  </span>
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-950">
                  {activeFile.fileName}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-500 break-all">
                  {activeFile.relativePath}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 self-start cursor-pointer"
              >
                {copiedFileId === activeFile.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    <span className="text-emerald-700">已複製程式碼</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>複製程式碼</span>
                  </>
                )}
              </button>
            </div>

            <p className="mt-3 text-sm text-slate-700 leading-relaxed">{activeFile.summary}</p>

            <ul className="mt-3 pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
              {activeFile.keyHighlights.map((highlight) => (
                <li key={highlight} className="flex items-start gap-2">
                  <span className="text-blue-600 font-bold" aria-hidden="true">
                    ·
                  </span>
                  <span>{highlight}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Code Block */}
          <div className="rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400 font-mono">
              <span className="truncate">{activeFile.fileName}</span>
              <span className="tabular-nums shrink-0">{lines.length} lines</span>
            </div>
            <div className="overflow-x-auto max-h-[580px] overflow-y-auto p-4">
              <pre className="font-mono text-xs leading-6 text-slate-200">
                <code>
                  {lines.map((line, i) => (
                    <div key={i} className="flex">
                      <span
                        aria-hidden="true"
                        className="w-10 pr-4 text-right select-none text-slate-600 tabular-nums shrink-0"
                      >
                        {i + 1}
                      </span>
                      <span className="whitespace-pre">{line || ' '}</span>
                    </div>
                  ))}
                </code>
              </pre>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
