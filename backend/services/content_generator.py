"""
Content Generator service.

Handles:
- Generating initial HTML document content from a free-form prompt
- Generating specific content sections (paragraphs, outlines, bullets, etc.)

The LLM provider's complete() is async (uses asyncio.to_thread internally
for the sync SDK calls).  All callers simply await complete() directly.
"""

import logging
import traceback
from typing import Optional

from services.llm_provider import get_llm_provider

logger = logging.getLogger(__name__)


class ContentGenerator:
    """Generates HTML document content from prompts or structured parameters."""

    def __init__(self):
        self._provider = get_llm_provider()

    async def generate_initial_content(self, prompt: str, model: str = "groq") -> str:
        """
        Generate a full document in HTML from a natural language prompt.

        Args:
            prompt: Natural language description of the document to create
            model:  LLM to use — "groq" | "gemini-flash" | "gemini-pro"

        Returns:
            HTML string (no <html>/<body> wrapper tags)
        """
        # 1. Detect Document Type
        prompt_lower = prompt.lower()
        import re as _re
        is_resume = bool(_re.search(r'\b(resume|cv|curriculum vitae|biodata)\b', prompt_lower))
        is_cover_letter = "cover letter" in prompt_lower

        if is_resume or is_cover_letter:
            # ── RESUME / SINGLE-PAGE PROMPT ────────────────────────────────────
            system = (
                "You are an expert career coach. Generate a premium, modern Resume or Cover Letter.\n"
                "Return ONLY valid HTML content body (no <html>). Styling must be INLINE.\n\n"
                "MANDATORY FORMATTING RULES:\n"
                "1. LAYOUT (2-Column): Use an invisible table for structure (style=\"width:100%; border-collapse:collapse;\").\n"
                "   - ROW 1: Header (Name/Title).\n"
                "   - ROW 2: Two columns.\n"
                "     * LEFT COL (30%, style=\"width:30%; vertical-align:top; padding-right:20px; border-right:1px solid #eee;\"): "
                "Contact Info, Skills, Education, Languages.\n"
                "     * RIGHT COL (70%, style=\"width:70%; vertical-align:top; padding-left:20px;\"): "
                "Summary, Experience, Projects.\n"
                "2. NO TABLE OF CONTENTS.\n"
                "3. STYLING:\n"
                "   - H1 (Name): style=\"font-size:2.8em; font-weight:800; color:#1a202c; line-height:1.2; margin-bottom:10px;\"\n"
                "   - H2 (Headings): style=\"font-size:1.2em; font-weight:700; color:#2d3748; text-transform:uppercase; letter-spacing:0.05em; border-bottom:2px solid #e2e8f0; padding-bottom:4px; margin-top:24px; margin-bottom:12px;\"\n"
                "   - Text: style=\"font-family:ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif; color:#4a5568; line-height:1.6;\"\n"
                "4. CONTENT: Use strong action verbs. Quantify achievements (e.g., 'Improved X by Y%')."
            )
        else:
            # ── DEFAULT / REPORT PROMPT ────────────────────────────────────────
            system = (
                "You are an expert document creator. Generate comprehensive, professional HTML documents.\n"
                "Return ONLY valid HTML content body (no <html>/<head>/<body> tags, no markdown fences).\n\n"
                "MANDATORY HTML FORMATTING RULES — VIOLATION IS AN ERROR:\n"
                "1. PAGE BREAKS: Separate every major section with: <hr class=\"page-break\">\n"
                "   - Page 1: Title/Cover Page (big centered title, author, date)\n"
                "   - Page 2: Table of Contents (with <table> listing section titles and page numbers)\n"
                "   - Page 3+: Content Sections\n\n"
                "2. TITLES/H1: style=\"text-align:center; font-weight:800; font-size:3em; margin:50px 0 30px; color:#1a202c; letter-spacing:-0.02em; line-height:1.2;\"\n\n"
                "3. SECTION HEADINGS/H2: style=\"font-weight:700; font-size:1.8em; margin:35px 0 15px; color:#2d3748; border-bottom:2px solid #e2e8f0; padding-bottom:8px;\"\n\n"
                "4. PARAGRAPHS: style=\"font-size:1.05em; line-height:1.8; color:#374151; margin-bottom:16px; text-align:justify;\"\n\n"
                "5. TABLES — every tag MUST have inline styles (a <table> with no style is WRONG):\n"
                "   <table style=\"border-collapse:collapse; width:100%; margin:24px 0; border:1px solid #cbd5e1;\">\n"
                "   <th style=\"background:#1e293b; color:#ffffff; padding:12px 16px; font-weight:700; text-align:left; font-size:0.9em; letter-spacing:0.05em; text-transform:uppercase; border:1px solid #334155;\">\n"
                "   <td style=\"padding:12px 16px; color:#374151; border:1px solid #cbd5e1; vertical-align:top;\">\n\n"
                "6. LISTS:\n"
                "   <ul style=\"margin:16px 0 16px 24px; list-style-type:disc;\">\n"
                "   <ol style=\"margin:16px 0 16px 24px; list-style-type:decimal;\">\n"
                "   <li style=\"margin-bottom:8px; line-height:1.7; color:#374151;\">\n\n"
                "7. CODE BLOCKS:\n"
                "   <pre style=\"background:#0f172a; color:#e2e8f0; padding:20px; border-radius:8px; overflow-x:auto; margin:20px 0; font-size:0.9em; line-height:1.6;\">\n"
                "   <code style=\"font-family:'Courier New',monospace;\">\n\n"
                "8. BLOCKQUOTES:\n"
                "   <blockquote style=\"border-left:4px solid #6366f1; background:#f5f3ff; padding:12px 16px; margin:20px 0; border-radius:0 6px 6px 0; color:#4a5568; font-style:italic;\">\n\n"
                "9. ABSTRACT: Minimum 3 paragraphs: (a) background & motivation, (b) solution & methodology, (c) outcomes. Minimum 200 words.\n"
                "10. CONTENT QUALITY: Be thorough. Every section needs headings, supporting paragraphs, and a table or list where appropriate."
            )

        try:
            logger.info(f"🤖 Calling LLM [{model}] for initial content generation...")
            content = await self._provider.complete(
                system=system,
                user=prompt,
                model=model,
                temperature=0.7,
                max_tokens=6000,
                json_mode=False,
            )
            # Strip accidental markdown fences
            content = content.replace("```html", "").replace("```", "").strip()
            logger.info(f"✅ Generated initial document content ({len(content)} chars)")
            return content

        except Exception as e:
            logger.error(f"❌ Failed to generate initial content: {e}")
            logger.error(traceback.format_exc())
            raise  # Re-raise so the route can handle it properly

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
            tone:     Writing tone (professional, casual, formal, ...)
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
            f"Generate high-quality content in a {tone} tone for a {doc_type}.\n\n"
            "MANDATORY OUTPUT RULES:\n"
            "- Return ONLY valid semantic HTML. No <html>/<body>. No markdown fences.\n"
            "- H2: style=\"font-weight:700; font-size:1.6em; margin:24px 0 12px; color:#2d3748; border-bottom:2px solid #e2e8f0; padding-bottom:6px;\"\n"
            "- H3: style=\"font-weight:600; font-size:1.2em; margin:16px 0 8px; color:#374151;\"\n"
            "- P:  style=\"font-size:1.05em; line-height:1.8; color:#374151; margin-bottom:14px;\"\n"
            "- UL: style=\"margin:12px 0 12px 24px; list-style-type:disc;\"\n"
            "- OL: style=\"margin:12px 0 12px 24px; list-style-type:decimal;\"\n"
            "- LI: style=\"margin-bottom:6px; line-height:1.7; color:#374151;\"\n"
            "- TABLE: style=\"border-collapse:collapse; width:100%; margin:20px 0; border:1px solid #cbd5e1;\"\n"
            "- TH: style=\"background:#1e293b; color:#fff; padding:10px 14px; font-weight:700; text-align:left; border:1px solid #334155;\"\n"
            "- TD: style=\"padding:10px 14px; color:#374151; border:1px solid #cbd5e1;\"\n"
            "- BLOCKQUOTE: style=\"border-left:4px solid #6366f1; background:#f5f3ff; padding:10px 14px; margin:16px 0; font-style:italic; color:#4a5568;\"\n"
            "- CODE (inline): style=\"background:#f1f5f9; color:#0f172a; padding:2px 5px; border-radius:3px; font-size:0.88em; font-family:monospace;\"\n"
            "- PRE: style=\"background:#0f172a; color:#e2e8f0; padding:16px; border-radius:8px; margin:16px 0; overflow-x:auto; font-size:0.9em;\""
        )

        user_msg = f"{base_prompt}\n\n"
        if context:
            user_msg += f"CURSOR CONTEXT / PREVIOUS CONTENT:\n{context}\n\n"
        user_msg += f"TONE: {tone}\nDOCUMENT TYPE: {doc_type}"

        try:
            content = await self._provider.complete(
                system=system,
                user=user_msg,
                temperature=0.7,
                max_tokens=2000,
                json_mode=False,
            )
            content = content.replace("```html", "").replace("```", "").strip()
            logger.info(f"✅ Generated {action} content for topic: {topic[:30]}")
            return content

    async def stream_content(
        self,
        topic: str,
        action: str = "write",
        tone: str = "professional",
        count: int = 1,
        doc_type: str = "document",
        context: Optional[str] = None,
        model: str = "groq",
    ):
        """
        Stream a specific content section in HTML.
        Yields tokens.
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
            f"Generate high-quality content in a {tone} tone for a {doc_type}.\n\n"
            "MANDATORY OUTPUT RULES:\n"
            "- Return ONLY valid semantic HTML fragments. No <html>/<body>. No markdown fences.\n"
            "- H2: style=\"font-weight:700; font-size:1.6em; margin:24px 0 12px; color:#2d3748; border-bottom:2px solid #e2e8f0; padding-bottom:6px;\"\n"
            "- H3: style=\"font-weight:600; font-size:1.2em; margin:16px 0 8px; color:#374151;\"\n"
            "- P:  style=\"font-size:1.05em; line-height:1.8; color:#374151; margin-bottom:14px;\"\n"
            "- UL: style=\"margin:12px 0 12px 24px; list-style-type:disc;\"\n"
            "- OL: style=\"margin:12px 0 12px 24px; list-style-type:decimal;\"\n"
            "- LI: style=\"margin-bottom:6px; line-height:1.7; color:#374151;\"\n"
            "- TABLE: style=\"border-collapse:collapse; width:100%; margin:20px 0; border:1px solid #cbd5e1;\"\n"
            "- TH: style=\"background:#1e293b; color:#fff; padding:10px 14px; font-weight:700; text-align:left; border:1px solid #334155;\"\n"
            "- TD: style=\"padding:10px 14px; color:#374151; border:1px solid #cbd5e1;\"\n"
            "- BLOCKQUOTE: style=\"border-left:4px solid #6366f1; background:#f5f3ff; padding:10px 14px; margin:16px 0; font-style:italic; color:#4a5568;\"\n"
            "- CODE (inline): style=\"background:#f1f5f9; color:#0f172a; padding:2px 5px; border-radius:3px; font-size:0.88em; font-family:monospace;\"\n"
            "- PRE: style=\"background:#0f172a; color:#e2e8f0; padding:16px; border-radius:8px; margin:16px 0; overflow-x:auto; font-size:0.9em;\""
        )

        user_msg = f"{base_prompt}\n\n"
        if context:
            user_msg += f"CURSOR CONTEXT / PREVIOUS CONTENT:\n{context}\n\n"
        user_msg += f"TONE: {tone}\nDOCUMENT TYPE: {doc_type}"

        try:
            async for chunk in self._provider.stream_complete(
                system=system,
                user=user_msg,
                temperature=0.7,
                max_tokens=2000,
                model=model
            ):
                # Clean up markdown fences on the fly if they appear
                yield chunk.replace("```html", "").replace("```", "")
        except Exception as e:
            logger.error(f"❌ Content stream failed: {e}")
            raise
