# Tududu — Academic & Personal Task Planner

## 1. Overview
Tududu (“Do What To-Do”) is a web-based task planner designed to help students manage academic and personal tasks in one place. It combines task tracking, deadline management, daily planning, progress monitoring, and collaboration.

Its main idea is to distinguish **when a task is due** from **when the user plans to work on it**, helping users organize their workload instead of only keeping track of deadlines.

## 2. Core Features
- **Dashboard:** Displays today's planned tasks, upcoming deadlines, and a quick way to add a task.
- **Task Management:** Create, edit, delete, search, and filter tasks by deadline, category, or status. Tasks can be viewed as a list or calendar.
- **Task Progress:** Break tasks into subtasks and track their completion. Tasks follow three states: **On Progress → Completed – Not Submitted → Submitted**.
- **Working Plan:** Schedule when to work on a task or subtask separately from its actual deadline. Plans can be rescheduled and viewed in a list or calendar, with unscheduled tasks also available.
- **Attachments:** Add up to three files to a task, with a maximum size of 10 MB per file.
- **Task Sharing:** Invite other Tududu users to collaborate. **Viewer** access is read-only, while **Editor** access allows changes but not task deletion or re-sharing.
- **Email Reminders:** Configure automated reminders for upcoming deadlines.
- **Profile & Categories:** Manage account details, reminder preferences, and personal task categories.

## 3. Technical Overview
Tududu uses a **separated frontend and backend architecture**. The frontend handles the user interface, while the backend processes requests, applies application rules, and communicates with the database.

### Technology Stack
| Part | Technology | Purpose |
|---|---|---|
| Frontend | React, TypeScript, Vite | Builds the interactive web interface and handles page navigation |
| Backend | NestJS REST API | Handles application logic, authentication, and data requests |
| Database | MySQL | Stores users, tasks, subtasks, plans, categories, and collaboration data |
| ORM | Prisma | Connects the backend to MySQL and manages the data schema |
| API Documentation | Swagger / OpenAPI | Provides interactive documentation for backend endpoints |

### How the Application Works
1. The user interacts with the React frontend.
2. The frontend sends requests to the NestJS backend through a REST API.
3. The backend validates the request, checks user permissions, and applies the relevant logic.
4. Prisma reads or updates the data in MySQL.
5. The backend returns a response, which the frontend displays to the user.

The project keeps frontend and backend code in separate application folders, while the Prisma schema and database migrations are maintained centrally.

## 4. Main Data Structure
The database is organized around a few main entities:
- **User:** Account details and reminder preferences.
- **Task:** Task title, description, deadline, status, and owner.
- **Category:** User-defined groups for organizing tasks.
- **Subtask:** Smaller checklist items belonging to a task.
- **Working Plan:** Dates on which a task or subtask is planned to be worked on.
- **Attachment:** Metadata for files uploaded to a task.
- **Task Share:** Collaboration invitations and access roles.
- **Email Notification:** Tracks reminder and notification delivery.
- **Refresh Token:** Supports persistent and secure user sessions.

A task can have multiple subtasks, working plans, and attachments. Tasks and related records are connected through database relationships, so data can be managed consistently.

## 5. Technical Highlights
- **Authentication:** Passwords are securely hashed. The application uses short-lived access tokens and refresh cookies to maintain user sessions.
- **Access Control:** Tasks are protected by ownership and collaboration roles. The backend checks permissions before allowing users to view or modify shared data.
- **Input Validation:** Incoming API data is validated to prevent invalid or unexpected fields from being processed.
- **File Handling:** Uploaded files have size and format restrictions and are stored using generated filenames.
- **Update Conflict Prevention:** The backend detects conflicting edits so one collaborator does not silently overwrite another user's changes.
- **Automated Reminders:** A scheduled backend job checks upcoming deadlines and sends eligible email reminders.
- **Testing:** Automated backend and frontend tests cover key features such as authentication, task management, sharing, and UI behavior.

## 6. Suggested Demo Flow
1. Register or log in.
2. Add a task from the dashboard.
3. Create a task with a deadline, attachment, and working plan.
4. Add subtasks and update the task's status.
5. Reschedule a task in the Working Plan calendar.
6. Share a task with another account and demonstrate Viewer/Editor permissions.
7. Set deadline reminder preferences in the profile.

## 7. Project Summary
Tududu is more than a basic to-do list. It combines task organization, deadline tracking, planned work sessions, progress tracking, and controlled collaboration. Its React–NestJS–MySQL architecture separates the user interface, application logic, and data storage, making the application easier to maintain and extend.
