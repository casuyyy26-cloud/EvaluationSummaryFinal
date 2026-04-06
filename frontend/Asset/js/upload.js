// Asset/js/upload.js

const fileInput = document.querySelector('.Drop-Elementary-input');
const promptText = document.querySelector('.Drop-Elementary-prompt');

// Listener: When a user selects a file
fileInput.addEventListener('change', async (event) => {
    const file = event.target.files[0];
    
    // Safety check: Did they actually pick a file?
    if (!file) return;

    // 1. Update the screen text so the user knows something is happening
    promptText.textContent = `Uploading: ${file.name}...`;

    // 2. Package the file to send
    const formData = new FormData();
    formData.append('ElemFile', file); // 'ElemFile' matches the backend requirement

    try {
        // 3. Send the file to your Node.js server
        const response = await fetch('http://localhost:3000/api/upload', {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        // 4. Handle the server's answer
        if (response.ok) {
            alert(`Success! We added ${result.count} rows to the database.`);
            promptText.textContent = `Done! Upload another file?`;
        } else {
            alert(`Upload Failed: ${result.message}`);
            promptText.textContent = 'Drop Elementary Excel file here or click to upload';
        }

    } catch (error) {
        console.error('Error:', error);
        alert('Could not connect to the server. Is the black terminal window open?');
        promptText.textContent = 'Connection Error. Try again.';
    }
});