const pdfParse = require('pdf-parse');
const { callAIWaterfall, extractJsonObject, normalizeCategory } = require('./nemoAI');

const RECURRING_KEYWORDS = [
  'netflix', 'spotify', 'amazon prime', 'prime video', 'hotstar', 'disney',
  'youtube', 'apple', 'icloud', 'google one', 'gym', 'cult.fit', 'fitness',
  'rent', 'lease', 'maintenance', 'electricity', 'water bill', 'gas bill',
  'broadband', 'airtel', 'jio', 'act fibernet', 'wifi', 'internet',
  'emi', 'loan', 'sip', 'mutual fund', 'insurance', 'lic', 'salary', 'payroll',
];

const KEYWORD_CATEGORIES = [
  { pattern: /\b(salary|payroll|wages|stipend|dividend|interest\s+credit|bonus)\b/i, category: 'Salary & Income', isIncome: true },
  { pattern: /\b(refund|cashback|reimbursement)\b/i, category: 'Other', isIncome: true },
  { pattern: /\b(swiggy|zomato|starbucks|cafe|coffee|restaurant|mcdonald|kfc|domino|pizza|dining|bakery|food)\b/i, category: 'Food & Dining' },
  { pattern: /\b(blinkit|zepto|instamart|bigbasket|dmart|supermarket|grocery|groceries|walmart|whole\s*foods|trader\s*joe)\b/i, category: 'Groceries' },
  { pattern: /\b(uber|ola|rapido|lyft|metro|irctc|railway|flight|indigo|fuel|petrol|diesel|shell|hpcl|bpcl|parking|toll)\b/i, category: 'Transport' },
  { pattern: /\b(netflix|spotify|prime|hotstar|disney|youtube|apple\.com|icloud|subscription|membership)\b/i, category: 'Subscriptions' },
  { pattern: /\b(rent|landlord|housing|society|maintenance|mortgage)\b/i, category: 'Housing & Rent' },
  { pattern: /\b(electricity|bescom|tata\s*power|water|gas|airtel|jio|vodafone|vi\b|broadband|internet|wifi|recharge|utility)\b/i, category: 'Utilities' },
  { pattern: /\b(amazon|flipkart|myntra|ajio|nykaa|zara|h&m|ikea|mall|store|shopping)\b/i, category: 'Shopping' },
  { pattern: /\b(pharmacy|apollo|medplus|1mg|pharmeasy|hospital|clinic|doctor|dental|gym|cult\.fit|fitness)\b/i, category: 'Health & Fitness' },
  { pattern: /\b(bookmyshow|pvr|inox|cinema|movie|concert|steam|playstation|xbox|gaming)\b/i, category: 'Entertainment' },
  { pattern: /\b(udemy|coursera|tuition|school|college|university|books)\b/i, category: 'Education' },
];

function categorizeDescription(description, typeHint) {
  const desc = String(description || '');
  for (const rule of KEYWORD_CATEGORIES) {
    if (rule.pattern.test(desc)) {
      return rule.category;
    }
  }
  return typeHint === 'INCOME' ? 'Salary & Income' : 'Other';
}

function isRecurringDescription(description) {
  const lower = String(description || '').toLowerCase();
  return RECURRING_KEYWORDS.some((kw) => lower.includes(kw));
}

function normalizeDate(rawDate) {
  if (!rawDate) return new Date().toISOString().slice(0, 10);
  const str = String(rawDate).trim();

  // YYYY-MM-DD or YYYY/MM/DD
  let m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  m = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (m) {
    const day = parseInt(m[1], 10);
    const month = parseInt(m[2], 10);
    let year = m[3];
    if (year.length === 2) year = `20${year}`;
    // Handle MM/DD/YYYY if month > 12
    if (month > 12 && day <= 12) {
      return `${year}-${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}`;
    }
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  // DD-MMM-YYYY or DD MMM YYYY or DD-MMM-YY (e.g. 12-Dec-2026, 15 Jan 2026)
  m = str.match(/^(\d{1,2})[\s-]([A-Za-z]{3,9})[\s-](\d{2,4})$/);
  if (m) {
    const months = {
      jan: '01', january: '01',
      feb: '02', february: '02',
      mar: '03', march: '03',
      apr: '04', april: '04',
      may: '05',
      jun: '06', june: '06',
      jul: '07', july: '07',
      aug: '08', august: '08',
      sep: '09', sept: '09', september: '09',
      oct: '10', october: '10',
      nov: '11', november: '11',
      dec: '12', december: '12',
    };
    const monthNum = months[m[2].toLowerCase()];
    if (monthNum) {
      const day = String(parseInt(m[1], 10)).padStart(2, '0');
      const year = m[3].length === 2 ? `20${m[3]}` : m[3];
      return `${year}-${monthNum}-${day}`;
    }
  }

  // Fallback Date.parse
  const parsed = Date.parse(str);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }

  return new Date().toISOString().slice(0, 10);
}

