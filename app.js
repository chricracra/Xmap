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
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFiles(files);
    }
});

fileInput.addEventListener('change', (e) => {
    const files = e.target.files;
    if (files.length > 0) handleFiles(files);
});

// =====================================================
// FILE HANDLING
// =====================================================
let currentDocumentText = "";

async function handleFiles(fileList) {
    hideError();
    let combinedText = "";
    const files = Array.from(fileList);
    
    setStatus(`Preparazione di ${files.length} file...`, 5);
    
    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setStatus(`Lettura file ${i+1}/${files.length}: "${file.name}"...`, Math.round(5 + (i / files.length) * 90));
        
        try {
            let text = '';
            if (file.type === 'application/pdf') {
                text = await extractTextFromPDF(file);
            } else if (file.type.startsWith('image/')) {
                text = await extractTextFromImage(file);
            } else if (file.type === 'text/plain' || file.name.endsWith('.txt')) {
                text = await file.text();
            } else {
                console.warn(`Formato non supportato per ${file.name}`);
                continue;
            }

            if (text && text.trim().length > 10) {
                combinedText += `\n--- DOCUMENTO: ${file.name} ---\n` + text + "\n";
            }
        } catch (err) {
            console.error(`Errore caricamento ${file.name}:`, err);
        }
    }

    if (!combinedText || combinedText.trim().length < 50) {
        showError('I file sembrano vuoti o non contengono abbastanza testo leggibile.');
        hideStatus();
        return;
    }

    currentDocumentText = combinedText;
    showQueryPanel();
    hideStatus();
}

function handleTextInput() {
    const text = textInput.value.trim();
    if (!text || text.length < 50) {
        showError('Inserisci almeno 50 caratteri di testo.');
        return;
    }
    hideError();
    currentDocumentText = text;
    showQueryPanel();
}

function showQueryPanel() {
    document.getElementById('dropZone').style.display = 'none';
    document.getElementById('textInputSection').style.display = 'none';
    document.getElementById('querySection').style.display = 'block';
}

function clearAll() {
    currentDocumentText = "";
    document.getElementById('dropZone').style.display = 'flex';
    document.getElementById('textInputSection').style.display = 'block';
    document.getElementById('querySection').style.display = 'none';
    document.getElementById('topicQueryInput').value = "";
    document.getElementById('output-container').innerHTML = "";
    document.getElementById('resultsActions').classList.remove('visible');
    document.getElementById('statsBar').classList.remove('visible');
}

async function generateMapFromQuery() {
    const query = document.getElementById('topicQueryInput').value.trim();
    if (!query) {
        showError("Inserisci un argomento per generare la mappa.");
        return;
    }
    hideError();
    processText(currentDocumentText, query);
}

// =====================================================
// IMAGE OCR (Tesseract)
// =====================================================
async function extractTextFromImage(file) {
    const worker = await Tesseract.createWorker('ita+eng');
    const ret = await worker.recognize(file);
    await worker.terminate();
    return ret.data.text;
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
        setStatus(`Lettura Pagina ${i}/${pdf.numPages}...`, Math.round((i / pdf.numPages) * 15));
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        fullText += content.items.map(item => item.str).join(' ') + '\n';
    }

    return fullText;
}

