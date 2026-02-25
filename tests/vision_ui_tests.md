# DocuMate AI: Full Application Test Suite

This document outlines the test cases to verify the professional academic report features and the new vision-augmented documentation capabilities.

---

## Test Case 1: Professional Academic Layout
**Objective:** Verify that the AI can generate complex academic structures with correct alignments.

**Chat Message:**
> "Generate a Bonafide Certificate for my project titled 'AI Driven Smart Document Assistant'. My name is Sathya Seelan G (Reg No: 2021001). The supervisor is Dr. Jane Smith. Ensure signature lines are correctly aligned for both the supervisor and the HOD."

**Expected Output:**
- A professional-grade "BONAFIDE CERTIFICATE" page.
- Centered header and title.
- Formal academic language.
- A signature block at the bottom using `.sig-block` and `.sig-line` CSS classes.
- Two signature lines: one on the left for "SUPERVISOR" and one on the right for "HEAD OF THE DEPARTMENT".

---

## Test Case 2: Vision-Augmented Appendix Generation
**Objective:** Verify that the AI can analyze an uploaded screenshot and generate a technical appendix.

**Action:**
1. Click the **Image** icon in the AI Sidebar.
2. Upload a screenshot of the application's Dashboard.
3. Type the following message.

**Chat Message:**
> "I've uploaded a screenshot of our system dashboard. Analyze it and add it to a new Appendix section in my report with a technical description."

**Expected Output:**
- **Chat Response:** A technical breakdown identifying the UI components (navigation charts, sidebar, active counts).
- **Document Update:**
    - A new `<h2>` heading: "APPENDIX: SYSTEM SCREENSHOTS".
    - A technical paragraph describing the figure.
    - Example: *"Figure A.1 illustrates the administrative dashboard, featuring real-time document analytics and user activity heatmaps organized in a grid layout."*
    - (Wait for image rendering logic to place the placeholder or actual image).

---

## Test Case 3: Automated UI Theme Analysis (Vision)
**Objective:** Verify the AI's ability to extract design patterns from visual input.

**Action:**
1. Upload a screenshot of a modern web interface.

**Chat Message:**
> "Describe the UI theme and color palette used in this screenshot. Provide recommendations on how to maintain this style throughout the documentation."

**Expected Output:**
- An **Assistant Answer** in the chat sidebar.
- Identification of primary/secondary colors (e.g., Indigo-600, Slate-50).
- Description of design elements (Rounded corners, Glassmorphism, Tailwind-style layouts).
- Technical recommendations for CSS variables to match the theme.

---

## Test Case 4: Table of Contents with Dot Leaders
**Objective:** Verify the generation of professional lists.

**Chat Message:**
> "Generate a Table of Contents for my report including Introduction, Literature Review, System Design, and Conclusion."

**Expected Output:**
- An unordered list using the `.dot-leaders` class.
- Correct alignment of text on the left and page numbers on the right.
- Visual dot-line connecting the two ends.

---

## Test Case 5: Standardized Scientific Diagrams
**Objective:** Verify Mermaid diagram theming.

**Chat Message:**
> "Create a Flowchart for a secure login process. Use a professional scientific theme."

**Expected Output:**
- A Mermaid diagram using the `base` theme.
- White background, clean slate borders.
- Correct logic for login (User input -> Auth Check -> Success/Fail).
---

## Project Documentation: Master Workflow
**Objective:** Generate a complete, high-fidelity project report from scratch.

### Stage 1: The Core Foundation
**Chat Message:**  
> "I need to generate a full final year project report. The project is 'DocuMate AI: A Vision-Augmented Academic Assistant'. Please start by creating the **Title Page**, **Bonafide Certificate**, and an **Abstract**. Use a professional academic tone and ensure the layouts match Indian University standards."

### Stage 2: Technical Exposition
**Chat Message:**
> "Now, generate **Chapter 3: System Design**. Include a high-level **System Architecture diagram** (Mermaid), a description of the **Gemini Vision integration**, and a detailed **Database Schema** table. Use professional styling for all technical assets."

### Stage 3: Visual Appendices
**Action:** Upload your system screenshots.
**Chat Message:**
> "I have uploaded our 3 core UI screens. Analyze these images and generate an **APPENDIX: USER INTERFACE** section. Describe each screen's functionality and how the visual design enhances user productivity."

---

## Step-by-Step Guided Reporting
**Use these prompts in sequence for a structured building process.**

1. **Prompt 1 (Setup):**
   > "Setup the basic structure of my project report for 'DocuMate AI'. Generate the Title Page, Certificate, and Table of Contents using dot-leaders."

2. **Prompt 2 (Introduction):**
   > "Write a comprehensive Introduction chapter. Cover the problem statement, objectives of the project, and the scope of work."

3. **Prompt 3 (Technical):**
   > "Analyze our codebase structure and generate a 'System Implementation' chapter. Detail the Backend (FastAPI), Frontend (React/Tiptap), and AI Service (Gemini/Groq) interactions."

4. **Prompt 4 (Testing):**
   > "Generate a 'Testing and Verification' chapter. Include a table showing test cases for UI, Vision Analysis, and PDF Exporting."

5. **Prompt 5 (Conclusion):**
   > "Finish the report with a Conclusion and Future Enhancements chapter. Mention potential additions like Collaborative Editing and Mobile support."
