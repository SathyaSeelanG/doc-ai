
import os
import io
import json
import base64
from typing import List, Dict, Any, Optional
from datetime import datetime
import logging
from xhtml2pdf import pisa
from docx import Document
from docx.shared import Mm, Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from markdownify import markdownify as md
from bs4 import BeautifulSoup
import qrcode
from PIL import Image

logger = logging.getLogger(__name__)

class ExportService:
    """Service to handle document export and sharing"""

    def export_pdf(
        self, 
        html_content: str, 
        title: str = "Document",
        margins: Optional[Dict[str, float]] = None,
        header_size: Optional[float] = None,
        footer_size: Optional[float] = None,
        page_size: str = "A4"
    ) -> bytes:
        """Export HTML content to PDF with proper page support and layout"""
        try:
            soup = BeautifulSoup(html_content, 'html.parser')
            
            # 1. Extract Page Configuration
            # We look for headers/footers in the Tiptap node attributes
            global_header = ""
            global_footer = ""
            
            pages = soup.find_all('div', attrs={"data-type": "page"})
            if not pages:
                # Fallback to class search if data-type is missing
                pages = soup.find_all('div', class_='page')

            if pages:
                # Sample header/footer from the first page as global defaults
                global_header = pages[0].get('data-header', '')
                global_footer = pages[0].get('data-footer', '')
                
                # Transform pages into a flat structure with explicit page breaks
                for i, page in enumerate(pages):
                    # Add page-break-after except for the last page
                    if i < len(pages) - 1:
                        # Pisa/xhtml2pdf handles page-break-after: always or <pdf:nextpage />
                        page['style'] = page.get('style', '') + "; page-break-after: always;"
                    
                    # Remove the attributes used for extraction to clean up the HTML
                    if 'data-header' in page.attrs: del page['data-header']
                    if 'data-footer' in page.attrs: del page['data-footer']
                    if 'data-type' in page.attrs: del page['data-type']
            
            # 2. Process Placeholders for xhtml2pdf
            # xhtml2pdf uses <pdf:pagenumber> but inside @page definitions it's better to use counters
            # For simplicity in this implementation, we'll use Pisa's static header/footer regions
            def clean_placeholders(text: str):
                return text.replace('{page}', '<pdf:pagenumber/>').replace('{{page}}', '<pdf:pagenumber/>')

            header_content = clean_placeholders(global_header) if global_header else ""
            footer_content = clean_placeholders(global_footer) if global_footer else ""

            # 3. Build the Integrated HTML with Advanced Styling
            m_top = (margins.get('top', 25.4) if margins else 25.4) / 10 # mm to cm
            m_bottom = (margins.get('bottom', 25.4) if margins else 25.4) / 10
            m_left = (margins.get('left', 25.4) if margins else 25.4) / 10
            m_right = (margins.get('right', 25.4) if margins else 25.4) / 10
            
            h_size = (header_size if header_size else (margins.get('top', 25.4) if margins else 25.4)) / 10
            f_size = (footer_size if footer_size else (margins.get('bottom', 25.4) if margins else 25.4)) / 10

            styled_html = f"""
            <html>
            <head>
                <style>
                    @page {{
                        size: {page_size};
                        margin-top: {m_top}cm;
                        margin-bottom: {m_bottom}cm;
                        margin-left: {m_left}cm;
                        margin-right: {m_right}cm;
                        
                        @top-center {{
                            content: element(header_content);
                        }}
                        @bottom-center {{
                            content: element(footer_content);
                        }}
                    }}
                    
                    #header_content {{ 
                        position: running(header_content); 
                        text-align: center; 
                        color: #64748b; 
                        font-size: 9pt; 
                        height: {h_size}cm;
                    }}
                    #footer_content {{ 
                        position: running(footer_content); 
                        text-align: center; 
                        color: #64748b; 
                        font-size: 9pt; 
                        height: {f_size}cm;
                    }}

                    body {{ 
                        font-family: 'Helvetica', 'Arial', sans-serif; 
                        font-size: 11pt; 
                        line-height: 1.6; 
                        color: #1e293b;
                        margin: 0;
                    }}
                    
                    /* Tiptap Page Layout Simulation */
                    .page {{
                        width: 100%;
                    }}
                    
                    h1 {{ font-size: 26pt; color: #0f172a; margin-bottom: 24pt; font-weight: bold; border-bottom: 2px solid #e2e8f0; padding-bottom: 12pt; }}
                    h2 {{ font-size: 18pt; color: #334155; margin-top: 24pt; margin-bottom: 12pt; }}
                    h3 {{ font-size: 14pt; color: #475569; margin-top: 18pt; margin-bottom: 9pt; }}
                    
                    p {{ margin-bottom: 12pt; text-align: justify; }}
                    
                    img {{ max-width: 100%; height: auto; border-radius: 6px; margin: 12pt 0; }}
                    
                    table {{ 
                        width: 100%; border-collapse: collapse; margin: 18pt 0; border: 0.5pt solid #cbd5e1;
                    }}
                    th, td {{ 
                        border: 0.5pt solid #cbd5e1; padding: 10pt; text-align: left; 
                    }}
                    th {{ background-color: #f8fafc; color: #475569; font-weight: bold; }}
                    
                    blockquote {{
                        margin: 18pt 0; padding: 12pt 18pt; background-color: #f1f5f9; border-left: 4pt solid #cbd5e1; font-style: italic; color: #475569;
                    }}

                    .ai-review-highlight {{
                        background-color: #f0fdf4; border-bottom: 1pt solid #22c55e;
                    }}

                    /* Pisa specific helpers */
                    .pdf-break {{ page-break-after: always; }}
                </style>
            </head>
            <body>
                <div id="header_content">{header_content}</div>
                <div id="footer_content">{footer_content}</div>
                
                <div class="content">
                    {str(soup)}
                </div>
            </body>
            </html>
            """
            
            output = io.BytesIO()
            pisa_status = pisa.CreatePDF(styled_html, dest=output)
            
            if pisa_status.err:
                raise Exception(f"PDF generation failed in engine: {pisa_status.err}")
                
            return output.getvalue()
        except Exception as e:
            logger.error(f"Failed to export PDF: {e}")
            raise

    def export_docx(
        self, 
        html_content: str, 
        title: str = "Document",
        margins: Optional[Dict[str, float]] = None,
        header_size: Optional[float] = None,
        footer_size: Optional[float] = None,
        page_size: str = "A4"
    ) -> bytes:
        """Export HTML content to DOCX with layout support"""
        try:
            document = Document()
            
            # 1. Configure Layout
            section = document.sections[0]
            if page_size.upper() == "LETTER":
                section.page_height = Mm(279.4)
                section.page_width = Mm(215.9)
            else: # Default A4
                section.page_height = Mm(297)
                section.page_width = Mm(210)

            if margins:
                section.top_margin = Mm(margins.get('top', 25.4))
                section.bottom_margin = Mm(margins.get('bottom', 25.4))
                section.left_margin = Mm(margins.get('left', 25.4))
                section.right_margin = Mm(margins.get('right', 25.4))
            
            # 2. Extract Header/Footer Content from HTML
            soup = BeautifulSoup(html_content, 'html.parser')
            global_header = ""
            global_footer = ""
            
            pages = soup.find_all('div', attrs={"data-type": "page"})
            if not pages:
                pages = soup.find_all('div', class_='page')
                
            if pages:
                global_header = pages[0].get('data-header', '')
                global_footer = pages[0].get('data-footer', '')

            # 3. Apply Headers and Footers
            if global_header:
                header = section.header
                # Clean up {page} placeholders for Word
                clean_header = global_header.replace('{page}', '[Page]').replace('{{page}}', '[Page]')
                header_para = header.paragraphs[0]
                header_para.text = clean_header
                header_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
                
            if global_footer:
                footer = section.footer
                clean_footer = global_footer.replace('{page}', '[Page]').replace('{{page}}', '[Page]')
                footer_para = footer.paragraphs[0]
                footer_para.text = clean_footer
                footer_para.alignment = WD_ALIGN_PARAGRAPH.CENTER

            # 4. Add Title and Content
            document.add_heading(title, 0)
            
            # Simple HTML to DOCX parser
            for element in soup.descendants:
                if element.name == 'p':
                    # Skip empty paragraphs or those that are just wrappers
                    text = element.get_text().strip()
                    if text:
                        document.add_paragraph(text)
                elif element.name in ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']:
                    level = int(element.name[1])
                    document.add_heading(element.get_text().strip(), level=min(level, 9))
                elif element.name == 'ul':
                    for li in element.find_all('li', recursive=False):
                        text = li.get_text().strip()
                        if text:
                            document.add_paragraph(text, style='List Bullet')
                elif element.name == 'ol':
                    for li in element.find_all('li', recursive=False):
                        text = li.get_text().strip()
                        if text:
                            document.add_paragraph(text, style='List Number')
                        
            # Use io.BytesIO to save in memory
            output = io.BytesIO()
            document.save(output)
            return output.getvalue()
        except Exception as e:
            logger.error(f"Failed to export DOCX: {e}")
            raise

    def export_html(
        self, 
        html_content: str, 
        title: str = "Document",
        margins: Optional[Dict[str, float]] = None,
        header_size: Optional[float] = None,
        footer_size: Optional[float] = None,
        page_size: str = "A4"
    ) -> str:
        """Export HTML content to Standalone HTML File with page simulation"""
        m_top = margins.get('top', 25.4) if margins else 25.4
        m_bottom = margins.get('bottom', 25.4) if margins else 25.4
        m_left = margins.get('left', 25.4) if margins else 25.4
        m_right = margins.get('right', 25.4) if margins else 25.4
        
        width = "210mm" if page_size.upper() == "A4" else "8.5in"
        
        return f"""<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>{title}</title>
    <style>
        :root {{
            --page-width: {width};
            --m-top: {m_top}mm;
            --m-bottom: {m_bottom}mm;
            --m-left: {m_left}mm;
            --m-right: {m_right}mm;
        }}
        body {{ 
            background-color: #f1f5f9;
            margin: 0;
            padding: 40px 0;
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            color: #1e293b;
        }}
        .document-container {{
            background-color: white;
            width: var(--page-width);
            margin: 0 auto;
            min-height: 297mm;
            box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1);
            padding: var(--m-top) var(--m-right) var(--m-bottom) var(--m-left);
            box-sizing: border-box;
        }}
        h1 {{ font-size: 2.5rem; color: #0f172a; margin-top: 0; border-bottom: 2px solid #e2e8f0; padding-bottom: 0.5rem; }}
        h2 {{ font-size: 1.5rem; color: #334155; margin-top: 2rem; }}
        p {{ line-height: 1.625; margin-bottom: 1.25rem; text-align: justify; }}
        img {{ max-width: 100%; height: auto; border-radius: 8px; }}
        table {{ width: 100%; border-collapse: collapse; margin: 1.5rem 0; }}
        th, td {{ border: 1px solid #e2e8f0; padding: 0.75rem; text-align: left; }}
        th {{ background-color: #f8fafc; font-weight: 600; }}
        
        @media print {{
            body {{ background-color: white; padding: 0; }}
            .document-container {{ box-shadow: none; width: 100%; margin: 0; height: auto; }}
            @page {{ size: {page_size}; margin: 0; }}
        }}
    </style>
</head>
<body>
    <div class="document-container">
        <h1>{title}</h1>
        {html_content}
    </div>
</body>
</html>"""

    def export_markdown(self, html_content: str) -> str:
        """Export HTML content to Markdown"""
        try:
            return md(html_content, heading_style="ATX")
        except Exception as e:
            logger.error(f"Failed to export Markdown: {e}")
            raise

    def export_txt(self, html_content: str) -> str:
        """Export HTML content to Plain Text"""
        try:
            soup = BeautifulSoup(html_content, 'html.parser')
            return soup.get_text(separator='\n\n')
        except Exception as e:
            logger.error(f"Failed to export Text: {e}")
            raise

    def generate_qr_code(self, data: str) -> str:
        """Generate QR code for a string (URL) and return as base64"""
        try:
            qr = qrcode.QRCode(
                version=1,
                error_correction=qrcode.constants.ERROR_CORRECT_L,
                box_size=10,
                border=4,
            )
            qr.add_data(data)
            qr.make(fit=True)

            img = qr.make_image(fill_color="black", back_color="white")
            
            buffered = io.BytesIO()
            img.save(buffered, format="PNG")
            img_str = base64.b64encode(buffered.getvalue()).decode("utf-8")
            
            return img_str
        except Exception as e:
            logger.error(f"Failed to generate QR code: {e}")
            raise

# Singleton instance
_export_service = None

def get_export_service():
    global _export_service
    if _export_service is None:
        _export_service = ExportService()
    return _export_service
