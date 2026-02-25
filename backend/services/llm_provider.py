"""
LLM Provider abstraction — unified interface for Groq and Gemini.

Centralizes:
- Client initialization
- Retry logic for JSON failures and rate limits
- Model routing (groq | gemini-flash | gemini-pro)
"""

import re
import asyncio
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
        # ── Groq Initialization ───────────────────────────────────────────
        try:
            self.groq_client = Groq(api_key=GROQ_API_KEY)
            self.groq_model = GROQ_MODEL
        except Exception as e:
            logger.error(f"❌ Failed to initialize Groq client: {e}")
            self.groq_client = None

        # ── Gemini Initialization ─────────────────────────────────────────
        self._gemini_available = _GEMINI_AVAILABLE
        self._gemini_client = None
        
        if _GEMINI_AVAILABLE:
            try:
                # Some environments (especially Windows with certain proxy settings)
                # cause Client.__init__ to fail with "unexpected keyword argument 'proxies'".
                # We try to initialize it normally first.
                self._gemini_client = google_genai.Client(api_key=GEMINI_API_KEY)
            except Exception as e:
                logger.error(f"❌ Failed to initialize Gemini client: {e}")
                self._gemini_available = False

    async def complete(
        self,
        *,
        system: str,
        user: str,
        model: str = "groq",
        temperature: float = 0.3,
        max_tokens: int = 2048,
        json_mode: bool = False,
        max_retries: int = 2,          # reduced: 2 tries then Groq fallback
    ) -> str:
        """
        Async completion. Returns raw text string.

        Retry logic handles:
        - json_validate_failed: prompt amended and retried
        - 429 / RESOURCE_EXHAUSTED: waits for indicated delay then retries
        """
        use_gemini = model in GEMINI_MODEL_MAP and self._gemini_available
        last_user = user

        for attempt in range(max_retries):
            try:
                if use_gemini:
                    return await asyncio.wait_for(
                        asyncio.to_thread(
                            self._gemini_complete,
                            system=system,
                            user=last_user,
                            model=model,
                            temperature=temperature,
                            max_tokens=max_tokens,
                            json_mode=json_mode,
                        ),
                        timeout=120.0,
                    )
                else:
                    return await asyncio.wait_for(
                        asyncio.to_thread(
                            self._groq_complete,
                            system=system,
                            user=last_user,
                            temperature=temperature,
                            max_tokens=max_tokens,
                            json_mode=json_mode,
                        ),
                        timeout=120.0,
                    )

            except asyncio.TimeoutError:
                logger.error(f"❌ LLM call timed out after 120s (attempt {attempt + 1}/{max_retries})")
                raise RuntimeError("LLM call timed out after 120 seconds. Please try again.")

            except Exception as e:
                err_str = str(e)

                # JSON validation failure — amend prompt and retry
                if "json_validate_failed" in err_str:
                    if attempt < max_retries - 1:
                        logger.warning(f"⚠️ Invalid JSON on attempt {attempt + 1}, retrying...")
                        last_user += "\n\nIMPORTANT: Your previous response was not valid JSON. Output ONLY valid JSON, no markdown."
                        continue
                    raise

                # Rate limit / quota exhausted — async sleep so event loop stays responsive
                if "RESOURCE_EXHAUSTED" in err_str or "429" in err_str or "quota" in err_str.lower():
                    delay_match = re.search(r'retry in (\d+)', err_str, re.IGNORECASE)
                    raw_wait = int(delay_match.group(1)) if delay_match else 5
                    wait = min(raw_wait, 15)          # never wait more than 15s per attempt
                    logger.warning(f"⚠️ Rate limited, waiting {wait}s before retry {attempt + 1}/{max_retries}")
                    await asyncio.sleep(wait)
                    continue

                raise

        # ── All retries exhausted ──────────────────────────────────────────
        # If Gemini was rate-limited throughout, transparently fall back to Groq
        if use_gemini:
            logger.warning(
                f"⚠️ Gemini rate-limited after {max_retries} retries — falling back to ⚡ Groq"
            )
            return await asyncio.wait_for(
                asyncio.to_thread(
                    self._groq_complete,
                    system=system,
                    user=last_user,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    json_mode=json_mode,
                ),
                timeout=120.0,
            )
        raise RuntimeError(f"LLM call failed after {max_retries} attempts")

    async def stream_complete(
        self,
        *,
        system: str,
        user: str,
        model: str = "groq",
        temperature: float = 0.3,
        max_tokens: int = 2048,
    ):
        """
        Async generator for token streaming.
        Yields tokens as they arrive.
        """
        use_gemini = model in GEMINI_MODEL_MAP and self._gemini_available
        
        if use_gemini:
            gemini_model_name = GEMINI_MODEL_MAP[model]
            config = genai_types.GenerateContentConfig(
                system_instruction=system,
                temperature=temperature,
                max_output_tokens=max_tokens,
            )
            try:
                for chunk in self._gemini_client.models.generate_content_stream(
                    model=gemini_model_name,
                    contents=user,
                    config=config
                ):
                    if chunk.text:
                        yield chunk.text
            except Exception as e:
                logger.error(f"❌ Gemini stream failed: {e}")
                raise
        else:
            if self.groq_client is None:
                raise RuntimeError("Groq client not initialized")
            
            try:
                # Groq streaming
                stream = self.groq_client.chat.completions.create(
                    messages=[
                        {"role": "system", "content": system},
                        {"role": "user",   "content": user},
                    ],
                    model=self.groq_model,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    stream=True,
                )
                for chunk in stream:
                    if chunk.choices[0].delta.content:
                        yield chunk.choices[0].delta.content
            except Exception as e:
                logger.error(f"❌ Groq stream failed: {e}")
                raise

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
        
        if self.groq_client is None:
            raise RuntimeError("Groq client not initialized")

        response = self.groq_client.chat.completions.create(**kwargs)
        return response.choices[0].message.content

    async def vision_complete(
        self,
        *,
        system: str,
        user: str,
        image_data: str,  # base64 encoded image
        image_mime_type: str = "image/png",
        model: str = "gemini-flash",
        temperature: float = 0.3,
        max_tokens: int = 2048,
        json_mode: bool = False,
    ) -> str:
        """
        Multimodal completion (Text + Image).
        """
        if not self._gemini_available or not self._gemini_client:
            raise RuntimeError("Gemini client not initialized or API key missing")

        gemini_model_name = GEMINI_MODEL_MAP.get(model, GEMINI_MODEL_MAP["gemini-flash"])
        
        config_kwargs: dict = dict(
            system_instruction=system,
            temperature=temperature,
            max_output_tokens=max_tokens,
        )
        if json_mode:
            config_kwargs["response_mime_type"] = "application/json"

        # Construct multimodal content
        contents = [
            google_genai.types.Content(
                parts=[
                    google_genai.types.Part.from_bytes(
                        data=image_data,
                        mime_type=image_mime_type
                    ),
                    google_genai.types.Part.from_text(text=user)
                ]
            )
        ]

        response = self._gemini_client.models.generate_content(
            model=gemini_model_name,
            contents=contents,
            config=google_genai.types.GenerateContentConfig(**config_kwargs),
        )
        return response.text

    def _gemini_complete(
        self,
        *,
        system: str,
        user: str,
        model: str,
        temperature: float,
        max_tokens: int,
        json_mode: bool = False,
    ) -> str:
        gemini_model_name = GEMINI_MODEL_MAP[model]
        # Use the cached client instead of creating a new one per call
        gemini_client = self._gemini_client
        if gemini_client is None:
            raise RuntimeError("Gemini client not initialized")

        # Only request JSON mime type when the caller actually wants JSON output.
        # For HTML document generation, requesting JSON breaks the response entirely.
        config_kwargs: dict = dict(
            system_instruction=system,
            temperature=temperature,
            max_output_tokens=max_tokens,
        )
        if json_mode:
            config_kwargs["response_mime_type"] = "application/json"

        response = gemini_client.models.generate_content(
            model=gemini_model_name,
            contents=user,
            config=genai_types.GenerateContentConfig(**config_kwargs),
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
