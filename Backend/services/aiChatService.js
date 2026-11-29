/**
 * Barq-e-Insaf AI Legal Assistant Service
 * High-speed Pakistani Statutory Laws Assistant with Automatic Multi-Key Failover
 */

function getAllKeys() {
  const keys = [];

  // Check comma-separated list
  const combined = process.env.GROQ_API_KEYS || '';
  if (combined) {
    for (const k of combined.split(',')) {
      const trimmed = k.trim();
      if (trimmed && !keys.includes(trimmed)) {
        keys.push(trimmed);
      }
    }
  }

  // Check individual environment variables
  for (const varName of ['GROQ_API_KEY', 'GROQ_API_KEY_2', 'GROQ_API_KEY_3', 'GROQ_API_KEY_FALLBACK']) {
    const val = (process.env[varName] || '').trim();
    if (val && !keys.includes(val)) {
      keys.push(val);
    }
  }

  return keys;
}

// 1. Language Detector (Urdu, Sindhi, Roman Urdu, English)
function detectUserLanguage(text) {
  if (!text) return 'English';

  const arabicPattern = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
  if (arabicPattern.test(text)) {
    const sindhiChars = /[ڳڄڱٺٿڦٽڻڙڌڏڍڪگ]/;
    if (sindhiChars.test(text)) return 'Sindhi';
    return 'Urdu';
  }

  const romanUrduWords = new Set([
    'kya', 'kia', 'hai', 'hain', 'hy', 'kaise', 'kaisay', 'mujhe', 'mera', 'meri', 'mere',
    'apne', 'aap', 'talaq', 'khula', 'nikah', 'shadi', 'bachay', 'bachon', 'custody',
    'zameen', 'makan', 'property', 'jaidad', 'virasat', 'hissa', 'adaalat', 'adalat',
    'court', 'kanoon', 'qanoon', 'tareeqa', 'tarika', 'bataen', 'batao', 'batayein',
    'karun', 'karoon', 'karen', 'sakta', 'sakti', 'nhi', 'nahi', 'hota', 'hoti',
    'chahiye', 'chaheye', 'shohar', 'biwi', 'walid', 'bhai', 'behan', 'dawa', 'stay',
    'order', 'intiqal', 'fard', 'registry', 'kabza', 'qabza', 'pe', 'par', 'mein', 'ko',
    'se', 'sy', 'karna', 'krna', 'hoga', 'hogi', 'bhi', 'wirasat', 'haq', 'mehr'
  ]);

  const tokens = (text.toLowerCase().match(/\b[a-zA-Z]+\b/g) || []);
  if (tokens.length > 0) {
    const matchCount = tokens.filter(t => romanUrduWords.has(t)).length;
    if (matchCount >= 2 || (tokens.length <= 5 && matchCount >= 1)) {
      return 'Roman Urdu';
    }
  }

  return 'English';
}

