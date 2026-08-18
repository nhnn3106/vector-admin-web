---
name: "Tech Conventions"
description: "Technology, architecture, and code convention guidelines for the Vector Admin Web project"
---

# Tech Conventions & Best Practices

This skill establishes the standards for technology, coding practices, and libraries used in the **Vector Admin Web** project to ensure consistency.

## 1. Primary Tech Stack
- **Framework**: Next.js (Using App Router `src/app`).
- **Language**: TypeScript (`.ts`, `.tsx`). Always use TypeScript instead of JavaScript. Minimize the use of `any`. Define Interfaces/Types clearly.
- **State Management & Data Fetching**: Redux Toolkit, React-Redux & RTK Query. 
  - (Custom hooks `useAppDispatch`, `useAppSelector` are located in `src/store/hooks.ts`).
  - Use **RTK Query** as the default method for API calls and server state management.
- **Styling**: Tailwind CSS. Use Tailwind utility classes. Theme color palette is configured in `tailwind.config.ts`. CSS Variables can be used in `globals.css` if dynamic theming is needed.

## 2. Code Conventions
- **Components**: Use Functional Components (Arrow Functions).
- **Hooks**: Follow the Rules of React Hooks (do not call hooks inside loops or conditions).
- **Import/Export**: 
  - Encourage the use of the `@/` alias instead of long relative paths (e.g., `@/components/ui/Button`).
  - Prefer Named Exports over Default Exports (Except for default Next.js Page/Layout files which require Default Exports).
- **Asynchronous Processing (Async/Await)**:
  - Always use `async/await` instead of `.then().catch()`.
  - Wrap API calls in `try...catch` blocks.
- **Naming**:
  - Components, Interfaces, Types: `PascalCase`.
  - Variables, Functions, Hooks: `camelCase`.
  - Constants, Environment Variables: `UPPER_SNAKE_CASE`.

## 3. UI/UX Standards
- The interface must lean towards a modern, Premium UI Design.
- Apply techniques such as Glassmorphism (blurred backgrounds), Gradients, and subtle shadows.
- Support both **Light Mode** and **Dark Mode** via CSS variables in `:root` and `@media (prefers-color-scheme: dark)`.

## 4. API & Data Handling
- MANDATORY use of **RTK Query** (`createApi`) for all server data fetching tasks (GET, POST, PUT, DELETE).
- Define API slice files in `src/store/api/` or `src/services/`.
- Avoid using `createAsyncThunk` unless there is extremely complex logic that doesn't fit with RTK Query.
- Utilize RTK Query's auto-generated hooks (e.g., `useGetUsersQuery`, `useUpdateUserMutation`).
