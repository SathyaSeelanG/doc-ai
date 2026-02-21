analyze our entire codebase and produce a structured improvement plan to enhance our Document Generation Pages AI system.

Objectives

Analyze the full repository, including:

Backend logic

Frontend components

AI prompt handling

Document rendering system

State management

File storage logic

Page generation workflow

Formatting engine

Table/chart conversion logic

Code block handling

Understand the current architecture:

How document state is stored and updated

How chat instructions modify the document

How pages are inserted, removed, or edited

How formatting is applied

How structured elements (tables, charts, code blocks) are managed

Identify:

Architectural weaknesses

Scalability issues

Performance bottlenecks

Code duplication

Poor separation of concerns

Missing abstractions

Edge case failures

Security concerns

Technical debt

Required Output

Generate a structured, actionable improvement roadmap divided into clear phases.

Phase Structure

Each phase must include:

Phase Title

Objective

Problems Addressed

Proposed Refactor / Implementation

Technical Details

Suggested Folder/File Changes

Risks

Expected Outcome

Phases should be logically ordered, for example:

Phase 1: Codebase Stabilization & Refactoring

Phase 2: Document State Architecture Redesign

Phase 3: Intelligent Page Management Engine

Phase 4: Structured Content System (Tables, Charts, Code Blocks)

Phase 5: Prompt Parsing & Instruction Engine

Phase 6: Real-Time Rendering Optimization

Phase 7: Persistence & Versioning System

Phase 8: Scalability & Performance Optimization

Special Requirements

Propose a clean architecture model (e.g., modular, domain-driven, event-driven, etc.)

Suggest data models for document structure (pages, blocks, elements)

Recommend improvements for real-time updates

Suggest how to implement robust command parsing for chat-based editing

Recommend testing strategy (unit, integration, E2E)

Suggest logging and observability improvements

Provide recommendations for future AI extensibility

File Creation Requirement

Save the full structured roadmap into a new file named:

claude.md

The file must be:

Cleanly formatted in Markdown

Organized with headings and subheadings

Clear enough for both engineers and product stakeholders

Actionable and implementation-ready