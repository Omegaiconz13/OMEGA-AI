"""
AI Provider Settings Manager
Stores and manages AI provider configuration in a JSON file.

Sensitive fields (ai_api_key) are encrypted at rest using AES-256-GCM.
See crypto_utils.py for details.
"""
import json
import logging
from pathlib import Path

from crypto_utils import encrypt, decrypt, is_encrypted

logger = logging.getLogger("ai_settings")

SETTINGS_FILE = Path(__file__).parent / "ai_settings.json"

PROVIDERS = {
    "gemini": {
        "name": "Google Gemini",
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
        "default_model": "gemini-2.0-flash",
        "needs_key": True,
        "free_tier": True,
        "description": "Free tier: unlimited requests. Get API key at https://aistudio.google.com"
    },
    "openrouter": {
        "name": "OpenRouter",
        "base_url": "https://openrouter.ai/api/v1",
        "default_model": "google/gemini-2.0-flash-exp:free",
        "needs_key": True,
        "free_tier": True,
        "description": "Has free models. Sign up at https://openrouter.ai"
    },
    "nvidia": {
        "name": "NVIDIA NIM",
        "base_url": "https://integrate.api.nvidia.com/v1",
        "default_model": "meta/llama-3.1-70b-instruct",
        "needs_key": True,
        "free_tier": True,
        "description": "Free tier available. Sign up at https://build.nvidia.com"
    },
    "github": {
        "name": "GitHub Models",
        "base_url": "https://models.inference.ai.azure.com",
        "default_model": "gpt-4o-mini",
        "needs_key": True,
        "free_tier": True,
        "description": "Free with GitHub account. Get token at https://github.com/settings/tokens"
    },
    "ollama": {
        "name": "Ollama (Local)",
        "base_url": "http://localhost:11434/v1",
        "default_model": "llama3.2",
        "needs_key": False,
        "free_tier": True,
        "description": "Run local models. Requires Ollama installed"
    },
    "openai": {
        "name": "OpenAI Compatible",
        "base_url": "",
        "default_model": "",
        "needs_key": False,
        "free_tier": False,
        "description": "Generic OpenAI-compatible API (custom base URL)"
    }
}

DEFAULT_SETTINGS = {
    "ai_provider": "gemini",
    "ai_model": "gemini-2.0-flash",
    "ai_api_key": "",
    "ai_base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
    "ai_temperature": 0.3,
    "ai_max_tokens": 4096
}


def _decrypt_key(value: str) -> str:
    """Decrypt a stored API key, handling migration from plaintext to encrypted."""
    if not value:
        return ""
    if is_encrypted(value):
        d = decrypt(value)
        return d if d else value  # fallback to original if decryption fails
    return value  # plaintext (pre-migration)


def _encrypt_key(value: str) -> str:
    """Encrypt an API key for storage. If encryption unavailable, returns as-is."""
    if not value:
        return ""
    return encrypt(value)


def load_settings():
    if SETTINGS_FILE.exists():
        try:
            with open(SETTINGS_FILE) as f:
                saved = json.load(f)
            # Merge with defaults so model/provider changes take effect on old files
            merged = dict(DEFAULT_SETTINGS)
            merged.update(saved)
            # Decrypt the API key for in-memory use
            if merged.get("ai_api_key"):
                merged["ai_api_key"] = _decrypt_key(merged["ai_api_key"])
            # Write back so the file reflects the merged state
            if merged != saved:
                with open(SETTINGS_FILE, "w") as f:
                    json.dump(merged, f, indent=2)
            return merged
        except Exception as e:
            logger.error("Failed to load settings: %s", e)
    return dict(DEFAULT_SETTINGS)


def save_settings(settings):
    current = load_settings()
    merged = dict(DEFAULT_SETTINGS)
    merged.update(current)
    # Only update api_key if a non-empty value was sent
    new_key = settings.get("ai_api_key")
    if new_key and new_key != "***":
        merged["ai_api_key"] = _encrypt_key(new_key)
    # Update all other fields
    for k, v in settings.items():
        if k != "ai_api_key":
            merged[k] = v
    try:
        with open(SETTINGS_FILE, "w") as f:
            json.dump(merged, f, indent=2)
        return True
    except Exception as e:
        logger.error("Failed to save settings: %s", e)
        return False


def mask_key(key: str) -> str:
    """Mask API key for frontend display."""
    if not key or len(key) < 8:
        return ""
    return key[:4] + "****" + key[-4:]


def get_public_settings():
    """Get settings with API key masked for frontend."""
    s = load_settings()
    if s.get("ai_api_key"):
        s["ai_api_key"] = mask_key(s["ai_api_key"])
    return s


def get_active_config():
    settings = load_settings()
    provider = settings.get("ai_provider", "gemini")
    info = PROVIDERS.get(provider, PROVIDERS["openai"])
    return {
        "base_url": settings.get("ai_base_url") or info["base_url"],
        "model": settings.get("ai_model") or info["default_model"],
        "api_key": settings.get("ai_api_key", ""),
        "temperature": settings.get("ai_temperature", 0.3),
        "max_tokens": settings.get("ai_max_tokens", 4096),
        "provider": provider,
    }