function normalizeTransactions(list) {
  if (!Array.isArray(list)) return [];
  const results = [];

  for (const item of list) {
    if (!item) continue;
    const rawAmount = typeof item.amount === 'number'
      ? item.amount
      : parseFloat(String(item.amount || '').replace(/[^0-9.-]/g, ''));
    if (!Number.isFinite(rawAmount) || rawAmount === 0) continue;

    const amount = Math.round(Math.abs(rawAmount) * 100) / 100;
    const description = String(item.description || 'Bank Transaction').trim().replace(/\s+/g, ' ').slice(0, 140);
    const type = String(item.type || '').toUpperCase() === 'INCOME' ? 'INCOME' : 'EXPENSE';
    const category = item.category
      ? normalizeCategory(item.category)
      : categorizeDescription(description, type);
    const isRecurring = typeof item.isRecurring === 'boolean'
      ? item.isRecurring
      : isRecurringDescription(description);

    results.push({
      date: normalizeDate(item.date),
      description,
      amount,
      type,
      category,
      isRecurring,
    });
  }

  return results;
}

function parseStatementWithRegex(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 10);

  const dateRegex = /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}[\s-][A-Za-z]{3,9}[\s-]\d{2,4})\b/;
  const amountRegex = /(?:[₹$€£]|Rs\.?|INR)?\s*([+-]?\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|[+-]?\d+(?:\.\d{1,2})?)\s*(?:\(?\s*(CR|DR|Credit|Debit)\.?\s*\)?)?(?=\s|$|\)|[^\w.])/gi;

  const extracted = [];

  for (const line of lines) {
    // Skip header/footer/balance-only lines
    if (/^(date|particulars|description|narration|opening balance|closing balance|statement|page\s+\d)/i.test(line)) {
      continue;
    }

    const dateMatch = line.match(dateRegex);
    if (!dateMatch) continue;

    const rawDate = dateMatch[1];
    const rest = line.slice(dateMatch[0].length).trim();

    const amountMatches = [...rest.matchAll(amountRegex)].filter((m) => {
      const numStr = m[1].replace(/,/g, '');
      const digitsOnly = numStr.replace(/^[+-]/, '');
      const val = Math.abs(parseFloat(numStr));
      if (!Number.isFinite(val) || val <= 0) return false;
      const hasDecimalOrMarker = m[0].includes('.') || Boolean(m[2]) || /[₹$€£]|Rs|INR/i.test(m[0]);
      // Skip long integer-only reference/UTR/cheque numbers (9+ digits without decimals or currency)
      if (!hasDecimalOrMarker && digitsOnly.length >= 9) return false;
      return hasDecimalOrMarker || val >= 10;
    });

    if (amountMatches.length === 0) continue;

    // If there are multiple numbers (e.g., Debit/Credit + Running Balance), the transaction amount is usually the second-to-last
    const chosen = amountMatches.length >= 2 ? amountMatches[amountMatches.length - 2] : amountMatches[0];
    const rawNum = parseFloat(chosen[1].replace(/,/g, ''));
    const marker = (chosen[2] || '').toUpperCase();

    const firstAmountIdx = rest.indexOf(amountMatches[0][0]);
    const description = (firstAmountIdx > 0 ? rest.slice(0, firstAmountIdx) : rest)
      .replace(/\b(CR|DR|UPI|IMPS|NEFT)\b/gi, (m) => m.toUpperCase())
      .trim() || 'Bank Transaction';

    const isCredit = marker === 'CR'
      || marker === 'CREDIT'
      || (rawNum > 0 && /\b(salary|credit|cr\b|refund|cashback|deposit|interest\s+credit|dividend)\b/i.test(description))
      || chosen[1].startsWith('+');

    const isDebit = marker === 'DR'
      || marker === 'DEBIT'
      || chosen[1].startsWith('-');

    const type = isCredit && !isDebit ? 'INCOME' : 'EXPENSE';

    extracted.push({
      date: normalizeDate(rawDate),
      description: description.slice(0, 140),
      amount: Math.round(Math.abs(rawNum) * 100) / 100,
      type,
      category: categorizeDescription(description, type),
      isRecurring: isRecurringDescription(description),
    });
  }

  return extracted;
}

