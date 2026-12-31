/* ------------------------------------------------------------------ *
 *  Links as media: YouTube, Vimeo, TikTok and Instagram.
 *  The card plays them in the site's own player (muted, looping where
 *  the site allows it). The globe shows stills fetched once when the
 *  link is added and saved with the panel like any other image:
 *  YouTube gives a few frames from through the video, so the globe
 *  flips through them like a video panel.
 * ------------------------------------------------------------------ */

import { IG_COVER_URL } from './config.js';

export const PROVIDERS = {
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  tiktok: 'TikTok',
  instagram: 'Instagram',
};

/** Read a pasted link. Returns { type, id, url, h?, short? } or null if it isn't one we can play. */
export function parseLink(raw) {
  // pasted embed code (Instagram's blockquote, a YouTube iframe…): use the first supported address in it
  raw = String(raw || '').trim();
  if (/[<\s]/.test(raw)) {
    const found = raw.match(/https?:\/\/[^\s"'<>]+/g) || [];
    const hit = found.map((x) => x.replace(/&amp;/g, '&')).find((x) => /instagram\.com|youtu\.?be|vimeo\.com|tiktok\.com/.test(x) && !/embed\.js/.test(x));
    if (!hit) return null;
    raw = hit;
  }
  let u;
  try { u = new URL(String(raw).trim().replace(/^(?!https?:\/\/)/i, 'https://')); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  const parts = u.pathname.split('/').filter(Boolean);
  if (host === 'youtu.be' && parts[0]) return yt(parts[0], u);
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.searchParams.get('v')) return yt(u.searchParams.get('v'), u);
    if (['shorts', 'embed', 'live', 'v'].includes(parts[0]) && parts[1]) return yt(parts[1], u, parts[0] === 'shorts');
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const i = parts.findIndex((p) => /^\d+$/.test(p));
    if (i >= 0) {
      const h = u.searchParams.get('h') || (parts[i + 1] && /^[0-9a-f]{6,}$/i.test(parts[i + 1]) ? parts[i + 1] : '');
      return { type: 'vimeo', id: parts[i], url: `https://vimeo.com/${parts[i]}${h ? `/${h}` : ''}`, ...(h ? { h } : {}) };
    }
  }
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    const i = parts.indexOf('video');
    if (i >= 0 && /^\d+$/.test(parts[i + 1] || '')) return { type: 'tiktok', id: parts[i + 1], url: `https://www.tiktok.com/${parts.slice(0, i + 2).join('/')}` };
    if (parts[0] === 'player' && /^\d+$/.test(parts[2] || '')) return { type: 'tiktok', id: parts[2], url: u.href };
  }
  if (host === 'instagram.com') {
    const i = parts.findIndex((p) => ['p', 'reel', 'reels', 'tv'].includes(p));
    if (i >= 0 && parts[i + 1]) {
      const kind = parts[i] === 'reels' ? 'reel' : parts[i];
      return { type: 'instagram', id: parts[i + 1], url: `https://www.instagram.com/${kind}/${parts[i + 1]}/`, kind };
    }
  }
  return null;
}
function yt(id, u, short = false) {
  id = id.replace(/[^\w-]/g, '').slice(0, 11);
  if (id.length !== 11) return null;
  const t = parseInt(u.searchParams.get('t') || u.searchParams.get('start') || '', 10);
  return { type: 'youtube', id, url: `https://www.youtube.com/${short ? 'shorts/' : 'watch?v='}${id}`, ...(short ? { short: true } : {}), ...(t > 0 ? { start: t } : {}) };
}

/** Where the card's player points. Muted and looping, so it can start on its own. */
export function embedSrc(e) {
  switch (e.type) {
    case 'youtube':
      return `https://www.youtube-nocookie.com/embed/${e.id}?autoplay=1&mute=1&loop=1&playlist=${e.id}&playsinline=1&rel=0&modestbranding=1${e.start ? `&start=${e.start}` : ''}`;
    case 'vimeo':
      return `https://player.vimeo.com/video/${e.id}?autoplay=1&muted=1&loop=1&autopause=0&dnt=1${e.h ? `&h=${e.h}` : ''}`;
    case 'tiktok':
      return `https://www.tiktok.com/player/v1/${e.id}?autoplay=1&loop=1&muted=1&music_info=0&description=0&rel=0`;
    case 'instagram':
      return `https://www.instagram.com/${e.kind || 'p'}/${e.id}/embed/`;
    default:
      return 'about:blank';
  }
}

