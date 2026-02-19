"""
Content Generator service.

Handles:
- Generating initial HTML document content from a free-form prompt
- Generating specific content sections (paragraphs, outlines, bullets, etc.)
"""

import logging
from typing import Optional

from services.llm_provider import get_llm_provider

logger = logging.getLogger(__name__)


class ContentGenerator:
    """Generates HTML document content from prompts or structured parameters."""

    def __init__(self):
        self._provider = get_llm_provider()

    async def generate_initial_content(self, prompt: str) -> str:
        """
        Generate a full document in HTML from a natural language prompt.

        Returns:
            HTML string (no <html>/<body> wrapper tags)
        """
        system = (
            "You are an expert document creator. Your task is to generate a comprehensive, "
            "professional document based on the user's request.\n"
            "- Return ONLY valid HTML content.\n"
            "- Use semantic tags: <h1>, <h2>, <p>, <ul>, <li>, <table>.\n"
            "- Do NOT include <html>, <head>, or <body> tags.\n"
            "- Do NOT include markdown formatting (```html).\n"
            "- Ensure the content is detailed and follows standard document structures "
            "(e.g., for a resume: Contact, Summary, Experience, Education)."
        )

        try:
            content = self._provider.complete(
                system=system,
                user=prompt,
                temperature=0.7,
                max_tokens=2000,
                json_mode=False,
            )
            # Strip accidental markdown fences
            content = content.replace("```html", "").replace("```", "").strip()
            logger.info("✅ Generated initial document content")
            return content

        except Exception as e:
            logger.error(f"❌ Failed to generate initial content: {e}")
            return (
                f"<h1>Document Generation Failed</h1>"
                f"<p>We couldn't generate the document based on: {prompt}</p>"
            )

    async def generate_content(
        self,
        topic: str,
        action: str = "write",
        tone: str = "professional",
        count: int = 1,
        doc_type: str = "document",
        context: Optional[str] = None,
    ) -> str:
        """
        Generate a specific content section in HTML.

        Args:
            topic:    Subject to write about
            action:   One of write | outline | intro | conclusion | continue |
                      bullets | product_desc | paragraphs
            tone:     Writing tone (professional, casual, formal, …)
            count:    Number of items (bullets, paragraphs)
            doc_type: Type of document for framing
            context:  Cursor context / preceding content for continuation

        Returns:
            HTML string
        """
        action_prompts = {
            "write":        f"Write detailed paragraphs about {topic}.",
            "outline":      f"Create a structured outline for a {doc_type} about {topic}.",
            "intro":        f"Write a compelling introduction for a {doc_type} about {topic}.",
            "conclusion":   f"Write a strong conclusion that summarizes the document content.",
            "continue":     "Continue writing the content naturally based on the provided context.",
            "bullets":      f"Generate {count} key bullet points for {topic}.",
            "product_desc": f"Write a professional product description for {topic}.",
            "paragraphs":   f"Generate {count} detailed paragraphs about {topic}.",
        }

        base_prompt = action_prompts.get(action, f"Write about {topic}")

        system = (
            f"You are DocuMate AI, a professional content generator.\n"
            f"Your goal is to generate high-quality content in a {tone} tone.\n"
            f"The content is for a {doc_type}.\n\n"
            "RULES:\n"
            "- Return ONLY valid semantic HTML.\n"
            "- Use tags like <p>, <ul>, <li>, <h2>, <h3>, <strong>.\n"
            "- DO NOT include <html> or <body> tags.\n"
            "- DO NOT use markdown blocks.\n"
            "- Focus on clarity, engagement, and professional standards."
        )

        user_msg = f"{base_prompt}\n\n"
        if context:
            user_msg += f"CURSOR CONTEXT / PREVIOUS CONTENT:\n{context}\n\n"
        user_msg += f"TONE: {tone}\nDOCUMENT TYPE: {doc_type}"

        try:
            content = self._provider.complete(
                system=system,
                user=user_msg,
                temperature=0.7,
                max_tokens=2000,
                json_mode=False,
            )
            content = content.replace("```html", "").replace("```", "").strip()
            logger.info(f"✅ Generated {action} content for topic: {topic[:30]}")
            return content

        except Exception as e:
            logger.error(f"❌ Content generation failed: {e}")
            raise ValueError(f"Failed to generate content: {str(e)}")
