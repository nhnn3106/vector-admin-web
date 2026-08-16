---
name: Git Workflow
description: Global Git conventions for branching and commit messages in the vector-admin-web project.
---

# Git Workflow & Conventions

This skill defines the Git branching and commit message conventions for the `vector-admin-web` repository.

## 1. Commit Message Convention

We follow the [Conventional Commits](https://www.conventionalcommits.org/) specification with a **mandatory scope** indicating the module or project being modified.

**Format:**
```
<type>(<scope>): <subject>

[optional body]
```

**Types:**
- `feat`: A new feature
- `fix`: A bug fix
- `docs`: Documentation only changes
- `style`: Changes that do not affect the meaning of the code (white-space, formatting, etc)
- `refactor`: A code change that neither fixes a bug nor adds a feature
- `perf`: A code change that improves performance
- `test`: Adding missing tests or correcting existing tests
- `chore`: Changes to the build process or auxiliary tools and libraries

**Scope:**
The primary scope for this project is `admin-web`. You may also use specific feature names (e.g., `dashboard`, `orders`, `auth`).
- For global/repo-level changes: `global` or `infra`

**Example Commits:**
- `feat(admin-web): implement dashboard layout`
- `fix(auth): resolve token refresh issue`
- `chore(admin-web): update Next.js version`

## 2. Branch Naming Convention

All branches must follow a specific pattern that includes the type of work and the target scope.

**Format:**
```
<type>/<scope>/<short-description>
```

**Branch Types:**
- `feature/`: For new features
- `bugfix/`: For fixing bugs in development
- `hotfix/`: For urgent fixes in production
- `release/`: For release branches
- `chore/`: For maintenance tasks

**Example Branches:**
- `feature/admin-web/dashboard-layout`
- `bugfix/auth/token-refresh-issue`
- `chore/admin-web/setup-tailwind`

## 3. Workflow Rules (Git Flow)
1. **Core Branches**:
   - `main`: This is the **production** branch. Code here must always be stable and deployable.
   - `develop`: This is the **development** branch. It serves as an integration branch for new features.
2. **Branching & Merging Flow**:
   - **Never commit directly to `main` or `develop`.** Always create a new branch.
   - **Features (`feature/`)**: Must branch off from `develop` and merge back into `develop`.
   - **Releases**: Code flows from `develop` to `main` when preparing for a production release.
   - **Hotfixes (`hotfix/`)**: Urgent fixes that branch off from `develop` and merge directly into `main` (and usually backported to `develop` to keep them in sync).
3. **Secret Protection**:
   - **NEVER** push sensitive documents like `.env`, passwords, or private keys to the repository.
   - Such files must be added to `.gitignore`.
   - Instead, create a template or example file (e.g., `.env.example`) containing dummy values and commit that instead.
4. Ensure all commits have meaningful messages and correct scopes.