/** Width ÷ height of the player in the card. */
export function embedAspect(e) {
  if (e.ar) return e.ar;
  if (e.type === 'tiktok' || (e.type === 'youtube' && e.short) || (e.type === 'instagram' && e.kind === 'reel')) return 9 / 16;
  if (e.type === 'instagram') return 4 / 5.6;   // the post plus Instagram's header and caption
  return 16 / 9;
}

const getJSON = async (url) => {
  const r = await fetch(url, { mode: 'cors' });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};
const getBlob = async (url) => {
  const r = await fetch(url, { mode: 'cors' });
  if (!r.ok) throw new Error(String(r.status));
  const b = await r.blob();
  if (b.size < 1500) throw new Error('placeholder');   // YouTube's "no thumbnail" image is tiny
  return b;
};

/** Title, author and thumbnail addresses, where the site shares them. */
export async function linkInfo(e) {
  const info = { title: '', author: '', authorUrl: '', thumbs: [], frames: [] };
  try {
    if (e.type === 'youtube') {
      const j = await getJSON(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(e.url)}`);
      Object.assign(info, { title: j.title || '', author: j.author_name || '', authorUrl: j.author_url || '' });
    } else if (e.type === 'vimeo') {
      const j = await getJSON(`https://vimeo.com/api/oembed.json?width=1280&url=${encodeURIComponent(e.url)}`);
      Object.assign(info, { title: j.title || '', author: j.author_name || '', authorUrl: j.author_url || '' });
      if (j.thumbnail_url) info.thumbs.push(j.thumbnail_url.replace(/_\d+x\d+/, '_1280'), j.thumbnail_url);
      if (j.width && j.height) info.ar = j.width / j.height;
    } else if (e.type === 'tiktok') {
      const j = await getJSON(`https://www.tiktok.com/oembed?url=${encodeURIComponent(e.url)}`);
      Object.assign(info, { title: j.title || '', author: j.author_name || '', authorUrl: j.author_url || '' });
      if (j.thumbnail_url) info.thumbs.push(j.thumbnail_url);
    }
  } catch { /* the link still works without these */ }
  // Instagram shares no picture with web pages; the owner's Cloudflare helper fetches it (see config.js)
  if (e.type === 'instagram' && IG_COVER_URL) info.thumbs.push(igCoverAddress(e));
  if (e.type === 'youtube') {
    const base = `https://i.ytimg.com/vi/${e.id}`;
    info.thumbs.push(`${base}/maxresdefault.jpg`, `${base}/sddefault.jpg`, `${base}/hqdefault.jpg`);
    info.frames = [1, 2, 3].map((n) => [`${base}/hq${n}.jpg`, `${base}/${n}.jpg`]);
  }
  return info;
}

export const IG_COVERS_ON = !!IG_COVER_URL;
export const igCoverAddress = (e) => `${IG_COVER_URL.replace(/\/$/, '')}/?url=${encodeURIComponent(e.url)}`;

/** An existing Instagram item's picture, fetched again through the helper. */
export async function fetchIgCover(e) {
  if (!IG_COVER_URL) throw new Error('The Instagram helper isn’t set up yet.');
  const r = await fetch(igCoverAddress(e), { mode: 'cors' });
  if (!r.ok) throw new Error((await r.text().catch(() => '')) || `The helper answered ${r.status}`);
  const c = await toCanvas(await r.blob());
  return toFile(c, `instagram-${e.id}.webp`);
}

