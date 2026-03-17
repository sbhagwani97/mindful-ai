import os
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import Optional, Set
import jwt
from datetime import datetime, timedelta, timezone
from backend.database.database import (
    init_db, get_user, create_user, 
    set_user_login_status, is_user_logged_in,
    verify_password, User
)
from contextlib import asynccontextmanager
from backend.config_util.config_util import Config

# Token blacklist to store invalidated tokens
token_blacklist: Set[str] = set()

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize database on startup
    init_db()
    yield

app = FastAPI(title="Mindful AI API")

import os
os.makedirs("audio", exist_ok=True)
app.mount("/audio", StaticFiles(directory="audio"), name="audio")


# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class UserCreate(BaseModel):
    username: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str

class LogoutRequest(BaseModel):
    access_token: str

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=Config.get_jwt_expire_minutes())
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, Config.get_jwt_secret_key(), algorithm=Config.get_jwt_algorithm())
    return encoded_jwt

@app.post("/signup", response_model=Token)
async def signup(user: UserCreate):
    # Check if user already exists
    existing_user = get_user(user.username)
    if existing_user:
        raise HTTPException(status_code=400, detail="Username already registered")
    
    # Create new user
    if not create_user(user.username, user.password):
        raise HTTPException(status_code=400, detail="Failed to create user")
    
    access_token = create_access_token(data={"sub": user.username})
    return {"access_token": access_token, "token_type": "bearer"}

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")

async def verify_token(token: str = Depends(oauth2_scheme)):
    try:
        from backend.database.database import is_token_blacklisted
        if is_token_blacklisted(token):
            raise HTTPException(status_code=401, detail="Token has been revoked")
            
        payload = jwt.decode(token, Config.get_jwt_secret_key(), algorithms=[Config.get_jwt_algorithm()])
        username = payload.get("sub")
        if not username or not is_user_logged_in(username):
            raise HTTPException(status_code=401, detail="Invalid or expired token")
        
        db_user = get_user(username)
        if not db_user:
            raise HTTPException(status_code=401, detail="User not found")
        return db_user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Could not validate token")

@app.post("/login", response_model=Token)
async def login(user: UserCreate):
    # Get user from database
    db_user = get_user(user.username)
    if not db_user or not verify_password(user.password, db_user.password):
        raise HTTPException(status_code=401, detail="Incorrect username or password")
    
    # Set user as logged in
    set_user_login_status(user.username, True)
    
    access_token = create_access_token(data={"sub": user.username})
    return {"access_token": access_token, "token_type": "bearer"}

@app.post("/logout")
async def logout(token: str = Depends(oauth2_scheme), current_user: User = Depends(verify_token)):
    from backend.database.database import add_to_blacklist
    # Set user as logged out in DB
    set_user_login_status(current_user.username, False)
    # Add token to blacklist
    if add_to_blacklist(token):
        return {"message": "Successfully logged out"}
    raise HTTPException(status_code=400, detail="Logout failed")

# Session Endpoints
class SessionCreate(BaseModel):
    session_type: str
    user_input: str
    ai_response: str

@app.post("/api/sessions")
async def create_mindfulness_session(session: SessionCreate, current_user: User = Depends(verify_token)):
    from backend.database.database import save_session
    if save_session(current_user.id, session.session_type, session.user_input, session.ai_response):
        return {"message": "Session saved successfully"}
    raise HTTPException(status_code=400, detail="Failed to save session")

@app.get("/api/sessions")
async def get_sessions(current_user: User = Depends(verify_token)):
    from backend.database.database import get_user_sessions
    sessions = get_user_sessions(current_user.id)
    return sessions

# AI Generation Endpoints
class MeditationRequest(BaseModel):
    mood: str

class ReflectionRequest(BaseModel):
    thoughts: str

@app.post("/api/ai/meditation")
async def start_meditation(request: MeditationRequest, current_user: User = Depends(verify_token)):
    from backend.services.llm_service import LLMService
    from backend.database.database import save_session
    try:
        service = LLMService()
        ai_response = await service.generate_meditation(request.mood)
        
        # Generate audio using Together AI
        audio_url = service.generate_audio(ai_response)
        
        # Automatically save session
        save_session(current_user.id, "meditation", request.mood, ai_response)
        return {"response": ai_response, "audio_url": audio_url}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/ai/reflection")
async def start_reflection(request: ReflectionRequest, current_user: User = Depends(verify_token)):
    from backend.services.llm_service import LLMService
    from backend.database.database import save_session
    try:
        service = LLMService()
        ai_response = await service.generate_reflection(request.thoughts)
        # Automatically save session
        save_session(current_user.id, "reflection", request.thoughts, ai_response)
        return {"response": ai_response}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
 