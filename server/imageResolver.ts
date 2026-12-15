import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const USER_AGENT = 'MMEventNest/1.0 (https://mm-eventnest.web.app)';

async function fetchWikipediaSummaryImage(title: string): Promise<string | null> {
  const clean = title.trim();
  if (!clean) return null;
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
    clean.replace(/\s+/g, '_')
  )}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    type?: string;
    thumbnail?: { source?: string };
    originalimage?: { source?: string };
  };
  if (data.type === 'disambiguation') return null;
  const imgUrl = data.thumbnail?.source || data.originalimage?.source;
  if (!imgUrl || !imgUrl.startsWith('http')) return null;

  // Prefer a crisp ~1200px thumbnail if Wikimedia thumb URL
  return imgUrl.replace(/\/(\d+)px-/, '/1280px-');
}

async function fetchWikipediaSearchImage(query: string): Promise<string | null> {
  const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    query
  )}&gsrlimit=1&prop=pageimages&pithumbsize=1280&format=json`;
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    query?: { pages?: Record<string, { thumbnail?: { source?: string } }> };
  };
  const pages = data.query?.pages ? Object.values(data.query.pages) : [];
  const src = pages[0]?.thumbnail?.source;
  return src && src.startsWith('http') ? src : null;
}

export async function resolvePlaceImage(
  placeName: string,
  region: string | undefined,
  uploadsDir: string
): Promise<string | null> {
  try {
    let remoteUrl = await fetchWikipediaSummaryImage(placeName);
    if (!remoteUrl) {
      remoteUrl = await fetchWikipediaSearchImage(
        `${placeName.trim()} ${region?.trim() || ''} India`.trim()
      );
    }
    if (!remoteUrl) return null;

    const imgRes = await fetch(remoteUrl, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(5000),
    });
    if (!imgRes.ok) return null;

    const ct = (imgRes.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) return null;

    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length === 0 || buf.length > 5 * 1024 * 1024) return null;

    const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg';
    const slug = placeName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'place';
    const filename = `place-${slug}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
    fs.mkdirSync(uploadsDir, { recursive: true });
    fs.writeFileSync(path.join(uploadsDir, filename), buf);
    return `/uploads/${filename}`;
  } catch {
    return null;
  }
}
