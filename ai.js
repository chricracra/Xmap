// =====================================================
// AI.JS — Gemini API + Prompt Templates
// =====================================================

const API_KEY = "AIzaSyArhxDFmGeC4oWLXFRpzcBnSWEFV7r1o4g";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${API_KEY}`;

// --- Prompt Templates per Modalità ---

const PROMPTS = {
    tecnico: (text, query) => `Sei un esperto di didattica scientifica. L'utente ti ha fornito un documento esteso e vuole creare delle mappe concettuali mirate ESCLUSIVAMENTE sul seguente argomento generale: "${query}".

REGOLE:
- Cerca nel documento tutte le informazioni relative a: "${query}".
- Ignora tutto il resto del documento non pertinente.
- Non creare un'unica mappa gigante. Suddividi l'argomento "${query}" in 3-5 sotto-argomenti logici (es. Introduzione, Componente A, Componente B).
- Restituisci ESATTAMENTE un array contenente dalle 3 alle 5 mappe.
- Usa il nome del sotto-argomento specifico come 'title'.
- Per ogni mappa (sotto-argomento): estrai 4-8 concetti hub (molto dettagliati).
- Per ogni hub: 3-6 sotto-concetti o spiegazioni specifiche.
- Focus su: processi, definizioni, relazioni causa-effetto, classificazioni.
- Aggiungi definizioni e contesto per rendere le mappe complete.
- Usa mini-frasi (max 8-12 parole) per dare vero contesto e spiegare i collegamenti.

Formato JSON array:
[
  {"title":"Sotto-argomento 1","clusters":[{"hub":"...","children":["...","..."]}]},
  {"title":"Sotto-argomento 2","clusters":[{"hub":"...","children":["...","..."]}]}
]

Testo del documento:
${text}`,

    letterario: (text, query) => `Sei un esperto di analisi letteraria e umanistica. L'utente ti ha fornito un documento esteso e vuole creare delle mappe concettuali mirate ESCLUSIVAMENTE sul seguente argomento generale: "${query}".

REGOLE:
- Cerca nel documento tutte le informazioni relative a: "${query}".
- Ignora tutto il resto del documento non pertinente.
- Non creare un'unica mappa gigante. Suddividi l'argomento "${query}" in 3-5 sotto-argomenti logici (es. Biografia, Temi Principali, Opere).
- Restituisci ESATTAMENTE un array contenente dalle 3 alle 5 mappe.
- Usa il nome del sotto-argomento specifico come 'title'.
- Per ogni mappa (sotto-argomento): estrai 4-8 concetti hub (molto dettagliati).
- Per ogni hub: 3-6 sotto-concetti o spiegazioni specifiche.
- Focus su: temi principali, personaggi, contesto, figure retoriche.
- Aggiungi definizioni e contesto per rendere le mappe complete.
- Usa mini-frasi (max 8-12 parole) per dare vero contesto e spiegare i collegamenti.

Formato JSON array:
[
  {"title":"Sotto-argomento 1","clusters":[{"hub":"...","children":["...","..."]}]},
  {"title":"Sotto-argomento 2","clusters":[{"hub":"...","children":["...","..."]}]}
]

Testo del documento:
${text}`
};

/**
 * Chiama l'API Gemini con retry e error handling dettagliato
 */
async function callGemini(prompt, retries = 2) {
    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 25000);

            const response = await fetch(GEMINI_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: {
                        temperature: 0.1,
                        maxOutputTokens: 8192,
                        responseMimeType: "application/json"
                    }
                })
            });
            clearTimeout(timeout);

            if (response.status === 429) {
                console.warn(`Rate limit (429), tentativo ${attempt + 1}...`);
                const waitSec = 5 + attempt * 3;
                await new Promise(r => setTimeout(r, waitSec * 1000));
                continue;
            }

            if (!response.ok) {
                const errorBody = await response.text().catch(() => 'no body');
                console.error(`API HTTP ${response.status}:`, errorBody);
                throw new Error(`API HTTP ${response.status}: ${errorBody.substring(0, 200)}`);
            }

            const data = await response.json();
            if (!data.candidates?.[0]?.content?.parts) {
                console.error('Risposta API malformata:', JSON.stringify(data).substring(0, 500));
                throw new Error('Risposta API senza contenuto valido');
            }

            let result = data.candidates[0].content.parts[0].text;
            return JSON.parse(result);

        } catch (err) {
            console.warn(`Tentativo ${attempt + 1}/${retries + 1} fallito:`, err.message);
            if (attempt === retries) throw err;
            await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
        }
    }
    throw new Error('Tutti i tentativi API esauriti');
}

/**
 * Genera la mappa concettuale mirata
 * @param {string} text - Testo intero del documento
 * @param {string} query - Argomento richiesto dall'utente
 * @param {string} mode - 'tecnico' o 'letterario'
 * @returns {Array} - Array di topic (un solo elemento in questo caso)
 */
async function generateWithAI(text, query, mode) {
    const truncated = text.substring(0, 400000); // Fino a 400k caratteri
    
    const promptFn = PROMPTS[mode] || PROMPTS.tecnico;
    const prompt = promptFn(truncated, query);

    const aiResult = await callGemini(prompt);

    if (!Array.isArray(aiResult) || aiResult.length === 0) {
        throw new Error("Risposta AI non valida");
    }

    return aiResult.map(t => ({
        title: t.title || query,
        clusters: Array.isArray(t.clusters) ? t.clusters.map(c => ({
            hub: c.hub || "Concetto",
            children: Array.isArray(c.children) ? c.children : []
        })) : []
    }));
}
