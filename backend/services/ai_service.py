"""
AIService facade — orchestrates the focused service modules.

All public method signatures are identical to the original monolithic service,
so routes (routes/ai.py, routes/documents.py) require zero changes.
"""

import re
import json
import asyncio
import logging
from datetime import datetime
from typing import Dict, Any, Optional

from models import EditInstruction, Document, SmartEditLLMResponse
from pydantic import ValidationError as PydanticValidationError
from services.llm_provider import get_llm_provider, GEMINI_MODEL_MAP, _GEMINI_AVAILABLE
from services.command_processor import CommandProcessor
from services.content_generator import ContentGenerator
from services.document_analyzer import DocumentAnalyzer
from services.research_service import ResearchService

logger = logging.getLogger(__name__)


class AIService:
    """
    Facade for all AI capabilities.
    Routes delegate only to this class; all heavy logic lives in the focused modules.
    """

    # ── Shared HTML normaliser ─────────────────────────────────────────────────
    @staticmethod
    def normalize_page_html(html: str) -> str:
        """
        Normalize page-break separators so both edit_document and smart_edit_document
        always return the same <hr class="page-break"> format to the frontend.

        Converts TipTap <div data-type="page">...</div> wrappers to HR-separated
        content, which the frontend splitIntoPages() + toPageDiv() handles correctly.
        """
        if 'data-type="page"' not in html and "data-type='page'" not in html:
            return html  # already in HR format or single page

        import re as _re
        pages: list[str] = []
        search_from = 0
        page_open = _re.compile(r'<div[^>]*data-type=["\']page["\'][^>]*>', _re.IGNORECASE)
        while True:
            m = page_open.search(html, search_from)
            if not m:
                break
            depth, pos = 1, m.end()
            while pos < len(html) and depth > 0:
                next_open  = html.find('<div', pos)
                next_close = html.find('</div>', pos)
                if next_close == -1:
                    break
                if next_open != -1 and next_open < next_close:
                    depth += 1
                    pos = next_open + 4
                else:
                    depth -= 1
                    pos = next_close + 6
            # Extract inner content of the page div
            inner = html[m.end():pos - 6].strip()
            if inner:
                pages.append(inner)
            search_from = pos

        return '<hr class="page-break">'.join(pages) if pages else html

    @staticmethod
    def find_section_page_index(pages: list, section_name: str) -> int | None:
        """
        Scan a list of page HTML strings and return the 0-based index of the page
        that contains a heading matching `section_name` (case-insensitive).
        Returns None if not found.
        """
        import re as _re
        pattern = _re.compile(
            r'<h[1-6][^>]*>\s*(?:<[^>]+>)*\s*' + _re.escape(section_name) + r'\s*(?:</[^>]+>)*\s*</h[1-6]>',
            _re.IGNORECASE,
        )
        for idx, page_html in enumerate(pages):
            if pattern.search(page_html):
                return idx
        # Fallback: plain text match (strip all tags)
        clean_name = section_name.lower().strip()
        for idx, page_html in enumerate(pages):
            text = _re.sub(r'<[^>]+>', ' ', page_html).lower()
            if clean_name in text:
                return idx
        return None

    @staticmethod
    def extract_after_section(instruction: str) -> str | None:
        """
        Parse instructions like 'after introduction', 'after the introduction page',
        'After introduction page add abstract', etc. and return the section name.
        """
        import re as _re
        # Form 1: "after [the] <section> [page/section]" anywhere in sentence
        m = _re.search(
            r'\bafter\s+(?:the\s+)?([a-zA-Z][a-zA-Z\s]{1,40}?)(?:\s+(?:page|section|chapter))\b',
            instruction,
            _re.IGNORECASE,
        )
        if m:
            return m.group(1).strip()
        # Form 2: "after [the] <section>" at end or followed by verb
        m2 = _re.search(
            r'\bafter\s+(?:the\s+)?([a-zA-Z][a-zA-Z\s]{1,40}?)(?:\s*(?:,|$|\badd\b|\binsert\b|\bplace\b|\bput\b))',
            instruction,
            _re.IGNORECASE,
        )
        if m2:
            candidate = m2.group(1).strip()
            # Filter out common false positives
            stop_words = {'all', 'that', 'this', 'each', 'every', 'a', 'an', 'the'}
            if candidate.lower() not in stop_words and len(candidate) > 2:
                return candidate
        return None

    def __init__(self):
        self._command_processor = CommandProcessor()
        self._content_generator = ContentGenerator()
        self._document_analyzer = DocumentAnalyzer()
        self._research_service  = ResearchService()
        self._provider          = get_llm_provider()
        # Expose model name so the health endpoint can read it
        self.model = self._provider.groq_model

    # ── Delegated methods ──────────────────────────────────────────────────────

    async def process_command(
        self,
        command: str,
        document: Document,
        element_id: Optional[str] = None,
    ) -> EditInstruction:
        return await self._command_processor.process_command(command, document, element_id)

    async def generate_initial_content(self, prompt: str, model: str = "groq") -> str:
        return await self._content_generator.generate_initial_content(prompt, model)

    async def generate_content(
        self,
        topic: str,
        action: str = "write",
        tone: str = "professional",
        count: int = 1,
        doc_type: str = "document",
        context: Optional[str] = None,
    ) -> str:
        return await self._content_generator.generate_content(
            topic, action, tone, count, doc_type, context
        )

    async def analyze_document(self, html: str, instruction: str) -> Dict[str, Any]:
        return await self._document_analyzer.analyze_document(html, instruction)

    async def research_task(
        self, html: str, instruction: str, citation_style: str = "APA"
    ) -> Dict[str, Any]:
        return await self._research_service.research_task(html, instruction, citation_style)

    # ── edit_document stays here: uses model routing + Gemini directly ─────────

    async def edit_document(
        self, html: str, instruction: str, model: Optional[str] = "groq"
    ) -> Dict[str, str]:
        """
        Process a full HTML document based on instruction.
        Routes to Groq or Gemini based on the `model` parameter.
        """
        try:
            # ── HTML cleaning helper ───────────────────────────────────────────
            def clean_html_maintaining_structure(html_content: str) -> str:
                html_content = re.sub(r'<script\b[^>]*>([\s\S]*?)</script>', '', html_content, flags=re.IGNORECASE)
                html_content = re.sub(r'<style\b[^>]*>([\s\S]*?)</style>', '', html_content, flags=re.IGNORECASE)
                html_content = re.sub(r'<!--[\s\S]*?-->', '', html_content)
                html_content = re.sub(r'\s+', ' ', html_content)
                allowed_tags = {
                    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr',
                    'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
                    'blockquote', 'b', 'i', 'u', 'strong', 'em', 'code', 'pre'
                }
                tag_pattern = re.compile(r'</?([a-z0-9]+)([^>]*)>', re.IGNORECASE)
                def replace_tag(match):
                    tag_name = match.group(1).lower()
                    return match.group(0) if tag_name in allowed_tags else ' '
                cleaned = tag_pattern.sub(replace_tag, html_content)
                cleaned = re.sub(r'\s(style|id|width|height)=["\'][^"\']*["\']', '', cleaned, flags=re.IGNORECASE)
                return cleaned.strip()

            # ── Page splitter: handles both TipTap page-div and HR formats ────
            def split_html_into_pages(html_content: str) -> list:
                """Split HTML into page chunks, supporting both TipTap and AI output formats."""
                # TipTap format: <div data-type="page">...</div>
                if 'data-type="page"' in html_content or "data-type='page'" in html_content:
                    # Use a greedy-safe regex that matches nested tags by counting depth
                    pages = []
                    search_from = 0
                    page_open = re.compile(r'<div[^>]*data-type=["\']page["\'][^>]*>', re.IGNORECASE)
                    while True:
                        m = page_open.search(html_content, search_from)
                        if not m:
                            break
                        start = m.start()
                        # Find matching closing </div> by tracking depth
                        depth = 1
                        pos = m.end()
                        while pos < len(html_content) and depth > 0:
                            next_open = html_content.find('<div', pos)
                            next_close = html_content.find('</div>', pos)
                            if next_close == -1:
                                break
                            if next_open != -1 and next_open < next_close:
                                depth += 1
                                pos = next_open + 4
                            else:
                                depth -= 1
                                pos = next_close + 6
                        pages.append(html_content[start:pos])
                        search_from = pos
                    if pages:
                        return pages
                # AI output format: separated by <hr class="page-break">
                # Tolerant pattern handles extra whitespace, attribute ordering, self-closing
                hr_pattern = r'<hr[^>]*class=["\']page-break["\'][^>]*/?>'
                parts = re.split(hr_pattern, html_content, flags=re.IGNORECASE)
                return [p.strip() for p in parts if p.strip()]

            # ── Heading extractor: returns list of {level, text, page} ────────
            def extract_headings_with_pages(html_content: str) -> list:
                pages = split_html_into_pages(html_content)
                headings = []
                for page_idx, page_html in enumerate(pages):
                    for m in re.finditer(
                        r'<(h[1-6])[^>]*>(.*?)</\1>',
                        page_html,
                        re.IGNORECASE | re.DOTALL,
                    ):
                        text = re.sub(r'<[^>]+>', '', m.group(2)).strip()
                        if text:
                            headings.append({
                                'level': int(m.group(1)[1]),
                                'text': text,
                                'page': page_idx + 1,
                            })
                return headings

            # ── JSON string repair helper ──────────────────────────────────────
            def repair_json_strings(s: str) -> str:
                result = []
                in_string = False
                escape_next = False
                for ch in s:
                    if escape_next:
                        result.append(ch)
                        escape_next = False
                        continue
                    if ch == '\\':
                        escape_next = True
                        result.append(ch)
                        continue
                    if ch == '"':
                        in_string = not in_string
                        result.append(ch)
                        continue
                    if in_string:
                        if ch == '\n':
                            result.append('\\n')
                            continue
                        if ch == '\r':
                            result.append('\\r')
                            continue
                        if ch == '\t':
                            result.append('\\t')
                            continue
                    result.append(ch)
                return ''.join(result)

            clean_text = clean_html_maintaining_structure(html)

            MAX_INPUT_CHARS = 12000
            _truncated = len(clean_text) > MAX_INPUT_CHARS
            if _truncated:
                clean_text = clean_text[:MAX_INPUT_CHARS] + "\n\n[... document truncated ...]"
                logger.info(f"⚠️  Document truncated to {MAX_INPUT_CHARS} chars")

            # ── Intent detection ──────────────────────────────────────────────
            instr_lower = instruction.lower()

            # Handle explicit selection edits first
            if instruction.startswith("EDIT_SELECTION:"):
                instruction = instruction.replace("EDIT_SELECTION:", "").strip()
                instr_lower = instruction.lower()
                is_fragment = True
                is_prepend = is_append = is_insert_at_page = False
                target_page_num = None
            else:
                is_fragment = False

                # 1. Page-specific insertion: "page 2", "second page", "on page 3", etc.
                page_num_pattern = re.compile(
                    r'\b(?:on\s+)?(?:page|pg\.?)\s*(\d+)\b'
                    r'|\b(second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+page\b',
                    re.IGNORECASE
                )
                word_to_num = {
                    'second': 2, 'third': 3, 'fourth': 4, 'fifth': 5,
                    'sixth': 6, 'seventh': 7, 'eighth': 8, 'ninth': 9, 'tenth': 10
                }
                page_match = page_num_pattern.search(instr_lower)
                if page_match:
                    if page_match.group(1):
                        target_page_num = int(page_match.group(1))
                    else:
                        target_page_num = word_to_num.get(page_match.group(2).lower(), 2)
                    is_insert_at_page = True
                    is_prepend = is_append = False
                else:
                    # Check for "after [section name]" pattern
                    after_section = AIService.extract_after_section(instruction)
                    if after_section:
                        orig_pages_for_scan = split_html_into_pages(
                            AIService.normalize_page_html(html)
                        )
                        found_section_idx = AIService.find_section_page_index(orig_pages_for_scan, after_section)
                        if found_section_idx is not None:
                            target_page_num = found_section_idx + 2  # 1-based, insert AFTER section page
                            is_insert_at_page = True
                            is_prepend = is_append = False
                            logger.info(f"📍 edit_document: '{after_section}' found at page {found_section_idx + 1}, inserting at page {target_page_num}")
                        else:
                            is_insert_at_page = False
                            target_page_num = None
                    else:
                        is_insert_at_page = False
                        target_page_num = None

                    # 2. Prepend detection
                    prepend_keywords = [
                        'first page', 'beginning', 'at the start', 'at the top',
                        'before everything', 'before the', 'prepend', 'title page',
                        'cover page', 'front page',
                    ]
                    # 3. Append detection — "insert " removed (too ambiguous)
                    append_keywords = [
                        'add ', 'append ', 'new page', 'add page',
                        'add a page', 'add three', 'add 3', 'add two', 'add 2',
                        'add the', 'at the end', 'after the last', 'last page',
                    ]
                    is_prepend = any(kw in instr_lower for kw in prepend_keywords)
                    is_append  = (not is_prepend) and any(kw in instr_lower for kw in append_keywords)

                # Fragment heuristic (only when no explicit mode detected)
                if not (is_prepend or is_append or is_insert_at_page):
                    is_fragment = len(clean_text) < 1000

            # 4. Page settings detection
            page_settings_keywords = [
                'landscape', 'portrait', 'a4', 'letter', 'margins', 'margin',
                'narrow margins', 'wide margins', 'header size', 'footer size',
                'page size', 'page orientation', 'page setup',
            ]
            is_page_settings = any(kw in instr_lower for kw in page_settings_keywords)

            # 5. TOC detection — instruction asks to update/create table of contents
            toc_subject_keywords = ['table of contents', 'table of content', 'toc', 'contents page', 'index page']
            toc_action_keywords  = ['update', 'fix', 'correct', 'create', 'generate', 'add', 'change', 'real', 'accurate', 'with']
            is_toc = (
                any(kw in instr_lower for kw in toc_subject_keywords) and
                any(kw in instr_lower for kw in toc_action_keywords)
            )
            toc_heading_block = ''
            if is_toc:
                headings = extract_headings_with_pages(html)
                if headings:
                    lines = [f"  Page {h['page']}: {'  ' * (h['level'] - 1)}H{h['level']} — {h['text']}" for h in headings]
                    toc_heading_block = (
                        '\n\nDOCUMENT HEADINGS (use these EXACT texts and page numbers for the TOC — do NOT invent or change them):\n'
                        + '\n'.join(lines)
                    )

            # ── Prompt construction ───────────────────────────────────────────
            page_settings_schema = (
                '"page_settings": {'
                '"size": "a4" or "letter" or null, '
                '"orientation": "portrait" or "landscape" or null, '
                '"margins": {"top": mm, "bottom": mm, "left": mm, "right": mm} or null, '
                '"headerSize": mm or null, '
                '"footerSize": mm or null'
                '}'
            ) if is_page_settings else '"page_settings": null'

            if is_fragment:
                prompt = f"""You are DocuMate AI.
INSTRUCTION: {instruction}
SELECTED TEXT TO EDIT:
{clean_text}

TASK: The user has SELECTED a specific snippet of text. Rewrite ONLY this snippet based on the instruction.
Do NOT add page breaks, title pages, or conversational filler.
Return JUST the HTML for the modified fragment.

FORMATTING:
- Maintain valid HTML tags (p, ul, table, etc) suitable for the content.
- NO <hr class="page-break"> tags.
- NO <html> or <body> tags.

OUTPUT ONLY JSON:
{{
  "html": "...",
  "message": "Start with 'Updated selection:'",
  "insert_mode": "replace_selection",
  "page_settings": null
}}
"""
            elif is_insert_at_page:
                existing_pages = split_html_into_pages(html)
                page_count = len(existing_pages)
                clamped_idx = min(max(target_page_num - 1, 0), page_count)
                prompt = f"""You are DocuMate AI, a document assistant.

INSTRUCTION: {instruction}

DOCUMENT STRUCTURE:
- This document currently has {page_count} page(s).
- You are inserting content AT page position {target_page_num} (1-based).
- The new page will be inserted BEFORE the existing content at that position.

EXISTING DOCUMENT CONTENT (for context only — do NOT include this in your output):
{clean_text}

TASK:
Generate ONLY the NEW page content to insert at position {target_page_num}.
Do NOT repeat or include any existing document content in the "html" field.
Do NOT include page break tags (<hr class="page-break">) — the system will handle positioning.

MANDATORY FORMATTING RULES:

1. TITLES & HEADINGS:
   - Every <h1> MUST have: style="text-align:center; font-weight:bold; font-size:2em; margin:40px 0 20px;"
   - Every <h2> MUST have: style="font-weight:bold; font-size:1.4em; margin:20px 0 10px;"

2. TABLES:
   - <table> MUST have: style="border-collapse:collapse; width:100%; margin:20px 0;"
   - <th> MUST have: style="border:1px solid #333; padding:10px 14px; background:#f0f0f0; font-weight:bold; text-align:left;"
   - <td> MUST have: style="border:1px solid #333; padding:10px 14px; text-align:left;"

Output ONLY a valid JSON object (no markdown, no code fences):
{{
  "message": "Inserted new content at page {target_page_num}.",
  "html": "<only the NEW page html content>",
  "insert_mode": "insert_at_page",
  "target_page_index": {clamped_idx},
  "page_settings": null
}}
"""
            elif is_prepend or is_append:
                insert_mode_value = "prepend" if is_prepend else "append"
                if is_prepend:
                    task_desc = (
                        "The user wants to ADD new content at the BEGINNING of the document "
                        "(e.g. a title page, cover page). Generate ONLY the new content to prepend."
                    )
                else:
                    task_desc = (
                        "The user wants to ADD new content at the END of the document. "
                        "Generate ONLY the new content to append."
                    )
                prompt = f"""You are DocuMate AI, a document assistant.

INSTRUCTION: {instruction}{toc_heading_block}

EXISTING DOCUMENT CONTENT (for context only — do NOT include this in your output):
{clean_text}

TASK:
{task_desc}
Do NOT repeat or include any existing document content in the "html" field.

MANDATORY FORMATTING RULES (violating any rule is an error):

1. PAGE BREAKS:
   - Every new page/section MUST start with <hr class="page-break"> between it and the previous one.
   - If you are generating 3 pages, output exactly 2 <hr class="page-break"> tags to separate them.

2. TITLES & HEADINGS:
   - Every <h1> MUST have: style="text-align:center; font-weight:bold; font-size:2em; margin:40px 0 20px;"
   - Every <h2> MUST have: style="font-weight:bold; font-size:1.4em; margin:20px 0 10px;"
   - A title page should contain the centered bold <h1> and NOTHING else.

3. TABLES (Index/Contents page):
   - <table> MUST have: style="border-collapse:collapse; width:100%; margin:20px 0;"
   - <th> MUST have: style="border:1px solid #333; padding:10px 14px; background:#f0f0f0; font-weight:bold; text-align:left;"
   - <td> MUST have: style="border:1px solid #333; padding:10px 14px; text-align:left;"
   - Always include S.No., Title, and Page No. columns.

4. ABSTRACT:
   - Must contain at least 3 detailed paragraphs (minimum 150 words total):
     (a) Background/problem statement and motivation
     (b) Proposed solution, system design, and methodology
     (c) Expected outcomes, significance and future scope
   - Do NOT write a single short paragraph.

Output ONLY a valid JSON object (no markdown, no code fences):
{{
  "message": "Describe what new pages you added and where.",
  "html": "<only the NEW html content, with all formatting rules applied>",
  "insert_mode": "{insert_mode_value}",
  "page_settings": null
}}
"""
            else:
                page_settings_note = (
                    "\n5. PAGE SETTINGS: If the instruction changes page layout (e.g. landscape, margins, A4/letter), "
                    "return the appropriate page_settings fields. Use mm for margin/header/footer values."
                ) if is_page_settings else ""
                prompt = f"""You are DocuMate AI, a comprehensive document assistant.

INSTRUCTION: {instruction}{toc_heading_block}

DOCUMENT CONTENT (HTML structure preserved for context):
{clean_text}

TASK:
1. Decide if the instruction requires a document modification or just an explanation/answer.
2. If modifying: rewrite the relevant section using valid semantic HTML.

MANDATORY FORMATTING RULES — apply to ALL HTML output (no exceptions):

1. PAGE BREAKS: <hr class="page-break"> separates every major section/page.

2. HEADINGS (inline style REQUIRED):
   H1: style="text-align:center; font-weight:800; font-size:3em; margin:50px 0 30px; color:#1a202c; letter-spacing:-0.02em; line-height:1.2;"
   H2: style="font-weight:700; font-size:1.8em; margin:30px 0 15px; color:#2d3748; border-bottom:2px solid #e2e8f0; padding-bottom:8px;"
   H3: style="font-weight:600; font-size:1.3em; margin:20px 0 10px; color:#374151;"

3. PARAGRAPHS: style="font-size:1.05em; line-height:1.8; color:#374151; margin-bottom:16px; text-align:justify;"

4. TABLES — inline style on EVERY tag (plain <table> with no style is WRONG):
   <table style="border-collapse:collapse; width:100%; margin:24px 0; border:1px solid #cbd5e1;">
   <th style="background:#1e293b; color:#fff; padding:12px 16px; font-weight:700; text-align:left; border:1px solid #334155; text-transform:uppercase; font-size:0.9em;">
   <td style="padding:12px 16px; color:#374151; border:1px solid #cbd5e1; vertical-align:top;">

5. LISTS:
   <ul style="margin:16px 0 16px 24px; list-style-type:disc;">
   <li style="margin-bottom:8px; line-height:1.7; color:#374151;">

6. CODE BLOCKS:
   <pre style="background:#0f172a; color:#e2e8f0; padding:20px; border-radius:8px; margin:20px 0; overflow-x:auto; font-size:0.9em;">
   <code style="font-family:'Courier New',monospace;">

7. BLOCKQUOTES: <blockquote style="border-left:4px solid #6366f1; background:#f5f3ff; padding:12px 16px; margin:20px 0; border-radius:0 6px 6px 0; color:#4a5568; font-style:italic;">

8. COVER PAGE CENTERING: Add data-content-align='center' to <div data-type='page'> when user asks to center title on a page. Remove all empty <p></p> from that page.
{page_settings_note}

9. Output ONLY a valid JSON object. No markdown code blocks.

OUTPUT FORMAT:
{{
  "message": "...",
  "html": "...",
  "insert_mode": "replace | append | prepend | insert_at_page",
  "target_page_index": 0,
  {page_settings_schema}
}}
"""

            # ── SYSTEM PROMPT SELECTION ────────────────────────────────────────

            is_resume_instruction = bool(re.search(r'\b(resume|cv|curriculum vitae|biodata)\b', instruction.lower()))

            if is_resume_instruction:
                system = (
                    "You are DocuMate AI, updates career documents. Target a Premium, Modern Resume Layout.\n"
                    "Output ONLY valid JSON with exactly these keys: 'message', 'html', 'insert_mode', 'page_settings'.\n"
                    "FORMATTING RULES FOR RESUMES:\n"
                    "1. LAYOUT: Use an invisible 2-column TABLE for structure if reformatting the whole document.\n"
                    "   - Left (Skills/Contact) vs Right (Experience) split is preferred for modern looks.\n"
                    "2. NO TABLE OF CONTENTS.\n"
                    "3. STYLE:\n"
                    "   - H1: Bold, centered or left-aligned, large.\n"
                    "   - H2: Uppercase, border-bottom, distinct color.\n"
                    "   - Use <ul> for cleaner lists.\n"
                    "4. Output valid HTML only.\n"
                    "5. page_settings: set to null unless the user explicitly asks for a page size/orientation change."
                )
            else:
                system = (
                    "You are DocuMate AI, an expert document formatter. "
                    "Output ONLY valid JSON with exactly these keys: 'message', 'html', 'insert_mode', 'target_page_index', 'page_settings'. "
                    "insert_mode must be one of: prepend, append, replace, insert_at_page. "
                    "target_page_index: integer (0-based) if insert_at_page is selected, else null. "
                    "page_settings: object with nullable fields {size, orientation, margins, headerSize, footerSize} "
                    "— only populate if the instruction explicitly asks for a page layout change, else null. "
                    "STRICT HTML FORMATTING RULES (always apply, no exceptions):\n"
                    "1. PAGE BREAKS: Every distinct section/page MUST be separated by <hr class=\"page-break\">.\n"
                    "2. TYPOGRAPHY:\n"
                    "   - H1: style=\"text-align:center; font-weight:800; font-size:3em; margin:50px 0 30px; color:#1a202c; letter-spacing:-0.02em; line-height:1.2;\"\n"
                    "   - H2: style=\"font-weight:700; font-size:2em; margin:35px 0 20px; color:#2d3748; border-bottom:2px solid #2d3748; padding-bottom:10px;\"\n"
                    "   - P: style=\"font-size:1.1em; line-height:1.8; color:#4a5568; margin-bottom:20px; text-align:justify;\"\n"
                    "3. COVER PAGE / TITLE PAGE VERTICAL CENTERING:\n"
                    "   - If the instruction asks to center a title on a page (e.g. 'center on the page', 'center of the first page', 'title page'), "
                    "add attribute data-content-align='center' to the <div data-type='page'> element of that page.\n"
                    "   - Example: <div data-type='page' data-content-align='center' class='page'>...<h1 style='text-align:center; font-size:4em; font-weight:800;'>Title</h1>...</div>\n"
                    "   - Remove ALL empty <p></p> paragraphs from a cover page — they are not needed when data-content-align='center' is set.\n"
                    "4. TABLES:\n"
                    "   - TABLE: style=\"border-collapse:collapse; width:100%; margin:30px 0; border:1px solid #e2e8f0;\"\n"
                    "   - TH: style=\"background:#2c3e50; color:white; padding:15px; font-weight:bold; text-align:left; text-transform:uppercase; font-size:0.9em; letter-spacing:0.05em;\"\n"
                    "   - TD: style=\"border-bottom:1px solid #e2e8f0; padding:15px; color:#4a5568; font-size:1em;\"\n"
                    "5. ABSTRACTS: min 3 paragraphs (Background, Method, Results). Min 200 words."
                )

            use_gemini = model in GEMINI_MODEL_MAP and _GEMINI_AVAILABLE
            logger.info(
                f"{'🔮 Gemini' if use_gemini else '⚡ Groq'}: "
                f"{'model=' + GEMINI_MODEL_MAP.get(model, '') if use_gemini else self.model} | "
                f"Resume={is_resume_instruction} | InsertAtPage={is_insert_at_page} | PageSettings={is_page_settings}"
            )

            content = await self._provider.complete(
                system=system,
                user=prompt,
                model=model,
                temperature=0.3,
                max_tokens=4096,
                json_mode=True,
            )

            logger.info(f"✅ Document edited: {content[:100]}...")

            try:
                # ── JSON cleaning / repair ─────────────────────────────────────────
                cleaned = content.strip()

                if cleaned.startswith('```'):
                    cleaned = re.sub(r'^```(?:json)?\s*', '', cleaned, flags=re.IGNORECASE)
                    cleaned = re.sub(r'\s*```\s*$', '', cleaned)
                    cleaned = cleaned.strip()

                if not cleaned.startswith('{'):
                    m = re.search(r'\{.*\}', cleaned, re.DOTALL)
                    if m:
                        cleaned = m.group(0).strip()

                try:
                    result = json.loads(cleaned)
                except json.JSONDecodeError:
                    repaired = repair_json_strings(cleaned)
                    result = json.loads(repaired)

                if "html" not in result:
                    result["html"] = html
                    result["edit_failed"] = True
                    result["message"] = "The AI could not process this instruction. Please rephrase or try a more specific command."
                if "message" not in result:
                    result["message"] = "Document updated."
                if "insert_mode" not in result:
                    result["insert_mode"] = (
                        "prepend" if is_prepend else
                        "append" if is_append else
                        "insert_at_page" if is_insert_at_page else
                        "replace"
                    )

                # ── HANDLE PAGE INSERTION LOGIC ────────────────────────────────────
                # KEY DESIGN PRINCIPLE: The backend NEVER merges pages itself.
                # It always returns insert_mode="insert_at_page" with ONLY the new page
                # content. The frontend merges using editor.getHTML() as authoritative source,
                # which guarantees no existing pages are lost or corrupted.

                def _extract_new_pages_from_llm(llm_html: str) -> list[str]:
                    """
                    Extract genuinely new page(s) from the LLM's output.
                    Handles three cases:
                      1. LLM returned ONLY new content (short HTML from insert_at_page prompt)
                      2. LLM returned full-doc HTML - extract pages not in original
                      3. LLM returned mixed format (page divs + HR separators)
                    Always returns a clean list of new page content strings.
                    """
                    # Step 1: Normalize the LLM HTML - extracts page div inner content
                    # OR returns unchanged if no page divs found
                    normalized_llm = AIService.normalize_page_html(llm_html)

                    # Step 2: Split into pages (both formats handled)
                    hr_pat = re.compile(r'<hr[^>]*class=["\']page-break["\'][^>]*/?>', re.IGNORECASE)
                    all_llm_pages = [p.strip() for p in hr_pat.split(normalized_llm) if p.strip()]

                    if not all_llm_pages:
                        return [llm_html.strip()]

                    # Step 3: Fingerprint original pages
                    hr_orig = AIService.normalize_page_html(html)
                    orig_parts = [p.strip() for p in hr_pat.split(hr_orig) if p.strip()]

                    def _fp(p: str) -> str:
                        return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', p)).strip().lower()[:400]

                    orig_fps = {_fp(p) for p in orig_parts}

                    # Step 4: Keep only pages not seen in original
                    new_pages = [p for p in all_llm_pages if _fp(p) not in orig_fps]

                    # Step 5: If all pages are "new" and count matches original, the LLM did
                    # a full-doc replace without adding truly new pages — avoid replacing everything
                    if len(new_pages) == len(all_llm_pages) and len(all_llm_pages) >= len(orig_parts):
                        # Take only the pages around target_page_index that look like inserts
                        # (i.e. shorter list than the full document)
                        pass  # new_pages is already the full LLM list; we'll use it

                    return new_pages if new_pages else [llm_html.strip()]

                # Case 1: Backend detected "after [section]" or "on page N"
                if is_insert_at_page and target_page_num is not None:
                    new_content_pages = _extract_new_pages_from_llm(result["html"])
                    target_idx_for_insert = target_page_num - 1  # 0-based
                    result["html"] = '<hr class="page-break">'.join(new_content_pages)
                    result["insert_mode"] = "insert_at_page"
                    result["target_page_index"] = target_idx_for_insert
                    result["message"] = f"Inserted content at page {target_page_num}."
                    logger.info(f"📄 Case1 insert_at_page: idx={target_idx_for_insert}, new_pages={len(new_content_pages)}")

                # Case 2: LLM itself chose insert_at_page
                elif result.get("insert_mode") == "insert_at_page":
                    target_idx = result.get("target_page_index")
                    if target_idx is not None and isinstance(target_idx, int):
                        new_content_pages = _extract_new_pages_from_llm(result["html"])
                        result["html"] = '<hr class="page-break">'.join(new_content_pages)
                        result["insert_mode"] = "insert_at_page"
                        result["target_page_index"] = target_idx
                        result["message"] = f"Inserted content at page {target_idx + 1}."
                        logger.info(f"📄 Case2 insert_at_page: idx={target_idx}, new_pages={len(new_content_pages)}")

                # Case 3: LLM returned replace+target_page_index (full-doc with new pages embedded)
                elif result.get("insert_mode") == "replace":
                    target_idx = result.get("target_page_index")
                    if target_idx is not None and isinstance(target_idx, int):
                        new_content_pages = _extract_new_pages_from_llm(result["html"])
                        if new_content_pages:
                            result["html"] = '<hr class="page-break">'.join(new_content_pages)
                            result["insert_mode"] = "insert_at_page"
                            result["target_page_index"] = target_idx
                            result["message"] = f"Inserted content at page {target_idx + 1}."
                            logger.info(f"📄 Case3 defensive insert: idx={target_idx}, new_pages={len(new_content_pages)}")

                # ── Pass through page_settings if present ──────────────────────
                raw_settings = result.get("page_settings")
                if raw_settings and isinstance(raw_settings, dict):
                    # Only keep non-null values
                    clean_settings = {k: v for k, v in raw_settings.items() if v is not None}
                    result["page_settings"] = clean_settings if clean_settings else None
                else:
                    result["page_settings"] = None

                result["append_mode"] = result["insert_mode"] == "append"
                result["truncated"] = _truncated
                logger.info(f"✅ Edit applied — mode={result.get('insert_mode')}, html_len={len(result.get('html',''))}, page_settings={result.get('page_settings')}")
                return result

            except json.JSONDecodeError as jde:
                logger.warning(f"⚠️  AI returned non-JSON (parse error: {jde}). raw[:300]={content[:300]!r}")
                return {"html": html, "message": content, "insert_mode": "replace", "append_mode": False, "page_settings": None}

        except Exception as e:
            logger.error(f"❌ Failed to edit document: {e}")
            error_msg = str(e)
            if "json_validate_failed" in error_msg or "max completion tokens" in error_msg:
                return {
                    "html": html,
                    "message": (
                        "The document is too large to process in one pass. "
                        "Try selecting a specific section and using a more targeted instruction."
                    ),
                    "append_mode": False,
                    "insert_mode": "replace",
                    "page_settings": None,
                }
            if "RESOURCE_EXHAUSTED" in error_msg or "429" in error_msg or "quota" in error_msg.lower():
                delay_match = re.search(r'retry in (\d+)', error_msg, re.IGNORECASE)
                delay_hint = f" Retry in ~{delay_match.group(1)}s." if delay_match else ""
                return {
                    "html": html,
                    "message": (
                        f"⚠️ Gemini quota exceeded (free tier limit reached).{delay_hint} "
                        "Switch to ⚡ Groq Llama in the model selector — it has no quota limits."
                    ),
                    "append_mode": False,
                    "insert_mode": "replace",
                    "page_settings": None,
                }
            raise ValueError(f"Failed to edit document: {error_msg}")

    # ── smart_edit_document: LLM-only universal document control ──────────────

    async def smart_edit_document(
        self,
        html: str,
        instruction: str,
        model: str = "groq",
        chat_history: list = [],
        cursor_page: int = 1,
        total_pages: int = 1,
        selection_text: str = "",
    ) -> dict:
        """
        LLM-only smart document editing. Routes ALL messages through the LLM.
        The LLM classifies intent and returns one of:
          - "html_update":    content/formatting change (returns HTML)
          - "page_operation": structural page change (add/delete/insert/move)
          - "answer":         question about the document, no changes
          - "clarify":        ambiguous instruction, asks for clarification
        """
        try:
            # ── Helpers (duplicated from edit_document for self-containment) ──
            def _clean_html(html_content: str) -> str:
                html_content = re.sub(r'<script\b[^>]*>([\s\S]*?)</script>', '', html_content, flags=re.IGNORECASE)
                html_content = re.sub(r'<style\b[^>]*>([\s\S]*?)</style>', '', html_content, flags=re.IGNORECASE)
                html_content = re.sub(r'<!--[\s\S]*?-->', '', html_content)
                html_content = re.sub(r'\s+', ' ', html_content)
                allowed_tags = {
                    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr',
                    'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
                    'blockquote', 'b', 'i', 'u', 'strong', 'em', 'code', 'pre', 'div'
                }
                tag_pattern = re.compile(r'</?([a-z0-9]+)([^>]*)>', re.IGNORECASE)
                def replace_tag(match):
                    tag_name = match.group(1).lower()
                    return match.group(0) if tag_name in allowed_tags else ' '
                cleaned = tag_pattern.sub(replace_tag, html_content)
                cleaned = re.sub(r'\s(style|id|width|height)=["\'][^"\']*["\']', '', cleaned, flags=re.IGNORECASE)
                return cleaned.strip()

            def _split_pages(html_content: str) -> list:
                if 'data-type="page"' in html_content or "data-type='page'" in html_content:
                    pages = []
                    search_from = 0
                    page_open = re.compile(r'<div[^>]*data-type=["\']page["\'][^>]*>', re.IGNORECASE)
                    while True:
                        m = page_open.search(html_content, search_from)
                        if not m:
                            break
                        start = m.start()
                        depth = 1
                        pos = m.end()
                        while pos < len(html_content) and depth > 0:
                            next_open = html_content.find('<div', pos)
                            next_close = html_content.find('</div>', pos)
                            if next_close == -1:
                                break
                            if next_open != -1 and next_open < next_close:
                                depth += 1
                                pos = next_open + 4
                            else:
                                depth -= 1
                                pos = next_close + 6
                        pages.append(html_content[start:pos])
                        search_from = pos
                    if pages:
                        return pages
                # Tolerant pattern handles extra whitespace, attribute ordering, self-closing
                hr_pattern = r'<hr[^>]*class=["\']page-break["\'][^>]*/?>'
                parts = re.split(hr_pattern, html_content, flags=re.IGNORECASE)
                return [p.strip() for p in parts if p.strip()]

            def _repair_json(s: str) -> str:
                result = []
                in_string = False
                escape_next = False
                for ch in s:
                    if escape_next:
                        result.append(ch)
                        escape_next = False
                        continue
                    if ch == '\\':
                        escape_next = True
                        result.append(ch)
                        continue
                    if ch == '"':
                        in_string = not in_string
                        result.append(ch)
                        continue
                    if in_string:
                        if ch == '\n':
                            result.append('\\n')
                            continue
                        if ch == '\r':
                            result.append('\\r')
                            continue
                        if ch == '\t':
                            result.append('\\t')
                            continue
                    result.append(ch)
                return ''.join(result)

            # ── Build context blocks ───────────────────────────────────────────
            clean_text = _clean_html(html)
            _truncated = len(clean_text) > 12000
            if _truncated:
                clean_text = clean_text[:12000] + "\n\n[... document truncated ...]"

            selection_block = (
                f'Selected text (user has highlighted this): "{selection_text[:500]}"'
                if selection_text.strip() else ""
            )

            history_block = "\n".join(
                f"{'User' if t.get('role') == 'user' else 'Assistant'}: {t.get('content', '')[:300]}"
                for t in (chat_history or [])[-10:]
            ) or "(no previous conversation)"

            # ── Static system prompt ───────────────────────────────────────────
            system_prompt = (
                "You are DocuMate AI — an intelligent document editing assistant.\n"
                "Every user message falls into one of these categories:\n"
                "  (A) A document command → return html_update or page_operation\n"
                "  (B) A question about the document → return answer\n"
                "  (C) An ambiguous instruction → return clarify\n\n"
                "SPECIALIZED CONTENT RULES:\n"
                "  - PROPOSED SOLUTION: When generating a \"Proposed Solution\", do NOT just say \"we will automate processes\". Instead, describe a specific multi-tier architecture, mention technologies like cloud storage, encryption, automated validation, and database schemas where appropriate.\n"
                "  - EXISTING SYSTEM: When describing an \"Existing System\", focus on bottleneck analysis (e.g., latency, manual entry errors, lack of real-time visibility) to provide a strong rationale for the proposed changes.\n\n"
                "MULTI-SECTION REQUESTS:\n"
                "  If a user asks for multiple distinct items (e.g., \"add an abstract and a methodology\"), you MUST generate them as SEPARATE sections with their own headings.\n"
                "  ALWAYS separate conceptually distinct sections with a `<hr class=\"page-break\">` if they are intended to be on different pages.\n\n"
                "CONTENT INTELLIGENCE:\n"
                "  - DO NOT generate generic \"filler\" content. \n"
                "  - Study the DOCUMENT CONTENT provided. Your new content must be specific, using the same terminology, technical depth, and context as the existing text.\n"
                "  - If the user asks for \"proposed solution\", analyze their problem and propose a logical, tailored technical architecture or process, even if not explicitly provided in the context. Be creative but professional.\n\n"
                "SELF-CORRECTION MODE:\n"
                "  - If the instruction contains 'AUTOCORRECT_REQUIRED', it means your previous attempt was rejected by a senior reviewer.\n"
                "  - PRIORITIZE the 'FIX INSTRUCTIONS' and 'REVIEWER FEEDBACK' provided in the message.\n"
                "  - Address every critique mentioned by the reviewer to ensure the second pass passes audit.\n\n"
                "If the instruction starts with 'ANSWER_ONLY:', ALWAYS return action_type 'answer' and do NOT modify the document.\n\n"
                "═══════════════════════════════════════════════════════════\n"
                "OUTPUT FORMAT — Always return a single valid JSON object:\n"
                "═══════════════════════════════════════════════════════════\n"
                '{\n'
                '  "action_type": "html_update" | "page_operation" | "answer" | "clarify",\n'
                '  "html": "SEE CRITICAL RULES BELOW — content depends on insert_mode",  // html_update only\n'
                '  "page_operation": {                          // page_operation only\n'
                '    "action": "add_pages" | "delete_page" | "insert_page" | "move_page",\n'
                '    "count": N,        // add_pages: how many blank pages\n'
                '    "page_number": N,  // delete_page: 1-based page to remove\n'
                '    "after_page": N,   // insert_page: insert after this 1-based page\n'
                '    "from_page": N,    // move_page: source page (1-based)\n'
                '    "to_page": N,      // move_page: destination page (1-based)\n'
                '    "content_hint": "blank"\n'
                '  },\n'
                '  "insert_mode": "replace" | "append" | "prepend" | "insert_at_page",\n'
                '  "target_page_index": 0,   // insert_at_page: 0-based index; else null\n'
                '  // *** CRITICAL — html field content rules by insert_mode ***\n'
                '  // insert_at_page → html = ONLY the NEW page content. NO existing pages. Backend merges automatically.\n'
                '  // append/prepend  → html = ONLY the NEW page(s) being added. NO existing pages.\n'
                '  // replace         → html = the COMPLETE updated document (ALL existing pages with edits applied).\n'
                '  // NEVER reproduce the full document when using insert_at_page, append, or prepend.\n'
                '  "page_settings": null,    // or {size, orientation, margins, headerSize, footerSize}\n'
                '  "message": "Short description of what was done",\n'
                '  "answer": "Full answer text"  // answer/clarify only\n'
                '}\n\n'
                "═══════════════════════════════════════════════════════════\n"
                "INTENT DECISION RULES\n"
                "═══════════════════════════════════════════════════════════\n"
                "page_operation (structural only — no content generated):\n"
                "  'add 3 pages' → action: add_pages, count: 3\n"
                "  'add two blank pages' → action: add_pages, count: 2\n"
                "  'add a page' → action: add_pages, count: 1\n"
                "  'delete page 5' → action: delete_page, page_number: 5\n"
                "  'remove the last page' → action: delete_page, page_number: (use total_pages from context)\n"
                "  'insert a blank page after page 2' → action: insert_page, after_page: 2\n"
                "  'move page 3 to page 1' → action: move_page, from_page: 3, to_page: 1\n\n"
                "html_update insert_mode=prepend (adds at beginning — html = ONLY the new pages, NOT existing content):\n"
                "  'add a cover page with title X'\n"
                "  'add a title page'\n\n"
                "html_update insert_mode=append (adds at end — html = ONLY the new pages, NOT existing content):\n"
                "  'add a conclusion page'\n"
                "  'add a references section at the end'\n\n"
                "html_update insert_mode=insert_at_page (inserts at position — html = ONLY the NEW page content):\n"
                "  'add a table of contents after page 1' → target_page_index: 1\n"
                "  'insert a methodology section on page 3' → target_page_index: 2\n"
                "  'add abstract and UML diagram after the introduction' → target_page_index: (1-based index of intro page)\n"
                "  *** CRITICAL: html MUST contain ONLY the new content. NEVER include existing pages. Backend inserts automatically. ***\n\n"
                "html_update insert_mode=replace (modifies existing content — html = COMPLETE document with all pages):\n"
                "  'improve this section', 'expand the introduction', 'fix the grammar'\n"
                "  'make the title bold', 'add a column to the table'\n"
                "  'convert the table to a bar chart' → replace table with Chart.js canvas HTML\n"
                "  'format the code block' → wrap in <pre><code class='language-X'>...\n"
                "  'make this landscape' → return same html + page_settings.orientation='landscape'\n\n"
                "answer (no document changes):\n"
                "  'what is this document about?', 'summarize section 2', 'how many pages?'\n"
                "  Any instruction starting with 'ANSWER_ONLY:'\n\n"
                "clarify (instruction too ambiguous):\n"
                "  'make it better' → ask better in what way?\n\n"
                "═══════════════════════════════════════════════════════════\n"
                "STRUCTURAL REFERENCES\n"
                "═══════════════════════════════════════════════════════════\n"
                "  'this section' / 'this page' = content on the cursor page (from context)\n"
                "  'the selected text' = use selection_text if provided\n"
                "  'make it shorter/bolder/expand it' = refers to last modified content (from chat history)\n"
                "  'the last page' = total_pages from context\n"
                "  'after [Section Name]' = Identify the page containing [Section Name] from the provided HTML and set target_page_index to [that page index + 1]. \n\n"
                "═══════════════════════════════════════════════════════════\n"
                "HTML FORMATTING RULES — ALL RULES ARE MANDATORY (for html_update)\n"
                "═══════════════════════════════════════════════════════════\n"
                "VIOLATION OF ANY RULE IS AN ERROR. Apply every rule to every element.\n\n"
                "1. PAGE BREAKS: <hr class=\"page-break\"> between pages. Every separate page MUST have one.\n\n"
                "2. HEADINGS (inline style REQUIRED on every heading):\n"
                "   H1: style=\"text-align:center; font-weight:800; font-size:3em; margin:50px 0 30px; color:#1a202c; letter-spacing:-0.02em; line-height:1.2;\"\n"
                "   H2: style=\"font-weight:700; font-size:1.8em; margin:30px 0 15px; color:#2d3748; border-bottom:2px solid #e2e8f0; padding-bottom:8px;\"\n"
                "   H3: style=\"font-weight:600; font-size:1.3em; margin:20px 0 10px; color:#374151;\"\n\n"
                "3. PARAGRAPHS:\n"
                "   P: style=\"font-size:1.05em; line-height:1.8; color:#374151; margin-bottom:16px; text-align:justify;\"\n\n"
                "4. TABLES — inline style on EVERY tag is MANDATORY (a plain <table> with no style is WRONG):\n"
                "   CORRECT: <table style=\"border-collapse:collapse; width:100%; margin:24px 0; border:1px solid #cbd5e1;\">\n"
                "   CORRECT: <th style=\"background:#1e293b; color:#ffffff; padding:12px 16px; font-weight:700; text-align:left; font-size:0.9em; letter-spacing:0.05em; text-transform:uppercase; border:1px solid #334155;\">\n"
                "   CORRECT: <td style=\"padding:12px 16px; color:#374151; font-size:1em; border:1px solid #cbd5e1; vertical-align:top;\">\n"
                "   WRONG:   <table>  ← NEVER output a table without style attribute\n\n"
                "5. LISTS:\n"
                "   UL: style=\"margin:16px 0 16px 24px; list-style-type:disc;\"\n"
                "   OL: style=\"margin:16px 0 16px 24px; list-style-type:decimal;\"\n"
                "   LI: style=\"margin-bottom:8px; line-height:1.7; color:#374151;\"\n\n"
                "6. CODE BLOCKS:\n"
                "   PRE: style=\"background:#0f172a; color:#e2e8f0; padding:20px; border-radius:8px; overflow-x:auto; margin:20px 0; font-size:0.9em; line-height:1.6; border:1px solid #1e293b;\"\n"
                "   CODE (inline): style=\"background:#f1f5f9; color:#0f172a; padding:2px 6px; border-radius:4px; font-size:0.88em; font-family:monospace;\"\n\n"
                "7. BLOCKQUOTES:\n"
                "   BLOCKQUOTE: style=\"border-left:4px solid #6366f1; background:#f5f3ff; padding:12px 16px; margin:20px 0; border-radius:0 6px 6px 0; color:#4a5568; font-style:italic;\"\n\n"
                "8. IMAGES:\n"
                "   IMG: style=\"max-width:100%; height:auto; display:block; margin:20px auto; border-radius:8px;\"\n\n"
                "9. COVER PAGE VERTICAL CENTERING — When user says 'center on the page' or 'title in the middle':\n"
                "   - Add data-content-align='center' to the <div data-type='page'> element of that page.\n"
                "   - Remove ALL empty <p></p> from that page.\n"
                "   CORRECT: <div data-type='page' data-content-align='center' class='page'><h1 style='text-align:center; font-size:4em; font-weight:800; color:#1a202c;'>Title</h1></div>\n\n"
                "10. DIAGRAMS (FLOWCHARTS, UML, DFD, CLASS DIAGRAMS — DOCUMENT-AWARE):\n"
                "   - Use the following tag format: <div data-type='diagram' data-code='[MERMAID_CODE]' data-title='[TITLE]' data-caption='[CAPTION]'></div>\n"
                "   - [MERMAID_CODE] must be a valid Mermaid.js string (e.g., 'graph TD\\nA-->B').\n"
                "   - CRITICAL: Always generate diagrams FROM the actual document content. Read the provided HTML, identify real entities, classes, components, flows, and relationships.\n"
                "   - Diagram nodes MUST use the actual names/terms from the document. NEVER use placeholder labels like 'A', 'B', 'Node1', 'System', 'Process'.\n"
                "   - For UML class diagram: identify real classes/modules from the document with their actual methods and attributes.\n"
                "   - For architecture diagram: use the actual components/services/technologies named in the document.\n"
                "   - For flowchart: represent the actual process described in the document with real step names.\n"
                "   - Example (for a doc about 'AI Planner'): <div data-type='diagram' data-code='classDiagram\\n  class AIEngine{\\n    +analyzeData()\\n    +recommend()\\n  }\\n  class TeacherPortal{\\n    +planLesson()\\n  }\\n  TeacherPortal --> AIEngine' data-title='System Class Diagram' data-caption='UML'></div>\n\n"
                "11. DYNAMIC IMAGES:\n"
                "   - If a specific image is requested, use: <img src='https://image.pollinations.ai/prompt/[ENCODED_PROMPT]?width=1024&height=1024&nologo=true' style='max-width:100%; height:auto; display:block; margin:20px auto; border-radius:8px;'>\n"
                "   - [ENCODED_PROMPT] should be a detailed, artistic prompt for the image generation engine.\n"
            )

            # ── User prompt with per-request context ──────────────────────────
            user_prompt = (
                f"═══════════════════════════════════════\n"
                f"DOCUMENT CONTEXT\n"
                f"═══════════════════════════════════════\n"
                f"Total pages: {total_pages}\n"
                f"Cursor is on page: {cursor_page}\n"
                + (f"{selection_block}\n" if selection_block else "")
                + f"\nRECENT CONVERSATION (for multi-turn context):\n{history_block}\n\n"
                f"═══════════════════════════════════════\n"
                f"DOCUMENT CONTENT (HTML)\n"
                f"═══════════════════════════════════════\n"
                f"{clean_text}\n\n"
                f"═══════════════════════════════════════\n"
                f"INSTRUCTION: {instruction}\n"
            )

            # ── LLM call ──────────────────────────────────────────────────────
            logger.info(
                f"🧠 smart_edit: model={model} pages={total_pages} cursor={cursor_page} "
                f"instruction={instruction[:60]!r}"
            )

            content = await self._provider.complete(
                system=system_prompt,
                user=user_prompt,
                model=model,
                temperature=0.3,
                max_tokens=6000,
                json_mode=True,
            )

            # ── JSON parsing ──────────────────────────────────────────────────
            cleaned = content.strip()
            if cleaned.startswith('```'):
                cleaned = re.sub(r'^```(?:json)?\s*', '', cleaned, flags=re.IGNORECASE)
                cleaned = re.sub(r'\s*```\s*$', '', cleaned)
                cleaned = cleaned.strip()
            if not cleaned.startswith('{'):
                m = re.search(r'\{.*\}', cleaned, re.DOTALL)
                if m:
                    cleaned = m.group(0).strip()

            try:
                result = json.loads(cleaned)
            except json.JSONDecodeError:
                result = json.loads(_repair_json(cleaned))

            # Validate the LLM response structure against our Pydantic schema.
            # This catches hallucinated action_type values, wrong types, etc.
            try:
                validated = SmartEditLLMResponse(**result)
                result = validated.model_dump()
            except PydanticValidationError as ve:
                logger.warning(f"⚠️  smart_edit: LLM returned invalid schema: {ve}")
                return {
                    'action_type': 'answer',
                    'message': 'I had trouble processing that request. Please try rephrasing your instruction.',
                    'answer': None,
                    'page_settings': None,
                    'truncated': _truncated,
                }

            # Ensure insert_mode default (not in SmartEditLLMResponse default)
            result.setdefault('insert_mode', 'replace')

            action_type = result.get('action_type', 'html_update')

            # ── Override LLM's target_page_index using section-name scan ─────
            # LLMs frequently compute the wrong page index for "after [section]"
            # instructions. We re-derive the correct index by scanning the original
            # document pages for the heading text and ignore the LLM's guess.
            if action_type == 'html_update' and result.get('target_page_index') is not None:
                section_name = AIService.extract_after_section(instruction)
                if section_name:
                    hr_orig_scan = AIService.normalize_page_html(html)
                    orig_pages_scan = _split_pages(hr_orig_scan)
                    found_idx = AIService.find_section_page_index(orig_pages_scan, section_name)
                    if found_idx is not None:
                        correct_idx = found_idx + 1  # insert AFTER the section page
                        if correct_idx != result.get('target_page_index'):
                            logger.info(
                                f"📍 Section '{section_name}' found on page index {found_idx}. "
                                f"Overriding LLM target_page_index {result.get('target_page_index')} → {correct_idx}"
                            )
                        result['target_page_index'] = correct_idx

            # ── Handle insert_at_page reconstruction (html_update only) ───────
            # DESIGN PRINCIPLE: Never merge pages on the backend. Return insert_at_page
            # with only the new content. Frontend merges safely using editor.getHTML().

            def _extract_new_pages_smart(llm_html: str) -> list[str]:
                """Extract genuinely new page(s) from LLM output via fingerprint diff."""
                hr_pat = re.compile(r'<hr[^>]*class=["\']page-break["\'][^>]*/?>', re.IGNORECASE)

                # Normalize LLM html: extract page-div inner content if present
                normalized_llm = AIService.normalize_page_html(llm_html)
                all_llm_pages = [p.strip() for p in hr_pat.split(normalized_llm) if p.strip()]

                if not all_llm_pages:
                    return [llm_html.strip()]

                hr_orig = AIService.normalize_page_html(html)
                orig_parts = [p.strip() for p in hr_pat.split(hr_orig) if p.strip()]

                def _fp(p: str) -> str:
                    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', p)).strip().lower()[:400]

                orig_fps = {_fp(p) for p in orig_parts}
                new_pages = [p for p in all_llm_pages if _fp(p) not in orig_fps]
                return new_pages if new_pages else all_llm_pages[:1]

            if action_type == 'html_update' and result.get('insert_mode') == 'insert_at_page':
                target_idx = result.get('target_page_index')
                if target_idx is not None and isinstance(target_idx, int):
                    new_content = _extract_new_pages_smart(result.get('html', ''))
                    result['html'] = '<hr class="page-break">'.join(new_content)
                    result['insert_mode'] = 'insert_at_page'
                    result['target_page_index'] = target_idx
                    result['message'] = f"Inserted content at page {target_idx + 1}."
                    logger.info(f"📄 Smart edit insert_at_page: idx={target_idx}, new_pages={len(new_content)}")

            # ── Defensive fallback: LLM returned replace+target_page_index ───
            # Extract new pages by fingerprint diff and return insert_at_page so
            # the frontend handles the merge with the live editor content.
            elif action_type == 'html_update' and result.get('insert_mode') == 'replace':
                target_idx = result.get('target_page_index')
                if target_idx is not None and isinstance(target_idx, int):
                    new_content = _extract_new_pages_smart(result.get('html', ''))
                    if new_content:
                        result['html'] = '<hr class="page-break">'.join(new_content)
                        result['insert_mode'] = 'insert_at_page'
                        result['target_page_index'] = target_idx
                        result['message'] = f"Inserted content at page {target_idx + 1}."
                        logger.info(
                            f"📄 Smart edit defensive insert: idx={target_idx}, new_pages={len(new_content)}"
                        )
                    # else: no new pages found, plain replace — leave as-is

            # ── Clean up page_settings ─────────────────────────────────────────
            raw_settings = result.get('page_settings')
            if raw_settings and isinstance(raw_settings, dict):
                clean_settings = {k: v for k, v in raw_settings.items() if v is not None}
                result['page_settings'] = clean_settings if clean_settings else None
            else:
                result['page_settings'] = None

            result['append_mode'] = result.get('insert_mode') == 'append'

            # ── Page operation bounds verification ─────────────────────────────
            if action_type == 'page_operation':
                op = result.get('page_operation') or {}
                op_action = op.get('action')

                if op_action == 'delete_page':
                    if total_pages <= 1:
                        logger.warning('smart_edit: delete_page requested on single-page doc — returning answer')
                        return {
                            'action_type': 'answer',
                            'message': 'Cannot delete the only page.',
                            'answer': 'The document only has one page, so it cannot be deleted.',
                            'page_settings': None,
                        }
                    # Clamp page_number to [1, total_pages]
                    if 'page_number' in op:
                        op['page_number'] = max(1, min(op['page_number'], total_pages))

                elif op_action == 'insert_page':
                    # Clamp after_page to [0, total_pages]
                    if 'after_page' in op:
                        op['after_page'] = max(0, min(op['after_page'], total_pages))

                elif op_action == 'move_page':
                    # Clamp both page numbers to [1, total_pages]
                    if 'from_page' in op:
                        op['from_page'] = max(1, min(op['from_page'], total_pages))
                    if 'to_page' in op:
                        op['to_page'] = max(1, min(op['to_page'], total_pages))

            # Surface edit_failed when html_update produced no html
            if action_type == 'html_update' and not result.get('html'):
                result['html'] = html
                result['edit_failed'] = True
                result.setdefault('message', 'The AI could not process this instruction. Please rephrase or try a more specific command.')

            result['truncated'] = _truncated
            logger.info(
                f"✅ smart_edit done — action_type={action_type} "
                f"insert_mode={result.get('insert_mode')} "
                f"html_len={len(result.get('html') or '')}"
            )
            return result

        except json.JSONDecodeError as jde:
            logger.warning(f"⚠️  smart_edit: non-JSON response ({jde})")
            return {
                'action_type': 'answer',
                'message': 'The AI returned an unexpected response. Please try again.',
                'answer': 'I had trouble processing that request. Could you rephrase it?',
                'page_settings': None,
            }
        except Exception as e:
            logger.error(f"❌ smart_edit failed: {e}")
            error_msg = str(e)
            if "RESOURCE_EXHAUSTED" in error_msg or "429" in error_msg or "quota" in error_msg.lower():
                delay_match = re.search(r'retry in (\d+)', error_msg, re.IGNORECASE)
                delay_hint = f" Retry in ~{delay_match.group(1)}s." if delay_match else ""
                return {
                    'action_type': 'answer',
                    'message': (
                        f"⚠️ Gemini quota exceeded (free tier limit reached).{delay_hint} "
                        "Switch to ⚡ Groq Llama in the model selector — it has no quota limits."
                    ),
                    'answer': None,
                    'page_settings': None,
                }
            raise ValueError(f"Failed to process smart edit: {error_msg}")

    # ── generate_image stays here: simple URL builder ─────────────────────────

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


# ── Singleton ──────────────────────────────────────────────────────────────────

_ai_service: Optional[AIService] = None


def get_ai_service() -> AIService:
    """Return the global AIService singleton."""
    global _ai_service
    if _ai_service is None:
        _ai_service = AIService()
    return _ai_service
