import sqlite3
import os
from contextlib import contextmanager
from datetime import datetime

# Database file path - using absolute path
DB_FILE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "mindful_ai.db")

# Initialize database
def init_db():
    # Create database directory if it doesn't exist
    os.makedirs(os.path.dirname(DB_FILE) if os.path.dirname(DB_FILE) else ".", exist_ok=True)
    
    with get_db() as conn:
        cursor = conn.cursor()
        # Create users table with login_status
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            login_status BOOLEAN DEFAULT FALSE,
            last_login TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        ''')
        
        # Create blacklisted_tokens table
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS blacklisted_tokens (
            token TEXT PRIMARY KEY,
            blacklisted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        ''')
        conn.commit()

# Database connection context manager
@contextmanager
def get_db():
    conn = sqlite3.connect(DB_FILE)
    try:
        yield conn
    finally:
        conn.close()

# User operations
def get_user(username):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT username, password, login_status 
            FROM users 
            WHERE username = ?
        """, (username,))
        return cursor.fetchone()

def create_user(username, password):
    with get_db() as conn:
        cursor = conn.cursor()
        try:
            cursor.execute("""
                INSERT INTO users (username, password, login_status) 
                VALUES (?, ?, FALSE)
            """, (username, password))
            conn.commit()
            return True
        except sqlite3.IntegrityError:
            return False

def set_user_login_status(username: str, status: bool):
    """Set user's login status and update last_login timestamp"""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE users 
            SET login_status = ?, 
                last_login = CASE 
                    WHEN ? = TRUE THEN CURRENT_TIMESTAMP 
                    ELSE last_login 
                END
            WHERE username = ?
        """, (status, status, username))
        conn.commit()
        return cursor.rowcount > 0

def is_user_logged_in(username: str) -> bool:
    """Check if user is currently logged in"""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT login_status 
            FROM users 
            WHERE username = ?
        """, (username,))
        result = cursor.fetchone()
        return bool(result[0]) if result else False

# Token blacklist operations
def add_to_blacklist(token: str):
    with get_db() as conn:
        cursor = conn.cursor()
        try:
            cursor.execute("INSERT INTO blacklisted_tokens (token) VALUES (?)", (token,))
            conn.commit()
            return True
        except sqlite3.IntegrityError:
            return False

def is_token_blacklisted(token: str) -> bool:
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT token FROM blacklisted_tokens WHERE token = ?", (token,))
        return cursor.fetchone() is not None

def cleanup_blacklist():
    """Clean up blacklisted tokens older than 24 hours"""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            DELETE FROM blacklisted_tokens 
            WHERE blacklisted_at < datetime('now', '-1 day')
        """)
        conn.commit()

def reset_db():
    """Drop all tables and reinitialize the database"""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("DROP TABLE IF EXISTS users")
        cursor.execute("DROP TABLE IF EXISTS blacklisted_tokens")
        conn.commit()
    init_db() 