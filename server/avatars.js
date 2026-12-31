// Parametric editorial portrait illustration generator (server-side SVG).
// Each of the 50 AI personas gets a distinct, deterministic portrait + 2 gallery variants.

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function hairBack(style, hair) {
  switch (style) {
    case 0: // long waves
      return `<path d="M168 250c-22 96-18 218-8 296 22-34 34-52 40-96l8-198z" fill="${hair}"/>
              <path d="M432 250c22 96 18 218 8 296-22-34-34-52-40-96l-8-198z" fill="${hair}"/>`;
    case 3: // curls
      return `<g fill="${hair}"><circle cx="176" cy="296" r="46"/><circle cx="164" cy="352" r="40"/><circle cx="424" cy="296" r="46"/><circle cx="436" cy="352" r="40"/><circle cx="186" cy="404" r="34"/><circle cx="414" cy="404" r="34"/></g>`;
    case 5: // pixie / short
      return `<path d="M190 246c-10 60 0 96 12 116-24-40-28-100-12-116z" fill="${hair}"/><path d="M410 246c10 60 0 96-12 116 24-40 28-100 12-116z" fill="${hair}"/>`;
    case 2: // updo with bun
      return `<circle cx="300" cy="128" r="52" fill="${hair}"/><circle cx="300" cy="128" r="30" fill="none" stroke="#00000022" stroke-width="3"/>`;
    default:
      return `<path d="M182 250c-14 70-8 122 4 152-26-46-28-118-4-152z" fill="${hair}"/><path d="M418 250c14 70 8 122-4 152 26-46 28-118 4-152z" fill="${hair}"/>`;
  }
}

function hairFront(style, hair) {
  const shine = `<path d="M222 196c26-24 60-38 96-38" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="7" stroke-linecap="round"/>`;
  switch (style) {
    case 1: // bob with fringe
      return `<path d="M196 250c2-74 42-122 104-122s102 48 104 122c-10-34-26-52-40-58-26 16-96 18-128 0-16 8-30 24-40 58z" fill="${hair}"/>
              <path d="M206 252c-8 54 2 92 12 116 8-30 8-72 6-116z" fill="${hair}"/>${shine}`;
    case 2: // updo swept
      return `<path d="M196 248c0-72 40-120 104-120s104 48 104 120c-12-32-30-48-54-56-32 22-72 26-104 12-20 10-38 22-50 44z" fill="${hair}"/>${shine}`;
    case 3: // curls fringe
      return `<path d="M198 246c0-70 42-118 102-118s102 48 102 118c-14-30-32-50-54-54-28 18-68 20-98 8-20 8-38 22-52 46z" fill="${hair}"/>
              <g fill="${hair}"><circle cx="214" cy="212" r="26"/><circle cx="386" cy="212" r="26"/><circle cx="246" cy="176" r="24"/><circle cx="354" cy="176" r="24"/></g>${shine}`;
    case 4: // sleek straight middle part
      return `<path d="M196 250c0-74 42-122 104-122 62 0 104 48 104 122-14-42-44-70-76-78l-28 10-28-10c-32 8-62 36-76 78z" fill="${hair}"/>${shine}`;
    case 5: // pixie with side sweep
      return `<path d="M196 246c2-70 44-116 104-116s102 46 104 116c-18-38-52-58-92-62-36 6-86 18-116 62z" fill="${hair}"/>${shine}`;
    case 0: // long waves fringe
    default:
      return `<path d="M196 250c0-74 42-122 104-122s104 48 104 122c-16-40-42-62-70-68-34 16-80 18-108 8-12 12-22 30-30 60z" fill="${hair}"/>${shine}`;
  }
}

function accessory(kind, accent) {
  switch (kind) {
    case 'hoops': return `<circle cx="222" cy="342" r="17" fill="none" stroke="${accent}" stroke-width="5"/><circle cx="378" cy="342" r="17" fill="none" stroke="${accent}" stroke-width="5"/>`;
    case 'studs': return `<circle cx="222" cy="338" r="6" fill="${accent}"/><circle cx="378" cy="338" r="6" fill="${accent}"/>`;
    case 'glasses': return `<g fill="none" stroke="${accent}" stroke-width="4" opacity="0.9"><rect x="212" y="286" width="52" height="34" rx="12"/><rect x="336" y="286" width="52" height="34" rx="12"/><path d="M264 300h72"/></g>`;
    case 'scarf': return `<path d="M214 474c28 26 58 38 86 38s58-12 86-38c-14 46-40 78-86 78s-72-32-86-78z" fill="${accent}" opacity="0.92"/>`;
    default: return '';
  }
}

