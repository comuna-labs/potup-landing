export const files = new Set(['index.html', 'styles.css', 'app.js', 'favicon.svg', 'social.svg', 'social.png', '404.html', 'assets/challenge-start.jpg', 'assets/challenge-rhythm.jpg', 'assets/challenge-distance.jpg']);
export function landingMetadata(html, publicUrl) {
  if (!publicUrl) return html;
  const url = new URL(publicUrl);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('PUBLIC_SITE_URL must be a public HTTPS URL.');
  const canonical = `${url.origin}/`;
  const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  return html.replace('<meta name="robots" content="noindex, nofollow">', '<meta name="robots" content="index, follow">')
    .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${escape(canonical)}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${escape(canonical)}">`)
    .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${escape(canonical)}social.png">`);
}
