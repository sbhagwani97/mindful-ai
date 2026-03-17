import { API_URL } from './config.js';

document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('mindful_ai_token');
    if (!token) {
        window.location.href = 'login.html';
        return;
    }

    const meditationBtn = document.getElementById('meditationBtn');
    const reflectionBtn = document.getElementById('reflectionBtn');
    const meditationForm = document.getElementById('meditationForm');
    const reflectionForm = document.getElementById('reflectionForm');
    const startMeditation = document.getElementById('startMeditation');
    const startReflection = document.getElementById('startReflection');
    const loading = document.getElementById('loading');
    const resultContainer = document.getElementById('resultContainer');
    const resultContent = document.getElementById('resultContent');
    const resultTitle = document.getElementById('resultTitle');
    const newSession = document.getElementById('newSession');

    meditationBtn.addEventListener('click', () => {
        meditationForm.classList.remove('hidden');
        reflectionForm.classList.add('hidden');
        resultContainer.classList.add('hidden');
    });

    reflectionBtn.addEventListener('click', () => {
        reflectionForm.classList.remove('hidden');
        meditationForm.classList.add('hidden');
        resultContainer.classList.add('hidden');
    });

    startMeditation.addEventListener('click', async () => {
        const mood = document.getElementById('moodInput').value;
        if (!mood) return;
        
        showLoading(true);
        try {
            const response = await fetch(`${API_URL}/api/ai/meditation`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ mood })
            });

            if (response.ok) {
                const data = await response.json();
                showResult("Your Guided Meditation", data.response, data.audio_url);
            } else {
                alert("Failed to generate meditation. Please try again.");
            }
        } catch (error) {
            console.error(error);
            alert("Network error.");
        } finally {
            showLoading(false);
        }
    });

    startReflection.addEventListener('click', async () => {
        const thoughts = document.getElementById('thoughtInput').value;
        if (!thoughts) return;

        showLoading(true);
        try {
            const response = await fetch(`${API_URL}/api/ai/reflection`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ thoughts })
            });

            if (response.ok) {
                const data = await response.json();
                showResult("Mindful Reflection", data.response);
            } else {
                alert("Failed to generate reflection. Please try again.");
            }
        } catch (error) {
            console.error(error);
            alert("Network error.");
        } finally {
            showLoading(false);
        }
    });

    newSession.addEventListener('click', () => {
        resultContainer.classList.add('hidden');
        meditationForm.classList.add('hidden');
        reflectionForm.classList.add('hidden');
        document.getElementById('moodInput').value = '';
        document.getElementById('thoughtInput').value = '';
    });

    function showLoading(isLoading) {
        if (isLoading) {
            loading.classList.remove('hidden');
            meditationForm.classList.add('hidden');
            reflectionForm.classList.add('hidden');
        } else {
            loading.classList.add('hidden');
        }
    }

    function showResult(title, content, audioUrl = null) {
        resultTitle.textContent = title;
        resultContent.innerHTML = content.replace(/\n/g, '<br>');
        
        // Handle audio if present
        let audioContainer = document.getElementById('audioContainer');
        if (audioUrl) {
            if (!audioContainer) {
                audioContainer = document.createElement('div');
                audioContainer.id = 'audioContainer';
                audioContainer.style.marginTop = '20px';
                resultContainer.appendChild(audioContainer);
            }
            audioContainer.innerHTML = `
                <audio controls autoplay style="width: 100%;">
                    <source src="${API_URL}${audioUrl}" type="audio/wav">
                    Your browser does not support the audio element.
                </audio>
            `;
        } else if (audioContainer) {
            audioContainer.innerHTML = '';
        }
        
        resultContainer.classList.remove('hidden');
    }
});
