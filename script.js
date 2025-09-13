const videoUpload = document.getElementById('videoUpload');
const videoPlayer = document.getElementById('videoPlayer');
const cropControls = document.getElementById('cropControls');
const cropX = document.getElementById('cropX');
const cropY = document.getElementById('cropY');
const cropWidth = document.getElementById('cropWidth');
const cropHeight = document.getElementById('cropHeight');
const cropButton = document.getElementById('cropButton');
const outputCanvas = document.getElementById('outputCanvas');
const statusDiv = document.getElementById('status');
const downloadLink = document.getElementById('downloadLink');
const resultContainer = document.getElementById('result-container');
const videoDimensions = document.getElementById('videoDimensions');

// New elements for interactive crop selection
const videoContainer = document.getElementById('videoContainer');
const selectionBox = document.getElementById('selectionBox');

let mediaRecorder;
let recordedChunks = [];
let animationFrameId;

// State for interactive selection
let isDragging = false;
let isResizing = false;
let isDrawing = false;
let startX, startY, startLeft, startTop, startWidth, startHeight;
let activeHandle = null;

videoUpload.addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (file) {
        const fileURL = URL.createObjectURL(file);
        videoPlayer.src = fileURL;
        selectionBox.classList.add('hidden');
    }
});

videoPlayer.addEventListener('loadedmetadata', () => {
    // Populate crop controls with video dimensions
    cropWidth.value = videoPlayer.videoWidth;
    cropHeight.value = videoPlayer.videoHeight;
    cropX.value = 0;
    cropY.value = 0;

    videoDimensions.textContent = `Original: ${videoPlayer.videoWidth}x${videoPlayer.videoHeight}`;

    // Show controls and enable crop button
    cropControls.classList.remove('hidden');
    cropButton.disabled = false;
    updateSelectionBoxFromInputs();
});


cropButton.addEventListener('click', () => {
    const x = parseInt(cropX.value, 10);
    const y = parseInt(cropY.value, 10);
    const w = parseInt(cropWidth.value, 10);
    const h = parseInt(cropHeight.value, 10);

    if (w <= 0 || h <= 0) {
        showStatus('Width and Height must be greater than 0.', 'error');
        return;
    }

    if (x + w > videoPlayer.videoWidth || y + h > videoPlayer.videoHeight) {
        showStatus('Crop dimensions are outside the video bounds.', 'error');
        return;
    }

    // Disable button and show processing status
    cropButton.disabled = true;
    showStatus('Processing... please wait.', 'processing');
    downloadLink.classList.add('hidden');
    resultContainer.innerHTML = '<p>Processing...</p>';


    // Setup canvas
    outputCanvas.width = w;
    outputCanvas.height = h;
    const ctx = outputCanvas.getContext('2d');

    // Setup MediaRecorder
    const stream = outputCanvas.captureStream(30); // 30 fps
    mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm; codecs=vp9' });
    recordedChunks = [];

    mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
            recordedChunks.push(event.data);
        }
    };

    mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        
        // Display result
        resultContainer.innerHTML = '';
        const resultVideo = document.createElement('video');
        resultVideo.src = url;
        resultVideo.controls = true;
        resultContainer.appendChild(resultVideo);

        downloadLink.href = url;
        downloadLink.classList.remove('hidden');
        
        showStatus('Cropping complete!', 'success');
        cropButton.disabled = false;
        
        if (animationFrameId) {
            cancelAnimationFrame(animationFrameId);
        }
    };

    // Start processing
    mediaRecorder.start();
    videoPlayer.currentTime = 0;
    videoPlayer.muted = true; // Mute to avoid playback sound during processing
    videoPlayer.play();

    function drawFrame() {
        if (videoPlayer.paused || videoPlayer.ended) {
            if (mediaRecorder.state === "recording") {
                mediaRecorder.stop();
            }
            return;
        }
        ctx.drawImage(videoPlayer, x, y, w, h, 0, 0, w, h);
        animationFrameId = requestAnimationFrame(drawFrame);
    }
    
    drawFrame();
});

function showStatus(message, type) {
    statusDiv.textContent = message;
    statusDiv.className = type; // 'processing', 'success', 'error'
    statusDiv.classList.remove('hidden');
}


