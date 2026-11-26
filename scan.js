// Serverless function: receives a product photo, asks Claude to read it, returns JSON.
// The API key lives only in the ANTHROPIC_API_KEY environment variable on the server.

const PROMPT = [
  'You are helping a shopper check a product against their personal color palette.',
  'The attached photo shows a beauty, hair color, clothing or accessory product.',
  'Identify it only from what is visible: printed labels, packaging text, shade names on the base or a sticker. If you cannot see or confidently recognise the brand, product name or shade name, use null for it. Never invent a shade name.',
  'Estimate the true color of the product as it would look when used or worn. For makeup use the visible swatch, bullet, gloss or formula. For hair color use the shade swatch on the box, not the box design. For clothing and accessories use the main color. Use the outer packaging color only if nothing else shows the color, and set hex_from to "packaging" in that case.',
  'Reply with only one JSON object:',
  '{"found": true or false, "brand": string or null, "product": string or null, "shade": string or null, "category": one of "lips","cheeks","eyes","face","nails","hair","clothing","accessory","other", "hex": "#rrggbb", "hex_from": "swatch" or "product" or "packaging", "confidence": "high" or "medium" or "low", "note": one short sentence on what you saw or what is unclear}',
  'If no product is visible, set found to false and explain in note.'
].join('\n');

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_B64 = 3000000;
const WINDOW_MS = 60 * 60 * 1000;
const hits = new Map(); // best-effort per-IP limiter; resets when the server instance restarts

function limited(ip) {
  const max = parseInt(process.env.SCAN_LIMIT || '30', 10);
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.t > WINDOW_MS) { hits.set(ip, { t: now, n: 1 }); return false; }
  h.n++;
  if (hits.size > 5000) hits.clear();
  return h.n > max;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ error: 'method_not_allowed' }); return; }
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) { res.status(500).json({ error: 'not_configured' }); return; }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const image = body && body.image, type = body && body.type;
  if (typeof image !== 'string' || image.length < 100 || image.length > MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(image) || TYPES.indexOf(type) < 0) {
    res.status(400).json({ error: 'bad_image' }); return;
  }

  const ip = String((req.headers && (req.headers['x-forwarded-for'] || '')) || 'unknown').split(',')[0].trim();
  if (limited(ip)) { res.status(429).json({ error: 'rate_limited' }); return; }

  let r;
  try {
    r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': process.env.ANTHROPIC_VERSION || '2026-10-21'
      },
      body: JSON.stringify({
        model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-5',
        max_tokens: 400,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: type, data: image } },
            { type: 'text', text: PROMPT }
          ]
        }]
      })
    });
  } catch (e) {
    res.status(502).json({ error: 'upstream_unreachable' }); return;
  }
  if (!r.ok) {
    const code = r.status === 401 || r.status === 403 ? 'not_configured' : (r.status === 429 || r.status === 529 ? 'busy' : 'upstream_error');
    res.status(code === 'busy' ? 429 : (code === 'not_configured' ? 500 : 502)).json({ error: code }); return;
  }

  let text = '';
  try {
    const j = await r.json();
    text = (j.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
  } catch (e) { res.status(502).json({ error: 'upstream_error' }); return; }

  const m = text.match(/\{[\s\S]*\}/);
  let d = null;
  try { d = m ? JSON.parse(m[0]) : null; } catch (e) { d = null; }
  if (!d || typeof d !== 'object') { res.status(502).json({ error: 'unreadable' }); return; }

  res.status(200).json({
    found: d.found, brand: d.brand, product: d.product, shade: d.shade,
    category: d.category, hex: d.hex, hex_from: d.hex_from, confidence: d.confidence, note: d.note
  });
};
