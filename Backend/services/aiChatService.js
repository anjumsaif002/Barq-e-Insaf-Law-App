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

// 1. Precision Multi-lingual Language Detector (Urdu, Sindhi, Roman Urdu, English)
function detectUserLanguage(text) {
  if (!text || !text.trim()) return 'English';

  const trimmed = text.trim();

  // 1. Arabic script detection (Urdu vs Sindhi)
  const arabicPattern = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
  if (arabicPattern.test(trimmed)) {
    // Sindhi exclusive letters (strictly Sindhi - NOT standard Urdu letters)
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

    const tokens = trimmed.split(/[\s،۔!؟?.,;:'"()[\]{}]+/).filter(Boolean);
    let sindhiScore = 0;
    let urduScore = 0;

    for (const t of tokens) {
      if (sindhiGrammarWords.has(t)) sindhiScore += 3;
      if (urduGrammarWords.has(t)) urduScore += 3;
    }
    if (sindhiExclusivePattern.test(trimmed)) sindhiScore += 5;
    if (urduExclusiveChars.test(trimmed)) urduScore += 2;

    if (sindhiScore > urduScore && sindhiScore >= 3) {
      return 'Sindhi';
    }
    return 'Urdu';
  }

  // 2. Latin script detection (English vs Roman Urdu)
  // Strong indicators of English grammar and question structure
  const englishStopWords = new Set([
    'the', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'for', 'to', 'of', 'with', 'by',
    'from', 'about', 'what', 'which', 'who', 'whom', 'whose', 'where', 'when', 'why', 'how',
    'can', 'could', 'would', 'should', 'do', 'does', 'did', 'tell', 'give', 'procedure',
    'requirements', 'rules', 'law', 'laws', 'rights', 'under', 'explained', 'short',
    'answer', 'details', 'please', 'app', 'used', 'this', 'that', 'between', 'into',
    'through', 'during', 'before', 'after', 'above', 'below', 'legal', 'case', 'court',
    'price', 'cost', 'fee', 'file', 'filing', 'process'
  ]);

  // Distinct Roman Urdu grammatical markers (functional syntax words that never occur in English)
  const romanUrduGrammarMarkers = new Set([
    'ka', 'ki', 'ke', 'k', 'ko', 'se', 'sy', 'say', 'me', 'mein', 'men', 'mai', 'main',
    'ne', 'nay', 'par', 'pe', 'pr', 'bhi', 'toh', 'to', 'kya', 'kia', 'hai', 'hain', 'hy', 'he',
    'tha', 'thi', 'the', 'hoga', 'hogi', 'honge', 'hota', 'hoti', 'hote', 'kaise', 'kese',
    'kaisay', 'kyun', 'kyu', 'kab', 'kahan', 'kidhar', 'kon', 'kaun', 'batao', 'bataen',
    'batayein', 'bataiye', 'btao', 'chahiye', 'chaheye', 'chahye', 'karna', 'krna', 'karo',
    'kro', 'karein', 'karen', 'karta', 'karti', 'mujhe', 'mjhe', 'mera', 'meri', 'mere',
    'apna', 'apne', 'apni', 'aap', 'tum', 'hum', 'unka', 'unki', 'unke', 'chota', 'choti',
    'chote', 'mukhtasar', 'sahi', 'galat', 'acha', 'bura', 'tarika', 'tareeqa', 'tarka',
    'tareeka', 'zaroori', 'zaruri', 'sa', 'si', 'kisi', 'liye', 'lye', 'waqt'
  ]);

  // Broad Roman Urdu vocabulary (including legal terms common in Urdu conversation)
  const romanUrduVocabulary = new Set([
    ...romanUrduGrammarMarkers,
    'talak', 'talaq', 'shadi', 'nikah', 'bache', 'bachay', 'bachon', 'shohar', 'biwi',
    'walid', 'bhai', 'behan', 'zameen', 'makan', 'jaidad', 'qabza', 'kabza', 'virasat',
    'wirasat', 'hissa', 'hissay', 'dawa', 'daawa', 'zamanat', 'thana', 'police', 'wakeel',
    'vakil', 'khula', 'mehr', 'haq', 'haqooq', 'logon', 'zyada', 'ziada'
  ]);

  const rawTokens = (trimmed.toLowerCase().match(/\b[a-z]+\b/g) || []);
  let engCount = 0;
  let romanGrammarCount = 0;
  let romanVocabCount = 0;

  for (const t of rawTokens) {
    if (englishStopWords.has(t)) engCount++;
    if (romanUrduGrammarMarkers.has(t)) romanGrammarCount++;
    if (romanUrduVocabulary.has(t)) romanVocabCount++;
  }

  // If distinct Roman Urdu grammatical markers exist, it's Roman Urdu (e.g., "ka", "ki", "kya", "hai", "batao", "chota sa")
  if (romanGrammarCount >= 1 && (romanGrammarCount >= engCount || engCount < 3)) {
    return 'Roman Urdu';
  }

  // Purely English if English grammatical tokens heavily outweigh Roman Urdu tokens
  if (engCount > romanVocabCount && engCount >= 2) {
    return 'English';
  }

  // If isolated legal terms (like "khula", "talaq") without Roman Urdu grammar, and English words present
  if (engCount >= 1 && romanGrammarCount === 0) {
    return 'English';
  }

  if (romanVocabCount >= 2) {
    return 'Roman Urdu';
  }

  return 'English';
}

// 2. Conciseness / Short Answer Detector
function detectConciseness(text) {
  const q = (text || '').toLowerCase();
  const shortPhrases = [
    'chota sa', 'choti si', 'chota', 'choti', 'mukhtasar', 'short answer', 'short me', 'short mein',
    'in short', 'briefly', 'in brief', 'brief', 'summary', 'summarize', '1 line', 'one line',
    'ek line', 'aik line', '2 lines', 'two lines', 'kam alfaz', 'kam lafzon', 'مختصر', 'چھوٹا سا', 'چھوٹی سی', 'خلاصہ', 'ٿورڙو'
  ];
  return shortPhrases.some(p => q.includes(p));
}

// 3. App Knowledge / Barq-e-Insaf Inquiry Detector
function isAppInquiry(text) {
  const q = (text || '').toLowerCase();
  const appPhrases = [
    'what is this app', 'about this app', 'app used for', 'about the app', 'app ka kya faida',
    'app kis liye', 'barq-e-insaf app', 'barq e insaf app', 'app ke bare me', 'app ke baare mein',
    'how does this app work', 'app info', 'app functionality', 'app kyu banayi', 'app kya karti hai',
    'app me kya hai', 'app mein kya hai', 'app ka maqsad', 'yeh app kya hai', 'ye app kis liye',
    'is app ka kya kaam', 'is app ka use', 'what does this app do', 'explain this app', 'app details',
    'ایہہ ایپ', 'ایپ کس لیے', 'ایپ کا کیا فائدہ', 'ایپ کے بارے میں', 'یہ ایپ کیا ہے', 'ایپ کا مقصد', 'ایپ کیا کرتی ہے',
    'هيءَ ايپ', 'ايپ ڇا لاءِ آهي', 'ايپ بابت'
  ];
  return appPhrases.some(p => q.includes(p));
}

// 4. Clean raw hashes, emojis, and dividers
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

// 5. Greeting checker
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

// 6. Targeted Statutory Legal Context Matcher (All Languages)
function getStatutoryContext(question) {
  const q = (question || '').toLowerCase();
  const sources = [];

  const matches = (keywords) => {
    for (const kw of keywords) {
      if (q.includes(kw.toLowerCase())) return true;
    }
    return false;
  };

  // App Ecosystem Context
  if (isAppInquiry(question)) {
    sources.push({
      id: 'src_app_platform',
      source: 'Barq-e-Insaf Platform Architecture & Ecosystem Guide',
      page: 1,
      snippet: `Barq-e-Insaf Platform Ecosystem Details:
1. SBC Verified Advocates Network: Connects citizens struggling to find trustworthy legal counsel directly with real, licensed Sindh Bar Council (SBC) verified advocates.
2. Case Builder: Citizens can build, structure, and document their legal cases step-by-step directly within the app before meeting an advocate.
3. 100% Free Initial Consultancy: Citizens can browse verified advocates and request consultation sessions. Advocates can review and accept consultancy requests. Initial legal consultancy is completely free of cost for citizens.
4. Digital Representation Agreement & Attendance Commitment: Both parties execute a legally binding digital agreement upon booking so that citizens must appear at their scheduled consultancy time slot.
5. NGO & Media Dashboards: Dedicated screens and heatmaps allow NGOs and Media organizations to monitor case ratios and identify regional distribution where specific cases (e.g., family or property disputes) are higher. Citizens can also directly approach NGOs for aid, publicity, and social support.
6. AI Legal Assistant: Multilingual 24/7 statutory legal guidance assistant specializing in Pakistan laws, primarily focused on Family Law (Nikah, Khula, Talaq, Custody, Child Marriage) and Property/Land Law (Ownership, Mutation, Specific Relief, Succession), as well as Fundamental Constitutional Rights and Civil Procedure.`
    });
  }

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
    'khula', 'talaq', 'talak', 'mehr', 'haq mehr', 'family court', 'nikah', 'shadi', 'dower', 'divorce', 'maintenance', 'kharcha', 'iddat', 'dissolution of marriage'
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
    'زمين', 'مڪان', 'ملڪيت', 'پراپرٽي', 'انتقال', 'فرد', 'رجسٽري', 'قبضو', 'پٽواري', 'ريوينيئو',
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
    'ڏوهہ', 'ايف آءِ آر', 'ڌوڪيبازي', 'چيڪ باءُنس', 'ڌمڪي', 'پي پي سي',
    'qatl', 'murder', 'section 302', 'ppc 302', 'fir', 'zamanat', 'bail', '420', 'cheque bounce', '489f', 'police', 'criminal offense', 'fraud'
  ])) {
    sources.push({
      id: 'src_ppc_1',
      source: 'Pakistan Penal Code, 1860 (PPC)',
      page: 86,
      snippet: 'Section 302: Punishment of Qatl-i-Amd (premeditated murder) by death or imprisonment for life. CrPC Section 497: Provisions governing grant or refusal of bail in non-bailable offenses.'
    });
  }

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
  const isShortAnswer = detectConciseness(question);
  const isAppQuestion = isAppInquiry(question);
  const sources = isBasicGreeting(question) ? [] : getStatutoryContext(question);

  const contextText = sources.length > 0
    ? sources.map((s, idx) => `[Source ${idx + 1}: ${s.source} | Page ${s.page}]\n${s.snippet}`).join('\n\n---\n\n')
    : 'No specific statutory document pre-attached for this query.';

  let systemPrompt = `You are "Barq-e-Insaf" (برقِ انصاف) - an expert, authoritative AI legal information assistant for Pakistan.
You assist citizens and legal practitioners with accurate, grounded legal information strictly adhering to the statutory laws of Pakistan.

STRICT LANGUAGE REQUIREMENT:
The user has asked their question in: **${targetLanguage}**.
You MUST answer completely and directly in **${targetLanguage}**.
- If **Roman Urdu**: Answer completely and directly in natural, fluent, respectful Roman Urdu (Urdu written using English/Latin alphabet, e.g. "Khula lene ke liye Family Courts Act, 1964 ke tehat..."). NEVER reply in English, and NEVER output Arabic/Urdu script when Roman Urdu is detected.
- If **English**: Answer completely in professional, structured English.
- If **Urdu** (اردو): Answer completely in formal, fluent, respectful Urdu (اردو) script. Explain legal concepts clearly using proper Pakistani legal Urdu vocabulary (مثلاً: آئینِ پاکستان، دفعہ، فیملی کورٹ، حقِ مہر، نان و نفقہ، دعویٰ). NEVER reply in Sindhi or English.
- If **Sindhi** (سنڌي): Answer completely in standard, authentic Sindhi (سنڌي) script (مثلاً: پاڪستان جي آئين جو آرٽيڪل، فيملي ڪورٽس ايڪٽ، حق مهر، والدين جو حق). NEVER reply in Urdu or English.

ABSOLUTE BEHAVIORAL RULES:
1. NEVER lecture the user about language.
2. NEVER say "It appears there is a language mismatch" or mention "system instructions" or "session settings".
3. NEVER apologize for language or discuss language instructions.
4. Answer IMMEDIATELY and DIRECTLY in ${targetLanguage}.`;

  if (isShortAnswer) {
    systemPrompt += `

USER LENGTH REQUIREMENT:
The user has specifically asked for a SHORT / CONCISE answer (e.g. "chota sa", "short answer", "mukhtasar", "briefly").
You MUST provide a direct, highly concise answer in 2 to 4 sentences or 3 short bullet points maximum.
Omit lengthy preambles, historical backgrounds, or unnecessary pleasantries. Directly provide the key legal answer and cited Act/Section.`;
  }

  if (isAppQuestion) {
    systemPrompt += `

APP KNOWLEDGE DIRECTIVE:
The user is asking about the Barq-e-Insaf app/platform.
Accurately explain the complete Barq-e-Insaf platform ecosystem based on the provided platform documentation:
1. Connecting citizens struggling to find lawyers with real, licensed Sindh Bar Council (SBC) verified advocates.
2. Case Builder allowing citizens to build, structure, and document their cases step-by-step.
3. Initial legal consultancy is 100% FREE OF COST for citizens.
4. Digital Representation Agreement signed by both citizen and lawyer upon booking so the citizen is committed to appearing at the booked time slot.
5. NGO & Media dashboards with live case ratio statistics and heatmaps so they can monitor regional case densities (where which cases are higher), and citizens can directly approach them for help.
6. AI Legal Assistant providing statutory legal knowledge on Family and Property laws.`;
  }

  systemPrompt += `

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
  const maxTokensLimit = isShortAnswer ? 220 : 380;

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
          max_tokens: maxTokensLimit,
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
  detectConciseness,
  isAppInquiry,
  cleanLegalText,
  getStatutoryContext
};
