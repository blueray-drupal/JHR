import { apiBaseUrl, drupalPublicUrl, fetchAllDrupal, toApiUrl } from './drupalUrl';
import { cleanContentTitle, siteContentLang, visibleForSite } from '../../utils/contentLanguage';

/** Marker positions from theme/css/inner.css (#block-quicktabsalmhtat) */
export const STATION_MARKER_POSITIONS = {
  1: { top: 310, left: 237 },
  2: { top: 370, left: 229 },
  3: { top: 324, left: 230 },
  4: { top: 400, left: 229 },
  5: { top: 342, left: 225 },
  6: { top: 300, left: 258 },
  7: { top: 211, left: 289 },
  8: { top: 265, left: 275 },
  9: { top: 491, left: 261 },
  10: { bottom: 214, left: 187 },
};

export const STATIONS_MAP_BG = '/stations/maaap2.png';
export const STATIONS_MARKER_IMG = '/stations/pos2.png';

const toAssetUrl = (filePath) => {
  if (!filePath) return '';
  if (/^https?:\/\//i.test(filePath)) return filePath;
  const origin = String(drupalPublicUrl || '').replace(/\/+$/, '');
  return `${origin}${filePath.startsWith('/') ? filePath : `/${filePath}`}`;
};

const imageRefsOf = (node) => {
  const refs = node?.relationships?.field_images?.data;
  if (!refs) return [];
  return Array.isArray(refs) ? refs : [refs];
};

const mapStation = (node, included = []) => {
  const attrs = node?.attributes || {};
  const branch = Number(attrs.field_branches);
  const images = imageRefsOf(node)
    .map((ref) => {
      const file = included.find(
        (item) => item.id === ref.id && item.type === 'file--file'
      );
      const url = file?.attributes?.uri?.url;
      if (!url) return null;
      return {
        id: ref.id,
        src: toAssetUrl(url),
        alt: ref.meta?.alt || attrs.title || '',
      };
    })
    .filter(Boolean);

  return {
    id: node.id,
    title: cleanContentTitle(attrs.title || ''),
    body: attrs.body?.processed || attrs.body?.value || '',
    branch: Number.isFinite(branch) ? branch : null,
    images,
    position: STATION_MARKER_POSITIONS[branch] || null,
  };
};

/**
 * List stations with images ordered by field_images relationship.
 * GET /jsonapi/node/almhtat?include=field_images
 */
export async function fetchStations() {
  const payload = await fetchAllDrupal(
    '/jsonapi/node/almhtat?include=field_images&sort=field_branches&page[limit]=50'
  );
  const included = payload.included || [];

  const stations = (payload.data || [])
    .map((node) => mapStation(node, included))
    .filter((station) => station.branch >= 1 && station.branch <= 10);
  const visible = stations
    .filter((station) => visibleForSite(station.title))
    .sort((a, b) => a.branch - b.branch);
  Object.defineProperty(visible, "untranslated", {
    value: siteContentLang() === "en" && stations.length > 0 && visible.length === 0,
    enumerable: false,
  });
  return visible;
}

/**
 * Station detail by UUID.
 * GET /jsonapi/node/almhtat/{uuid}?include=field_images
 */
export async function fetchStationById(uuid) {
  if (!uuid) return null;

  const response = await fetch(
    toApiUrl(`/jsonapi/node/almhtat/${encodeURIComponent(uuid)}?include=field_images`),
    { headers: { Accept: 'application/vnd.api+json' } }
  );

  if (!response.ok) {
    throw new Error(`Failed to load station (${response.status})`);
  }

  const payload = await response.json();
  if (!payload?.data) return null;

  const station = mapStation(payload.data, payload.included || []);
  if (visibleForSite(station.title)) return station;
  return siteContentLang() === "en" ? { untranslated: true } : null;
}

export { apiBaseUrl };
