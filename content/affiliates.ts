import type { NetworkId } from './types';
import { site } from './site';

export interface NetworkDef {
  id: NetworkId;
  label: string;
  cta: string;
  /** countries (ISO-3166 alpha-2) where this network is preferred for geo routing */
  regions: string[];
}

export const networks: Record<NetworkId, NetworkDef> = {
  amazon: {
    id: 'amazon',
    label: 'Amazon',
    cta: 'View on Amazon',
    regions: ['US', 'GB', 'DE', 'FR', 'IT', 'ES', 'CA', 'NL', 'SE', 'PL', 'BE', 'AT', 'IE', 'AU', 'JP'],
  },
  aliexpress: {
    id: 'aliexpress',
    label: 'AliExpress',
    cta: 'Buy on AliExpress',
    regions: [],
  },
  shopee: {
    id: 'shopee',
    label: 'Shopee',
    cta: 'Buy on Shopee',
    regions: ['SG', 'MY', 'TH', 'PH', 'VN', 'ID', 'TW', 'BR', 'MX'],
  },
  tiktok: {
    id: 'tiktok',
    label: 'TikTok Shop',
    cta: 'Buy on TikTok Shop',
    regions: [],
  },
  direct: {
    id: 'direct',
    label: 'Shop',
    cta: 'Shop now',
    regions: [],
  },
};

export const NETWORK_IDS = Object.keys(networks) as NetworkId[];

/**
 * Build the final outbound url for a product.
 * - appends the Amazon Associates tag when AMAZON_TAG is configured
 * - appends a sub id so clicks can be attributed to the page that produced them
 */
export function buildOutboundUrl(rawUrl: string, network: NetworkId, subId: string): string {
  if (!rawUrl) return '';
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return rawUrl;
  }
  if (network === 'amazon' && site.amazonTag && !url.searchParams.has('tag')) {
    url.searchParams.set('tag', site.amazonTag);
  }
  if (network === 'aliexpress' && subId && !url.searchParams.has('sub_id')) {
    // affiliate links (s.click.aliexpress.com) accept sub_id; plain search urls ignore unknown params
    url.searchParams.set('sub_id', subId);
  }
  if (network === 'amazon' && subId && !url.searchParams.has('ascsubtag')) {
    url.searchParams.set('ascsubtag', subId);
  }
  return url.toString();
}
