---
name: "Configure Project Structure"
description: "Organize, structure, and maintain standard directory architecture for the Next.js Vector Admin Web project"
---

# Next.js Project Structure Guidelines (Vector Admin Web)

This skill is used to automate or guide the creation of new files, components, and modules in the project to ensure a consistent architecture.

## 1. Standard Directory Structure
- `src/app/`: Contains routes, pages, and layouts (Next.js App Router). Each route is a separate directory.
- `src/components/`: Contains shared UI Components (Button, Card, Modal, etc.).
  - `src/components/ui/`: Independent, stateless components (small, highly reusable).
  - `src/components/layout/`: Layout-related components (Sidebar, Header, Footer).
- `src/features/`: Contains feature-based modules. Each feature can have its own `api`, `components`, `types`, and `hooks` directories.
- `src/hooks/`: Contains shared custom React hooks used across the project (e.g., `useAuth.ts`, `useFetch.ts`, `useAppDispatch.ts`, `useAppSelector.ts`).
- `src/store/`: Contains Redux Toolkit configuration (Store, Slices, Selectors, Provider). Redux Toolkit is the default state management solution for the project.
- `src/config/`: Contains project configuration files (e.g., API configs, environment variables, constants).
- `src/lib/`: Contains utilities, helper functions, and configured third-party libraries (like axios instances).
- `src/services/`: Contains logic for communicating with the backend API (`.ts` files with API fetch functions mapped by domain).
- `src/types/`: Contains shared TypeScript Types and Interfaces used in multiple places.
- `src/styles/`: (Optional) Additional shared CSS modules or base styles if needed.

*Note on Environment Variables:*
- The `.env` file contains real environment variables (must always be ignored in `.gitignore`).
- The `.env.example` file contains sample environment variable keys (to be committed to source control).

## 2. Naming Conventions
- **Route directories (in `src/app`)**: Lowercase, separated by dashes (kebab-case), e.g., `user-profile`.
- **Component directories**: Capitalize the first letter (PascalCase), e.g., `src/components/ui/Button/`.
- **Component files**: Capitalize the first letter (PascalCase), e.g., `Button.tsx`.
- **Hook files**: Start with `use`, camelCase, e.g., `useUser.ts`.
- **Logic/Utils files**: camelCase, e.g., `formatDate.ts`.
- **CSS Modules/Style**: The project currently prioritizes **Tailwind CSS** via utility classes. Only use CSS Modules or Vanilla CSS when absolutely necessary.

## 3. Workflow for Creating a New Component/Feature
Whenever the Agent is asked to create a new feature:
1. Assess whether the feature belongs to a specific page or is a shared component.
2. If it's a shared Component: Create it in `src/components/...` as a `.tsx` file.
3. If it's a Page/Route: Create a new directory in `src/app/` with a `page.tsx` file inside.
4. Update Export: Use barrel exports (`index.ts`) if you need to group components.

## 4. Technical Constraints
- Use **TypeScript** (`.ts`, `.tsx`) for all logic and UI files.
- Use **Tailwind CSS** as the primary CSS framework. Tailwind utility classes are highly encouraged. Avoid using traditional Vanilla CSS.
- Do not create directories outside the `src` folder unless they are configuration files (like `.env`, `next.config.js`).
