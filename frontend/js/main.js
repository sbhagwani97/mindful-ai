// Import authentication functions
import { setupLoginForm, setupSignupForm, checkAuth, logout } from './auth.js';
import { API_URL } from './config.js';

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    // Setup authentication forms
    setupLoginForm();
    setupSignupForm();
    
    // Check authentication status
    checkAuth();
    
    // Setup logout button if it exists
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', logout);
    }

    // Begin Session button
    const beginSessionBtn = document.getElementById('beginSessionBtn');
    if (beginSessionBtn) {
        beginSessionBtn.addEventListener('click', () => {
            window.location.href = 'session.html';
        });
    }

    // Load history if on dashboard
    if (window.location.pathname.includes('dashboard.html')) {
        loadHistory();
    }
});

async function loadHistory() {
    const historyList = document.getElementById('historyList');
    if (!historyList) return;

    const token = localStorage.getItem('mindful_ai_token');
    if (!token) return;

    try {
        const response = await fetch(`${API_URL}/api/sessions`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (response.ok) {
            const sessions = await response.json();
            if (sessions.length === 0) {
                historyList.innerHTML = '<p>No history yet. Start your first session!</p>';
                return;
            }

            historyList.innerHTML = sessions.map(session => `
                <div class="history-item">
                    <h4>${session.session_type}</h4>
                    <p class="date">${new Date(session.created_at).toLocaleString()}</p>
                    <p><strong>You:</strong> ${session.user_input}</p>
                    <p><strong>AI:</strong> ${session.ai_response.substring(0, 100)}...</p>
                </div>
            `).join('');
        } else {
            historyList.innerHTML = '<p>Failed to load history.</p>';
        }
    } catch (error) {
        console.error(error);
        historyList.innerHTML = '<p>Network error loading history.</p>';
    }
}