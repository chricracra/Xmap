// =====================================================
// APP.JS — Main Application Logic
// =====================================================

// --- DOM References ---
const fileInput = document.getElementById('fileInput');
const dropZone = document.getElementById('dropZone');
const textInput = document.getElementById('textInput');
const generateBtn = document.getElementById('generateBtn');
const statusBar = document.getElementById('statusBar');
const statusText = document.getElementById('statusText');
const progressFill = document.getElementById('progressFill');
const errorBanner = document.getElementById('errorBanner');
const errorText = document.getElementById('errorText');
const outputContainer = document.getElementById('output-container');
const resultsActions = document.getElementById('resultsActions');

// --- Mode State ---
let currentMode = 'tecnico';

// =====================================================
// MODE SELECTOR
// =====================================================
function setMode(mode) {
    currentMode = mode;
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
    });
}

// Init mode buttons
document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

// =====================================================
// DRAG & DROP
// =====================================================
dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file && (file.type === 'application/pdf' || file.name.endsWith('.txt'))) {
        handleFile(file);
    } else {
        showError('Formato non supportato. Usa PDF o TXT.');
    }
});

fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleFile(file);
});

// =====================================================
// FILE HANDLING
// =====================================================
async function handleFile(file) {
    hideError();
    setStatus(`Lettura di "${file.name}"...`, 5);
    try {
        let text = '';
        if (file.type === 'application/pdf') {
            text = await extractTextFromPDF(file);
        } else {
            text = await file.text();
        }

        if (!text || text.trim().length < 50) {
            showError('Il file sembra vuoto o contiene troppo poco testo.');
            hideStatus();
            return;
        }

        processText(text);
    } catch (err) {
        console.error('File error:', err);
        showError(`Errore lettura file: ${err.message}`);
        hideStatus();
    }
}

function handleTextInput() {
    const text = textInput.value.trim();
    if (!text || text.length < 50) {
        showError('Inserisci almeno 50 caratteri di testo.');
        return;
    }
    hideError();
    processText(text);
}

// =====================================================
// PDF EXTRACTION
// =====================================================
async function extractTextFromPDF(file) {
    const arrayBuffer = await file.arrayBuffer();
    pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';

    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';

    for (let i = 1; i <= pdf.numPages; i++) {
        setStatus(`Pagina ${i}/${pdf.numPages}...`, Math.round((i / pdf.numPages) * 15));
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        fullText += content.items.map(item => item.str).join(' ') + '\n';
    }

    return fullText;
}