// 2. Clean raw hashes, emojis, and dividers
function cleanLegalText(text) {
  if (!text) return '';

  // Remove emojis
  let cleaned = text.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1FA70}-\u{1FAFF}]/gu, '');

  const lines = cleaned.split('\n');
  const processed = [];

  for (let line of lines) {
    const stripped = line.trim();
    // Remove divider lines (--- or === or ***)
    if (/^[-=_*]{3,}$/.test(stripped)) continue;
    // Remove lines that are just hashes
    if (/^#+\s*$/.test(stripped)) continue;
    // Remove leading markdown hashes "### 1. Title" -> "1. Title"
    line = line.replace(/^\s*#{1,6}\s*/, '');
    // Remove stray double hashes
    line = line.replace(/#{2,}/g, '');
    processed.push(line);
  }

  return processed.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// 3. Greeting checker
function isBasicGreeting(question) {
  const q = (question || '').toLowerCase().trim();
  const greetings = [
    'hi', 'hello', 'hey', 'salam', 'assalam', 'assalamu alaikum', 'assalam-o-alaikum',
    'good morning', 'good evening', 'how are you', 'who are you', 'what are you',
    'thanks', 'thank you', 'shukriya', 'meherbani', 'ok', 'okay'
  ];
  if (q.split(/\s+/).length <= 4) {
    for (const g of greetings) {
      if (q === g || q.startsWith(g)) return true;
    }
  }
  return false;
}

// 4. Curated Pakistan Statutory Law Citations
function getStatutoryContext(question) {
  const q = (question || '').toLowerCase();
  const sources = [];

  if (q.includes('khula') || q.includes('talaq') || q.includes('mehr') || q.includes('family') || q.includes('shadi') || q.includes('divorce') || q.includes('nikah')) {
    sources.push({
      id: 'src_fam_1',
      source: 'Family Courts Act, 1964',
      page: 4,
      snippet: 'Section 5 & Schedule Part I: Exclusive jurisdiction of Family Court over dissolution of marriage, dower, maintenance, restitution of conjugal rights, and custody of children.'
    });
    sources.push({
      id: 'src_fam_2',
      source: 'Muslim Family Laws Ordinance, 1961',
      page: 6,
      snippet: 'Section 7 & 8: Procedure for Talaq and dissolution of marriage, notice to Chairman Arbitration Council, and 90 days reconciliation period.'
    });
    sources.push({
      id: 'src_fam_3',
      source: 'Dissolution of Muslim Marriages Act, 1939',
      page: 2,
      snippet: 'Section 2: Grounds for decree for dissolution of marriage including non-maintenance for 2 years, cruelty, and Khula.'
    });
  }

  if (q.includes('bachay') || q.includes('custody') || q.includes('walid') || q.includes('hizanat') || q.includes('guardianship') || q.includes('minor')) {
    sources.push({
      id: 'src_custody_1',
      source: 'Guardians and Wards Act, 1890',
      page: 8,
      snippet: 'Section 17 & 25: Welfare of the minor is paramount consideration in determining custody and appointing guardians.'
    });
  }

  if (q.includes('stay') || q.includes('injunction') || q.includes('dawa') || q.includes('court') || q.includes('plaint') || q.includes('appeal')) {
    sources.push({
      id: 'src_cpc_1',
      source: 'Code of Civil Procedure, 1908 (CPC)',
      page: 72,
      snippet: 'Order 39 Rules 1 & 2: Grant of temporary injunction / stay order based on prima facie case, irreparable loss, and balance of convenience.'
    });
  }

  if (q.includes('property') || q.includes('zameen') || q.includes('makan') || q.includes('registry') || q.includes('intiqal') || q.includes('qabza') || q.includes('kabza') || q.includes('fard') || q.includes('land')) {
    sources.push({
      id: 'src_prop_1',
      source: 'Transfer of Property Act, 1882',
      page: 24,
      snippet: 'Section 54: Sale and transfer of immovable property must be by registered instrument with lawful consideration.'
    });
    sources.push({
      id: 'src_prop_2',
      source: 'Specific Relief Act, 1877',
      page: 11,
      snippet: 'Section 8 & 9: Suit for recovery of possession of immovable property dispossessed without consent.'
    });
  }

  if (q.includes('virasat') || q.includes('wirasat') || q.includes('inheritance') || q.includes('succession') || q.includes('hissa')) {
    sources.push({
      id: 'src_succ_1',
      source: 'Succession Act, 1925',
      page: 15,
      snippet: 'Part X Section 370-388: Grant of Succession Certificate and Letter of Administration for legal heirs of deceased person.'
    });
  }

  // Default Pakistan Statutory citation if none matched
  if (sources.length === 0) {
    sources.push({
      id: 'src_gen_1',
      source: 'Constitution of the Islamic Republic of Pakistan, 1973',
      page: 9,
      snippet: 'Article 4 & 25: Right of individuals to be dealt with in accordance with law; equality of citizens before law.'
    });
    sources.push({
      id: 'src_gen_2',
      source: 'Code of Civil Procedure, 1908 (CPC)',
      page: 5,
      snippet: 'Section 9: Courts to try all civil suits unless expressly or impliedly barred.'
    });
  }

  return sources;
}

/**
 * Executes a legal query against the Groq API with multi-key failover
 */
async function askLegalQuestion({ question, model = 'qwen/qwen3.8-27b', temperature = 0.3, language = 'Auto-Detect' }) {
  if (!question || !question.trim()) {
    return { error: 'Question message is required', answer: 'Please enter your legal question.' };
  }

  const targetLanguage = (!language || language === 'Auto-Detect') ? detectUserLanguage(question) : language;
  const sources = isBasicGreeting(question) ? [] : getStatutoryContext(question);

  const contextText = sources.map((s, idx) => `[Source ${idx + 1}: ${s.source} | Page ${s.page}]\n${s.snippet}`).join('\n\n---\n\n');

  const systemPrompt = `You are "Barq-e-Insaf" (برقِ انصاف) - an expert AI legal information assistant for Pakistan.
You assist citizens and lawyers with accurate legal information based on Pakistan statutory laws (Family Courts Act 1964, CPC 1908, Guardians & Wards Act 1890, Child Marriage Restraint Act, Contract Act 1872, Specific Relief Act 1877, Transfer of Property Act 1882, Land Revenue Act, Succession Act 1925, and Sindh provincial laws).

LANGUAGE REQUIREMENT:
The user has asked in: **${targetLanguage}**.
You MUST answer completely and naturally in **${targetLanguage}**.

Instructions per language:
- If **Roman Urdu**: Answer in natural, fluent, respectful Roman Urdu (e.g. "Aap Family Courts Act 1964 ke mutabiq khula ya dower (haq mehr) ka daawa family court mein dakhil kar sakti hain..."). Explain legal terms simply in Roman Urdu.
- If **Urdu** (اردو): Answer in formal, clear Urdu using proper Nastaliq vocabulary (معاہدہ, ثالثی, سرپرستی, حق مہر, دعویٰ). NEVER use Hindi words like پتنی or پیتا.
- If **Sindhi** (سنڌي): Answer in standard Sindhi with authentic Sindhi legal terms (اقرارنامو, والد/پيءُ, حق مهر, سنڌ فيملي ڪورٽس ايڪٽ).
- If **English**: Answer in professional, structured English suitable for legal clarity.

LEGAL ACCURACY & CITATION RULES:
1. Ground your answer in the provided legal context whenever relevant.
2. Clearly mention the relevant Act, Ordinance, or Code and Section numbers (e.g. "Family Courts Act 1964 Section 5", "Code of Civil Procedure Order 39 Rules 1 & 2", "Transfer of Property Act Section 54").
3. Structure your response with clean numbered steps (e.g. "1. Legal Procedure:") if describing a legal procedure.
4. End with the legal awareness disclaimer:
   - In English: "Note: This is general legal information and does not constitute formal legal counsel. For court representation, consult a licensed advocate."
   - In Roman Urdu: "Note: Yeh maloomat qanooni aagahi ke liye hain. Adalati karwayi ke liye kisi verified licensed wakeel se rujoo karein."
   - In Urdu: "نوٹ: یہ معلومات قانونی آگاہی کے لیے ہیں۔ عدالتی کارروائی کے لیے کسی مستند وکیل سے رجوع کریں۔"
   - In Sindhi: "نوٽ: اها معلومات قانوني ڄاڻ لاءِ آهي. عدالتي معاملي لاءِ ڪنهن وڪيل سان رابطو ڪريو."

CRITICAL FORMATTING RULES:
- DO NOT use markdown headers or hashes (NEVER output '#', '##', or '###').
- For titles or sections, use clean numbered headings like "1. Legal Procedure:" or plain capitalized text.
- DO NOT use emojis (no emojis like ⚖️, 📜, 🏛️).
- DO NOT use divider lines (like '---' or '___').
- Keep your answer direct, structured, and complete.`;

  const userMessage = `Legal Context from Pakistani Law:
${contextText || 'General Pakistani Federal and Provincial Statutory Laws apply.'}

User's Question:
${question}`;

  const keys = getAllKeys();
  if (keys.length === 0) {
    return {
      answer: 'Error: No GROQ_API_KEY is configured in the environment. Please add GROQ_API_KEYS to your Vercel project settings.',
      sources: sources,
      detected_language: targetLanguage
    };
  }

  let lastError = null;

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${key}`
        },
        body: JSON.stringify({
          model: model || 'qwen/qwen3.8-27b',
          temperature: temperature || 0.3,
          max_tokens: 450,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userMessage }
          ]
        })
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`Groq HTTP ${response.status}: ${errBody}`);
      }

      const data = await response.json();
      const rawAnswer = data.choices?.[0]?.message?.content || '';
      const cleanedAnswer = cleanLegalText(rawAnswer);

      return {
        answer: cleanedAnswer,
        sources: sources,
        detected_language: targetLanguage
      };
    } catch (err) {
      lastError = err;
      console.warn(`[Groq Failover] Key #${i + 1} (${key.slice(0, 8)}...) failed:`, err.message);
      // Try next key in loop
      continue;
    }
  }

  // If all keys failed
  return {
    answer: `Error connecting to AI service: ${lastError ? lastError.message : 'Unknown error'}`,
    sources: sources,
    detected_language: targetLanguage
  };
}

module.exports = {
  askLegalQuestion,
  detectUserLanguage,
  cleanLegalText
};
