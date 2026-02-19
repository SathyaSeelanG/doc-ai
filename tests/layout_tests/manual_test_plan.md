# Layout Feature Verification Plan

## Overview
This document outlines manual test cases to verify the recent implementation of:
1.  **Page Settings Persistence**: Margins and header/footer sizes should be saved to the database.
2.  **AI-Driven Layout Control**: The AI should be able to update layout settings via natural language.
3.  **Manual UI Control**: The Page Setup dialog should correctly update the layout.

## Test Case 1: Manual Page Setup & Persistence

### Steps
1.  Open a document in the editor.
2.  Open the **Page Setup** dialog (click the gear icon or "Page Setup" button if available, or ask AI if UI is not yet fully exposed - *Note: We implemented the dialog component, verify it's accessible via UI*).
3.  Change **Top Margin** to `50mm`.
4.  Change **Header Size** to `25mm`.
5.  Click "Save" or close the dialog (updates are real-time).
6.  **Verify Visuals**: The page content should shift down (margin) and the header area should expand.
7.  **Reload Page**: Refresh the browser window.
8.  **Verify Persistence**:
    - The content should still be shifted down.
    - Open Page Setup dialog again; values should still be `50` and `25`.

### Expected Result
- Visual layout updates instantly.
- Settings persist after page reload.

## Test Case 2: AI-Driven Layout Changes

### Steps
1.  Open the AI Sidebar.
2.  Type: *"Set the top margin to 40mm and the bottom margin to 40mm."*
3.  **Wait for Response**: AI should reply, e.g., *"I have updated the page margins..."*
4.  **Verify Visuals**: The page padding should visibly change to match the new settings.
5.  Type: *"Set the header size to 30mm."*
6.  **Wait for Response**: AI should confirm header size update.
7.  **Verify Visuals**: Header area spacing should increase.
8.  **Reload Page**.

### Expected Result
- AI correctly interprets layout commands.
- AI returns `page_settings` which the frontend applies.
- Changes persist after reload.

## Test Case 3: Mixed Content & Layout

### Steps
1.  Type: *"Add page numbers to the footer and set the footer size to 20mm."*
2.  **Wait for Response**.
3.  **Verify**:
    - Footer text should appear (e.g., "1").
    - Footer spacing area should resize to 20mm.

### Expected Result
- Both content (HTML) and layout (Page Settings) are updated in a single turn.
