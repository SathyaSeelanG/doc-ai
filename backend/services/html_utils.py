import re
import logging
from typing import List, Optional, Dict

logger = logging.getLogger(__name__)

def normalize_page_html(html: str) -> str:
    """
    Normalize page-break separators.
    Converts TipTap <div data-type="page">...</div> wrappers to HR-separated content.
    """
    if 'data-type="page"' not in html and "data-type='page'" not in html:
        return html

    pages: list[str] = []
    search_from = 0
    page_open = re.compile(r'<div[^>]*data-type=["\']page["\'][^>]*>', re.IGNORECASE)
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
        inner = html[m.end():pos - 6].strip()
        if inner:
            pages.append(inner)
        search_from = pos

    return '<hr class="page-break">'.join(pages) if pages else html

def find_section_page_index(pages: list, section_name: str) -> Optional[int]:
    """Scan a list of page HTML strings and return the 0-based index of the page containing the section."""
    pattern = re.compile(
        r'<h[1-6][^>]*>\s*(?:<[^>]+>)*\s*' + re.escape(section_name) + r'\s*(?:</[^>]+>)*\s*</h[1-6]>',
        re.IGNORECASE,
    )
    for idx, page_html in enumerate(pages):
        if pattern.search(page_html):
            return idx
    clean_name = section_name.lower().strip()
    for idx, page_html in enumerate(pages):
        text = re.sub(r'<[^>]+>', ' ', page_html).lower()
        if clean_name in text:
            return idx
    return None

def clean_html(html_content: str) -> str:
    """Strip scripts, styles and comments."""
    html_content = re.sub(r'<script\b[^>]*>([\s\S]*?)</script>', '', html_content, flags=re.IGNORECASE)
    html_content = re.sub(r'<style\b[^>]*>([\s\S]*?)</style>', '', html_content, flags=re.IGNORECASE)
    html_content = re.sub(r'<!--[\s\S]*?-->', '', html_content)
    return html_content

def extract_doc_metadata(history: List[Dict[str, str]]) -> Dict[str, Optional[str]]:
    """Scan chat history for project details."""
    meta = {"user_name": None, "project_title": None, "institution": None}
    for turn in (history or []):
        content = turn.get("content", "").lower()
        if "my name is " in content:
            m = re.search(r"my name is ([a-zA-Z\s]{2,50})", content, re.I)
            if m: meta["user_name"] = m.group(1).strip()
        if "project is " in content or "title is " in content:
            m = re.search(r"(?:project|title) is ['\"]?([a-zA-Z0-9\s:]{2,100})['\"]?", content, re.I)
            if m: meta["project_title"] = m.group(1).strip()
        if "university" in content or "college" in content or "institution" in content:
            m = re.search(r"(?:at|from)\s+([a-zA-Z\s]{5,100}(?:university|college|institute|school))", content, re.I)
            if m: meta["institution"] = m.group(1).strip()
    return meta

def extract_after_section(instruction: str) -> Optional[str]:
    """Parse 'after section' from instruction."""
    m = re.search(
        r'\bafter\s+(?:the\s+)?([a-zA-Z][a-zA-Z\s]{1,40}?)(?:\s+(?:page|section|chapter))\b',
        instruction,
        re.IGNORECASE,
    )
    if m:
        return m.group(1).strip()
    m2 = re.search(
        r'\bafter\s+(?:the\s+)?([a-zA-Z][a-zA-Z\s]{1,40}?)(?:\s*(?:,|$|\badd\b|\binsert\b|\bplace\b|\bput\b))',
        instruction,
        re.IGNORECASE,
    )
    if m2:
        candidate = m2.group(1).strip()
        stop_words = {'all', 'that', 'this', 'each', 'every', 'a', 'an', 'the'}
        if candidate.lower() not in stop_words and len(candidate) > 2:
            return candidate
    return None

def split_html_into_pages(html_content: str) -> list[str]:
    """Split HTML into page chunks."""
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
    hr_pattern = r'<hr[^>]*class=["\']page-break["\'][^>]*/?>'
    parts = re.split(hr_pattern, html_content, flags=re.IGNORECASE)
    return [p.strip() for p in parts if p.strip()]

def clean_html_maintaining_structure(html_content: str) -> str:
    """Aggressive cleaning while keeping semantic tags."""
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

def get_smart_context(raw_html: str, current_p: int, total_p: int, max_chars: int = 15000) -> str:
    """
    Builds a high-precision structured view of the document.
    Implements Context Pruning to keep the prompt focused and fast.
    """
    hr_pat = re.compile(r'<hr[^>]*class=["\']page-break["\'][^>]*>', re.IGNORECASE)
    pages = [p.strip() for p in hr_pat.split(raw_html) if p.strip()]
    
    # 1. Document Map (All Headings)
    headings_map = []
    for idx, p_html in enumerate(pages):
        found = re.findall(r'<h[1-6][^>]*>(.*?)</h[1-6]>', p_html, re.I | re.S)
        labels = [re.sub(r'<[^>]+>', '', h).strip() for h in found]
        if labels:
            headings_map.append(f"Page {idx+1}: {', '.join(labels)}")
    
    doc_map = "DOCUMENT MAP (STAGING HEADINGS):\n" + ("\n".join(headings_map) if headings_map else "No headings found.")

    # 2. Page Content - Prioritized Pruning
    context_parts = []
    
    # Always keep Page 1 (Architecture/Metadata)
    if len(pages) >= 1:
        p1 = clean_html(pages[0])
        if len(p1) > 3000:
            p1 = p1[:2500] + "\n[... reference page truncated ...]"
        context_parts.append(f"--- PAGE 1 (ROOT CONTEXT) ---\n{p1}")
    
    # Focal Page
    if 1 < current_p <= len(pages):
        curr_idx = current_p - 1
        curr_p_content = clean_html(pages[curr_idx])
        context_parts.append(f"--- PAGE {current_p} (ACTIVE WORKSPACE) ---\n{curr_p_content}")
        
        # Neighborhood (Prev/Next)
        if curr_idx > 1: # prev exists and is not Page 1
            prev_snippet = clean_html(pages[curr_idx-1])[-1500:]
            context_parts.append(f"--- PAGE {current_p-1} (PRECEDING SNIPPET) ---\n[...]\n{prev_snippet}")
        if curr_idx < len(pages) - 1: # next exists
            next_snippet = clean_html(pages[curr_idx+1])[:1500]
            context_parts.append(f"--- PAGE {current_p+1} (FOLLOWING SNIPPET) ---\n{next_snippet}\n[...] ")

    full_context = doc_map + "\n\n" + "\n\n".join(context_parts)
    
    if len(full_context) > max_chars:
        return full_context[:max_chars] + "\n\n[... hard context limit reached ...]"
    return full_context

