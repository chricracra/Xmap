// =====================================================
// RENDERER.JS — Mermaid Rendering Engine
// =====================================================

let renderCounter = 0;

/** Clean text for Mermaid node compatibility */
function sanitizeNode(text, wrapLength = 25) {
    // Rimuoviamo solo i caratteri che rompono strutturalmente il parser di Mermaid anche dentro le virgolette
    let clean = text
        .replace(/"/g, "'") // Trasforma virgolette doppie in singole
        .replace(/\(/g, '（').replace(/\)/g, '）') // Usa parentesi tonde full-width per evitare confusione nel parser
        .replace(/\[/g, '［').replace(/\]/g, '］') // Usa parentesi quadre full-width
        .replace(/\s+/g, ' ')
        .trim()
        .substring(0, 80) || 'concetto';
        
    if (clean.length > wrapLength) {
        const words = clean.split(' ');
        let lines = [];
        let currentLine = '';
        for (const word of words) {
            if ((currentLine + word).length > wrapLength) {
                if (currentLine) lines.push(currentLine.trim());
                currentLine = word + ' ';
            } else {
                currentLine += word + ' ';
            }
        }
        if (currentLine) lines.push(currentLine.trim());
        return lines.join('<br/>');
    }
    return clean;
}

function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
}

/** Build Mermaid mindmap code from topic data */
function buildMindmap(title, clusters) {
    const cleanTitle = sanitizeNode(title, 30);
    // Rimuoviamo le virgolette perché Mermaid Mindmap le visualizza letteralmente nelle caselle.
    // La sicurezza è ora garantita dalla conversione dei caratteri speciali in sanitizeNode.
    let code = `mindmap\n  root(${cleanTitle})`;

    if (!clusters || clusters.length === 0) {
        code += '\n    Nessun concetto estratto';
        return code;
    }

    for (const cluster of clusters.slice(0, 15)) {
        let hubName = sanitizeNode(capitalize(cluster.hub), 25);
        if (!hubName) hubName = "Concetto";
        code += `\n    (${hubName})`;

        if (Array.isArray(cluster.children)) {
            for (const child of cluster.children.slice(0, 10)) {
                let childName = sanitizeNode(capitalize(child), 35);
                if (childName && childName.toLowerCase() !== hubName.toLowerCase()) {
                    code += `\n      ${childName}`;
                }
            }
        }
    }

    return code;
}

/** Render Mermaid diagram into a container */
async function renderMermaid(containerId, code) {
    const container = document.getElementById(containerId);
    if (!container) return;

    try {
        renderCounter++;
        const id = `mermaid-svg-${renderCounter}-${Date.now()}`;
        const { svg } = await window.mermaid.render(id, code);
        container.innerHTML = svg;
    } catch (err) {
        console.warn('Mermaid render failed, cleaning code...', err);

        let cleanCode = code
            .replace(/[()[\]{}]/g, '')
            .replace(/::/g, ' ')
            .split('\n')
            .filter(line => line.trim().length > 0)
            .join('\n');

        try {
            renderCounter++;
            const retryId = `mermaid-retry-${renderCounter}-${Date.now()}`;
            const { svg } = await window.mermaid.render(retryId, cleanCode);
            container.innerHTML = svg;
        } catch (retryErr) {
            console.warn('Mermaid retry failed:', retryErr);
            container.innerHTML = `
                <div class="mermaid-error">⚠️ Rendering grafico non riuscito</div>
                <div class="mermaid-fallback">${escapeHtml(code)}</div>
            `;
        }
    }
}

function showMermaidFallback(containerId, title, code = '') {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = `
        <div class="mermaid-error">⚠️ Mappa per "${escapeHtml(title)}" — codice sorgente</div>
        <div class="mermaid-fallback">${escapeHtml(code || 'mindmap\n  root(' + title + ')')}</div>
    `;
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}
