// API endpoints - use config for consistency
import { API_URL } from './config.js';
const API_BASE_URL = API_URL;
const LOGIN_ENDPOINT = `${API_BASE_URL}/login`;
const SIGNUP_ENDPOINT = `${API_BASE_URL}/signup`;
const LOGOUT_ENDPOINT = `${API_BASE_URL}/logout`;

// Token management
const TOKEN_KEY = 'mindful_ai_token';

// Save token to localStorage
function saveToken(token) {
    localStorage.setItem(TOKEN_KEY, token);
}

// Get token from localStorage
function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

// Remove token from localStorage
function removeToken() {
    localStorage.removeItem(TOKEN_KEY);
}

// Check if user is authenticated
export function checkAuth() {
    const token = getToken();
    if (token) {
        // Redirect to dashboard if on login/signup pages
        if (window.location.pathname.includes('login.html') || 
            window.location.pathname.includes('signup.html')) {
            window.location.href = 'dashboard.html';
        }
    } else {
        // Redirect to login if on protected pages
        if (window.location.pathname.includes('dashboard.html')) {
            window.location.href = 'login.html';
        }
    }
}

// Handle login form submission
export function setupLoginForm() {
    const loginForm = document.getElementById('loginForm');
    if (!loginForm) return;

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;

        try {
            const response = await fetch(LOGIN_ENDPOINT, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                body: JSON.stringify({ username, password }),
            });


            const data = await response.json();

            if (response.ok) {
                saveToken(data.access_token);
                window.location.href = 'dashboard.html';
            } else {
                showError(data.detail || 'Login failed');
            }
        } catch (error) {
            showError('Network error. Please try again.');
        }
    });
}

// Handle signup form submission
export function setupSignupForm() {
    const signupForm = document.getElementById('signupForm');
    if (!signupForm) return;

    signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirmPassword').value;

        if (password !== confirmPassword) {
            showError('Passwords do not match');
            return;
        }

        try {
            const response = await fetch(SIGNUP_ENDPOINT, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                body: JSON.stringify({ username, password }),
            });


            const data = await response.json();

            if (response.ok) {
                saveToken(data.access_token);
                window.location.href = 'dashboard.html';
            } else {
                showError(data.detail || 'Signup failed');
            }
        } catch (error) {
            showError('Network error. Please try again.');
        }
    });
}

// Show error message
function showError(message) {
    // Create error element if it doesn't exist
    let errorElement = document.querySelector('.error-message');
    if (!errorElement) {
        errorElement = document.createElement('div');
        errorElement.className = 'error-message';
        const form = document.querySelector('form');
        form.insertBefore(errorElement, form.firstChild);
    }

    // Update error message
    errorElement.textContent = message;
    errorElement.style.display = 'block';

    // Hide error after 3 seconds
    setTimeout(() => {
        errorElement.style.display = 'none';
    }, 3000);
}

// Logout function
export async function logout() {
    const token = getToken();
    if (token) {
        try {
            await fetch(LOGOUT_ENDPOINT, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ access_token: token })
            });
        } catch (error) {
            console.error('Logout error:', error);
        }
    }
    removeToken();
    window.location.href = 'login.html';
} 