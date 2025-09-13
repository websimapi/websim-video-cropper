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


let mediaRecorder;
let recordedChunks = [];
let animationFrameId;

videoUpload.addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (file) {
        const fileURL = URL.createObjectURL(file);
        videoPlayer.src = fileURL;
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

