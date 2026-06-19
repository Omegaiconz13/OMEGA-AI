"""
Encryption utility for sensitive data at rest (Python side).

Uses AES-256-GCM via the cryptography library.
Shares the same key file as the Node.js side (Omega AI/.key).

This provides encryption-at-rest protection against casual filesystem access.
"""
import base64
import json
import logging
import os
from pathlib import Path

logger = logging.getLogger("crypto_utils")

try:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    HAS_CRYPTOGRAPHY = True
except ImportError:
    HAS_CRYPTOGRAPHY = False

KEY_LENGTH = 32  # 256 bits
NONCE_LENGTH = 12  # 96 bits for GCM (recommended)


def _get_project_root() -> Path:
    """Get the project root directory (parent of server/)."""
    return Path(__file__).parent.parent


def _get_key_file_path() -> Path:
    """Get the path to the encryption key file."""
    env_key_path = os.environ.get("TRADEHUB_KEY_FILE")
    if env_key_path:
        return Path(env_key_path)
    return _get_project_root() / ".key"


def get_or_create_key() -> bytes:
    """Get the encryption key, creating a new one if it doesn't exist."""
    key_path = _get_key_file_path()

    if key_path.exists():
        try:
            key = key_path.read_bytes()
            if len(key) == KEY_LENGTH:
                return key
            logger.warning("Key file has wrong length (%d), regenerating", len(key))
        except Exception as e:
            logger.error("Failed to read key file: %s", e)

    # Generate new key
    new_key = os.urandom(KEY_LENGTH)
    try:
        key_path.parent.mkdir(parents=True, exist_ok=True)
        key_path.write_bytes(new_key)
        # Restrict permissions (Windows: best effort)
        try:
            os.chmod(str(key_path), 0o600)
        except Exception:
            pass
        logger.info("Generated new encryption key at %s", key_path)
    except Exception as e:
        logger.error("Failed to write key file: %s", e)

    return new_key


def encrypt(plaintext: str) -> str:
    """
    Encrypt a plaintext string.

    Returns a base64-encoded string containing: nonce + ciphertext
    Format: base64(json({nonce: b64, ct: b64}))
    """
    if not plaintext:
        return ""

    if not HAS_CRYPTOGRAPHY:
        logger.warning("cryptography not installed — storing plaintext")
        return plaintext

    try:
        key = get_or_create_key()
        aesgcm = AESGCM(key)
        nonce = os.urandom(NONCE_LENGTH)
        ciphertext = aesgcm.encrypt(nonce, plaintext.encode("utf-8"), None)

        payload = {
            "nonce": base64.b64encode(nonce).decode("ascii"),
            "ct": base64.b64encode(ciphertext).decode("ascii"),
        }
        return base64.b64encode(json.dumps(payload).encode("utf-8")).decode("ascii")
    except Exception as e:
        logger.error("Encryption failed: %s", e)
        return plaintext


def decrypt(ciphertext: str) -> str:
    """
    Decrypt a ciphertext string produced by encrypt().

    Returns the original plaintext, or empty string on failure.
    """
    if not ciphertext:
        return ""

    if not HAS_CRYPTOGRAPHY:
        return ciphertext

    try:
        key = get_or_create_key()
        # Try to parse as base64-wrapped JSON
        try:
            decoded = base64.b64decode(ciphertext)
            payload = json.loads(decoded.decode("utf-8"))
            nonce = base64.b64decode(payload["nonce"])
            ct = base64.b64decode(payload["ct"])
        except (json.JSONDecodeError, UnicodeDecodeError, KeyError, ValueError):
            # Not encrypted — plaintext value (pre-migration)
            return ciphertext

        aesgcm = AESGCM(key)
        plaintext = aesgcm.decrypt(nonce, ct, None)
        return plaintext.decode("utf-8")
    except Exception as e:
        logger.error("Decryption failed: %s", e)
        return ""


def is_encrypted(value: str) -> bool:
    """Check if a string looks like encrypted output."""
    if not value or len(value) < 40:
        return False
    try:
        decoded = base64.b64decode(value)
        payload = json.loads(decoded.decode("utf-8"))
        return "nonce" in payload and "ct" in payload
    except Exception:
        return False
