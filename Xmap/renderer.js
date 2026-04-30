// =====================================================
// RENDERER.JS — Mermaid Rendering Engine
// =====================================================

let renderCounter = 0;

/** Clean text for Mermaid node compatibility */
function sanitizeNode(text) {
    return text
        .replace(/[()[\]{}<>|&"'`#;:!?.,/\\*=+~^@]/g, '')
        .replace(/-{2,}/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .substring(0, 45) || 'concetto';
}

function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
}

/** Build Mermaid mindmap code from topic data */
function buildMindmap(title, clusters) {
    const cleanTitle = sanitizeNode(title);
    let code = `flowchart LR\n  root["${cleanTitle}"]`;

    if (!clusters || clusters.length === 0) {
        code += '\n  root --> no_data["Nessun concetto estratto"]';
        return code;
    }

    let hubIndex = 0;
    for (const cluster of clusters.slice(0, 8)) {
        const hubName = sanitizeNode(capitalize(cluster.hub));
        const hubId = `hub_${hubIndex}`;
        code += `\n  root --> ${hubId}["${hubName}"]`;

        if (Array.isArray(cluster.children)) {
            let childIndex = 0;
            for (const child of cluster.children.slice(0, 6)) {
                const childName = sanitizeNode(capitalize(child));
                if (childName.toLowerCase() !== hubName.toLowerCase()) {
                    const childId = `child_${hubIndex}_${childIndex}`;
                    code += `\n  ${hubId} --> ${childId}["${childName}"]`;
                }
                childIndex++;
            }
        }
        hubIndex++;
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