// =====================================================
// MAIN PROCESSING PIPELINE
// =====================================================
async function processText(text) {
    const startTime = performance.now();
    outputContainer.innerHTML = '';
    resultsActions.classList.remove('visible');
    document.getElementById('statsBar').classList.remove('visible');
    generateBtn.disabled = true;

    try {
        setStatus(`Invio testo a Gemini AI (${currentMode === 'tecnico' ? '🔬 Tecnico' : '📚 Letterario'})...`, 15);
        await new Promise(r => setTimeout(r, 50));

        let topics = [];

        try {
            topics = await generateWithAI(text, currentMode);
            setStatus('Analisi AI completata!', 45);
        } catch (e) {
            console.error("Errore AI:", e);
            showError(`Errore AI: ${e.message}. Riprova tra qualche secondo.`);
            hideStatus();
            generateBtn.disabled = false;
            return;
        }

        setStatus('Generazione mappe mentali strutturate...', 55);
        await new Promise(r => setTimeout(r, 30));

        let totalConcepts = 0;

        // Render each map
        for (const [index, topic] of topics.entries()) {
            const pct = 55 + Math.round(((index + 1) / topics.length) * 40);
            setStatus(`Mappa ${index + 1}/${topics.length}: ${topic.title}`, pct);

            // Inizializza i dati dell'editor
            initMapData(index, topic.title, topic.clusters);

            // Conta i concetti
            let conceptCount = 0;
            for (const c of topic.clusters) {
                conceptCount += 1 + (c.children ? c.children.length : 0);
            }
            totalConcepts += conceptCount;

            // Crea la sezione
            const section = document.createElement('div');
            section.className = 'map-section';
            section.id = `map-section-${index}`;
            section.style.animationDelay = `${index * 0.08}s`;
            section.innerHTML = `
                <div class="map-section-header">
                    <div class="map-section-number">${index + 1}</div>
                    <div class="map-section-title">${escapeHtml(topic.title)}</div>
                    <div class="map-section-actions">
                        <button class="btn-icon" id="edit-btn-${index}" onclick="toggleEditor(${index})" title="Modifica mappa">
                            ✏️
                        </button>
                    </div>
                </div>
                <div class="map-section-body" id="graph-${index}"></div>
                <div class="tree-editor" id="editor-${index}">
                    <div class="tree-editor-toolbar">
                        <div class="toolbar-label">✏️ Editor Mappa</div>
                        <div class="toolbar-actions">
                            <button class="btn-sm btn-save" onclick="saveEditor(${index})">💾 Salva</button>
                            <button class="btn-sm btn-cancel" onclick="cancelEditor(${index})">Annulla</button>
                        </div>
                    </div>
                    <div class="tree-container"></div>
                </div>
            `;
            outputContainer.appendChild(section);

            // Build and render mindmap
            const mermaidCode = buildMindmap(topic.title, topic.clusters);

            try {
                await renderMermaid(`graph-${index}`, mermaidCode);
            } catch (err) {
                console.warn(`Mindmap ${index + 1} render error:`, err);
                showMermaidFallback(`graph-${index}`, topic.title, mermaidCode);
            }

            await new Promise(r => setTimeout(r, 60));
        }

        // Done!
        const elapsed = Math.round(performance.now() - startTime);
        const wordCount = text.split(/\s+/).length;

        document.getElementById('statWords').textContent = wordCount.toLocaleString();
        document.getElementById('statTopics').textContent = topics.length;
        document.getElementById('statKeywords').textContent = totalConcepts;
        document.getElementById('statTime').textContent = elapsed < 1000 ? `${elapsed}ms` : `${(elapsed / 1000).toFixed(1)}s`;
        document.getElementById('statsBar').classList.add('visible');

        setStatus('Completato!', 100);
        resultsActions.classList.add('visible');
        setTimeout(() => hideStatus(), 1500);

    } catch (err) {
        console.error('Processing error:', err);
        showError(`Errore: ${err.message}`);
        hideStatus();
    } finally {
        generateBtn.disabled = false;
    }
}

// =====================================================
// PDF DOWNLOAD
// =====================================================
function downloadAllMaps() {
    const element = document.getElementById('output-container');
    if (!element || element.children.length === 0) return;

    // Apply print-mode class for white backgrounds
    element.classList.add('print-mode');

    // Small delay to let CSS apply
    setTimeout(() => {
        html2pdf().from(element).set({
            margin: [12, 10, 12, 10],
            filename: 'xmap_mappe_concettuali.pdf',
            image: { type: 'png', quality: 1 },
            html2canvas: {
                scale: 2,
                backgroundColor: '#ffffff',
                useCORS: true,
                logging: false
            },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' },
            pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
        }).save().then(() => {
            element.classList.remove('print-mode');
        }).catch(() => {
            element.classList.remove('print-mode');
        });
    }, 100);
}

// =====================================================
// UI HELPERS
// =====================================================
function setStatus(message, percent) {
    statusBar.classList.add('active');
    statusText.textContent = message;
    progressFill.style.width = `${percent}%`;
}

function hideStatus() {
    statusBar.classList.remove('active');
    progressFill.style.width = '0%';
}

function showError(msg) {
    errorText.textContent = msg;
    errorBanner.classList.add('visible');
}

function hideError() {
    errorBanner.classList.remove('visible');
}

function clearAll() {
    textInput.value = '';
    fileInput.value = '';
    outputContainer.innerHTML = '';
    resultsActions.classList.remove('visible');
    document.getElementById('statsBar').classList.remove('visible');
    hideError();
    hideStatus();
    mapData.length = 0;
}
