# To-do List Web App: Tududu

**Tagline:** Do What To-Do  
**Course:** Final Project of Framework-Based Programming (PBKK), Institut Teknologi Sepuluh Nopember  

| Name | Nisrina Zahralilla |
|---|---|
| **NRP** | 5025251013 |

---

## Tech Stack

- **Frontend:** React, TypeScript, Vite, CSS Modules, React Router, Vitest, React Testing Library
- **Backend:** NestJS, TypeScript, Prisma ORM, MySQL, Swagger/OpenAPI, Argon2id, JWT, Jest, Supertest

## Project Structure

- `frontend/` — React + Vite SPA (`Dashboard`, `My Tasks` List & Deadline Calendar, `Working Plan` List & Planned-Date Calendar, `Login`/`Register`, `/shared/:token`)
- `backend/` — NestJS REST API (`auth`, `categories`, `tasks`, `subtasks`, `attachments`, `working-plans`, `task-shares`)
- `prisma/` — Prisma schema (`schema.prisma`) and MySQL migrations

## Core Concept of Tududu

[Core Concept](Tududu_Core_Concept.md)

## Setup & Running Locally

1. **Configure environment variables:**
   Copy `.env.example` to `.env` at the repository root and set your MySQL `DATABASE_URL` and JWT secrets.

2. **Install dependencies:**
   ```powershell
   cd backend; npm.cmd install
   cd ..\frontend; npm.cmd install
   ```

3. **Generate Prisma Client & run database migrations:**
   ```powershell
   cd backend
   npm.cmd run prisma:generate
   npm.cmd run prisma:migrate
   ```

4. **Start development servers** (from repository root in two terminals):
   ```powershell
   npm.cmd run dev:backend   # http://localhost:3000/api (Swagger: /api/docs)
   npm.cmd run dev:frontend  # http://localhost:5173
   ```

## Testing & Quality Checks

```powershell
# Backend
cd backend
npm.cmd run test:cov
npm.cmd run test:e2e
npm.cmd run build
npm.cmd run lint

# Frontend
cd frontend
npm.cmd run test:coverage
npm.cmd run build
npm.cmd run lint
```
