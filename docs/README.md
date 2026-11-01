# SCREWW Documentation Suite

Welcome to the official documentation suite for **SCREWW** (BuildWise Hub). This directory contains comprehensive documentation organized into 5 dedicated documents covering platform operations, software engineering, database schemas, product specifications, and business strategy.

---

## 📚 Document Index

| # | Document Title | Description | Link |
| :-: | :--- | :--- | :--- |
| **01** | **Platform Documentation & Complete User Flow Guide** | Complete operational walkthrough of homeowner & contractor journeys, navigation paths, 4-step wizard, in-app negotiations, and mutual sign-offs. | [01_PLATFORM_DOCUMENTATION_AND_USER_FLOW_GUIDE.md](./01_PLATFORM_DOCUMENTATION_AND_USER_FLOW_GUIDE.md) |
| **02** | **System Architecture & Engineering Specification** | Technical stack overview, folder architecture, real-time notification subsystem, WebSocket & BroadcastChannel pipelines, and mandatory coding rules. | [02_SYSTEM_ARCHITECTURE_AND_ENGINEERING_SPEC.md](./02_SYSTEM_ARCHITECTURE_AND_ENGINEERING_SPEC.md) |
| **03** | **Database Schema & SQL Migrations Reference** | Complete Supabase PostgreSQL relational data dictionaries, custom types/enums, RLS security policies, triggers, and execution order of all SQL migrations. | [03_DATABASE_SCHEMA_AND_SQL_MIGRATIONS.md](./03_DATABASE_SCHEMA_AND_SQL_MIGRATIONS.md) |
| **04** | **Product Requirements Document (PRD) & SRS** | Formal software specification defining user personas, functional requirements (FR-1 to FR-10), non-functional requirements (NFRs), and state machines. | [04_PRODUCT_REQUIREMENTS_DOCUMENT_PRD_SRS.md](./04_PRODUCT_REQUIREMENTS_DOCUMENT_PRD_SRS.md) |
| **05** | **Business Pitch, Executive Summary & Feature Matrix** | Strategic pitch for founders and stakeholders detailing market opportunity ($120B+ Indian market), competitor matrix, monetization, and growth roadmap. | [05_BUSINESS_PITCH_EXECUTIVE_SUMMARY_AND_MATRIX.md](./05_BUSINESS_PITCH_EXECUTIVE_SUMMARY_AND_MATRIX.md) |

---

## 🛠️ Quick References & System Rules
- **Like standard**: Strictly use `ThumbsUp` from `lucide-react` across all post likes, animations, and counters (no heart icons).
- **Notification deduplication**: Never deduplicate by `postId`. Notifications are distinct point-in-time events.
- **Timestamps**: Always format timestamps using `<RealtimeTimeAgo />` with concise initial-letter notation (`s`, `m`, `h`, `d`, `w`, `mo`, `y`).
- **Post sharing**: Share links format strictly as `${origin}/feed?post=${post.id}`, isolating that post in focus.
