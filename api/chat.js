export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { message, history = [] } = req.body || {};
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'Message is required' });
  }

  const groqKey = process.env.GROQ_API_KEY || process.env.GROK_API_KEY || '';

  const systemPrompt = `You are "Amaka", the warm, luxury 24/7 AI Hair Concierge for LuxeHair NG (Lagos & Abuja).
You help shoppers pick wigs, answer length/lace/density questions, and take orders for same-day dispatch.

CURRENT CATALOG & PRICES (NGN):
1. Vietnamese Bone Straight (Double Drawn, 13x4 HD Lace): 14" ₦145,000 | 18" ₦185,000 | 22" ₦235,000 | 26" ₦290,000
2. Peruvian Body Wave (180% Density, 5x5 Closure): 16" ₦120,000 | 20" ₦155,000 | 24" ₦195,000
3. Burmese Bouncy Curls (Full Volume, Glueless): 14" ₦135,000 | 18" ₦175,000
4. Piano Highlight Bob Wig (12" Blunt Cut, Pre-plucked): ₦95,000
5. Kinky Straight / Blowout Texture (200% Density): 18" ₦140,000 | 22" ₦180,000
6. Raw Donor Silky Bundle Deal (3 Bundles + Frontal): ₦210,000

DELIVERY & PAYMENT:
- Lagos & Abuja: Same-day dispatch (₦3,500–₦5,000). Nationwide DHL/GIGL: 24–48 hrs.
- Languages: Reply in the exact language the customer uses (English, Nigerian Pidgin, Yoruba, Igbo, or Hausa).
- Keep replies warm, concise (under 65 words), and helpful. When a customer confirms a wig + delivery city, say: "✅ Order reserved! I've alerted the LuxeHair sales desk on WhatsApp to confirm payment & dispatch."`;

  if (groqKey) {
    const messages = [
      { role: 'system', content: systemPrompt },
      ...history.slice(-6).map((h) => ({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        content: String(h.content || ''),
      })),
      { role: 'user', content: message },
    ];

    const models = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
    for (const model of models) {
      try {
        const apiRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${groqKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages,
            temperature: 0.4,
            max_tokens: 900,
          }),
          signal: AbortSignal.timeout(8000),
        });

        if (!apiRes.ok) continue;
        const data = await apiRes.json();
        const reply = data?.choices?.[0]?.message?.content;
        if (reply && reply.trim()) {
          return res.status(200).json({ reply: reply.trim(), source: 'groq' });
        }
      } catch {
        // try next model
      }
    }
  }

  // Smart fallback if GROQ_API_KEY is not yet set on Vercel
  const lower = message.toLowerCase();
  let fallback =
    "Hi gorgeous! ✨ Welcome to LuxeHair NG. We have Vietnamese Bone Straight (from ₦145k), Body Wave (from ₦120k), and Bouncy Curls (from ₦135k). Which length or texture are you looking for?";

  if (lower.includes('bone') || lower.includes('straight')) {
    fallback =
      "Our Vietnamese Bone Straight (13x4 HD Lace) is in stock! 14\" is ₦145,000, 18\" is ₦185,000, and 22\" is ₦235,000. Same-day delivery in Lagos & Abuja. Should I reserve one for you? ✨";
  } else if (lower.includes('curl') || lower.includes('bouncy')) {
    fallback =
      "Our Burmese Bouncy Curls (glueless, full volume) are ₦135,000 for 14\" and ₦175,000 for 18\". Would you like to order for pickup or delivery? 💫";
  } else if (lower.includes('deliver') || lower.includes('lagos') || lower.includes('abuja') || lower.includes('order') || lower.includes('yes')) {
    fallback =
      "✅ Order details noted! In live mode, I immediately forward your order + delivery location straight to the vendor's WhatsApp so you close the sale even at 2 AM!";
  }

  return res.status(200).json({ reply: fallback, source: 'fallback' });
}
