import { useState } from 'react';
import {
  Search,
  Sparkles,
  Download,
  Send,
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import {
  ALT_TEXT_MAX_LENGTH,
  AspectRatioOption,
  CatalogEntry,
  EtsySeoMetadata,
  IllustrationResult,
  PresetCategory,
  StyleConcept,
  TAG_COUNT_REQUIRED,
  TAG_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  TrendResearchResult,
  enforceEtsySeoConstraints,
  formatSeoAsTsv,
  validateEtsySeo,
} from '../types/etsy';
import { downloadSvgAsPng } from '../utils/canvasExport';

interface WorkflowStudioProps {
  gasUrl: string;
  onOpenSettings: () => void;
  onRecordHistory: (entry: CatalogEntry) => void;
}

const PRESET_CATEGORIES: PresetCategory[] = [
  'Birthday Invitation',
  'Baby Shower Invitation',
  'Wedding Invitation',
  'Custom',
];

export function WorkflowStudio({
  gasUrl,
  onOpenSettings,
  onRecordHistory,
}: WorkflowStudioProps) {
  // Category & Ratio state
  const [presetCategory, setPresetCategory] = useState<PresetCategory>('Birthday Invitation');
  const [customCategory, setCustomCategory] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('5:7');

  // Agent 1 state
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchError, setResearchError] = useState<string | null>(null);
  const [research, setResearch] = useState<TrendResearchResult | null>(null);

  // Agent 2 state
  const [stylesLoading, setStylesLoading] = useState(false);
  const [stylesError, setStylesError] = useState<string | null>(null);
  const [styles, setStyles] = useState<StyleConcept[]>([]);
  const [selectedStyle, setSelectedStyle] = useState<StyleConcept | null>(null);

  // Agent 3 state
  const [illustrationLoading, setIllustrationLoading] = useState(false);
  const [illustrationError, setIllustrationError] = useState<string | null>(null);
  const [illustration, setIllustration] = useState<IllustrationResult | null>(null);
  const [downloadingPng, setDownloadingPng] = useState(false);

  // Agent 4 state
  const [seoLoading, setSeoLoading] = useState(false);
  const [seoError, setSeoError] = useState<string | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [altTextInput, setAltTextInput] = useState('');
  const [hasSeoData, setHasSeoData] = useState(false);

  // Google Sheets & TSV state
  const [pushingSheets, setPushingSheets] = useState(false);
  const [sheetsFeedback, setSheetsFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [tsvCopied, setTsvCopied] = useState(false);

  const activeCategory =
    presetCategory === 'Custom' ? customCategory.trim() : presetCategory;

  const parsedTags = tagsInput
    .split(',')
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  const currentSeo: EtsySeoMetadata = {
    title: titleInput,
    tags: parsedTags,
    altText: altTextInput,
  };

  const seoValidation = validateEtsySeo(currentSeo);

  // Run Agent 1 -> automatically trigger Agent 2
  const handleRunResearch = async () => {
    if (!activeCategory) {
      setResearchError('Masukkan nama kategori undangan kustom terlebih dahulu.');
      return;
    }

    setResearchLoading(true);
    setResearchError(null);
    setStylesError(null);
    setResearch(null);
    setStyles([]);
    setSelectedStyle(null);
    setIllustration(null);
    setHasSeoData(false);
    setSheetsFeedback(null);

    try {
      const res1 = await fetch('/api/agent/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: activeCategory }),
      });
      const data1 = await res1.json();
      if (!res1.ok) {
        throw new Error(data1.error || 'Agent 1 gagal melakukan riset tren.');
      }
      setResearch(data1);
      setResearchLoading(false);

      // Immediately invoke Agent 2
      setStylesLoading(true);
      const res2 = await fetch('/api/agent/styles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ research: data1 }),
      });
      const data2 = await res2.json();
      if (!res2.ok) {
        throw new Error(data2.error || 'Agent 2 gagal merumuskan konsep gaya.');
      }
      setStyles(data2.styles || []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses riset.';
      if (!research) {
        setResearchError(msg);
      } else {
        setStylesError(msg);
      }
    } finally {
      setResearchLoading(false);
      setStylesLoading(false);
    }
  };

  // Run Agent 3 for chosen style & ratio
  const handleGenerateIllustration = async (
    style: StyleConcept,
    ratioOverride?: AspectRatioOption
  ) => {
    const targetRatio = ratioOverride || aspectRatio;
    setSelectedStyle(style);
    setIllustrationLoading(true);
    setIllustrationError(null);
    setSheetsFeedback(null);

    try {
      const res = await fetch('/api/agent/illustrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: activeCategory,
          aspectRatio: targetRatio,
          style,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Agent 3 gagal menghasilkan ilustrasi undangan.');
      }
      setIllustration(data);
    } catch (err) {
      setIllustrationError(
        err instanceof Error ? err.message : 'Gagal menghasilkan desain undangan.'
      );
    } finally {
      setIllustrationLoading(false);
    }
  };

  const handleChangeRatio = (nextRatio: AspectRatioOption) => {
    setAspectRatio(nextRatio);
    if (selectedStyle && illustration && illustration.aspectRatio !== nextRatio) {
      handleGenerateIllustration(selectedStyle, nextRatio);
    }
  };

  const handleDownloadPng = async () => {
    if (!illustration?.svgMarkup) return;
    setDownloadingPng(true);
    try {
      await downloadSvgAsPng(
        illustration.svgMarkup,
        illustration.aspectRatio,
        `${activeCategory}-${selectedStyle?.styleName || 'design'}`
      );
    } catch (err) {
      setIllustrationError(
        err instanceof Error ? err.message : 'Gagal mengunduh file PNG.'
      );
    } finally {
      setDownloadingPng(false);
    }
  };

  // Run Agent 4 (SEO Listing Specialist)
  const handleGenerateSeo = async () => {
    if (!selectedStyle || !illustration) return;
    setSeoLoading(true);
    setSeoError(null);
    setSheetsFeedback(null);

    try {
      const res = await fetch('/api/agent/seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: activeCategory,
          aspectRatio: illustration.aspectRatio,
          style: selectedStyle,
          visualDescription: illustration.visualDescription,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Agent 4 gagal menyusun metadata SEO.');
      }

      const normalized = enforceEtsySeoConstraints(
        {
          title: data.title || '',
          tags: Array.isArray(data.tags) ? data.tags : [],
          altText: data.altText || '',
        },
        { category: activeCategory, styleName: selectedStyle.styleName }
      );

      setTitleInput(normalized.title);
      setTagsInput(normalized.tags.join(', '));
      setAltTextInput(normalized.altText);
      setHasSeoData(true);
    } catch (err) {
      setSeoError(
        err instanceof Error ? err.message : 'Gagal membuat metadata SEO Etsy.'
      );
    } finally {
      setSeoLoading(false);
    }
  };

  const handleAutoNormalizeSeo = () => {
    const normalized = enforceEtsySeoConstraints(currentSeo, {
      category: activeCategory || 'Digital Invitation',
      styleName: selectedStyle?.styleName || 'Minimalist',
    });
    setTitleInput(normalized.title);
    setTagsInput(normalized.tags.join(', '));
    setAltTextInput(normalized.altText);
  };

  const handlePushToSheets = async () => {
    if (!seoValidation.isAllValid) {
      setSheetsFeedback({
        type: 'error',
        text: 'Perbaiki batas karakter Title, 13 Tags (maks 20 kar/tag), atau Alt Text terlebih dahulu.',
      });
      return;
    }

    if (!gasUrl.trim()) {
      onOpenSettings();
      setSheetsFeedback({
        type: 'error',
        text: 'Masukkan dan simpan Google Apps Script Web App URL pada panel Pengaturan Sheets di atas.',
      });
      return;
    }

    setPushingSheets(true);
    setSheetsFeedback(null);

    const payload = {
      kategori: activeCategory,
      rasio: illustration?.aspectRatio || aspectRatio,
      gaya: selectedStyle?.styleName || 'Custom Style',
      title: titleInput.trim(),
      tags: parsedTags.join(', '),
      altText: altTextInput.trim(),
    };

    try {
      const res = await fetch('/api/sheets/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webAppUrl: gasUrl.trim(), payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengirim data ke Google Sheets.');
      }

      setSheetsFeedback({
        type: 'success',
        text: `${data.message || 'Data berhasil disimpan ke Google Sheets'}${
          data.rowNumber ? ` (Baris #${data.rowNumber} di sheet "${data.sheetName}")` : ''
        }.`,
      });

      onRecordHistory({
        id: `${Date.now()}`,
        createdAt: new Date().toISOString(),
        ...payload,
        syncedToSheets: true,
        sheetRow: typeof data.rowNumber === 'number' ? data.rowNumber : undefined,
      });
    } catch (err) {
      setSheetsFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengirim ke Google Sheets.',
      });
    } finally {
      setPushingSheets(false);
    }
  };

  const handleCopyTsv = async () => {
    const tsv = formatSeoAsTsv(currentSeo);
    try {
      await navigator.clipboard.writeText(tsv);
      setTsvCopied(true);
      setTimeout(() => setTsvCopied(false), 2500);

      if (seoValidation.isAllValid) {
        onRecordHistory({
          id: `${Date.now()}`,
          createdAt: new Date().toISOString(),
          kategori: activeCategory,
          rasio: illustration?.aspectRatio || aspectRatio,
          gaya: selectedStyle?.styleName || 'Custom Style',
          title: titleInput.trim(),
          tags: parsedTags.join(', '),
          altText: altTextInput.trim(),
          syncedToSheets: false,
        });
      }
    } catch {
      setSheetsFeedback({
        type: 'error',
        text: 'Gagal mengakses clipboard browser.',
      });
    }
  };

  return (
    <div className="space-y-8">
      {/* Studio Lead & Agent 1 Controls */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-blue-700">01. Etsy Trend Researcher</span>
              <span aria-hidden="true">·</span>
              <span>Google Search Grounding</span>
              <span aria-hidden="true">·</span>
              <span>Filter Ketat Hak Cipta</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Riset Tren Pasar &amp; Produksi Katalog Undangan Etsy
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Pilih kategori undangan untuk meneliti tren visual terlaris di Etsy secara langsung, menyaring potensi pelanggaran merek dagang, lalu menghasilkan desain dan listing SEO siap kirim ke Google Sheets.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRunResearch}
            disabled={researchLoading || stylesLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {researchLoading || stylesLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {researchLoading
                ? 'Meriset Tren Etsy...'
                : stylesLoading
                  ? 'Merumuskan Konsep...'
                  : 'Mulai Riset Tren Etsy'}
            </span>
          </button>
        </div>

        {/* Category Selector */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
          <div
            role="group"
            aria-label="Pilih kategori undangan"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {PRESET_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setPresetCategory(cat)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  presetCategory === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'Custom' ? 'Kategori Kustom' : cat}
              </button>
            ))}
          </div>

          {presetCategory === 'Custom' && (
            <input
              type="text"
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              placeholder="Contoh: Bridal Shower Botanical, Graduation Party..."
              className="flex-1 min-w-[240px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          )}
        </div>

        {researchError && (
          <div className="flex items-center gap-2 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{researchError}</span>
          </div>
        )}

        {/* Agent 1 Output */}
        {research && (
          <div className="pt-5 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Ringkasan Pasar: {research.category}
                  </h2>
                  {research.etsyApiUsed && (
                    <span className="text-xs text-blue-700 font-medium">
                      · Diperkuat Etsy Open API v3 ({research.etsyListingCount} listing aktif)
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {research.marketSummary}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-800 mb-2">
                    Tren Visual Terlaris
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {research.topVisualTrends.map((trend, i) => (
                      <li key={i} className="leading-relaxed">
                        {i + 1}. {trend}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-800 mb-2">
                    Motif Bebas Hak Cipta
                  </h3>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {research.popularMotifs.join(' · ')}
                  </p>
                  <h3 className="text-xs font-semibold text-slate-800 mt-4 mb-1.5">
                    Kata Kunci Pembeli Etsy
                  </h3>
                  <p className="text-xs font-mono text-slate-600 leading-relaxed">
                    {research.buyerIntentKeywords.join(' · ')}
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 space-y-4 lg:border-l lg:border-slate-200 lg:pl-6">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Filter Hak Cipta &amp; Trademark Aktif</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {research.copyrightClearanceNote}
                </p>
                {research.filteredOutExamples.length > 0 && (
                  <p className="text-xs text-slate-500 pt-1">
                    Disaring keluar: {research.filteredOutExamples.join(', ')}
                  </p>
                )}
              </div>

              {research.sources.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-1.5">
                  <h3 className="text-xs font-semibold text-slate-800">
                    Sumber Grounding Web
                  </h3>
                  <ul className="space-y-1">
                    {research.sources.map((src, idx) => (
                      <li key={idx}>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline max-w-full truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{src.title || src.url}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Agent 2: Art Director & Visual Analyst */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-blue-700">02. Art Director &amp; Visual Analyst</span>
              <span aria-hidden="true">·</span>
              <span>3 Opsi Konsep Gaya Komersial</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              Pilih Konsep Gaya Desain Undangan
            </h2>
          </div>
        </div>

        {stylesError && (
          <div className="flex items-center gap-2 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{stylesError}</span>
          </div>
        )}

        {stylesLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 animate-pulse"
              >
                <div className="h-5 bg-slate-200 rounded w-2/3" />
                <div className="h-12 bg-slate-100 rounded" />
                <div className="flex gap-2">
                  {[1, 2, 3, 4].map((c) => (
                    <div key={c} className="w-8 h-8 bg-slate-200 rounded" />
                  ))}
                </div>
                <div className="h-9 bg-slate-200 rounded-lg" />
              </div>
            ))}
          </div>
        ) : styles.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {styles.map((style, index) => {
              const isSelected = selectedStyle?.id === style.id;
              return (
                <article
                  key={style.id}
                  className={`bg-white rounded-xl p-6 flex flex-col justify-between gap-5 transition-colors ${
                    isSelected
                      ? 'border-2 border-blue-700'
                      : 'border border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="text-xs font-mono text-slate-500">
                        Opsi 0{index + 1} · {style.typographyDirection}
                      </div>
                      <h3 className="text-base font-bold text-slate-900">
                        {style.styleName}
                      </h3>
                    </div>

                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-slate-700">
                        Alasan Potensi Laris
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {style.sellingPotentialReason}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-slate-700">
                        Palet Warna
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {style.colorPalette.map((hex) => (
                          <div key={hex} className="flex items-center gap-1.5">
                            <span
                              className="w-5 h-5 rounded border border-slate-200 shrink-0"
                              style={{ backgroundColor: hex }}
                              aria-hidden="true"
                            />
                            <span className="text-[11px] font-mono text-slate-600 tabular-nums">
                              {hex}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="text-xs text-slate-500 leading-relaxed">
                      Elemen: {style.visualElements.join(' · ')}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleGenerateIllustration(style)}
                    disabled={illustrationLoading}
                    className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-blue-700 text-white hover:bg-blue-800'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    } disabled:opacity-50`}
                  >
                    {illustrationLoading && isSelected ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {illustrationLoading && isSelected
                        ? 'Menggambar Undangan...'
                        : 'Buat Gambar Gaya Ini'}
                    </span>
                  </button>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Jalankan Agent 1 di atas untuk menampilkan 3 rekomendasi konsep gaya desain dari Art Director.
          </div>
        )}
      </section>

      {/* Agent 3 & Agent 4 Studio Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Agent 3: Senior Invitation Illustrator */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-medium text-blue-700">03. Senior Illustrator</span>
                <span aria-hidden="true">·</span>
                <span>
                  {aspectRatio === '5:7' ? '1500×2100 px' : '1080×1920 px'}
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                Desain Undangan Etsy
              </h2>
            </div>

            {/* Ratio Switch */}
            <div
              role="group"
              aria-label="Pilih rasio aspek desain"
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                onClick={() => handleChangeRatio('5:7')}
                disabled={illustrationLoading}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  aspectRatio === '5:7'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                5:7 Cetak
              </button>
              <button
                type="button"
                onClick={() => handleChangeRatio('9:16')}
                disabled={illustrationLoading}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  aspectRatio === '9:16'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                9:16 Story
              </button>
            </div>
          </div>

          {illustrationError && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{illustrationError}</span>
            </div>
          )}

          {/* Artwork Preview Frame */}
          <div className="bg-slate-100 border border-slate-200 rounded-lg p-6 flex items-center justify-center min-h-[420px]">
            {illustrationLoading ? (
              <div className="flex flex-col items-center gap-3 text-slate-600">
                <Loader2 className="w-6 h-6 animate-spin text-blue-700" aria-hidden="true" />
                <span className="text-xs font-medium">
                  Menyusun ilustrasi {aspectRatio} untuk {selectedStyle?.styleName}...
                </span>
              </div>
            ) : illustration?.svgMarkup ? (
              <div
                className={`w-full max-w-[340px] bg-white shadow-md border border-slate-200 overflow-hidden ${
                  illustration.aspectRatio === '5:7' ? 'aspect-[5/7]' : 'aspect-[9/16]'
                }`}
              >
                <img
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(illustration.svgMarkup)}`}
                  alt={illustration.designHeadline || 'Pratinjau ilustrasi undangan Etsy'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain block"
                />
              </div>
            ) : (
              <div className="text-center space-y-1.5 max-w-xs">
                <p className="text-sm font-medium text-slate-700">
                  Kanvas Pratinjau Siap
                </p>
                <p className="text-xs text-slate-500">
                  Pilih salah satu konsep gaya dari Agent 2 dan klik &ldquo;Buat Gambar Gaya Ini&rdquo;.
                </p>
              </div>
            )}
          </div>

          {/* Illustrator Actions */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={!illustration || illustrationLoading || downloadingPng}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              {downloadingPng ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Download PNG</span>
            </button>

            {selectedStyle && illustration && (
              <button
                type="button"
                onClick={() => handleGenerateIllustration(selectedStyle)}
                disabled={illustrationLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Variasi Ulang</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleGenerateSeo}
              disabled={!illustration || illustrationLoading || seoLoading}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              {seoLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {seoLoading ? 'Menyusun SEO...' : 'Buat SEO & Kirim ke Sheets'}
              </span>
            </button>
          </div>
        </div>

        {/* Agent 4: Etsy SEO & Listing Specialist + Google Sheets Sync */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-medium text-blue-700">04. Etsy SEO &amp; Listing Specialist</span>
                <span aria-hidden="true">·</span>
                <span>Validasi Ketat &amp; Ekspor Google Sheets</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                Metadata Listing Etsy Tervalidasi
              </h2>
            </div>

            {hasSeoData && (
              <button
                type="button"
                onClick={handleAutoNormalizeSeo}
                className="text-xs font-medium text-blue-700 hover:text-blue-800 underline underline-offset-2 whitespace-nowrap shrink-0"
              >
                Normalisasi Batas Otomatis
              </button>
            )}
          </div>

          {seoError && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{seoError}</span>
            </div>
          )}

          <div className="space-y-4">
            {/* Title */}
            <div>
              <div className="flex items-center justify-between gap-4 mb-1.5">
                <label htmlFor="etsy-title" className="text-xs font-semibold text-slate-800">
                  Etsy Title (Maksimal 130 karakter)
                </label>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    seoValidation.titleLen === 0
                      ? 'text-slate-500'
                      : seoValidation.isTitleValid
                        ? 'text-emerald-700'
                        : 'text-red-700 font-semibold'
                  }`}
                >
                  {seoValidation.titleLen}/{TITLE_MAX_LENGTH}
                  {seoValidation.titleLen > TITLE_MAX_LENGTH ? ' · Melebihi batas' : ''}
                </span>
              </div>
              <textarea
                id="etsy-title"
                rows={2}
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Judul listing Etsy akan muncul di sini setelah Agent 4 dijalankan..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {/* Tags */}
            <div>
              <div className="flex items-center justify-between gap-4 mb-1.5">
                <label htmlFor="etsy-tags" className="text-xs font-semibold text-slate-800">
                  Etsy Tags (Tepat 13 tag dipisah koma, maks 20 kar/tag)
                </label>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    parsedTags.length === 0
                      ? 'text-slate-500'
                      : seoValidation.isTagsValid
                        ? 'text-emerald-700'
                        : 'text-red-700 font-semibold'
                  }`}
                >
                  {seoValidation.tagCount}/{TAG_COUNT_REQUIRED} tag
                  {seoValidation.overLengthTags.length > 0
                    ? ` · ${seoValidation.overLengthTags.length} tag > 20 kar`
                    : seoValidation.duplicateTags
                      ? ' · Ada tag duplikat'
                      : ''}
                </span>
              </div>
              <textarea
                id="etsy-tags"
                rows={3}
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="13 tagar dipisahkan koma akan muncul di sini..."
                className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />

              {parsedTags.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1">
                  {parsedTags.map((tag, i) => {
                    const tooLong = tag.length > TAG_MAX_LENGTH;
                    return (
                      <div
                        key={`${tag}-${i}`}
                        className={`flex items-center justify-between text-[11px] font-mono tabular-nums ${
                          tooLong ? 'text-red-700 font-semibold' : 'text-slate-600'
                        }`}
                      >
                        <span className="truncate pr-2">
                          {i + 1}. {tag}
                        </span>
                        <span className="shrink-0">
                          {tag.length}/{TAG_MAX_LENGTH}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Alt Text */}
            <div>
              <div className="flex items-center justify-between gap-4 mb-1.5">
                <label htmlFor="etsy-alt" className="text-xs font-semibold text-slate-800">
                  Alt Text Gambar (Maksimal 250 karakter)
                </label>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    seoValidation.altLen === 0
                      ? 'text-slate-500'
                      : seoValidation.isAltValid
                        ? 'text-emerald-700'
                        : 'text-red-700 font-semibold'
                  }`}
                >
                  {seoValidation.altLen}/{ALT_TEXT_MAX_LENGTH}
                  {seoValidation.altLen > ALT_TEXT_MAX_LENGTH ? ' · Melebihi batas' : ''}
                </span>
              </div>
              <textarea
                id="etsy-alt"
                rows={3}
                value={altTextInput}
                onChange={(e) => setAltTextInput(e.target.value)}
                placeholder="Deskripsi visual produk untuk aksesibilitas dan SEO gambar Etsy..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Primary Google Sheets Action + Backup TSV */}
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handlePushToSheets}
              disabled={pushingSheets || !seoValidation.isAllValid}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              {pushingSheets ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {pushingSheets
                  ? 'Mengirim ke Sheets...'
                  : 'Kirim Langsung ke Google Sheets'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleCopyTsv}
              disabled={!titleInput && !tagsInput && !altTextInput}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              {tsvCopied ? (
                <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{tsvCopied ? 'TSV Disalin' : 'Copy Format TSV'}</span>
            </button>
          </div>

          {sheetsFeedback && (
            <div
              className={`flex items-center gap-2 p-3.5 rounded-lg border text-xs ${
                sheetsFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {sheetsFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{sheetsFeedback.text}</span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
