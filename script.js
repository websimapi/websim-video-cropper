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
        resultContainer.appendChild(downloadLink);
        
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

function getScaleFactors() {
    if (!videoPlayer.videoWidth || !videoPlayer.clientWidth) {
        return { scaleX: 1, scaleY: 1 };
    }
    return {
        scaleX: videoPlayer.videoWidth / videoPlayer.clientWidth,
        scaleY: videoPlayer.videoHeight / videoPlayer.clientHeight,
    };
}

function updateInputsFromSelectionBox() {
    const { scaleX, scaleY } = getScaleFactors();
    cropX.value = Math.round(selectionBox.offsetLeft * scaleX);
    cropY.value = Math.round(selectionBox.offsetTop * scaleY);
    cropWidth.value = Math.round(selectionBox.offsetWidth * scaleX);
    cropHeight.value = Math.round(selectionBox.offsetHeight * scaleY);
}

function updateSelectionBoxFromInputs() {
    if (!videoPlayer.src) return;
    const { scaleX, scaleY } = getScaleFactors();

    const x = parseInt(cropX.value, 10) / scaleX;
    const y = parseInt(cropY.value, 10) / scaleY;
    const w = parseInt(cropWidth.value, 10) / scaleX;
    const h = parseInt(cropHeight.value, 10) / scaleY;

    selectionBox.style.left = `${x}px`;
    selectionBox.style.top = `${y}px`;
    selectionBox.style.width = `${w}px`;
    selectionBox.style.height = `${h}px`;
    selectionBox.classList.remove('hidden');
}

// Update selection box when manual inputs change
[cropX, cropY, cropWidth, cropHeight].forEach(input => {
    input.addEventListener('change', updateSelectionBoxFromInputs);
});
videoPlayer.addEventListener('resize', updateSelectionBoxFromInputs);
window.addEventListener('resize', updateSelectionBoxFromInputs);


videoContainer.addEventListener('mousedown', (e) => {
    // Don't do anything if we click a button or control inside the container
    if (e.target.closest('button, input, a, .handle, #selectionBox')) return;
    
    // Prevent default browser actions, like text selection
    e.preventDefault();

    selectionBox.classList.remove('hidden');
    isDrawing = true;

    const rect = videoContainer.getBoundingClientRect();
    startX = e.clientX - rect.left;
    startY = e.clientY - rect.top;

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
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    if (isDrawing) {
        const width = mouseX - startX;
        const height = mouseY - startY;
        
        if (width >= 0) {
            selectionBox.style.width = `${width}px`;
        } else {
            selectionBox.style.left = `${mouseX}px`;
            selectionBox.style.width = `${-width}px`;
        }

        if (height >= 0) {
            selectionBox.style.height = `${height}px`;
        } else {
            selectionBox.style.top = `${mouseY}px`;
            selectionBox.style.height = `${-height}px`;
        }
    } else if (isDragging) {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        let newLeft = startLeft + dx;
        let newTop = startTop + dy;

        // Constrain to video container bounds
        newLeft = Math.max(0, Math.min(newLeft, videoContainer.clientWidth - selectionBox.offsetWidth));
        newTop = Math.max(0, Math.min(newTop, videoContainer.clientHeight - selectionBox.offsetHeight));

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
        
        // Boundary checks
        if(newLeft < 0) { newWidth += newLeft; newLeft = 0; }
        if(newTop < 0) { newHeight += newTop; newTop = 0; }
        if(newLeft + newWidth > videoContainer.clientWidth) { newWidth = videoContainer.clientWidth - newLeft; }
        if(newTop + newHeight > videoContainer.clientHeight) { newHeight = videoContainer.clientHeight - newTop; }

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