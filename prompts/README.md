# AI Conversation History Inventory (`prompts/`)

This directory preserves authentic AI conversation exports from the Event Ticket Booking System assessment, keeping original JSONL conversation records intact with only **credentials, personal email addresses, and local filesystem paths redacted** as permitted by the assessment guidelines.

## Tools & Session Inventory

| AI Tool | File / Link | Scope | Status |
| --- | --- | --- | --- |
| **Antigravity (IDE AI Coding Assistant)** | [antigravity-session-48d21867.jsonl](./antigravity-session-48d21867.jsonl) | Full multi-step development conversation (`48d21867-d06c-46ac-a467-004ee3aeca32`: planning, DB design, backend/frontend TDD, security audit, UI polish, deployment prep, documentation) | **Present and verified** *(captured prior to final release/merge turn; `.env` secrets, personal email, and `<USER_HOME>` paths redacted)* |
| **GitHub Copilot** | — | Standalone inline IDE suggestions (if used outside Antigravity) | **Missing — user must export** *(only if Copilot was used separately during development)* |
| **ChatGPT** | — | External browser/desktop chats (if used outside Antigravity) | **Missing — user must export** *(only if ChatGPT was used separately during development)* |

## Notes for Reviewer / Final Check

- `antigravity-session-48d21867.jsonl` preserves the raw exported `.jsonl` turn format without summarization or rewriting.
- Zero `.env` secrets (`DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`), zero personal `@gmail.com` addresses, and zero local `/Users/<user>` home paths are present in the exported file.
- Because the active Antigravity session continues during the final review/merge approval step, re-exporting (with the same redaction script) or adding any external ChatGPT/Copilot share links/files before final submission will ensure 100% end-to-end completeness.
