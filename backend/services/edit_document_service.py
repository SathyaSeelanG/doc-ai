import re
import json
import logging
from typing import Dict, Any, Optional

from models import Document
from services.llm_provider import get_llm_provider, GEMINI_MODEL_MAP, _GEMINI_AVAILABLE
from services.html_utils import (
    normalize_page_html,
    split_html_into_pages,
    clean_html_maintaining_structure,
    extract_after_section,
    find_section_page_index
)
from services.json_utils import parse_ai_json, repair_json_strings

logger = logging.getLogger(__name__)

class EditDocumentService:
    def __init__(self):
        self._provider = get_llm_provider()
        self.model = self._provider.groq_model

    def _infer_temperature(self, instruction: str) -> float:
        lower = instruction.lower()
        if lower.startswith("answer_only"):
            return 0.3 # answer
        if any(kw in lower for kw in ("add blank", "delete page", "remove page", "move page", "insert blank")):
            return 0.1 # page_operation
        if any(kw in lower for kw in ("add ", "generate ", "create ", "write ", "insert ", "new section", "new page", "cover page", "title page", "conclusion", "references", "abstract")):
            return 0.6 # html_update_create
        if any(kw in lower for kw in ("what ", "how ", "why ", "summarize", "explain", "analyze", "describe", "tell me")):
            return 0.3 # answer
        return 0.2 # html_update_edit

    async def edit_document(
        self, html: str, instruction: str, model: Optional[str] = "groq", system_prompts: Dict[str, str] = {}
    ) -> Dict[str, Any]:
        """
        Process a full HTML document based on instruction.
        """
        try:
            clean_text = clean_html_maintaining_structure(html)
            MAX_INPUT_CHARS = 50000
            _truncated = len(clean_text) > MAX_INPUT_CHARS
            if _truncated:
                clean_text = clean_text[:MAX_INPUT_CHARS] + "\n\n[... document truncated ...]"
                logger.info(f"⚠️  Document truncated to {MAX_INPUT_CHARS} chars")

            instr_lower = instruction.lower()
            target_page_num = None
            is_fragment = False

            if instruction.startswith("EDIT_SELECTION:"):
                instruction = instruction.replace("EDIT_SELECTION:", "").strip()
                instr_lower = instruction.lower()
                is_fragment = True
                is_prepend = is_append = is_insert_at_page = False
            else:
                is_fragment = False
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
                    after_section = extract_after_section(instruction)
                    if after_section:
                        orig_pages_for_scan = split_html_into_pages(normalize_page_html(html))
                        found_section_idx = find_section_page_index(orig_pages_for_scan, after_section)
                        if found_section_idx is not None:
                            target_page_num = found_section_idx + 2  # 1-based, insert AFTER section page
                            is_insert_at_page = True
                            is_prepend = is_append = False
                        else:
                            is_insert_at_page = False
                    else:
                        is_insert_at_page = False

                    prepend_keywords = ['first page', 'beginning', 'at the start', 'at the top', 'prepend', 'title page', 'cover page', 'front page']
                    append_keywords = ['add ', 'append ', 'new page', 'add page', 'at the end', 'after the last', 'last page']
                    is_prepend = any(kw in instr_lower for kw in prepend_keywords)
                    is_append  = (not is_prepend) and any(kw in instr_lower for kw in append_keywords)

                if not (is_prepend or is_append or is_insert_at_page):
                    is_fragment = len(clean_text) < 1000

            is_page_settings = any(kw in instr_lower for kw in ['landscape', 'portrait', 'a4', 'letter', 'margins', 'margin', 'page size', 'page orientation'])
            
            # TOC detection
            is_toc = ('table of contents' in instr_lower or 'toc' in instr_lower) and any(kw in instr_lower for kw in ['update', 'create', 'generate', 'add'])
            toc_heading_block = ''
            if is_toc:
                pages = split_html_into_pages(html)
                headings = []
                for idx, p_html in enumerate(pages):
                    for m in re.finditer(r'<(h[1-6])[^>]*>(.*?)</\1>', p_html, re.I | re.S):
                        text = re.sub(r'<[^>]+>', '', m.group(2)).strip()
                        if text: headings.append(f"  Page {idx+1}: H{m.group(1)[1]} — {text}")
                if headings:
                    toc_heading_block = '\n\nDOCUMENT HEADINGS:\n' + '\n'.join(headings)

            # System prompt selection
            is_resume = 'resume' in instr_lower or 'curriculum vitae' in instr_lower or 'cv' in instr_lower
            if is_resume:
                system = (system_prompts.get("resume") or "You are DocuMate AI updates career documents.")
            else:
                system = (system_prompts.get("general") or "You are DocuMate AI expert document formatter.")

            # Build user prompt
            if is_fragment:
                prompt = f"User wants to edit a selection: {instruction}\n\nSELECTION:\n{clean_text}"
            elif is_insert_at_page:
                prompt = f"User wants to insert content at page {target_page_num}: {instruction}\n\nCONTEXT:\n{clean_text}"
            else:
                prompt = f"Instruction: {instruction}{toc_heading_block}\n\nCONTENT:\n{clean_text}"

            use_gemini = model in GEMINI_MODEL_MAP and _GEMINI_AVAILABLE
            content = await self._provider.complete(
                system=system,
                user=prompt,
                model=model,
                temperature=self._infer_temperature(instruction),
                max_tokens=4096,
                json_mode=True,
            )

            result = parse_ai_json(content)
            
            if "html" not in result:
                result["html"] = html
                result["edit_failed"] = True
            
            # Helper for page extraction
            def _extract_new_pages(llm_html: str, orig_html: str) -> list[str]:
                norm_llm = normalize_page_html(llm_html)
                all_pages = split_html_into_pages(norm_llm)
                if not all_pages: return [llm_html.strip()]
                
                norm_orig = normalize_page_html(orig_html)
                orig_pages = split_html_into_pages(norm_orig)
                
                def _fp(p): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', p)).strip().lower()[:400]
                orig_fps = {_fp(p) for p in orig_pages}
                return [p for p in all_pages if _fp(p) not in orig_fps] or [llm_html.strip()]

            if is_insert_at_page and target_page_num:
                new_pages = _extract_new_pages(result["html"], html)
                result["html"] = '<hr class="page-break">'.join(new_pages)
                result["insert_mode"] = "insert_at_page"
                result["target_page_index"] = target_page_num - 1
            
            result["append_mode"] = result.get("insert_mode") == "append"
            result["truncated"] = _truncated
            return result

        except Exception as e:
            logger.error(f"Edit document failed: {e}")
            raise e