function backdrop(variant, bg, accent) {
  const [c1, c2] = bg;
  if (variant === 1) {
    return `<circle cx="300" cy="300" r="210" fill="${accent}" opacity="0.16"/>
            <circle cx="300" cy="300" r="210" fill="none" stroke="${accent}" stroke-width="2" opacity="0.55"/>
            <path d="M60 650c80-70 160-90 240-90s160 20 240 90v100H60z" fill="${c2}" opacity="0.55"/>`;
  }
  if (variant === 2) {
    return `<rect x="52" y="52" width="496" height="646" rx="34" fill="none" stroke="${accent}" stroke-width="2.5" opacity="0.55"/>
            <circle cx="452" cy="150" r="64" fill="${accent}" opacity="0.28"/>
            <path d="M300 70c36 26 36 62 0 88-36-26-36-62 0-88z" fill="${accent}" opacity="0.5"/>`;
  }
  return `<circle cx="300" cy="286" r="188" fill="${accent}" opacity="0.18"/>
          <path d="M120 700c24-92 92-140 180-140s156 48 180 140z" fill="${c2}" opacity="0.6"/>`;
}

export function renderPortrait(p, variant = 0) {
  const a = p.avatar;
  const v = Number(variant) % 3;
  const [bg1, bg2] = a.bg;
  const accentSoft = a.accent;
  const skinShadow = 'rgba(60, 20, 20, 0.14)';
  // Subtle per-persona crop shift so variants feel like different frames of a shoot.
  const shiftX = [0, -18, 16][v];
  const zoom = [1, 1.06, 1.03][v];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 750" width="600" height="750" role="img" aria-label="Illustrated portrait of ${esc(p.name)}, an AI-generated HeartSync character">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient>
  <linearGradient id="dress" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a.outfit}"/><stop offset="1" stop-color="#00000055"/></linearGradient>
  <linearGradient id="skin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a.skin}"/><stop offset="1" stop-color="${a.skin}" stop-opacity="0.86"/></linearGradient>
  <radialGradient id="glow" cx="50%" cy="38%" r="60%"><stop offset="0" stop-color="#ffffff" stop-opacity="0.55"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
  <filter id="soft"><feGaussianBlur stdDeviation="10"/></filter>
</defs>
<rect width="600" height="750" fill="url(#bg)"/>
${backdrop(v, a.bg, accentSoft)}
<ellipse cx="300" cy="360" rx="250" ry="290" fill="url(#glow)" opacity="0.55"/>
<g transform="translate(${shiftX} 0) translate(300 400) scale(${zoom}) translate(-300 -400)">
  <!-- shoulders / outfit -->
  <path d="M132 750c8-150 78-232 168-232s160 82 168 232z" fill="url(#dress)"/>
  <path d="M132 750c8-150 78-232 168-232s160 82 168 232z" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="3"/>
  <path d="M246 528c16 22 34 34 54 34s38-12 54-34" fill="none" stroke="${a.accent}" stroke-width="4" opacity="0.85"/>
  <!-- neck -->
  <path d="M266 430h68v78c0 24-16 36-34 36s-34-12-34-36z" fill="url(#skin)"/>
  <path d="M266 430h68v24c-22 16-46 16-68 0z" fill="${skinShadow}"/>
  <!-- hair behind -->
  ${hairBack(a.style, a.hair)}
  <!-- head -->
  <ellipse cx="300" cy="326" rx="104" ry="126" fill="url(#skin)"/>
  <ellipse cx="300" cy="326" rx="104" ry="126" fill="none" stroke="${skinShadow}" stroke-width="2"/>
  <ellipse cx="212" cy="332" rx="14" ry="22" fill="url(#skin)"/><ellipse cx="388" cy="332" rx="14" ry="22" fill="url(#skin)"/>
  <!-- blush -->
  <ellipse cx="238" cy="352" rx="24" ry="13" fill="#E0637A" opacity="0.28" filter="url(#soft)"/>
  <ellipse cx="362" cy="352" rx="24" ry="13" fill="#E0637A" opacity="0.28" filter="url(#soft)"/>
  <!-- closed, serene eyes -->
  <path d="M234 312c12 12 30 12 42 0" fill="none" stroke="#2a1a18" stroke-width="5" stroke-linecap="round"/>
  <path d="M288 312c12 12 30 12 42 0" fill="none" stroke="#2a1a18" stroke-width="5" stroke-linecap="round"/>
  <path d="M232 306l-8-6M356 306l8-6" stroke="#2a1a18" stroke-width="4" stroke-linecap="round"/>
  <path d="M232 284c14-10 30-10 44-2M324 282c14-8 30-8 44 2" fill="none" stroke="${a.hair}" stroke-width="5" stroke-linecap="round" opacity="0.9"/>
  <!-- nose hint -->
  <path d="M300 330c-4 14-10 22-14 28 6 6 18 6 26 0" fill="none" stroke="${skinShadow}" stroke-width="4" stroke-linecap="round"/>
  <!-- lips -->
  <path d="M270 388c14-12 30-12 40 0 10-12 26-12 40 0-8 22-24 32-40 32s-32-10-40-32z" fill="${a.outfit === '#C9A24A' ? '#A3152C' : '#8E1B32'}"/>
  <path d="M270 388c22 6 46 6 80 0" fill="none" stroke="#ffffff" stroke-opacity="0.25" stroke-width="2"/>
  <!-- hair front -->
  ${hairFront(a.style, a.hair)}
  ${accessory(a.accessory, a.accent)}
</g>
<rect x="20" y="20" width="560" height="710" rx="26" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="1.5"/>
</svg>`;
}
