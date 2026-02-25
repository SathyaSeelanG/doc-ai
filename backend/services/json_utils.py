import re
import json
import logging
from typing import Any, Dict, Optional

logger = logging.getLogger(__name__)

def repair_json_strings(s: str) -> str:
    """Repair common JSON issues like unescaped newlines in strings."""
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

def extract_json_from_text(text: str) -> str:
    """Extract JSON object from text, handling markdown blocks and leading/trailing conversational filler."""
    cleaned = text.strip()
    
    # 1. Strip markdown code fences
    if cleaned.startswith('```'):
        cleaned = re.sub(r'^```(?:json)?\s*', '', cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r'\s*```\s*$', '', cleaned)
        cleaned = cleaned.strip()
    
    # 2. Find anything between the first { and last }
    if not cleaned.startswith('{'):
        m = re.search(r'\{.*\}', cleaned, re.DOTALL)
        if m:
            cleaned = m.group(0).strip()
    
    return cleaned

def parse_ai_json(text: str) -> Dict[str, Any]:
    """Robustly parse JSON from AI response with repair attempts."""
    cleaned = extract_json_from_text(text)
    
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        try:
            repaired = repair_json_strings(cleaned)
            return json.loads(repaired)
        except json.JSONDecodeError as e:
            logger.error(f"Failed to parse AI JSON: {e}. Raw text[:200]: {text[:200]!r}")
            raise e
