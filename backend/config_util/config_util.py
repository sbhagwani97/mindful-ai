import os
from dotenv import load_dotenv
from typing import Optional

# Load environment variables from .env file
load_dotenv()

class Config:
    # Database configuration
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "sqlite:///./mindful_ai.db"
    )

    # JWT configuration
    JWT_SECRET_KEY: str = os.getenv(
        "JWT_SECRET_KEY",
        "your-secret-key"  # Change this in production
    )
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = int(
        os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "30")
    )

    # CORS configuration
    CORS_ORIGINS: list = os.getenv(
        "CORS_ORIGINS",
        "http://localhost,http://localhost:80,http://localhost:8080,http://localhost:8001"
    ).split(",")

    # Server configuration
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))
    DEBUG: bool = os.getenv("DEBUG", "False").lower() == "true"

    # Token blacklist configuration
    TOKEN_BLACKLIST_CLEANUP_DAYS: int = int(
        os.getenv("TOKEN_BLACKLIST_CLEANUP_DAYS", "1")
    )

    # LLM configuration
    TOGETHER_API_KEY: Optional[str] = os.getenv("TOGETHER_API_KEY")

    @classmethod
    def get_together_api_key(cls) -> Optional[str]:
        return cls.TOGETHER_API_KEY

    @classmethod
    def get_database_url(cls) -> str:
        return cls.DATABASE_URL

    @classmethod
    def get_jwt_secret_key(cls) -> str:
        return cls.JWT_SECRET_KEY

    @classmethod
    def get_jwt_algorithm(cls) -> str:
        return cls.JWT_ALGORITHM

    @classmethod
    def get_jwt_expire_minutes(cls) -> int:
        return cls.JWT_ACCESS_TOKEN_EXPIRE_MINUTES

    @classmethod
    def get_cors_origins(cls) -> list:
        return cls.CORS_ORIGINS

    @classmethod
    def get_host(cls) -> str:
        return cls.HOST

    @classmethod
    def get_port(cls) -> int:
        return cls.PORT

    @classmethod
    def is_debug(cls) -> bool:
        return cls.DEBUG

    @classmethod
    def get_token_blacklist_cleanup_days(cls) -> int:
        return cls.TOKEN_BLACKLIST_CLEANUP_DAYS
