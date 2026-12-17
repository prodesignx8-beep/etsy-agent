import { useState } from 'react';
import { CheckCircle2, AlertCircle, Link2, Loader2 } from 'lucide-react';

interface ConnectionBarProps {
  gasUrl: string;
  onSaveGasUrl: (url: string) => void;
  onOpenIntegrationCode: () => void;
}

export function ConnectionBar({
  gasUrl,
  onSaveGasUrl,
  onOpenIntegrationCode,
}: ConnectionBarProps) {
  const [draftUrl, setDraftUrl] = useState(gasUrl);
  const [testing, setTesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const handleSave = () => {
    const trimmed = draftUrl.trim();
    onSaveGasUrl(trimmed);
    setStatusMessage({
      type: trimmed ? 'success' : 'info',
      text: trimmed
        ? 'Web App URL disimpan ke penyimpanan lokal browser.'
        : 'Web App URL dihapus dari penyimpanan lokal.',
    });
  };

  const handleTest = async () => {
    const targetUrl = draftUrl.trim();
    if (!targetUrl) {
      setStatusMessage({
        type: 'error',
        text: 'Masukkan Google Apps Script Web App URL terlebih dahulu.',
      });
      return;
    }

    onSaveGasUrl(targetUrl);
    setTesting(true);
    setStatusMessage(null);

    try {
      const res = await fetch('/api/sheets/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webAppUrl: targetUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memverifikasi koneksi.');
      }
      setStatusMessage({
        type: 'success',
        text: `${data.message} Sheet: "${data.sheetName}" (${data.rowCount ?? 0} baris katalog).`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghubungi Google Apps Script.',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <section
      aria-label="Pengaturan Koneksi Google Sheets"
      className="bg-white border-b border-slate-200"
    >
      <div className="max-w-[1360px] mx-auto px-6 py-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-end gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-4 mb-1.5">
              <label
                htmlFor="gas-webapp-url"
                className="text-xs font-semibold text-slate-800"
              >
                Google Apps Script Web App URL (Target Sheet: &ldquo;Katalog Etsy AI&rdquo;)
              </label>
              <button
                type="button"
                onClick={onOpenIntegrationCode}
                className="text-xs font-medium text-blue-700 hover:text-blue-800 underline underline-offset-2 whitespace-nowrap shrink-0"
              >
                Lihat Kode Code.gs &amp; Panduan Deploy
              </button>
            </div>
            <div className="relative flex items-center">
              <Link2
                className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="gas-webapp-url"
                type="url"
                value={draftUrl}
                onChange={(e) => setDraftUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="w-full pl-9 pr-3.5 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Simpan URL
            </button>
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              <span>{testing ? 'Menguji...' : 'Uji Koneksi'}</span>
            </button>
          </div>
        </div>

        {statusMessage && (
          <div
            className={`flex items-center gap-2 text-xs ${
              statusMessage.type === 'success'
                ? 'text-emerald-700'
                : statusMessage.type === 'error'
                  ? 'text-red-700'
                  : 'text-slate-600'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}
      </div>
    </section>
  );
}
