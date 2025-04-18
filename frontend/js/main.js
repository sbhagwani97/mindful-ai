// Import authentication functions
import { setupLoginForm, setupSignupForm, checkAuth, logout } from './auth.js';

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
}); 