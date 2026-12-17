export type PresetCategory =
  | 'Birthday Invitation'
  | 'Baby Shower Invitation'
  | 'Wedding Invitation'
  | 'Custom';

export type AspectRatioOption = '5:7' | '9:16';

export interface GroundingSource {
  title?: string;
  url: string;
}

export interface TrendResearchResult {
  category: string;
  marketSummary: string;
  topVisualTrends: string[];
  popularMotifs: string[];
  buyerIntentKeywords: string[];
  copyrightClearanceNote: string;
  filteredOutExamples: string[];
  sources: GroundingSource[];
  etsyApiUsed?: boolean;
  etsyListingCount?: number;
}

export interface StyleConcept {
  id: string;
  styleName: string;
  sellingPotentialReason: string;
  colorPalette: string[];
  typographyDirection: string;
  visualElements: string[];
  compositionPrompt: string;
}

export interface IllustrationResult {
  aspectRatio: AspectRatioOption;
  width: number;
  height: number;
  svgMarkup: string;
  designHeadline: string;
  subHeadline: string;
  visualDescription: string;
}

export interface EtsySeoMetadata {
  title: string;
  tags: string[];
  altText: string;
}

export interface CatalogEntry {
  id: string;
  createdAt: string;
  kategori: string;
  rasio: AspectRatioOption;
  gaya: string;
  title: string;
  tags: string;
  altText: string;
  syncedToSheets: boolean;
  sheetRow?: number;
}

export const TITLE_MAX_LENGTH = 130;
export const TAG_COUNT_REQUIRED = 13;
export const TAG_MAX_LENGTH = 20;
export const ALT_TEXT_MAX_LENGTH = 250;

/**
 * Normalizes a single Etsy tag to comply with Etsy's strict 20-character limit
 * and clean character rules.
 */
export function normalizeEtsyTag(raw: string): string {
  const cleaned = raw
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (cleaned.length <= TAG_MAX_LENGTH) {
    return cleaned;
  }

  const sliced = cleaned.slice(0, TAG_MAX_LENGTH);
  const lastSpace = sliced.lastIndexOf(' ');
  if (lastSpace >= 8) {
    return sliced.slice(0, lastSpace).trim();
  }
  return sliced.trim();
}

/**
 * Trims text cleanly at a word boundary without exceeding maxLen.
 */
export function clampAtWordBoundary(text: string, maxLen: number): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;
  const sliced = normalized.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  if (lastSpace > Math.floor(maxLen * 0.6)) {
    return sliced.slice(0, lastSpace).trim();
  }
  return sliced.trim();
}

/**
 * Enforces all Etsy SEO constraints deterministically:
 * - Title <= 130 chars
 * - Exactly 13 unique tags, each <= 20 chars
 * - Alt Text <= 250 chars
 */
export function enforceEtsySeoConstraints(
  input: { title: string; tags: string[]; altText: string },
  fallbackContext: { category: string; styleName: string }
): EtsySeoMetadata {
  const title = clampAtWordBoundary(input.title || '', TITLE_MAX_LENGTH);
  const altText = clampAtWordBoundary(input.altText || '', ALT_TEXT_MAX_LENGTH);

  const seen = new Set<string>();
  const validTags: string[] = [];

  for (const raw of input.tags || []) {
    const tag = normalizeEtsyTag(raw);
    if (tag && tag.length <= TAG_MAX_LENGTH && !seen.has(tag)) {
      seen.add(tag);
      validTags.push(tag);
    }
    if (validTags.length === TAG_COUNT_REQUIRED) break;
  }

  const fallbackPool = [
    'digital invitation',
    'printable invite',
    'editable template',
    'instant download',
    'party invitation',
    'minimalist invite',
    'modern stationery',
    'custom invitation',
    'event invite card',
    'printable card',
    'aesthetic invite',
    'digital evite',
    'botanical invite',
    'luxury invitation',
    'party stationery',
    fallbackContext.category.toLowerCase(),
    fallbackContext.styleName.toLowerCase(),
  ];

  for (const candidate of fallbackPool) {
    if (validTags.length >= TAG_COUNT_REQUIRED) break;
    const tag = normalizeEtsyTag(candidate);
    if (tag && tag.length <= TAG_MAX_LENGTH && !seen.has(tag)) {
      seen.add(tag);
      validTags.push(tag);
    }
  }

  let padIndex = 1;
  while (validTags.length < TAG_COUNT_REQUIRED) {
    const padTag = normalizeEtsyTag(`invite style ${padIndex}`);
    if (!seen.has(padTag)) {
      seen.add(padTag);
      validTags.push(padTag);
    }
    padIndex += 1;
  }

  return {
    title,
    tags: validTags.slice(0, TAG_COUNT_REQUIRED),
    altText,
  };
}

export function validateEtsySeo(seo: EtsySeoMetadata) {
  const titleLen = seo.title.length;
  const altLen = seo.altText.length;
  const tagCount = seo.tags.length;
  const overLengthTags = seo.tags.filter((t) => t.trim().length === 0 || t.length > TAG_MAX_LENGTH);
  const duplicateTags = new Set(seo.tags.map((t) => t.toLowerCase().trim())).size !== seo.tags.length;

  const isTitleValid = titleLen > 0 && titleLen <= TITLE_MAX_LENGTH;
  const isTagsValid =
    tagCount === TAG_COUNT_REQUIRED && overLengthTags.length === 0 && !duplicateTags;
  const isAltValid = altLen > 0 && altLen <= ALT_TEXT_MAX_LENGTH;

  return {
    titleLen,
    altLen,
    tagCount,
    overLengthTags,
    duplicateTags,
    isTitleValid,
    isTagsValid,
    isAltValid,
    isAllValid: isTitleValid && isTagsValid && isAltValid,
  };
}

export function formatSeoAsTsv(seo: EtsySeoMetadata): string {
  const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ').trim();
  return [clean(seo.title), clean(seo.tags.join(', ')), clean(seo.altText)].join('\t');
}
