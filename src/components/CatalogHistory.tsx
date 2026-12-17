import { useState } from 'react';
import { Copy, Check, Send, Trash2, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { CatalogEntry } from '../types/etsy';

interface CatalogHistoryProps {
  entries: CatalogEntry[];
  gasUrl: string;
  onUpdateEntry: (id: string, patch: Partial<CatalogEntry>) => void;
  onDeleteEntry: (id: string) => void;
  onOpenStudio: () => void;
}

export function CatalogHistory({
  entries,
  gasUrl,
  onUpdateEntry,
  onDeleteEntry,
  onOpenStudio,
}: CatalogHistoryProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const handleCopyTsv = async (entry: CatalogEntry) => {
    const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ').trim();
    const tsv = [clean(entry.title), clean(entry.tags), clean(entry.altText)].join('\t');
    await navigator.clipboard.writeText(tsv);
    setCopiedId(entry.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleResync = async (entry: CatalogEntry) => {
    if (!gasUrl.trim()) {
      setFeedback({
        type: 'error',
        text: 'Masukkan Google Apps Script Web App URL di Pengaturan Sheets terlebih dahulu.',
      });
      return;
    }

    setSyncingId(entry.id);
    setFeedback(null);

    try {
      const res = await fetch('/api/sheets/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webAppUrl: gasUrl.trim(),
          payload: {
            kategori: entry.kategori,
            rasio: entry.rasio,
            gaya: entry.gaya,
            title: entry.title,
            tags: entry.tags,
            altText: entry.altText,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengirim ulang ke Google Sheets.');
      }
      onUpdateEntry(entry.id, {
        syncedToSheets: true,
        sheetRow: typeof data.rowNumber === 'number' ? data.rowNumber : entry.sheetRow,
      });
      setFeedback({
        type: 'success',
        text: `Entri "${entry.gaya}" berhasil disimpan ke Google Sheets.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengirim ulang ke Google Sheets.',
      });
    } finally {
      setSyncingId(null);
    }
  };

  if (entries.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-slate-900">Belum Ada Riwayat Katalog</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Setiap desain undangan yang dikirim ke Google Sheets atau disalin dalam format TSV akan tercatat otomatis di sini.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenStudio}
          className="px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          Mulai Buat Desain Pertama
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Riwayat Katalog Etsy AI
          </h2>
          <p className="text-xs text-slate-500">
            Total {entries.length} listing tercatat di browser ini
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`mx-6 mt-4 flex items-center gap-2 p-3 rounded-lg border text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <th className="py-3 px-4">Waktu</th>
              <th className="py-3 px-4">Kategori &amp; Rasio</th>
              <th className="py-3 px-4">Gaya Desain</th>
              <th className="py-3 px-4">Title &amp; Tags</th>
              <th className="py-3 px-4">Status Sheets</th>
              <th className="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {entries.map((entry) => (
              <tr key={entry.id} className="hover:bg-slate-50/70">
                <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                  {new Date(entry.createdAt).toLocaleString('id-ID', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </td>
                <td className="py-3 px-4 whitespace-nowrap">
                  <div className="font-medium text-slate-900">{entry.kategori}</div>
                  <div className="font-mono text-slate-500 tabular-nums">{entry.rasio}</div>
                </td>
                <td className="py-3 px-4 text-slate-800 font-medium">{entry.gaya}</td>
                <td className="py-3 px-4 max-w-md">
                  <div className="text-slate-900 font-medium truncate" title={entry.title}>
                    {entry.title}
                  </div>
                  <div className="text-slate-500 font-mono truncate" title={entry.tags}>
                    {entry.tags}
                  </div>
                </td>
                <td className="py-3 px-4 whitespace-nowrap">
                  {entry.syncedToSheets ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Terkirim{entry.sheetRow ? ` (#${entry.sheetRow})` : ''}
                      </span>
                    </span>
                  ) : (
                    <span className="text-amber-700 font-medium">TSV Lokal</span>
                  )}
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyTsv(entry)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded hover:bg-slate-50"
                    >
                      {copiedId === entry.id ? (
                        <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>TSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResync(entry)}
                      disabled={syncingId === entry.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800 disabled:opacity-50"
                    >
                      {syncingId === entry.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>Kirim</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label="Hapus entri"
                      className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