// --- Interactive Crop Selection Logic ---

function getVideoLayout() {
    if (!videoPlayer.videoWidth || !videoPlayer.clientWidth) {
        return {
            scaleX: 1, scaleY: 1,
            offsetX: 0, offsetY: 0,
            renderedWidth: videoPlayer.clientWidth,
            renderedHeight: videoPlayer.clientHeight
        };
    }

    const videoRatio = videoPlayer.videoWidth / videoPlayer.videoHeight;
    const containerRatio = videoPlayer.clientWidth / videoPlayer.clientHeight;

    let renderedWidth, renderedHeight, offsetX, offsetY;

    if (videoRatio > containerRatio) {
        // Video is wider than container (letterboxed top/bottom)
        renderedWidth = videoPlayer.clientWidth;
        renderedHeight = renderedWidth / videoRatio;
        offsetX = 0;
        offsetY = (videoPlayer.clientHeight - renderedHeight) / 2;
    } else {
        // Video is taller than container (pillarboxed left/right)
        renderedHeight = videoPlayer.clientHeight;
        renderedWidth = renderedHeight * videoRatio;
        offsetY = 0;
        offsetX = (videoPlayer.clientWidth - renderedWidth) / 2;
    }

    return {
        scaleX: videoPlayer.videoWidth / renderedWidth,
        scaleY: videoPlayer.videoHeight / renderedHeight,
        offsetX,
        offsetY,
        renderedWidth,
        renderedHeight
    };
}

function updateInputsFromSelectionBox() {
    const layout = getVideoLayout();
    const cropXValue = Math.round((selectionBox.offsetLeft - layout.offsetX) * layout.scaleX);
    const cropYValue = Math.round((selectionBox.offsetTop - layout.offsetY) * layout.scaleY);
    const cropWidthValue = Math.round(selectionBox.offsetWidth * layout.scaleX);
    const cropHeightValue = Math.round(selectionBox.offsetHeight * layout.scaleY);

    cropX.value = Math.max(0, cropXValue);
    cropY.value = Math.max(0, cropYValue);
    cropWidth.value = Math.min(videoPlayer.videoWidth - cropX.value, cropWidthValue);
    cropHeight.value = Math.min(videoPlayer.videoHeight - cropY.value, cropHeightValue);
}

function updateSelectionBoxFromInputs() {
    if (!videoPlayer.src) return;
    const layout = getVideoLayout();
    
    const x = (parseInt(cropX.value, 10) / layout.scaleX) + layout.offsetX;
    const y = (parseInt(cropY.value, 10) / layout.scaleY) + layout.offsetY;
    const w = parseInt(cropWidth.value, 10) / layout.scaleX;
    const h = parseInt(cropHeight.value, 10) / layout.scaleY;

    selectionBox.style.left = `${x}px`;
    selectionBox.style.top = `${y}px`;
    selectionBox.style.width = `${w}px`;
    selectionBox.style.height = `${h}px`;
    selectionBox.classList.remove('hidden');
}

// Update selection box when manual inputs change
[cropX, cropY, cropWidth, cropHeight].forEach(input => {
    input.addEventListener('input', updateSelectionBoxFromInputs);
});
videoPlayer.addEventListener('resize', updateSelectionBoxFromInputs);
window.addEventListener('resize', updateSelectionBoxFromInputs);


videoContainer.addEventListener('mousedown', (e) => {
    // We only want to draw on the video itself, not the container
    if (e.target !== videoPlayer) return;
    
    e.preventDefault();

    selectionBox.classList.remove('hidden');
    isDrawing = true;

    const rect = videoPlayer.getBoundingClientRect();
    const containerRect = videoContainer.getBoundingClientRect();
    startX = e.clientX - containerRect.left;
    startY = e.clientY - containerRect.top;

    selectionBox.style.left = `${startX}px`;
    selectionBox.style.top = `${startY}px`;
    selectionBox.style.width = '0px';
    selectionBox.style.height = '0px';
});

