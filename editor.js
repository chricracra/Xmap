// =====================================================
// EDITOR.JS — Interactive Tree Editor
// =====================================================

/**
 * Gestisce l'editing interattivo delle mappe concettuali.
 * Ogni mappa ha un modello dati JSON che viene modificato dall'editor
 * e poi ri-renderizzato come diagramma Mermaid.
 */

// Stato globale delle mappe: mapData[index] = { title, clusters, originalClusters }
const mapData = [];

/**
 * Inizializza il modello dati per una mappa
 */
function initMapData(index, title, clusters) {
    mapData[index] = {
        title: title,
        clusters: JSON.parse(JSON.stringify(clusters)), // deep copy
        originalClusters: JSON.parse(JSON.stringify(clusters)) // backup per annulla
    };
}

/**
 * Toggle dell'editor per una specifica mappa
 */
function toggleEditor(index) {
    const editorEl = document.getElementById(`editor-${index}`);
    const editBtn = document.getElementById(`edit-btn-${index}`);
    const graphEl = document.getElementById(`graph-${index}`);

    if (!editorEl) return;

    const isActive = editorEl.classList.contains('active');

    if (isActive) {
        // Chiudi editor
        editorEl.classList.remove('active');
        editBtn.classList.remove('active');
        graphEl.style.display = '';
    } else {
        // Apri editor e renderizza il tree
        editorEl.classList.add('active');
        editBtn.classList.add('active');
        graphEl.style.display = 'none';
        renderTreeEditor(index);
    }
}

/**
 * Renderizza l'albero editabile per una mappa
 */
function renderTreeEditor(index) {
    const data = mapData[index];
    if (!data) return;

    const editorEl = document.getElementById(`editor-${index}`);
    const treeContainer = editorEl.querySelector('.tree-container');

    let html = '';

    // Root node (titolo della mappa)
    html += `
        <div class="tree-node">
            <div class="tree-node-item root-item">
                <div class="tree-node-connector root"></div>
                <div class="tree-node-text">
                    <input type="text" class="root-input" value="${escapeAttr(data.title)}"
                        onchange="updateMapTitle(${index}, this.value)" placeholder="Titolo mappa">
                </div>
                <div class="tree-node-btns">
                    <button class="tree-node-btn add-btn" onclick="addHub(${index})" title="Aggiungi concetto">＋</button>
                </div>
            </div>
            <div class="tree-children">`;

    // Hub nodes
    for (let h = 0; h < data.clusters.length; h++) {
        const hub = data.clusters[h];
        html += `
                <div class="tree-node" data-hub="${h}">
                    <div class="tree-node-item">
                        <div class="tree-node-connector hub"></div>
                        <div class="tree-node-text">
                            <input type="text" class="hub-input" value="${escapeAttr(hub.hub)}"
                                onchange="updateHub(${index}, ${h}, this.value)" placeholder="Concetto hub">
                        </div>
                        <div class="tree-node-btns">
                            <button class="tree-node-btn add-btn" onclick="addChild(${index}, ${h})" title="Aggiungi sotto-concetto">＋</button>
                            <button class="tree-node-btn remove-btn" onclick="removeHub(${index}, ${h})" title="Rimuovi">✕</button>
                        </div>
                    </div>`;

        // Children nodes
        if (hub.children && hub.children.length > 0) {
            html += `<div class="tree-children">`;
            for (let c = 0; c < hub.children.length; c++) {
                html += `
                    <div class="tree-node" data-child="${c}">
                        <div class="tree-node-item">
                            <div class="tree-node-connector child"></div>
                            <div class="tree-node-text">
                                <input type="text" value="${escapeAttr(hub.children[c])}"
                                    onchange="updateChild(${index}, ${h}, ${c}, this.value)" placeholder="Sotto-concetto">
                            </div>
                            <div class="tree-node-btns">
                                <button class="tree-node-btn remove-btn" onclick="removeChild(${index}, ${h}, ${c})" title="Rimuovi">✕</button>
                            </div>
                        </div>
                    </div>`;
            }
            html += `</div>`;
        }

        html += `</div>`;
    }

    html += `
            </div>
        </div>`;

    treeContainer.innerHTML = html;
}