function buildSummary(transactions) {
  let totalIncome = 0;
  let totalExpenses = 0;
  const categories = {};

  for (const tx of transactions) {
    if (tx.type === 'INCOME') {
      totalIncome += tx.amount;
    } else {
      totalExpenses += tx.amount;
      categories[tx.category] = Math.round(((categories[tx.category] || 0) + tx.amount) * 100) / 100;
    }
  }

  return {
    totalIncome: Math.round(totalIncome * 100) / 100,
    totalExpenses: Math.round(totalExpenses * 100) / 100,
    categories,
  };
}

async function parsePdfWithGeminiNative(buffer, systemPrompt) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return [];
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [
          {
            role: 'user',
            parts: [
              { text: 'Extract all transactions from this bank statement PDF.' },
              { inlineData: { mimeType: 'application/pdf', data: buffer.toString('base64') } },
            ],
          },
        ],
        generationConfig: { temperature: 0.1, maxOutputTokens: 2500, responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.warn(`[pdfParser] Gemini Native PDF error ${res.status}:`, errText.slice(0, 300));
      return [];
    }
    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = extractJsonObject(rawText);
    if (!parsed) {
      console.warn('[pdfParser] Gemini Native PDF returned unparseable JSON');
      return [];
    }
    const list = Array.isArray(parsed) ? parsed : parsed?.transactions;
    return normalizeTransactions(list);
  } catch (err) {
    console.warn('[pdfParser] Gemini Native PDF request failed:', err.message);
    return [];
  }
}

/**
 * Parse a bank statement PDF Buffer into structured transactions and summary.
 * Uses pdf-parse + AI Waterfall, with Gemini Native PDF fallback for scanned/non-standard PDFs.
 */
async function parseBankStatementPdf(buffer) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Empty or invalid PDF buffer');
  }

  let rawText = '';
  try {
    const pdfData = await pdfParse(buffer);
    rawText = (pdfData?.text || '').trim();
  } catch (err) {
    console.warn('[pdfParser] pdf-parse failed, trying Gemini Native PDF:', err.message);
  }

  const systemPrompt = `You are a financial document parser. Extract all bank transactions from the statement text.
Return ONLY valid JSON with this exact shape:
{
  "transactions": [
    {
      "date": "YYYY-MM-DD",
      "description": "Clean merchant or transaction description",
      "amount": 1234.56,
      "type": "INCOME" | "EXPENSE",
      "category": "Food & Dining" | "Groceries" | "Transport" | "Shopping" | "Utilities" | "Housing & Rent" | "Entertainment" | "Health & Fitness" | "Subscriptions" | "Salary & Income" | "Education" | "Other",
      "isRecurring": boolean
    }
  ]
}
Rules:
- "amount" must always be a positive number.
- Ignore opening/closing balance summary lines and headers.
- Detect recurring bills/subscriptions/salary accurately.`;

  let extractedTransactions = [];

  if (rawText) {
    const truncatedText = rawText.slice(0, 18000);
    const aiResult = await callAIWaterfall(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: truncatedText },
      ],
      { temperature: 0.1, jsonMode: true }
    );

    if (aiResult?.parsed) {
      const rawList = Array.isArray(aiResult.parsed)
        ? aiResult.parsed
        : aiResult.parsed.transactions;
      extractedTransactions = normalizeTransactions(rawList);
    }
  }

  // Run Gemini Native PDF whenever AI waterfall failed or returned < 2 transactions
  if (extractedTransactions.length < 2) {
    const nativeTransactions = await parsePdfWithGeminiNative(buffer, systemPrompt);
    if (nativeTransactions.length > extractedTransactions.length) {
      extractedTransactions = nativeTransactions;
    }
  }

  // Regex fallback if both AI waterfall and Gemini Native PDF yielded no transactions
  if (extractedTransactions.length === 0 && rawText) {
    extractedTransactions = parseStatementWithRegex(rawText);
  }

  const summary = buildSummary(extractedTransactions);

  return {
    extractedTransactions,
    summary,
  };
}

module.exports = {
  parseBankStatementPdf,
  parseBankStatement: parseBankStatementPdf,
  parseStatementWithRegex,
  buildSummary,
};
