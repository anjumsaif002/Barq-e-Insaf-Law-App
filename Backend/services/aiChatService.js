/**
 * Barq-e-Insaf AI Legal Assistant Service
 * High-speed Pakistani Statutory Laws Assistant with Automatic Multi-Key Failover
 * Multi-lingual Legal Retrieval & Precision Grounding (Urdu, Sindhi, Roman Urdu, English)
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
  if (!text || !text.trim()) return 'English';

  const arabicPattern = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
  if (arabicPattern.test(text)) {
    // Characters unique strictly to Sindhi (NOT present in standard Urdu)
    // ٻ (\u067B), ڀ (\u0683), ٿ (\u067F), ٺ (\u067D), ڄ (\u0684), ڃ (\u0685), ڌ (\u068C), ڏ (\u068D), ڊ (\u068A), ڍ (\u068F), ڦ (\u06A6), ڳ (\u06B3), ڱ (\u06B1), ڻ (\u06BB), ڪ (\u06AA)
    const sindhiExclusivePattern = /[\u067B\u0683\u067F\u067D\u0684\u0685\u068C\u068D\u068A\u068F\u06A6\u06B3\u06B1\u06BB\u06AA]/;

    // Grammatical words unique to Sindhi
    const sindhiGrammarWords = new Set([
      'جي', 'جو', 'کي', '۾', 'لاءِ', 'ڪري', 'آهي', 'آهن', 'ٿو', 'ٿي', 'ٿا', 'سان', 'ڪنهن', 'ڇا', 'ڇو', 'ڪيئن', 'ڪندڙ', 'اسان', 'توهان', 'هتي', 'اتي', 'ڏسو', 'پوءِ', 'وڌيڪ'
    ]);

    // Grammatical words unique to Urdu
    const urduGrammarWords = new Set([
      'میں', 'کے', 'کی', 'کا', 'کو', 'سے', 'ہے', 'ہیں', 'تھا', 'تھی', 'تھے', 'کیا', 'ہو', 'نہ', 'نہیں', 'والا', 'والی', 'والے', 'کس', 'کسے', 'کون', 'کب', 'کیوں', 'کیسے', 'کریں', 'کرے', 'ہوگا', 'ہوگی', 'لوگوں', 'اپنے', 'آپ', 'چاہیے', 'بتائیں', 'مجھے', 'ہمارا', 'تمہارا', 'زیادہ', 'حقوق'
    ]);

    // Characters exclusive to Urdu
    const urduExclusiveChars = /[\u0679\u0688\u0691\u06BA\u06D2]/;

    const tokens = text.split(/[\s،۔!؟?.,;:'"()[\]{}]+/).filter(Boolean);

    let sindhiScore = 0;
    let urduScore = 0;

    for (const t of tokens) {
      if (sindhiGrammarWords.has(t)) sindhiScore += 3;
      if (urduGrammarWords.has(t)) urduScore += 3;
    }

    if (sindhiExclusivePattern.test(text)) sindhiScore += 5;
    if (urduExclusiveChars.test(text)) urduScore += 2;

    if (sindhiScore > urduScore && sindhiScore >= 3) {
      return 'Sindhi';
    }
    return 'Urdu';
  }

  const romanUrduWords = new Set([
    'kya', 'kia', 'hai', 'hain', 'hy', 'kaise', 'kaisay', 'mujhe', 'mera', 'meri', 'mere',
    'apne', 'aap', 'talaq', 'khula', 'nikah', 'shadi', 'bachay', 'bachon', 'custody',
    'zameen', 'makan', 'property', 'jaidad', 'virasat', 'wirasat', 'hissa', 'adaalat', 'adalat',
    'court', 'kanoon', 'qanoon', 'tareeqa', 'tarika', 'bataen', 'batao', 'batayein',
    'karun', 'karoon', 'karen', 'sakta', 'sakti', 'nhi', 'nahi', 'hota', 'hoti',
    'chahiye', 'chaheye', 'shohar', 'biwi', 'walid', 'bhai', 'behan', 'dawa', 'stay',
    'intiqal', 'fard', 'registry', 'kabza', 'qabza', 'pe', 'par', 'mein', 'ko',
    'se', 'sy', 'karna', 'krna', 'hoga', 'hogi', 'bhi', 'haq', 'mehr', 'logon', 'haqooq'
  ]);

  const tokens = (text.toLowerCase().match(/\b[a-zA-Z]+\b/g) || []);
  if (tokens.length > 0) {
    let matchCount = 0;
    for (const t of tokens) {
      if (romanUrduWords.has(t)) matchCount++;
    }
    if (matchCount >= 2 || (tokens.length <= 5 && matchCount >= 1)) {
      return 'Roman Urdu';
    }
  }

  return 'English';
}

// 2. Clean raw hashes, emojis, and dividers
function cleanLegalText(text) {
  if (!text) return '';

  let cleaned = text.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1FA70}-\u{1FAFF}]/gu, '');

  const lines = cleaned.split('\n');
  const processed = [];

  for (let line of lines) {
    const stripped = line.trim();
    if (/^[-=_*]{3,}$/.test(stripped)) continue;
    if (/^#+\s*$/.test(stripped)) continue;
    line = line.replace(/^\s*#{1,6}\s*/, '');
    line = line.replace(/#{2,}/g, '');
    processed.push(line);
  }

  return processed.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// 3. Greeting checker
