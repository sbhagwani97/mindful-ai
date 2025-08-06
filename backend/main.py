from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer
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

app = FastAPI(lifespan=lifespan)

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
        payload = jwt.decode(token, Config.get_jwt_secret_key(), algorithms=[Config.get_jwt_algorithm()])
        username = payload.get("sub")
        if not username or not is_user_logged_in(username):
            raise HTTPException(status_code=401, detail="Invalid or expired token")
        return username
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.JWTError:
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
async def logout(current_user: str = Depends(verify_token)):
    # Set user as logged out
    if set_user_login_status(current_user, False):
        return {"message": "Successfully logged out"}
    raise HTTPException(status_code=400, detail="Logout failed") 