// --- Operazioni di modifica ---

function updateMapTitle(index, newTitle) {
    if (mapData[index]) {
        mapData[index].title = newTitle.trim() || 'Argomento';
    }
}

function updateHub(index, hubIdx, newText) {
    if (mapData[index]?.clusters[hubIdx]) {
        mapData[index].clusters[hubIdx].hub = newText.trim() || 'Concetto';
    }
}

function updateChild(index, hubIdx, childIdx, newText) {
    if (mapData[index]?.clusters[hubIdx]?.children[childIdx] !== undefined) {
        mapData[index].clusters[hubIdx].children[childIdx] = newText.trim() || 'sotto-concetto';
    }
}

function addHub(index) {
    if (!mapData[index]) return;
    mapData[index].clusters.push({
        hub: 'Nuovo concetto',
        children: ['Sotto-concetto']
    });
    renderTreeEditor(index);

    // Focus sull'ultimo input hub aggiunto
    setTimeout(() => {
        const editor = document.getElementById(`editor-${index}`);
        const inputs = editor.querySelectorAll('.hub-input');
        if (inputs.length > 0) {
            const lastInput = inputs[inputs.length - 1];
            lastInput.focus();
            lastInput.select();
        }
    }, 50);
}

function addChild(index, hubIdx) {
    if (!mapData[index]?.clusters[hubIdx]) return;
    if (!mapData[index].clusters[hubIdx].children) {
        mapData[index].clusters[hubIdx].children = [];
    }
    mapData[index].clusters[hubIdx].children.push('Nuovo sotto-concetto');
    renderTreeEditor(index);

    // Focus sull'ultimo input child
    setTimeout(() => {
        const editor = document.getElementById(`editor-${index}`);
        const hubNode = editor.querySelector(`[data-hub="${hubIdx}"]`);
        if (hubNode) {
            const inputs = hubNode.querySelectorAll('.tree-children input');
            if (inputs.length > 0) {
                const lastInput = inputs[inputs.length - 1];
                lastInput.focus();
                lastInput.select();
            }
        }
    }, 50);
}

function removeHub(index, hubIdx) {
    if (!mapData[index]) return;
    if (mapData[index].clusters.length <= 1) return; // Mantieni almeno 1 hub
    mapData[index].clusters.splice(hubIdx, 1);
    renderTreeEditor(index);
}

function removeChild(index, hubIdx, childIdx) {
    if (!mapData[index]?.clusters[hubIdx]) return;
    mapData[index].clusters[hubIdx].children.splice(childIdx, 1);
    renderTreeEditor(index);
}

/**
 * Salva le modifiche e ri-renderizza il Mermaid
 */
async function saveEditor(index) {
    const data = mapData[index];
    if (!data) return;

    // Aggiorna il titolo visibile nell'header
    const titleEl = document.querySelector(`#map-section-${index} .map-section-title`);
    if (titleEl) titleEl.textContent = data.title;

    // Ri-renderizza il diagramma Mermaid
    const mermaidCode = buildMindmap(data.title, data.clusters);
    const graphEl = document.getElementById(`graph-${index}`);

    try {
        await renderMermaid(`graph-${index}`, mermaidCode);
    } catch (err) {
        console.warn('Re-render failed:', err);
        showMermaidFallback(`graph-${index}`, data.title, mermaidCode);
    }

    // Aggiorna il backup
    data.originalClusters = JSON.parse(JSON.stringify(data.clusters));

    // Chiudi l'editor
    toggleEditor(index);
}

/**
 * Annulla le modifiche e ripristina l'originale
 */
function cancelEditor(index) {
    const data = mapData[index];
    if (!data) return;

    // Ripristina i dati originali
    data.clusters = JSON.parse(JSON.stringify(data.originalClusters));
    data.title = document.querySelector(`#map-section-${index} .map-section-title`)?.textContent || data.title;

    // Chiudi l'editor
    toggleEditor(index);
}

// --- Utility ---

function escapeAttr(str) {
    return str
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}
