/**
 * Typed GA4 event helpers.
 * All calls are no-ops when gtag isn't loaded (SSR, test environments).
 *
 * These go to Google, so never include who someone is or what they own: no usernames, artists,
 * titles or Discogs ids. Counts and names of page sections are fine.
 */

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

function track(eventName: string, params?: Record<string, unknown>) {
  if (typeof window === 'undefined') return;
  window.gtag?.('event', eventName, params);
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const trackLogout = () => track('logout');

// ─── Collection ───────────────────────────────────────────────────────────────

export const trackCollectionLoadComplete = (totalRecords: number) =>
  track('collection_load_complete', { total_records: totalRecords });

export const trackInfiniteScrollLoad = (visibleCount: number) =>
  track('infinite_scroll_load', { visible_count: visibleCount });

export const trackRecordDetailOpen = () => track('record_detail_open');

// ─── Crate Digging ────────────────────────────────────────────────────────────

export const trackCrateDigOpen = (totalReleases: number) =>
  track('crate_dig_open', { total_releases: totalReleases });

export const trackDiscogsLinkClick = () => track('discogs_link_click');

// ─── Vault ────────────────────────────────────────────────────────────────────

export const trackVaultScanComplete = (totalScanned: number) =>
  track('vault_scan_complete', { total_scanned: totalScanned });

export const trackVaultRecordOpen = (section: string) =>
  track('vault_record_open', { section });

// ─── Persona ──────────────────────────────────────────────────────────────────

export const trackPersonaGenerated = () => track('persona_generated');

export const trackPersonaRefreshed = () => track('persona_refreshed');
