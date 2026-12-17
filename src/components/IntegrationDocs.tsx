import { useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import { CODE_GS_SOURCE, STANDALONE_HTML_SOURCE } from '../data/integrationTemplates';

export function IntegrationDocs() {
  const [activeFile, setActiveFile] = useState<'code_gs' | 'index_html'>('code_gs');
  const [copied, setCopied] = useState(false);

  const currentSource =
    activeFile === 'code_gs' ? CODE_GS_SOURCE : STANDALONE_HTML_SOURCE;
  const currentFilename = activeFile === 'code_gs' ? 'Code.gs' : 'index.html';

  const handleCopy = async () => {
    await navigator.clipboard.writeText(currentSource);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([currentSource], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = currentFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Deployment Steps */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Integrasi Langsung ke Google Sheets (Code.gs &amp; Standalone HTML)
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Salin atau unduh kedua file siap pakai berikut untuk menghubungkan Google Sheets Anda ke aplikasi web ini atau menghosting frontend secara terpisah.
          </p>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2 text-xs text-slate-700">
          <li className="border border-slate-200 rounded-lg p-4 space-y-1">
            <div className="font-semibold text-slate-900">01. Buka Apps Script</div>
            <p className="leading-relaxed">
              Buat Google Spreadsheet baru, lalu pilih menu <strong>Extensions &rarr; Apps Script</strong>.
            </p>
          </li>
          <li className="border border-slate-200 rounded-lg p-4 space-y-1">
            <div className="font-semibold text-slate-900">02. Tempel Code.gs</div>
            <p className="leading-relaxed">
              Ganti seluruh isi file <code>Code.gs</code> dengan kode di bawah, lalu simpan (Ctrl+S).
            </p>
          </li>
          <li className="border border-slate-200 rounded-lg p-4 space-y-1">
            <div className="font-semibold text-slate-900">03. Deploy Web App</div>
            <p className="leading-relaxed">
              Klik <strong>Deploy &rarr; New deployment &rarr; Web app</strong>. Pilih <em>Execute as: Me</em> dan <em>Who has access: Anyone</em>.
            </p>
          </li>
          <li className="border border-slate-200 rounded-lg p-4 space-y-1">
            <div className="font-semibold text-slate-900">04. Tempel URL</div>
            <p className="leading-relaxed">
              Salin Web App URL (<code>/exec</code>) lalu tempel ke menu <strong>Pengaturan Sheets</strong> di bagian atas aplikasi ini.
            </p>
          </li>
        </ol>
      </section>

      {/* Code Viewer */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setActiveFile('code_gs');
                setCopied(false);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeFile === 'code_gs'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bagian 1: Code.gs (Apps Script)
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveFile('index_html');
                setCopied(false);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeFile === 'index_html'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bagian 2: index.html (Standalone SPA)
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Kode Disalin' : `Salin ${currentFilename}`}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download {currentFilename}</span>
            </button>
          </div>
        </div>

        <pre className="p-6 bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto max-h-[560px]">
          <code>{currentSource}</code>
        </pre>
      </section>
    </div>
  );
}
