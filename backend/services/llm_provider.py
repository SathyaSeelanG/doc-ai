"""
LLM Provider abstraction — unified interface for Groq and Gemini.

Centralizes:
- Client initialization
- Retry logic for JSON failures and rate limits
- Model routing (groq | gemini-flash | gemini-pro)
"""

import re
import time
import logging
from typing import Optional

from groq import Groq
from config import GROQ_API_KEY, GROQ_MODEL, GEMINI_API_KEY

try:
    from google import genai as google_genai
    from google.genai import types as genai_types
    _GEMINI_AVAILABLE = bool(GEMINI_API_KEY)
except ImportError:
    _GEMINI_AVAILABLE = False

logger = logging.getLogger(__name__)

GEMINI_MODEL_MAP = {
    "gemini-flash": "gemini-2.0-flash",
    "gemini-pro":   "gemini-2.0-flash-thinking-exp",
}


class LLMProvider:
    """
    Unified interface for LLM inference.
    Supports Groq (default) and Google Gemini with transparent routing.
    """

    def __init__(self):
        self.groq_client = Groq(api_key=GROQ_API_KEY)
        self.groq_model = GROQ_MODEL
        self._gemini_available = _GEMINI_AVAILABLE

    def complete(
        self,
        *,
        system: str,
        user: str,
        model: str = "groq",
        temperature: float = 0.3,
        max_tokens: int = 2048,
        json_mode: bool = False,
        max_retries: int = 3,
    ) -> str:
        """
        Synchronous completion. Returns raw text string.

        Retry logic handles:
        - json_validate_failed: prompt amended and retried
        - 429 / RESOURCE_EXHAUSTED: waits for indicated delay then retries
        """
        use_gemini = model in GEMINI_MODEL_MAP and self._gemini_available
        last_user = user

        for attempt in range(max_retries):
            try:
                if use_gemini:
                    return self._gemini_complete(
                        system=system,
                        user=last_user,
                        model=model,
                        temperature=temperature,
                        max_tokens=max_tokens,
                    )
                else:
                    return self._groq_complete(
                        system=system,
                        user=last_user,
                        temperature=temperature,
                        max_tokens=max_tokens,
                        json_mode=json_mode,
                    )

            except Exception as e:
                err_str = str(e)

                # JSON validation failure — amend prompt and retry
                if "json_validate_failed" in err_str:
                    if attempt < max_retries - 1:
                        logger.warning(f"⚠️ Invalid JSON on attempt {attempt + 1}, retrying...")
                        last_user += "\n\nIMPORTANT: Your previous response was not valid JSON. Output ONLY valid JSON, no markdown."
                        continue
                    raise

                # Rate limit / quota exhausted
                if "RESOURCE_EXHAUSTED" in err_str or "429" in err_str or "quota" in err_str.lower():
                    delay_match = re.search(r'retry in (\d+)', err_str, re.IGNORECASE)
                    wait = int(delay_match.group(1)) if delay_match else 5
                    logger.warning(f"⚠️ Rate limited, waiting {wait}s before retry {attempt + 1}/{max_retries}")
                    time.sleep(wait)
                    continue

                raise

        raise RuntimeError(f"LLM call failed after {max_retries} attempts")

    # ── Private helpers ────────────────────────────────────────────────────────

    def _groq_complete(
        self,
        *,
        system: str,
        user: str,
        temperature: float,
        max_tokens: int,
        json_mode: bool,
    ) -> str:
        kwargs = dict(
            messages=[
                {"role": "system", "content": system},
                {"role": "user",   "content": user},
            ],
            model=self.groq_model,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        if json_mode:
            kwargs["response_format"] = {"type": "json_object"}

        response = self.groq_client.chat.completions.create(**kwargs)
        return response.choices[0].message.content

    def _gemini_complete(
        self,
        *,
        system: str,
        user: str,
        model: str,
        temperature: float,
        max_tokens: int,
    ) -> str:
        gemini_model_name = GEMINI_MODEL_MAP[model]
        gemini_client = google_genai.Client(api_key=GEMINI_API_KEY)
        response = gemini_client.models.generate_content(
            model=gemini_model_name,
            contents=user,
            config=genai_types.GenerateContentConfig(
                system_instruction=system,
                temperature=temperature,
                max_output_tokens=max_tokens,
                response_mime_type="application/json",
            ),
        )
        return response.text


# ── Singleton ──────────────────────────────────────────────────────────────────

_provider: Optional[LLMProvider] = None


def get_llm_provider() -> LLMProvider:
    """Return the global LLMProvider singleton."""
    global _provider
    if _provider is None:
        _provider = LLMProvider()
    return _provider
