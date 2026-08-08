---
name: "Logistics Design System"
description: "Color palette and UI/UX standards configuration for the Logistics ecosystem in the Vector Admin project"
---

# Logistics Design System & Styling Rules

This skill manages the Color Palette, UI standards, and data architecture specifically applied to the Logistics domain of the project.
**IMPORTANT:** Always combine this skill with `design-taste-frontend-v1` to ensure the interface remains Premium, modern, and free of "AI Slop".

## 1. Color Palette System

The entire project must strictly adhere to the following color palette. These variables are already declared in `globals.css` and `tailwind.config.ts`. Do not invent new color codes outside this list.

### 1.1. Brand Colors
- **Primary Blue (Speed Blue):** `#0056D2`
  - Used for: Primary CTAs, Headers, Large Titles, Content Links.
- **Primary Green (Dynamic Green):** `#00D26A`
  - Used for: "Successfully Delivered" status, Icons, Badges.

### 1.2. Background & Surfaces
- **Main Background (Pure White):** `#FFFFFF`
  - Used for: Main page background, Order display Cards, Tables.
- **Surface/Paper (Light Gray):** `#F4F7FA`
  - Used for: Sidebar background, Dashboard area surrounding Cards.
- **Border/Divider (Border Gray):** `#E2E8F0`
  - Used for: Divider lines, Form Input borders.

### 1.3. Typography
- **Heading Text (Dark Navy/Black):** `#0F172A`
  - Used for: H1, H2, H3 tags (Dashboard names, large figures).
- **Body Text (Steel Gray):** `#475569`
  - Used for: Body text, secondary descriptions, table data.
- **Muted Text (Faded Gray):** `#94A3B8`
  - Used for: Placeholders, minor captions.

## 2. Premium "Taste" UI
To avoid the "AI Slop" phenomenon (rigid, boring default Bootstrap-style UI):
1. **Glassmorphism & Shadows:** Maximize the use of soft shadows (`shadow-md`, `shadow-lg`) and blurred backgrounds for floating dialogs (Modals, Dropdowns).
2. **Spacing & Breathing Room:** Use generous padding (`p-6`, `p-8`) for Cards. Do not cram too much data into tight spaces.
3. **Micro-Interactions:** Buttons and Input fields must have subtle and smooth `hover`, `focus-within`, and `transition-all duration-200` effects.
4. **Border Radius:** Prioritize soft rounded corners (`rounded-xl`, `rounded-2xl` for large blocks, `rounded-lg` for small elements).

## 3. Dashboard Domain Architecture
When building interfaces, clearly separate them into 3 main domains:
- **Super Admin Dashboard:** Emphasize business and operational metrics (Revenue, COD, SLA).
- **Dispatcher Dashboard:** Focus on visual maps (Live Map) and realtime data processing (WebSocket).
- **Business Portal (B2B):** Design complex DataGrids, support Excel Imports, and manage order flows.