// =====================================================
// MAIN PROCESSING PIPELINE
// =====================================================
async function processText(text, query) {
    const startTime = performance.now();
    outputContainer.innerHTML = '';
    resultsActions.classList.remove('visible');
    document.getElementById('statsBar').classList.remove('visible');
    document.getElementById('generateBtn').disabled = true;

    try {
        setStatus(`Analisi AI sul tema: "${query}" (${currentMode === 'tecnico' ? '🔬' : '📚'})...`, 25);
        
        let allTopics = [];
        try {
            const topicMap = await generateWithAI(text, query, currentMode);
            allTopics.push(...topicMap);
        } catch (e) {
            console.error("Errore AI:", e);
            showError(`Errore AI: ${e.message}. Riprova tra qualche secondo.`);
            hideStatus();
            document.getElementById('generateBtn').disabled = false;
            return;
        }

        const topics = allTopics;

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
function svgToImage(svgElement) {
    return new Promise((resolve, reject) => {
        const clonedSvg = svgElement.cloneNode(true);
        if (!clonedSvg.getAttribute('xmlns')) {
            clonedSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        }
        
        const fontStyle = document.createElement('style');
        fontStyle.textContent = `
            * { font-family: 'Inter', sans-serif !important; }
            .mindmap-edges path { stroke-width: 1px !important; }
            .edge { stroke-width: 1px !important; }
            .edge-thickness-normal { stroke-width: 1px !important; }
            .edge-thickness-thick { stroke-width: 1.5px !important; }
        `;
        clonedSvg.prepend(fontStyle);
        
        // Copia gli stili globali di Mermaid (colori rami e sfondi) dentro l'SVG
        // altrimenti andranno persi quando convertito in immagine nativa.
        document.querySelectorAll('style[id^="mermaid"]').forEach(styleNode => {
            clonedSvg.prepend(styleNode.cloneNode(true));
        });

        const svgData = new XMLSerializer().serializeToString(clonedSvg);
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        
        const scale = 3;
        const bbox = svgElement.getBoundingClientRect();
        let width = bbox.width || 1000;
        let height = bbox.height || 600;
        
        if (clonedSvg.getAttribute('viewBox')) {
            const vb = clonedSvg.getAttribute('viewBox').split(' ');
            if (vb.length === 4) {
                width = parseFloat(vb[2]);
                height = parseFloat(vb[3]);
            }
        }
        
        canvas.width = width * scale;
        canvas.height = height * scale;
        
        const img = new Image();
        img.onload = function() {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, width * scale, height * scale);
            resolve(canvas.toDataURL("image/jpeg", 1.0));
        };
        img.onerror = reject;
        img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
    });
}

async function downloadAllMaps() {
    const sections = document.querySelectorAll('.map-section');
    if (!sections.length) return;

    setStatus('Generazione PDF nativo in corso...', 10);
    
    try {
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
        const pageWidth = 297;
        const pageHeight = 210;

        for (let i = 0; i < sections.length; i++) {
            if (i > 0) pdf.addPage();
            
            setStatus(`Esportazione mappa ${i+1}/${sections.length}...`, 10 + (i / sections.length) * 80);
            
            const section = sections[i];
            const titleElement = section.querySelector('.map-section-title');
            const svgElement = section.querySelector('svg');
            
            if (!svgElement) continue;

            const imgData = await svgToImage(svgElement);
            
            const imgProps = pdf.getImageProperties(imgData);
            const ratio = imgProps.width / imgProps.height;
            
            let startY = 22;
            if (titleElement) {
                pdf.setFont("helvetica", "bold");
                pdf.setFontSize(18);
                pdf.setTextColor(30, 30, 30);
                const titleText = `${i + 1}. ${titleElement.textContent}`;
                pdf.text(titleText, 15, startY);
                startY += 10;
            }

            let finalWidth = pageWidth - 30;
            let finalHeight = finalWidth / ratio;
            
            const maxImgHeight = pageHeight - startY - 15;
            if (finalHeight > maxImgHeight) {
                finalHeight = maxImgHeight;
                finalWidth = finalHeight * ratio;
            }
            
            const x = (pageWidth - finalWidth) / 2;
            const y = startY;
            
            pdf.addImage(imgData, 'JPEG', x, y, finalWidth, finalHeight);
        }
        
        pdf.save('xmap_mappe_concettuali.pdf');
        setStatus('PDF completato!', 100);
        setTimeout(() => hideStatus(), 2000);
    } catch (err) {
        console.error("PDF generation error:", err);
        showError("Errore durante la creazione del PDF: " + err.message);
        hideStatus();
    }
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
