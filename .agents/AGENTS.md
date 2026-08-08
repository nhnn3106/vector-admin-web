# Project Rules

The following rules apply specifically to the `vector-admin-web` workspace:

<RULE>
## Enforce Project Structure

When creating new features, components, pages, or any files, you MUST always adhere to the standard project structure defined in the **"Configure Project Structure"** skill.
1. Make sure to place configurations, environments, and constants in `src/config/`.
2. Do NOT create global styles outside of `src/app/globals.css`.
3. Follow the naming conventions meticulously.
</RULE>

<RULE>
## Enforce Tech Conventions

When writing code or implementing features, you MUST follow the guidelines defined in the **"Tech Conventions"** skill.
1. Use Next.js App Router and TypeScript.
2. Manage state using Redux Toolkit.
3. Apply Tailwind CSS with a Premium Design (Glassmorphism, Light/Dark Modes).
4. Strictly adhere to the `Logistics Design System` and `design-taste-frontend-v1` skills to ensure a Premium UI/UX without "AI Slop".
5. Follow strictly the Naming Conventions and Code Quality practices (Functional Components, Async/Await).
</RULE>

<RULE>
## Git Workflow Compliance

When creating branches or writing commit messages for this project, you MUST adhere to the **"Git Workflow"** skill loaded from the global directory (`.agents/skills/git-workflow/SKILL.md`).
</RULE>
