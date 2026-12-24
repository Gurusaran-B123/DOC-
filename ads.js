/* ===== MONETAG SETTINGS: paste values from YOUR Monetag tags =====
   Each Monetag tag contains a script address (src) and a zone number. */
const ADS = {
  inPagePush: { src: 'https://nap5k.com/tag.min.js', zone: '12560265' },   // loads once when the page opens
  vignette:   { src: 'https://n6wxm.com/vignette.min.js', zone: '12560210' },   // requested after every 3 converted images
  every: 3
};

function loadTag(cfg, id) {
  if (!cfg.src || !cfg.zone) return;
  const old = document.getElementById(id);
  if (old) old.remove();
  const s = document.createElement('script');
  s.id = id;
  s.dataset.zone = cfg.zone;
  s.src = cfg.src;
  s.async = true;
  document.body.appendChild(s);
}

let adCount = 0;
try { adCount = Number(sessionStorage.getItem('adCount')) || 0; } catch (e) {}
function countConversion() {
  adCount++;
  const due = adCount >= ADS.every;
  if (due) adCount = 0;
  try { sessionStorage.setItem('adCount', adCount); } catch (e) {}
  return due;
}
function showVignette() { loadTag(ADS.vignette, 'monetag-vignette'); }
window.addEventListener('load', () => loadTag(ADS.inPagePush, 'monetag-push'));
