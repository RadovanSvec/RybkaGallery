import fs from 'fs';
import path from 'path';

fs.mkdirSync('public/artworks/hires', { recursive: true });
fs.mkdirSync('public/artworks/web', { recursive: true });

const igUrl = 'https://www.instagram.com/platenko.akryl/?obrf=bXBqMXFpdWI4d2lv';

async function main() {
  try {
    const r = await fetch(igUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const html = await r.text();
    const m = html.match(/property="og:image" content="([^"]+)"/);
    if (m && m[1]) {
      const imgUrl = m[1].replace(/&amp;/g, '&');
      const res = await fetch(imgUrl);
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        fs.writeFileSync('public/artworks/profile-platenko-akryl.jpg', buf);
        console.log('Saved profile-platenko-akryl.jpg (' + buf.length + ' bytes)');
      }
    }
  } catch (e) {
    console.log('IG avatar fallback used:', e.message);
  }

  // Create SVG avatar fallback for platenko-akryl if jpg wasn't downloaded
  if (!fs.existsSync('public/artworks/profile-platenko-akryl.jpg')) {
    fs.writeFileSync(
      'public/artworks/profile-platenko-akryl.jpg',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#090A10"/><circle cx="60" cy="60" r="36" fill="#FF2E4C" opacity="0.85"/><path d="M10 60 Q60 20 110 60" stroke="#FFF" stroke-width="3" fill="none"/></svg>'
    );
  }

  // Create SVG avatar for majot-photography
  fs.writeFileSync(
    'public/artworks/profile-majot-photo.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#18181B"/><rect x="22" y="28" width="76" height="64" fill="none" stroke="#FAF9F6" stroke-width="3"/><circle cx="60" cy="60" r="16" fill="none" stroke="#FAF9F6" stroke-width="3"/><circle cx="82" cy="42" r="3.5" fill="#FAF9F6"/></svg>'
  );

  const works = [
    { id: 'chromodynamics-red', w: 800, h: 1000, c1: '#090A10', c2: '#7F1D1D', c3: '#FF2E4C' },
    { id: 'chromodynamics-blue', w: 800, h: 1000, c1: '#040814', c2: '#1D4ED8', c3: '#38BDF8' },
    { id: 'chromodynamics-green', w: 800, h: 1000, c1: '#04100C', c2: '#059669', c3: '#34D399' },
    { id: 'electromagic-north', w: 600, h: 800, c1: '#060913', c2: '#3B0764', c3: '#38BDF8' },
    { id: 'electromagic-south', w: 600, h: 800, c1: '#12080C', c2: '#9A3412', c3: '#FB923C' },
    { id: 'sulad-rovnovaha-protikladov', w: 1000, h: 1200, c1: '#0F172A', c2: '#9A3412', c3: '#F59E0B' },
    { id: 'horizont-udalosti-singularita', w: 800, h: 800, c1: '#030408', c2: '#431407', c3: '#FBBF24' },
    { id: 'kvantova-fluktuacia-komorna', w: 600, h: 800, c1: '#0D131A', c2: '#7E22CE', c3: '#C084FC' },
    { id: 'tatranske-inverzie-i', w: 1000, h: 714, c1: '#D6D5D0', c2: '#5E6168', c3: '#1B1C20' },
    { id: 'brutalisticka-geometria-svetla', w: 750, h: 1000, c1: '#232326', c2: '#9E9C96', c3: '#FAF8F5' },
    { id: 'atlanticky-monolit-dlha-expozicia', w: 1000, h: 700, c1: '#2B303A', c2: '#C5C9CE', c3: '#181A1F' },
    { id: 'krivka-piesku-sahara', w: 714, h: 1000, c1: '#8C7A6B', c2: '#E6C79C', c3: '#4A3728' },
    { id: 'vertikaly-bukoveho-lesa', w: 1000, h: 750, c1: '#ECECE8', c2: '#71717A', c3: '#27272A' },
    { id: 'nokturno-nad-hladinou', w: 800, h: 1000, c1: '#090D16', c2: '#1E293B', c3: '#0F172A' },
  ];

  for (const wk of works) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wk.w} ${wk.h}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${wk.c1}"/>
          <stop offset="55%" stop-color="${wk.c2}"/>
          <stop offset="100%" stop-color="${wk.c1}"/>
        </linearGradient>
        <radialGradient id="orb" cx="50%" cy="48%" r="42%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.9"/>
          <stop offset="35%" stop-color="${wk.c3}" stop-opacity="0.85"/>
          <stop offset="100%" stop-color="${wk.c1}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#bg)"/>
      <circle cx="${wk.w * 0.5}" cy="${wk.h * 0.48}" r="${Math.min(wk.w, wk.h) * 0.36}" fill="url(#orb)"/>
      <path d="M 0 ${wk.h * 0.3} Q ${wk.w * 0.5} ${wk.h * 0.65} ${wk.w} ${wk.h * 0.25}" fill="none" stroke="${wk.c3}" stroke-width="5" opacity="0.85"/>
      <path d="M 0 ${wk.h * 0.72} Q ${wk.w * 0.45} ${wk.h * 0.28} ${wk.w} ${wk.h * 0.68}" fill="none" stroke="#FFFFFF" stroke-width="2.5" opacity="0.9"/>
    </svg>`;
    fs.writeFileSync(path.join('public/artworks/hires', `${wk.id}.svg`), svg);
    fs.writeFileSync(path.join('public/artworks/web', `${wk.id}.svg`), svg);
  }
  console.log('Generated all 14 local artwork SVGs.');
}

main();
