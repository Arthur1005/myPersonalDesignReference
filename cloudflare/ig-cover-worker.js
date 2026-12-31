/**
 * Design Orbit · Instagram cover helper (Cloudflare Worker)
 *
 * Instagram doesn't let web pages read a post's picture, so the site asks this
 * small helper instead. Given an Instagram post or reel link, it reads the post's
 * public embed page, finds the preview picture in it and sends that picture back.
 * It only fetches from instagram.com and Instagram's image servers, and only
 * answers your own site.
 *
 * Deploy: Cloudflare dashboard → Workers & Pages → Create → Worker → paste this
 * file → Deploy. Then put the Worker's address in config.js (IG_COVER_URL).
 */
const ALLOWED_ORIGINS = ['https://arthur1005.github.io'];   // your site; add http://localhost:8765 to test locally

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return new Response('Not allowed', { status: 403, headers: cors });

    const link = new URL(request.url).searchParams.get('url') || '';
    const m = link.match(/instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/);
    if (!m) return new Response('Not an Instagram post link', { status: 400, headers: cors });
    const kind = m[1] === 'reels' ? 'reel' : m[1];
    const id = m[2];

    // 1. the post's public embed page
    const page = await fetch(`https://www.instagram.com/${kind}/${id}/embed/`, {
      headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'en' },
      cf: { cacheTtl: 3600, cacheEverything: true },
    });
    if (!page.ok) return new Response(`Instagram answered ${page.status}`, { status: 502, headers: cors });
    const html = await page.text();

    // 2. the preview picture: the embed's media image, else the page's share image, else the first large image
    const unescape = (s) => s.replace(/&amp;/g, '&').replace(/\\u0026/g, '&').replace(/\\\//g, '/');
    let src =
      (html.match(/class="EmbeddedMediaImage"[^>]*\ssrc="([^"]+)"/) || [])[1] ||
      (html.match(/<img[^>]*class="[^"]*EmbeddedMedia[^"]*"[^>]*src="([^"]+)"/) || [])[1] ||
      (html.match(/property="og:image"\s+content="([^"]+)"/) || [])[1] ||
      (html.match(/"display_url"\s*:\s*"([^"]+)"/) || [])[1] ||
      (html.match(/https:\\?\/\\?\/[^"'\s]*(?:cdninstagram\.com|fbcdn\.net)[^"'\s]*?\.jpg[^"'\s]*/) || [])[0];
    if (!src) return new Response('No picture found (the post may be private, removed, or need a login)', { status: 404, headers: cors });
    src = unescape(src);
    const host = new URL(src).hostname;
    if (!/(cdninstagram\.com|fbcdn\.net)$/.test(host)) return new Response('Unexpected image host', { status: 502, headers: cors });

    // 3. the picture itself, passed straight back
    const img = await fetch(src, { headers: { 'User-Agent': UA, Referer: 'https://www.instagram.com/' } });
    if (!img.ok) return new Response(`Image answered ${img.status}`, { status: 502, headers: cors });
    return new Response(img.body, {
      headers: { ...cors, 'Content-Type': img.headers.get('Content-Type') || 'image/jpeg', 'Cache-Control': 'public, max-age=86400' },
    });
  },
};
