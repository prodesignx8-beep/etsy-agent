import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  AspectRatioOption,
  EtsySeoMetadata,
  StyleConcept,
  TrendResearchResult,
  enforceEtsySeoConstraints,
} from './src/types/etsy.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MODEL_TEXT = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY belum dikonfigurasi pada environment server. Silakan periksa Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function handleGeminiError(err: unknown, res: Response) {
  console.error('Gemini API error:', err);
  const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada Gemini API.';

  if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
    return res.status(401).json({
      error: 'API key Gemini tidak valid atau belum memiliki izin. Periksa Settings > Secrets.',
    });
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return res.status(429).json({
      error: 'Batas kuota Gemini API tercapai sementara. Coba lagi dalam beberapa saat.',
    });
  }
  return res.status(500).json({ error: message });
}

function sanitizeSvgMarkup(rawSvg: string, width: number, height: number): string {
  let svg = (rawSvg || '').trim();
  const svgStart = svg.indexOf('<svg');
  const svgEnd = svg.lastIndexOf('</svg>');
  if (svgStart !== -1 && svgEnd !== -1) {
    svg = svg.slice(svgStart, svgEnd + 6);
  } else {
    throw new Error('Output SVG ilustrasi tidak valid. Silakan coba generate ulang.');
  }

  // Remove any script tags, event handlers, or external http references
  svg = svg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '');

  // Ensure proper xmlns and viewBox attributes
  if (!/xmlns=/.test(svg.slice(0, 180))) {
    svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox=/.test(svg.slice(0, 220))) {
    svg = svg.replace('<svg', `<svg viewBox="0 0 ${width} ${height}"`);
  }
  return svg;
}

function validateAppsScriptUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Format Google Apps Script Web App URL tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Google Apps Script URL harus menggunakan HTTPS.');
  }
  if (
    parsed.hostname !== 'script.google.com' &&
    parsed.hostname !== 'script.googleusercontent.com'
  ) {
    throw new Error(
      'URL harus berasal dari domain resmi Google Apps Script (script.google.com).'
    );
  }
  return parsed;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Agent 1: Etsy Trend Researcher (with Google Search Grounding + Optional Etsy Open API v3 + Copyright Filter)
  app.post('/api/agent/research', async (req: Request, res: Response) => {
    try {
      const category = String(req.body?.category || '').trim();
      if (!category) {
        return res.status(400).json({ error: 'Kategori undangan wajib diisi.' });
      }

      const ai = getGeminiClient();

      // Optional live Etsy Open API v3 enrichment if ETSY_API_KEY is configured in server Secrets
      let etsyApiUsed = false;
      let etsyListingCount = 0;
      let etsyContextText = '';
      const etsyApiKey = process.env.ETSY_API_KEY?.trim();

      if (etsyApiKey && etsyApiKey !== 'MY_ETSY_KEYSTRING') {
        try {
          const etsyUrl = new URL('https://openapi.etsy.com/v3/application/listings/active');
          etsyUrl.searchParams.set('keywords', `${category} digital download`);
          etsyUrl.searchParams.set('limit', '10');
          etsyUrl.searchParams.set('sort_on', 'score');

          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 6000);
          const etsyRes = await fetch(etsyUrl.toString(), {
            headers: { 'x-api-key': etsyApiKey },
            signal: controller.signal,
          });
          clearTimeout(timer);

          if (etsyRes.ok) {
            const etsyData = (await etsyRes.json()) as {
              results?: Array<{ title?: string; tags?: string[]; num_favorers?: number }>;
            };
            const listings = etsyData.results ?? [];
            if (listings.length > 0) {
              etsyApiUsed = true;
              etsyListingCount = listings.length;
              const summaryLines = listings.slice(0, 8).map((item, idx) => {
                const safeTitle = String(item.title || '').slice(0, 140);
                const safeTags = Array.isArray(item.tags) ? item.tags.slice(0, 6).join(', ') : '';
                return `${idx + 1}. "${safeTitle}" (favorit: ${item.num_favorers ?? 0}; tags: ${safeTags})`;
              });
              etsyContextText = `\n\nData Listing Aktif Langsung dari Etsy Open API v3:\n${summaryLines.join('\n')}`;
            }
          }
        } catch (etsyErr) {
          console.warn('Etsy Open API v3 fallback ke Google Search Grounding:', etsyErr);
        }
      }

      const interaction = await ai.interactions.create({
        model: MODEL_TEXT,
        system_instruction: `Anda adalah Agent 1: Etsy Trend Researcher (Periset Pasar Undangan Digital Etsy).
Tugas Anda:
1. Gunakan Google Search untuk meneliti tren desain undangan digital yang sedang laris di Etsy untuk kategori yang diminta (tahun 2025-2026).
2. FILTER KETAT HAK CIPTA & MEREK DAGANG: Saring dan BUANG semua tren yang mengandung karakter kartun/film berhak cipta, merek dagang terdaftar (trademark), nama selebriti, atau IP berlisensi (misalnya Disney, Pixar, Barbie, Marvel, Sanrio/Hello Kitty, Bluey, Pokemon, Harry Potter, Taylor Swift, dll). Hanya rekomendasikan tema artistik original yang 100% aman dijual di Etsy.
3. Berikan output terstruktur dalam Bahasa Indonesia untuk ringkasan pasar, namun buyerIntentKeywords wajib dalam Bahasa Inggris sesuai pencarian pembeli Etsy.`,
        input: `Lakukan riset tren pasar Etsy terkini untuk kategori undangan: "${category}". Identifikasi estetika visual terlaris, motif desain populer yang bebas hak cipta, kata kunci pencarian pembeli Etsy, dan contoh IP/merek berhak cipta yang sengaja disaring keluar.${etsyContextText}`,
        tools: [{ type: 'google_search' }],
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              marketSummary: {
                type: 'string',
                description: 'Ringkasan tren pasar Etsy saat ini untuk kategori ini dalam Bahasa Indonesia (2-3 kalimat padat).',
              },
              topVisualTrends: {
                type: 'array',
                items: { type: 'string' },
                description: '4 sampai 5 tren gaya visual terlaris di Etsy yang aman secara hukum.',
              },
              popularMotifs: {
                type: 'array',
                items: { type: 'string' },
                description: '5 sampai 6 motif elemen desain original yang populer.',
              },
              buyerIntentKeywords: {
                type: 'array',
                items: { type: 'string' },
                description: '6 sampai 8 kata kunci pencarian pembeli Etsy dalam Bahasa Inggris.',
              },
              copyrightClearanceNote: {
                type: 'string',
                description: 'Catatan verifikasi bahwa seluruh hasil riset bebas merek dagang dan hak cipta.',
              },
              filteredOutExamples: {
                type: 'array',
                items: { type: 'string' },
                description: '3 sampai 4 contoh tema berhak cipta/merek dagang yang disaring keluar agar aman di Etsy.',
              },
            },
            required: [
              'marketSummary',
              'topVisualTrends',
              'popularMotifs',
              'buyerIntentKeywords',
              'copyrightClearanceNote',
              'filteredOutExamples',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Agent 1 tidak mengembalikan hasil riset.');
      }

      const parsed = JSON.parse(rawText);

      // Extract grounded web citations
      const sourcesMap = new Map<string, { url: string; title?: string }>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url && !sourcesMap.has(ann.url)) {
                  sourcesMap.set(ann.url, { url: ann.url, title: ann.title });
                }
              }
            }
          }
        }
      }

      const result: TrendResearchResult = {
        category,
        marketSummary: parsed.marketSummary,
        topVisualTrends: parsed.topVisualTrends || [],
        popularMotifs: parsed.popularMotifs || [],
        buyerIntentKeywords: parsed.buyerIntentKeywords || [],
        copyrightClearanceNote: parsed.copyrightClearanceNote,
        filteredOutExamples: parsed.filteredOutExamples || [],
        sources: Array.from(sourcesMap.values()).slice(0, 6),
        etsyApiUsed,
        etsyListingCount,
      };

      return res.json(result);
    } catch (err) {
      return handleGeminiError(err, res);
    }
  });

  // Agent 2: Art Director & Visual Analyst (3 Style Concept Variations)
  app.post('/api/agent/styles', async (req: Request, res: Response) => {
    try {
      const research = req.body?.research as TrendResearchResult | undefined;
      if (!research || !research.category) {
        return res.status(400).json({ error: 'Data riset Agent 1 diperlukan.' });
      }

      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: MODEL_TEXT,
        system_instruction: `Anda adalah Agent 2: Art Director & Visual Analyst untuk produk undangan digital Etsy.
Berdasarkan hasil riset pasar Agent 1, rumuskan TEPAT 3 Opsi Konsep Gaya (Style Variations) yang berbeda secara visual namun masih satu kategori dan berpotensi tinggi laris di Etsy.
Pastikan seluruh konsep 100% original tanpa elemen merek dagang atau karakter berhak cipta.
Setiap konsep wajib memiliki 4-5 kode warna hex yang harmonis (contoh: #F9F5F0, #2D3A3A, #C9A96E, #7A8B7B).`,
        input: `Kategori: ${research.category}
Ringkasan Tren: ${research.marketSummary}
Tren Visual: ${research.topVisualTrends.join(', ')}
Motif Populer: ${research.popularMotifs.join(', ')}
Kata Kunci Pembeli: ${research.buyerIntentKeywords.join(', ')}

Rumuskan 3 opsi konsep gaya desain undangan yang berbeda (misal: satu gaya editorial minimalis, satu gaya ilustrasi artistik organik, satu gaya elegan bertekstur modern).`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              styles: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    styleName: {
                      type: 'string',
                      description: 'Nama konsep gaya yang menarik dalam Bahasa Indonesia/Inggris.',
                    },
                    sellingPotentialReason: {
                      type: 'string',
                      description: 'Alasan kuat mengapa gaya ini berpotensi laris di Etsy (2 kalimat, Bahasa Indonesia).',
                    },
                    colorPalette: {
                      type: 'array',
                      items: { type: 'string' },
                      description: '4 sampai 5 kode warna hex valid (#RRGGBB).',
                    },
                    typographyDirection: {
                      type: 'string',
                      description: 'Arahan pasangan tipografi untuk desain undangan.',
                    },
                    visualElements: {
                      type: 'array',
                      items: { type: 'string' },
                      description: '3 sampai 4 elemen visual utama pada undangan.',
                    },
                    compositionPrompt: {
                      type: 'string',
                      description: 'Brief komposisi artistik detail untuk Agent 3 Illustrator.',
                    },
                  },
                  required: [
                    'id',
                    'styleName',
                    'sellingPotentialReason',
                    'colorPalette',
                    'typographyDirection',
                    'visualElements',
                    'compositionPrompt',
                  ],
                },
              },
            },
            required: ['styles'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Agent 2 tidak mengembalikan konsep gaya.');
      }
      const parsed = JSON.parse(rawText) as { styles: StyleConcept[] };
      const styles = (parsed.styles || []).slice(0, 3).map((s, idx) => ({
        ...s,
        id: s.id || `style-${idx + 1}`,
        colorPalette: (s.colorPalette || []).slice(0, 5),
      }));

      return res.json({ styles });
    } catch (err) {
      return handleGeminiError(err, res);
    }
  });

  // Agent 3: Senior Invitation Illustrator (Vector Artwork SVG -> High-Res PNG)
  app.post('/api/agent/illustrate', async (req: Request, res: Response) => {
    try {
      const category = String(req.body?.category || '').trim();
      const aspectRatio = (req.body?.aspectRatio === '9:16' ? '9:16' : '5:7') as AspectRatioOption;
      const style = req.body?.style as StyleConcept | undefined;

      if (!category || !style) {
        return res.status(400).json({ error: 'Kategori dan konsep gaya Agent 2 diperlukan.' });
      }

      const width = aspectRatio === '5:7' ? 1000 : 1080;
      const height = aspectRatio === '5:7' ? 1400 : 1920;

      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: MODEL_TEXT,
        system_instruction: `Anda adalah Agent 3: Senior Invitation Illustrator & Stationery Designer kelas dunia untuk produk digital Etsy.
Tugas Anda adalah merancang karya ilustrasi undangan dalam format SVG mandiri berkualitas galeri cetak (print-ready vector illustration).

ATURAN KETAT SVG:
1. Dimensi root wajib: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">.
2. Buat komposisi berlapis yang kaya, detail, dan artistik:
   - Latar belakang kertas premium menggunakan <defs> linearGradient / radialGradient dan bentuk halus (soft wash/organic arches/double hairline frames) sesuai palet warna yang diberikan.
   - Ilustrasi vektor dekoratif yang detail & presisi (misalnya dedaunan botani, kelopak bunga, lengkungan arsitektural, pita, bintang/bulan, confetti halus, ornamen garis halus) ditempatkan secara simetris atau asimetris editorial di bagian tepi/sudut/mahkota atas & bawah sehingga area tengah tetap bersih terbaca.
   - Tata letak tipografi undangan contoh yang elegan & realistis dalam Bahasa Inggris (karena target pembeli Etsy global) menggunakan font sistem yang terjamin render sempurna saat diekspor ke PNG: 'Georgia, serif', 'Palatino Linotype, serif', 'Trebuchet MS, sans-serif', 'Arial, sans-serif'.
   - Pastikan semua teks berada di dalam batas aman (padding minimal 120px dari tepi) dan memiliki kontras baca tinggi terhadap latar.
3. DILARANG KERAS menggunakan <script>, <foreignObject>, external image/href URL, atau atribut event handler.`,
        input: `Buat desain undangan Etsy berkualitas tinggi:
- Kategori: ${category}
- Rasio Aspek: ${aspectRatio} (viewBox 0 0 ${width} ${height})
- Nama Gaya: ${style.styleName}
- Palet Warna: ${style.colorPalette.join(', ')}
- Arahan Tipografi: ${style.typographyDirection}
- Elemen Visual: ${style.visualElements.join(', ')}
- Brief Komposisi: ${style.compositionPrompt}

Pastikan ilustrasi terlihat seperti kartu undangan siap jual di toko Etsy terlaris dengan detail ornamen yang halus, seimbang, dan bebas hak cipta.`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              svgMarkup: {
                type: 'string',
                description: `Kode SVG lengkap dari <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" ...> hingga </svg>.`,
              },
              designHeadline: {
                type: 'string',
                description: 'Judul utama yang ditampilkan di dalam kartu undangan.',
              },
              subHeadline: {
                type: 'string',
                description: 'Sub-judul atau detail acara pada kartu undangan.',
              },
              visualDescription: {
                type: 'string',
                description: 'Deskripsi visual lengkap dalam Bahasa Inggris mengenai warna, motif, bingkai, dan tata letak ilustrasi untuk kebutuhan Alt Text SEO.',
              },
            },
            required: ['svgMarkup', 'designHeadline', 'subHeadline', 'visualDescription'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Agent 3 tidak mengembalikan ilustrasi SVG.');
      }

      const parsed = JSON.parse(rawText);
      const cleanSvg = sanitizeSvgMarkup(parsed.svgMarkup, width, height);

      return res.json({
        aspectRatio,
        width,
        height,
        svgMarkup: cleanSvg,
        designHeadline: parsed.designHeadline || category,
        subHeadline: parsed.subHeadline || style.styleName,
        visualDescription: parsed.visualDescription || style.compositionPrompt,
      });
    } catch (err) {
      return handleGeminiError(err, res);
    }
  });

  // Agent 4: Etsy SEO & Listing Specialist (Strict Title <=130, 13 Tags <=20, Alt <=250)
  app.post('/api/agent/seo', async (req: Request, res: Response) => {
    try {
      const category = String(req.body?.category || '').trim();
      const aspectRatio = (req.body?.aspectRatio === '9:16' ? '9:16' : '5:7') as AspectRatioOption;
      const style = req.body?.style as StyleConcept | undefined;
      const visualDescription = String(req.body?.visualDescription || '').trim();

      if (!category || !style) {
        return res.status(400).json({ error: 'Data desain diperlukan untuk membuat SEO.' });
      }

      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: MODEL_TEXT,
        system_instruction: `Anda adalah Agent 4: Etsy SEO & Listing Specialist berpengalaman.
Hasilkan metadata listing Etsy dalam Bahasa Inggris dengan aturan ketat berikut:
1. title: Judul produk Etsy yang sangat relevan untuk pembeli, MAKSIMAL 130 karakter (usahakan antara 105-128 karakter, tanpa emoji, tanpa kata berhak cipta).
2. tags: Array berisi TEPAT 13 tagar pencarian Etsy. Setiap tag WAJIB MAKSIMAL 20 karakter (termasuk spasi), tanpa koma di dalam tag, huruf kecil, unik satu sama lain, dan bernilai pencarian tinggi.
3. altText: Deskripsi aksesibilitas & SEO visual gambar produk, MAKSIMAL 250 karakter (usahakan 180-240 karakter).`,
        input: `Buat metadata SEO Etsy untuk desain undangan berikut:
- Kategori: ${category}
- Format/Rasio: ${aspectRatio === '5:7' ? '5x7 Printable & Digital Invitation Card' : '9:16 Mobile Evite & Digital Story Invitation'}
- Nama Gaya: ${style.styleName}
- Palet Warna: ${style.colorPalette.join(', ')}
- Deskripsi Visual: ${visualDescription}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              tags: {
                type: 'array',
                items: { type: 'string' },
              },
              altText: { type: 'string' },
            },
            required: ['title', 'tags', 'altText'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Agent 4 tidak mengembalikan metadata SEO.');
      }

      const parsed = JSON.parse(rawText);
      const enforced: EtsySeoMetadata = enforceEtsySeoConstraints(
        {
          title: String(parsed.title || ''),
          tags: Array.isArray(parsed.tags) ? parsed.tags.map(String) : [],
          altText: String(parsed.altText || ''),
        },
        { category, styleName: style.styleName }
      );

      return res.json(enforced);
    } catch (err) {
      return handleGeminiError(err, res);
    }
  });

  // Google Sheets Apps Script Proxy (avoids browser CORS preflight issues)
  app.post('/api/sheets/test', async (req: Request, res: Response) => {
    try {
      const webAppUrl = String(req.body?.webAppUrl || '').trim();
      const validUrl = validateAppsScriptUrl(webAppUrl);

      const gasRes = await fetch(validUrl.toString(), {
        method: 'GET',
        redirect: 'follow',
      });

      const text = await gasRes.text();
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(text);
      } catch {
        return res.status(502).json({
          error:
            'Respons Google Apps Script bukan JSON valid. Pastikan Web App di-deploy dengan akses "Anyone" dan kode Code.gs sudah benar.',
        });
      }

      if (!gasRes.ok || data.status === 'error') {
        return res.status(400).json({
          error: String(data.message || 'Gagal memverifikasi Google Apps Script Web App.'),
        });
      }

      return res.json(data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal menghubungi Google Apps Script.';
      return res.status(400).json({ error: message });
    }
  });

  app.post('/api/sheets/push', async (req: Request, res: Response) => {
    try {
      const webAppUrl = String(req.body?.webAppUrl || '').trim();
      const validUrl = validateAppsScriptUrl(webAppUrl);

      const payload = req.body?.payload;
      if (!payload || typeof payload !== 'object') {
        return res.status(400).json({ error: 'Payload data untuk Google Sheets tidak lengkap.' });
      }

      const gasPayload = {
        kategori: String(payload.kategori || '').trim(),
        rasio: String(payload.rasio || '').trim(),
        gaya: String(payload.gaya || '').trim(),
        title: String(payload.title || '').trim().slice(0, 130),
        tags: String(payload.tags || '').trim(),
        altText: String(payload.altText || '').trim().slice(0, 250),
      };

      const gasRes = await fetch(validUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(gasPayload),
        redirect: 'follow',
      });

      const text = await gasRes.text();
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(text);
      } catch {
        return res.status(502).json({
          error:
            'Google Apps Script tidak mengembalikan JSON. Pastikan Anda melakukan "New deployment" (bukan URL /dev) dengan akses "Anyone".',
        });
      }

      if (!gasRes.ok || data.status === 'error') {
        return res.status(400).json({
          error: String(data.message || 'Gagal menyimpan data ke Google Sheets.'),
        });
      }

      return res.json(data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal mengirim data ke Google Sheets.';
      return res.status(400).json({ error: message });
    }
  });

  // Vite Dev Middleware or Static Dist
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Atelier Katalog server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
