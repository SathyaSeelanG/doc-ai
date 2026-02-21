from typing import Optional
import logging
import urllib.parse
import time

logger = logging.getLogger(__name__)

class ImageGenerationService:
    """
    Image generation service using Pollinations.ai (free, no API key required).
    """

    def __init__(self):
        logger.info("Image service initialized (Pollinations.ai)")

    def enhance_prompt(self, user_prompt: str) -> str:
        enhancements = [
            "professional",
            "clean background",
            "high quality",
            "document-appropriate",
            "business style",
        ]
        return f"{user_prompt}, {', '.join(enhancements)}"

    async def generate_image_via_api(self, prompt: str) -> str:
        """
        Generate image URL via Pollinations.ai (free, no auth).
        Returns a direct URL — no local file is created.
        """
        encoded = urllib.parse.quote(prompt)
        seed = int(time.time())
        url = (
            f"https://image.pollinations.ai/prompt/{encoded}"
            f"?width=1024&height=1024&nologo=true&seed={seed}"
        )
        logger.info(f"Generated Pollinations.ai URL for prompt: '{prompt[:40]}...'")
        return url

    async def search_image(self, query: str) -> Optional[str]:
        """Return a Pollinations search-style URL for the query."""
        encoded = urllib.parse.quote(query)
        return f"https://image.pollinations.ai/prompt/{encoded}?width=1024&height=768&nologo=true"

    async def generate_image(
        self,
        prompt: str,
        resolution: str = "1024x1024",
    ) -> dict:
        enhanced_prompt = self.enhance_prompt(prompt)
        logger.info(f"Generating image: '{enhanced_prompt}'")
        image_url = await self.generate_image_via_api(enhanced_prompt)
        return {
            "image_url": image_url,
            "prompt_used": enhanced_prompt,
            "resolution": resolution,
            "status": "success",
        }


# Global singleton
_image_service: Optional[ImageGenerationService] = None


def get_image_service() -> ImageGenerationService:
    """Return the global ImageGenerationService singleton."""
    global _image_service
    if _image_service is None:
        _image_service = ImageGenerationService()
    return _image_service
