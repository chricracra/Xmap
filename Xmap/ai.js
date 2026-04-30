// =====================================================
// AI.JS — Gemini API + Prompt Templates
// =====================================================

const API_KEY = "AIzaSyAqrN5BL5H8EjIb5nwJUMkigfErWCcjxdI";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${API_KEY}`;

// --- Prompt Templates per Modalità ---

const PROMPTS = {
    tecnico: (text) => `Sei un esperto di didattica scientifica. Analizza questo testo e crea mappe concettuali DETTAGLIATE per lo studio.

REGOLE:
- Dividi in 3-8 argomenti principali
- Per ogni argomento: titolo breve (max 5 parole)
- Per ogni argomento: 4-8 concetti hub (parole chiave del dominio)
- Per ogni hub: 2-6 sotto-concetti specifici
- Focus su: processi, relazioni causa-effetto, classificazioni, formule, parametri, sistemi
- Usa terminologia tecnica precisa
- NON usare frasi lunghe, solo parole chiave o mini-frasi (max 5 parole)

Formato JSON array:
[{"title":"...","clusters":[{"hub":"...","children":["...","..."]}]}]

Testo:
${text}`,

    letterario: (text) => `Sei un esperto di analisi letteraria e umanistica. Analizza questo testo e crea mappe concettuali DETTAGLIATE per lo studio.

REGOLE:
- Dividi in 3-8 argomenti principali
- Per ogni argomento: titolo breve (max 5 parole)
- Per ogni argomento: 4-8 concetti hub
- Per ogni hub: 2-6 sotto-concetti specifici
- Focus su: temi principali, personaggi, contesto storico-culturale, figure retoriche, correnti letterarie, interpretazioni critiche, struttura narrativa, simbolismo
- Usa linguaggio preciso ma accessibile
- NON usare frasi lunghe, solo parole chiave o mini-frasi (max 5 parole)

Formato JSON array:
[{"title":"...","clusters":[{"hub":"...","children":["...","..."]}]}]

Testo:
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
 * Genera le mappe concettuali con AI
 * @param {string} text - Il testo da analizzare
 * @param {string} mode - 'tecnico' o 'letterario'
 * @returns {Array} - Array di topic con clusters
 */
async function generateWithAI(text, mode) {
    const truncated = text.substring(0, 40000);
    const promptFn = PROMPTS[mode] || PROMPTS.tecnico;
    const prompt = promptFn(truncated);

    const aiResult = await callGemini(prompt);

    if (!Array.isArray(aiResult) || aiResult.length === 0) {
        throw new Error("Risposta AI non valida");
    }

    return aiResult.map(t => ({
        title: t.title || "Argomento",
        clusters: Array.isArray(t.clusters) ? t.clusters.map(c => ({
            hub: c.hub || "Concetto",
            children: Array.isArray(c.children) ? c.children : []
        })) : []
    }));
}