selectionBox.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();

    isDragging = true;
    const rect = videoContainer.getBoundingClientRect();
    startX = e.clientX;
    startY = e.clientY;
    startLeft = selectionBox.offsetLeft;
    startTop = selectionBox.offsetTop;
});

document.querySelectorAll('.handle').forEach(handle => {
    handle.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();

        isResizing = true;
        activeHandle = handle.dataset.handle;
        startX = e.clientX;
        startY = e.clientY;
        startLeft = selectionBox.offsetLeft;
        startTop = selectionBox.offsetTop;
        startWidth = selectionBox.offsetWidth;
        startHeight = selectionBox.offsetHeight;
    });
});

document.addEventListener('mousemove', (e) => {
    if (!isDrawing && !isDragging && !isResizing) return;
    e.preventDefault();

    const rect = videoContainer.getBoundingClientRect();
    let mouseX = e.clientX - rect.left;
    let mouseY = e.clientY - rect.top;

    const layout = getVideoLayout();
    const minX = layout.offsetX;
    const minY = layout.offsetY;
    const maxX = layout.offsetX + layout.renderedWidth;
    const maxY = layout.offsetY + layout.renderedHeight;

    // Clamp mouse coordinates to the visible video area
    mouseX = Math.max(minX, Math.min(mouseX, maxX));
    mouseY = Math.max(minY, Math.min(mouseY, maxY));

    if (isDrawing) {
        // Clamp start coordinates too
        const clampedStartX = Math.max(minX, Math.min(startX, maxX));
        const clampedStartY = Math.max(minY, Math.min(startY, maxY));

        const left = Math.min(mouseX, clampedStartX);
        const top = Math.min(mouseY, clampedStartY);
        const width = Math.abs(mouseX - clampedStartX);
        const height = Math.abs(mouseY - clampedStartY);
        
        selectionBox.style.left = `${left}px`;
        selectionBox.style.top = `${top}px`;
        selectionBox.style.width = `${width}px`;
        selectionBox.style.height = `${height}px`;

    } else if (isDragging) {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        let newLeft = startLeft + dx;
        let newTop = startTop + dy;

        // Constrain to video render bounds
        newLeft = Math.max(layout.offsetX, Math.min(newLeft, layout.offsetX + layout.renderedWidth - selectionBox.offsetWidth));
        newTop = Math.max(layout.offsetY, Math.min(newTop, layout.offsetY + layout.renderedHeight - selectionBox.offsetHeight));

        selectionBox.style.left = `${newLeft}px`;
        selectionBox.style.top = `${newTop}px`;
    } else if (isResizing) {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        let newLeft = startLeft, newTop = startTop, newWidth = startWidth, newHeight = startHeight;

        if (activeHandle.includes('e')) newWidth = Math.max(10, startWidth + dx);
        if (activeHandle.includes('w')) {
            newWidth = Math.max(10, startWidth - dx);
            newLeft = startLeft + dx;
        }
        if (activeHandle.includes('s')) newHeight = Math.max(10, startHeight + dy);
        if (activeHandle.includes('n')) {
            newHeight = Math.max(10, startHeight - dy);
            newTop = startTop + dy;
        }
        
        // Boundary checks against rendered video
        if(newLeft < layout.offsetX) { newWidth += newLeft - layout.offsetX; newLeft = layout.offsetX; }
        if(newTop < layout.offsetY) { newHeight += newTop - layout.offsetY; newTop = layout.offsetY; }
        if(newLeft + newWidth > layout.offsetX + layout.renderedWidth) { newWidth = layout.offsetX + layout.renderedWidth - newLeft; }
        if(newTop + newHeight > layout.offsetY + layout.renderedHeight) { newHeight = layout.offsetY + layout.renderedHeight - newTop; }

        selectionBox.style.left = `${newLeft}px`;
        selectionBox.style.top = `${newTop}px`;
        selectionBox.style.width = `${newWidth}px`;
        selectionBox.style.height = `${newHeight}px`;
    }

    updateInputsFromSelectionBox();
});

document.addEventListener('mouseup', (e) => {
    if (isDrawing || isResizing || isDragging) {
        updateInputsFromSelectionBox();
    }
    isDrawing = false;
    isDragging = false;
    isResizing = false;
    activeHandle = null;
});