/** Load a blob into a canvas, trimming the black bars YouTube puts around its stills. */
async function toCanvas(blob, maxSide = 1280) {
  const img = await createImageBitmap(blob);
  const t = document.createElement('canvas');
  const sw = Math.min(img.width, 160), sh = Math.round(img.height * (sw / img.width));
  t.width = sw; t.height = sh;
  const tx = t.getContext('2d', { willReadFrequently: true });
  tx.drawImage(img, 0, 0, sw, sh);
  const d = tx.getImageData(0, 0, sw, sh).data;
  const dark = (x0, y0, x1, y1) => {
    let s = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * sw + x) * 4; s += d[i] + d[i + 1] + d[i + 2]; n++; }
    return s / (n * 3) < 14;
  };
  let top = 0, bottom = sh, left = 0, right = sw;
  while (top < sh / 3 && dark(0, top, sw, top + 1)) top++;
  while (bottom > (sh * 2) / 3 && dark(0, bottom - 1, sw, bottom)) bottom--;
  while (left < sw / 3 && dark(left, top, left + 1, bottom)) left++;
  while (right > (sw * 2) / 3 && dark(right - 1, top, right, bottom)) right--;
  const k = img.width / sw;
  const cx = Math.round(left * k), cy = Math.round(top * k);
  const cw = Math.max(1, Math.round((right - left) * k)), ch = Math.max(1, Math.round((bottom - top) * k));
  const scale = Math.min(1, maxSide / Math.max(cw, ch));
  const c = document.createElement('canvas');
  c.width = Math.round(cw * scale); c.height = Math.round(ch * scale);
  c.getContext('2d').drawImage(img, cx, cy, cw, ch, 0, 0, c.width, c.height);
  img.close?.();
  return c;
}
const toFile = (c, name) => new Promise((res, rej) => c.toBlob((b) => (b ? res(new File([b], name, { type: b.type })) : rej(new Error('no image'))), 'image/webp', 0.86));

/** A plain tile for links whose site shares no picture (Instagram): the site's name on white. */
function placeholder(e) {
  const c = document.createElement('canvas');
  c.width = 900; c.height = e.type === 'instagram' || embedAspect(e) < 1 ? 1125 : 506;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, c.width, c.height);
  const cx = c.width / 2, cy = c.height / 2;
  g.fillStyle = '#2a6bff';
  g.beginPath(); g.arc(cx, cy - 40, 70, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(cx - 22, cy - 78); g.lineTo(cx + 36, cy - 40); g.lineTo(cx - 22, cy - 2); g.closePath(); g.fill();
  g.fillStyle = '#1d1d1b';
  g.font = '600 54px system-ui, -apple-system, sans-serif';
  g.textAlign = 'center';
  g.fillText(PROVIDERS[e.type] || 'Video', cx, cy + 110);
  g.fillStyle = '#8a8a86';
  g.font = '32px system-ui, -apple-system, sans-serif';
  g.fillText(e.kind === 'reel' ? 'Reel' : 'Post', cx, cy + 160);
  return c;
}

/**
 * Everything a link needs to become a media item:
 * { embed, poster: File, frames: File[], info, real } — `real` is false when no picture could be fetched.
 */
export async function prepareLink(raw) {
  const e = parseLink(raw);
  if (!e) throw new Error('That link isn’t one Design Orbit can play. Try a YouTube, Vimeo, TikTok or Instagram link.');
  const info = await linkInfo(e);
  let poster = null, real = false;
  for (const u of info.thumbs) {
    try { const c = await toCanvas(await getBlob(u)); poster = await toFile(c, `${e.type}-${e.id}.webp`); real = true; if (!e.ar && e.type !== 'tiktok') e.ar = +(c.width / c.height).toFixed(4); break; } catch { /* next size */ }
  }
  if (info.ar) e.ar = +info.ar.toFixed(4);
  if (!poster) poster = await toFile(placeholder(e), `${e.type}-${e.id}.webp`);
  const frames = [];
  for (const choices of info.frames) {
    for (const u of choices) {
      try { frames.push(await toFile(await toCanvas(await getBlob(u), 640), `${e.type}-${e.id}-f${frames.length + 1}.webp`)); break; } catch { /* smaller one */ }
    }
  }
  if (frames.length) frames.unshift(poster);   // the globe flips poster → frames
  return { embed: e, poster, frames, info, real };
}
