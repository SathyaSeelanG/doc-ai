import logging
from datetime import datetime

logger = logging.getLogger(__name__)

class MediaService:
    async def generate_image(self, prompt: str, style: str = "photorealistic") -> str:
        """Generate an image URL via Pollinations.ai (free, no auth required)."""
        try:
            enhanced = f"{prompt}, {style}, highly detailed, 4k, professional composition"
            encoded  = enhanced.replace(" ", "%20")
            seed     = int(datetime.now().timestamp())
            url      = (
                f"https://image.pollinations.ai/prompt/{encoded}"
                f"?width=1024&height=1024&nologo=true&seed={seed}"
            )
            logger.info(f"✅ Generated image URL for prompt: {prompt[:30]}...")
            return url
        except Exception as e:
            logger.error(f"❌ Image generation failed: {e}")
            raise ValueError(f"Failed to generate image: {str(e)}")
