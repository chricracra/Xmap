// =====================================================
// AI.JS — Gemini API + Prompt Templates
// =====================================================

const API_KEY = "AIzaSyArhxDFmGeC4oWLXFRpzcBnSWEFV7r1o4g";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${API_KEY}`;

// --- Prompt Templates per Modalità ---

const PROMPTS = {
    tecnico: (text) => `Sei un esperto di didattica scientifica. Analizza questo testo (diviso in capitoli segnalati con [CAPITOLO: titolo]) e crea mappe concettuali MOLTO DETTAGLIATE ed ESAUSTIVE. NON DEVI OMETTERE NULLA.

REGOLE:
- DEVI creare ESATTAMENTE UNA mappa (un elemento nell'array) per OGNI capitolo fornito.
- Usa il titolo del capitolo come 'title' (max 8 parole).
- Per ogni capitolo: estrai 6-12 concetti hub (molto dettagliati)
- Per ogni hub: 4-10 sotto-concetti o spiegazioni specifiche
- Focus su: processi, definizioni, relazioni causa-effetto, classificazioni, formule, parametri, sistemi
- Aggiungi definizioni e contesto per rendere la mappa completa (non solo un indice)
- Usa mini-frasi (max 8-12 parole) per dare vero contesto e spiegare i collegamenti

Formato JSON array:
[{"title":"...","clusters":[{"hub":"...","children":["...","..."]}]}]

Testo:
${text}`,

    letterario: (text) => `Sei un esperto di analisi letteraria e umanistica. Analizza questo testo (diviso in capitoli segnalati con [CAPITOLO: titolo]) e crea mappe concettuali MOLTO DETTAGLIATE ed ESAUSTIVE. NON DEVI OMETTERE NULLA.

REGOLE:
- DEVI creare ESATTAMENTE UNA mappa (un elemento nell'array) per OGNI capitolo fornito.
- Usa il titolo del capitolo come 'title' (max 8 parole).
- Per ogni capitolo: estrai 6-12 concetti hub (molto dettagliati)
- Per ogni hub: 4-10 sotto-concetti o spiegazioni specifiche
- Focus su: temi principali, personaggi, contesto, figure retoriche, analisi critica, definizioni complete
- Aggiungi definizioni e contesto per rendere la mappa completa (non solo un indice vuoto)
- Usa mini-frasi (max 8-12 parole) per dare vero contesto e spiegare i collegamenti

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
 * Genera le mappe concettuali con AI elaborando un lotto di capitoli
 * @param {Array} chaptersBatch - Array di oggetti {title, content}
 * @param {string} mode - 'tecnico' o 'letterario'
 * @returns {Array} - Array di topic con clusters
 */
async function generateWithAI(chaptersBatch, mode) {
    let formattedText = chaptersBatch.map(ch => `[CAPITOLO: ${ch.title}]\n${ch.content.substring(0, 10000)}`).join('\n\n---\n\n');
    
    const promptFn = PROMPTS[mode] || PROMPTS.tecnico;
    const prompt = promptFn(formattedText);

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

/**
 * Fase 1: Chiede all'AI di dedurre i capitoli leggendo l'intero testo.
 * Restituisce un array di stringhe (i titoli dei capitoli).
 */
async function extractChaptersWithAI(text) {
    const truncated = text.substring(0, 100000); // Pass a very large chunk for context
    const prompt = `Sei un assistente per l'analisi del testo. Leggi questo intero documento e deduci quali sono i titoli dei capitoli o le sezioni principali.
Nota la diversità rispetto al testo normale: cerca frasi che descrivono gli argomenti sottostanti e che spezzano logicamente il flusso.
RESTITUISCI ESATTAMENTE E SOLO UN ARRAY JSON CONTENENTE I TITOLI ESATTI (come stringhe).
Non inventare parole, copia esattamente il testo del titolo come compare nel documento originale.

Esempio di output desiderato:
["Introduzione", "Capitolo 1: Le basi", "Conclusioni"]

Testo del documento:
${truncated}`;

    const aiResult = await callGemini(prompt);

    if (!Array.isArray(aiResult) || typeof aiResult[0] !== 'string') {
        throw new Error("Formato titoli estratti non valido");
    }

    return aiResult;
}