function isBasicGreeting(question) {
  const q = (question || '').toLowerCase().trim();
  const greetings = [
    'hi', 'hello', 'hey', 'salam', 'assalam', 'assalamu alaikum', 'assalam-o-alaikum', 'اسلام علیکم', 'السلام علیکم',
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

// 4. Targeted Statutory Legal Context Matcher (All Languages)
function getStatutoryContext(question) {
  const q = (question || '').toLowerCase();
  const sources = [];

  const matches = (keywords) => {
    for (const kw of keywords) {
      if (q.includes(kw.toLowerCase())) return true;
    }
    return false;
  };

  // 1. Constitutional Rights, Citizen Equality & Fundamental Rights
  if (matches([
    'حق', 'حقوق', 'برابری', 'مساوات', 'آئین', 'شہری', 'بنیادی حقوق', 'آئین پاکستان', 'آرٹیکل 25', 'آرٹیکل 4',
    'برابري', 'شهري', 'وڌيڪ حق', 'بنيادي حق',
    'haq', 'haqooq', 'barabri', 'aeen', 'ain', 'shehri', 'equality', 'equal rights', 'zyada haq', 'constitution', 'fundamental rights', 'article 25', 'article 4', 'citizen rights'
  ])) {
    sources.push({
      id: 'src_const_1',
      source: 'The Constitution of the Islamic Republic of Pakistan, 1973',
      page: 9,
      snippet: 'Article 25 (Equality of citizens): All citizens are equal before law and are entitled to equal protection of law. There shall be no discrimination on the basis of sex alone. Article 4: To enjoy the protection of law and to be treated in accordance with law is the inalienable right of every citizen.'
    });
  }

  // 2. Khula, Talaq, Dower/Mehr, Maintenance & Family Courts
  if (matches([
    'خلع', 'طلاق', 'مہر', 'حق مہر', 'فیملی کورٹ', 'نکاح', 'شادی', 'فسخ نکاح', 'نان نفقہ', 'خرچہ', 'عدت',
    'حق مهر', 'فيملي ڪورٽ', 'نڪاح', 'شادي', 'نان نفقو',
    'khula', 'talaq', 'mehr', 'haq mehr', 'family court', 'nikah', 'shadi', 'dower', 'divorce', 'maintenance', 'kharcha', 'iddat', 'dissolution of marriage'
  ])) {
    sources.push({
      id: 'src_fam_1',
      source: '15 Family Courts Act.pdf',
      page: 4,
      snippet: 'Section 5 & Schedule (Part I): Exclusive jurisdiction of Family Courts over dissolution of marriage (including Khula), dower, maintenance, restitution of conjugal rights, and custody of children.'
    });
    sources.push({
      id: 'src_fam_2',
      source: '11 Muslim Family Laws Ordinance (MFLO) 1961.pdf',
      page: 6,
      snippet: 'Sections 7 & 8: Procedure for Talaq and dissolution of marriage. Mandatory notice to Chairman Arbitration Council and 90 days reconciliation period.'
    });
    sources.push({
      id: 'src_fam_3',
      source: '14 Dissolution of Muslim Marriages Act.pdf',
      page: 2,
      snippet: 'Section 2: Grounds for decree for dissolution of marriage including cruelty, failure to provide maintenance for 2 years, desertion, and Khula.'
    });
  }

  // 3. Child Custody & Guardianship
  if (matches([
    'حضانت', 'نگرانی', 'بچے', 'بچوں کی کسٹڈی', 'سرپرستی', 'ولی', 'والدین', 'ملاقات کا حق', 'نابالغ',
    'ٻارن جي ڪسٽڊي', 'سرپرستي', 'والي', 'والدين', 'ملاقات جو حق',
    'custody', 'bachon ki custody', 'child custody', 'hizanat', 'sarparasti', 'guardian', 'guardianship', 'minor', 'visitation rights'
  ])) {
    sources.push({
      id: 'src_custody_1',
      source: '17 Guardians and Wards Act.pdf',
      page: 8,
      snippet: 'Sections 17 & 25: Welfare of the minor is paramount consideration in appointing guardians and determining custody. Mother has preferential right of hizanat up to statutory age limit.'
    });
  }

  // 4. Child Marriage Restraint
  if (matches([
    'کم عمری کی شادی', 'بچپن کی شادی', 'شادی کی عمر', 'چائلڈ میرج', 'کم عمر شادی',
    'ننڍي عمر جي شادي', 'ٻاروت واري شادي', 'شادي جي عمر', 'چائلڊ مئريج',
    'child marriage', 'kam umri ki shadi', 'underage marriage', 'minimum marriage age'
  ])) {
    sources.push({
      id: 'src_child_marriage',
      source: '18 Child Marriage Restraint Act.pdf',
      page: 3,
      snippet: 'Sections 3 & 4: Punishment for male adult solemnizing child marriage (under 18 for male, under 16/18 for female in Sindh). Violations punishable with imprisonment and fine.'
    });
  }

  // 5. Property, Land Revenue, Mutation (Intiqal), Fard, Registry & Qabza
  if (matches([
    'زمین', 'مکان', 'پراپرٹی', 'جائیداد', 'انتقال', 'فرد', 'رجسٹری', 'قبضہ', 'پٹواری', 'ریونیو', 'فرد ملکیت', 'خسرہ', 'بیعانہ', 'بیع نامہ', 'ہبہ',
    'زمين', 'مڪان', 'ملڪيت', 'پراپرٽي', 'انتقال', 'فرد', 'رجسٽري', 'قبضو', 'پٽواري', 'ريوينيو',
    'property', 'zameen', 'makan', 'jaidad', 'intiqal', 'fard', 'registry', 'qabza', 'kabza', 'patwari', 'bayana', 'sale deed', 'hiba', 'land dispute'
  ])) {
    sources.push({
      id: 'src_prop_1',
      source: '44 THE TRANSFER OF PROPERTY ACT, 1882.pdf',
      page: 24,
      snippet: 'Section 54 (Sale) & Section 122 (Gift/Hiba): Sale of tangible immovable property worth over Rs. 100 must be by registered instrument with lawful consideration.'
    });
    sources.push({
      id: 'src_prop_2',
      source: '45 THE WEST PAKISTAN LAND-REVENUE ACT, 1967.pdf',
      page: 18,
      snippet: 'Sections 42 & 44 (Mutation/Intiqal & Record of Rights): Mandatory procedure for entering report of right acquisition in land with Patwari/Revenue Officer and sanctioning mutation.'
    });
    sources.push({
      id: 'src_prop_3',
      source: '40 THE SPECIFIC RELIEF ACT, 1877.pdf',
      page: 11,
      snippet: 'Sections 8 & 9 (Recovery of Possession): Suit by person dispossessed of immovable property without consent and otherwise than in due course of law.'
    });
  }

  // 6. Succession, Inheritance & Legal Heirs
  if (matches([
    'وراثت', 'ورثاء', 'ترکہ', 'حصہ', 'جانشینی', 'سکسیشن سرٹیفکیٹ', 'قانونی وارث', 'وراثت کی تقسیم',
    'وارث', 'ترڪو', 'حصو', 'سڪسيسن سرٽيفڪيٽ', 'قانوني وارث',
    'virasat', 'wirasat', 'waris', 'hissa', 'inheritance', 'succession', 'succession certificate', 'legal heirs', 'letter of administration'
  ])) {
    sources.push({
      id: 'src_succ_1',
      source: '54 THE SUCCESSION ACT 1925.pdf',
      page: 15,
      snippet: 'Part X Sections 370-388: Grant of Succession Certificate and Letter of Administration for debts, securities, and movable property of a deceased person to verified legal heirs.'
    });
  }

  // 7. Stay Orders, Temporary Injunctions & Civil Procedure (CPC)
  if (matches([
    'اسٹے', 'حکم امتناعی', 'دعویٰ', 'سول کورٹ', 'دیوانی مقدمہ', 'اپیل', 'سی پی سی', 'ڈگری', 'حکم امتناع',
    'اسٽي', 'حڪم امتناعي', 'دعويٰ', 'سول ڪورٽ', 'اپيل', 'سي پي سي',
    'stay', 'stay order', 'hukam imtanai', 'dawa', 'civil suit', 'cpc', 'injunction', 'temporary injunction', 'order 39'
  ])) {
    sources.push({
      id: 'src_cpc_1',
      source: '38 Code of Civil Procedure (CPC).pdf',
      page: 72,
      snippet: 'Order 39 Rules 1 & 2 & Section 9: Grant of temporary injunction / stay order based on prima facie case, irreparable loss, and balance of convenience.'
    });
  }

  // 8. Contracts, Agreements & Breach
  if (matches([
    'معاہدہ', 'اقرار نامہ', 'ایگریمنٹ', 'معاہدے کی خلاف ورزی', 'ہرجانہ',
    'معاهدو', 'اقرار نامو', 'ايگريمنٽ', 'معاهدي جي ڀڃڪڙي', 'هرجانو',
    'muaheda', 'agreement', 'iqrarnama', 'contract', 'breach of contract', 'damages', 'consideration'
  ])) {
    sources.push({
      id: 'src_contract_1',
      source: '41 THE CONTRACT ACT, 1872.pdf',
      page: 14,
      snippet: 'Sections 10 & 73: All agreements are contracts if made by free consent of parties competent to contract for lawful consideration. Section 73: Compensation for loss caused by breach.'
    });
  }

  // 9. Criminal Law, Murder, FIR, Fraud & Bail (PPC & CrPC)
  if (matches([
    'قتل', 'دفعہ 302', 'ایف آئی آر', 'ضمانت', 'جرم', 'دھوکہ دہی', 'دفعہ 420', 'چیک باؤنس', 'دفعہ 489', 'دھمکی', 'پی پی سی', 'فوجداری',
    'ڏوھ', 'ايف آئي آر', 'ڌوڪيبازي', 'چيڪ بائونس', 'ڌمڪي', 'پي پي سي',
    'qatl', 'murder', 'section 302', 'ppc 302', 'fir', 'zamanat', 'bail', '420', 'cheque bounce', '489f', 'police', 'criminal offense', 'fraud'
  ])) {
    sources.push({
      id: 'src_ppc_1',
      source: 'Pakistan Penal Code, 1860 (PPC)',
      page: 86,
      snippet: 'Section 302: Punishment of Qatl-i-Amd (premeditated murder) by death or imprisonment for life. CrPC Section 497: Provisions governing grant or refusal of bail in non-bailable offenses.'
    });
  }

  // If question is a greeting or general question with no matched legal statute, return EMPTY array
  return sources;
}

/**
 * Executes a legal query against the Groq API with multi-key failover
 */
async function askLegalQuestion({ question, model = 'qwen/qwen3.8-27b', temperature = 0.3, language = 'Auto-Detect' }) {
  if (!question || !question.trim()) {
    return { error: 'Question is required' };
  }

  const targetLanguage = (!language || language === 'Auto-Detect') ? detectUserLanguage(question) : language;
  const sources = isBasicGreeting(question) ? [] : getStatutoryContext(question);

  const contextText = sources.length > 0
    ? sources.map((s, idx) => `[Source ${idx + 1}: ${s.source} | Page ${s.page}]\n${s.snippet}`).join('\n\n---\n\n')
    : 'No specific statutory document pre-attached for this query.';

  const systemPrompt = `You are "Barq-e-Insaf" (برقِ انصاف) - an expert, authoritative AI legal information assistant for Pakistan.
You assist citizens and legal practitioners with accurate, grounded legal information strictly adhering to the statutory laws of Pakistan.

STRICT LANGUAGE REQUIREMENT:
The user has asked their question in: **${targetLanguage}**.
You MUST answer completely and exclusively in **${targetLanguage}**.
- If **Urdu** (اردو): Answer completely in formal, fluent, respectful Urdu (اردو). Explain legal concepts clearly using proper Pakistani legal Urdu vocabulary (مثلاً: آئینِ پاکستان، دفعہ، فیملی کورٹ، حقِ مہر، نان و نفقہ، دعویٰ). NEVER reply in Sindhi, Hindi, or English when the user asked in Urdu.
- If **Sindhi** (سنڌي): Answer completely in standard, authentic Sindhi (سنڌي) (مثلاً: پاڪستان جي آئين جو آرٽيڪل، فيملي ڪورٽس ايڪٽ، حق مهر، والدين جو حق). NEVER reply in Urdu or English when the user asked in Sindhi.
- If **Roman Urdu**: Answer completely in natural, respectful, fluent Roman Urdu (e.g. "Aap Pakistan ke Aeen 1973 ke Article 25 ke mutabiq...").
- If **English**: Answer in structured, professional English.

ZERO-HALLUCINATION & CITATION RULES:
1. Ground your answer in the relevant statutory context whenever applicable.
2. In your answer, EXPLICITLY specify the exact Law name and Section / Article numbers (e.g. "Constitution of Pakistan, 1973 - Article 25 & Article 4", "Family Courts Act, 1964 - Section 5", "Code of Civil Procedure, 1908 - Order 39 Rules 1 & 2").
3. DO NOT invent fake laws, section numbers, or legal precedents. If a question is outside statutory legal scope or a greeting, respond politely and clarify what Pakistan legal area you can help with.
4. Format your response cleanly:
   - Use clean numbered points (e.g. "1. Legal Provision:", "2. Procedure:").
   - DO NOT use markdown headers or hashes (NEVER output '#', '##', or '###').
   - DO NOT use emojis (no ⚖️, 📜, 🏛️).
   - DO NOT use divider lines ('---' or '___').
5. End with the formal legal awareness disclaimer in **${targetLanguage}**:
   - In Urdu: "نوٹ: یہ معلومات قانونی آگاہی کے لیے ہیں۔ عدالتی کارروائی کے لیے کسی مستند وکیل سے رجوع کریں۔"
   - In Sindhi: "نوٽ: اها معلومات قانوني ڄاڻ لاءِ آهي. عدالتي معاملي لاءِ ڪنهن مستند وڪيل سان رابطو ڪريو."
   - In Roman Urdu: "Note: Yeh maloomat qanooni aagahi ke liye hain. Adalati karwayi ke liye kisi verified licensed wakeel se rujoo karein."
   - In English: "Note: This is general legal information for awareness and does not constitute formal legal counsel. For court representation, consult a licensed advocate."`;

  const userMessage = `Statutory Legal Context:
${contextText}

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
          max_tokens: 500,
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
      continue;
    }
  }

  return {
    answer: `Error connecting to AI service: ${lastError ? lastError.message : 'Unknown error'}`,
    sources: sources,
    detected_language: targetLanguage
  };
}

module.exports = {
  askLegalQuestion,
  detectUserLanguage,
  cleanLegalText,
  getStatutoryContext
};
