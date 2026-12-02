export interface AdAttribution {
  channel: 'Facebook Ads' | 'Instagram Ads' | 'Organic';
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  clickId?: string;
}

const STORAGE_KEY = 'revinsure_ad_attribution';

export function captureAdAttributionFromUrl(): AdAttribution {
  if (typeof window === 'undefined') {
    return { channel: 'Organic' };
  }

  const params = new URLSearchParams(window.location.search);
  const utmSource = (params.get('utm_source') || '').trim().toLowerCase();
  const utmMedium = (params.get('utm_medium') || '').trim();
  const utmCampaign = (params.get('utm_campaign') || '').trim();
  const utmContent = (params.get('utm_content') || '').trim();
  const fbclid = (params.get('fbclid') || '').trim();
  const igclid = (params.get('igclid') || '').trim();
  const ref = (params.get('ref') || '').trim().toLowerCase();

  let detected: AdAttribution | null = null;

  if (
    utmSource.includes('instagram') ||
    utmSource === 'ig' ||
    ref === 'instagram' ||
    Boolean(igclid)
  ) {
    detected = {
      channel: 'Instagram Ads',
      utmSource: utmSource || 'instagram',
      utmMedium: utmMedium || 'paid_social',
      utmCampaign: utmCampaign || undefined,
      utmContent: utmContent || undefined,
      clickId: igclid || fbclid || undefined,
    };
  } else if (
    utmSource.includes('facebook') ||
    utmSource === 'fb' ||
    utmSource === 'meta' ||
    ref === 'facebook' ||
    Boolean(fbclid)
  ) {
    detected = {
      channel: 'Facebook Ads',
      utmSource: utmSource || 'facebook',
      utmMedium: utmMedium || 'paid_social',
      utmCampaign: utmCampaign || undefined,
      utmContent: utmContent || undefined,
      clickId: fbclid || undefined,
    };
  } else if (utmSource || utmCampaign) {
    detected = {
      channel: 'Organic',
      utmSource: utmSource || undefined,
      utmMedium: utmMedium || undefined,
      utmCampaign: utmCampaign || undefined,
      utmContent: utmContent || undefined,
    };
  }

  if (detected) {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(detected));
    } catch {
      // Ignore storage quota/privacy restrictions
    }
    return detected;
  }

  return getStoredAdAttribution();
}

export function getStoredAdAttribution(): AdAttribution {
  if (typeof window === 'undefined') {
    return { channel: 'Organic' };
  }
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return { channel: 'Organic' };
    const parsed = JSON.parse(raw) as AdAttribution;
    if (
      parsed &&
      (parsed.channel === 'Facebook Ads' ||
        parsed.channel === 'Instagram Ads' ||
        parsed.channel === 'Organic')
    ) {
      return parsed;
    }
  } catch {
    // Ignore parse error
  }
  return { channel: 'Organic' };
}

export function formatCampaignLabel(attr: AdAttribution): string {
  const parts = [attr.utmCampaign, attr.utmContent, attr.utmMedium].filter(
    (v): v is string => Boolean(v && v.trim())
  );
  if (parts.length > 0) {
    return parts.join(' · ').slice(0, 140);
  }
  if (attr.clickId) {
    return `Click ID: ${attr.clickId}`.slice(0, 140);
  }
  return '';
}
