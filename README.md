<p align="center">
  <img src="./assets/readme-card.jpg" alt="ContractIQ — AI-native contract intelligence for modern businesses" width="620" />
</p>

# ContractIQ

> AI-native contract intelligence for modern businesses.

## Overview

ContractIQ helps teams extract, understand, and act on key information from contracts. It turns complex legal documents into structured, searchable, and actionable insights across the full contract lifecycle—from intake and playbook scoring to redlining, approvals, e-signature tracking, and renewal deadlines.

## Features

- **Automated contract data extraction** — Upload PDF, DOCX, or TXT agreements and segment clauses automatically.
- **Clause and risk analysis** — Score deviations against company legal rules and generate side-by-side redline diffs.
- **Intelligent search across contracts** — Browse, filter, and inspect structured terms across your contract portfolio.
- **Workflow and obligation tracking** — Route approvals, record signatures, and track renewal dates and notice windows.

## Tech Stack

`React 19` · `TypeScript` · `Vite` · `Node.js` · `Express` · `Multi-LLM Fallback (Gemini → OpenAI → Grok → Deterministic Engine)`

## Quick Start

```bash
npm install
cp .env.example .env   # optionally add GEMINI_API_KEY, OPENAI_API_KEY, or GROK_API_KEY
npm run dev            # starts Express API (3001) + Vite client (5173)
```

For production mode:

```bash
npm run build
npm start
```
