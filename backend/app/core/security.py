import hashlib
import importlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Tuple

jwt = importlib.import_module("jwt")

from app.core.config import settings


def hash_password(plain_password: str) -> str:
    try:
        bcrypt = importlib.import_module("bcrypt")
    except ImportError:
        rounds = 600_000
        salt = secrets.token_bytes(16)
        digest = hashlib.pbkdf2_hmac(
            "sha256", plain_password.encode("utf-8"), salt, rounds
        )
        return f"pbkdf2_sha256${rounds}${salt.hex()}${digest.hex()}"

    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        if password_hash.startswith("pbkdf2_sha256$"):
            algorithm, rounds, salt_hex, digest_hex = password_hash.split("$")
            if algorithm != "pbkdf2_sha256":
                return False
            digest = hashlib.pbkdf2_hmac(
                "sha256",
                plain_password.encode("utf-8"),
                bytes.fromhex(salt_hex),
                int(rounds),
            )
            return secrets.compare_digest(digest.hex(), digest_hex)

        bcrypt = importlib.import_module("bcrypt")
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            password_hash.encode("utf-8"),
        )
    except Exception:
        return False


def hash_secret_token(raw_value: str) -> str:
    return hashlib.sha256(raw_value.encode("utf-8")).hexdigest()


def generate_demo_otp() -> str:
    return f"{secrets.randbelow(900000) + 100000}"


def generate_reset_session_token() -> str:
    return secrets.token_urlsafe(32)


def create_access_token(user_id: int) -> Tuple[str, str, datetime]:
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    token_id = str(uuid.uuid4())
    payload: Dict[str, Any] = {
        "sub": str(user_id),
        "jti": token_id,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    encoded = jwt.encode(
        payload,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )
    return encoded, token_id, expires_at


def decode_access_token(token: str) -> Dict[str, Any]:
    return jwt.decode(
        token,
        settings.JWT_SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],
    )