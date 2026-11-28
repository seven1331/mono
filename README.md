
# Mono

[English](#english) | [Русский](#русский)

---

## English

Mono is a web platform for real-time collaborative software development. It combines a code editor, project management, teamwork, and GitHub integration within a single interface.

### Features

- Real-time collaborative code editing.
- Project creation and file management.
- AI-powered assistant based on Google Gemini.
- Kanban board with real-time task synchronization.
- Role management and team member invitations.
- GitHub integration: authentication, import, pull, and push.
- Display of active project members.
- Marketplace with a moderation system.
- Automatic saving of changes.
- Light, dark, and system themes.
- Support for English and Russian languages.

### Tech Stack

- Next.js
- React
- TypeScript
- Tailwind CSS
- Prisma ORM
- Socket.IO
- NextAuth.js
- Google Gemini API
- GitHub API

### Getting Started

```bash
npm install
cp .env.example .env
npm run db:push
npm run db:seed
npm run dev
```

Before starting the application, configure the environment variables in the `.env` file.

The application is available at [http://localhost:3000](http://localhost:3000).

---

## Русский

Mono — веб-платформа для совместной разработки кода в реальном времени. Объединяет редактор кода, управление проектами, командную работу и интеграцию с GitHub в едином интерфейсе.

### Возможности

- Совместное редактирование кода в реальном времени.
- Создание проектов и управление файлами.
- ИИ-помощник на базе Google Gemini.
- Канбан-доска с синхронизацией задач.
- Управление ролями и приглашение участников.
- Интеграция с GitHub: авторизация, импорт, Pull и Push.
- Отображение активных участников проекта.
- Маркетплейс с системой модерации.
- Автоматическое сохранение изменений.
- Светлая, тёмная и системная темы.
- Поддержка русского и английского языков.

### Технологии

- Next.js
- React
- TypeScript
- Tailwind CSS
- Prisma ORM
- Socket.IO
- NextAuth.js
- Google Gemini API
- GitHub API

### Запуск проекта

```bash
npm install
cp .env.example .env
npm run db:push
npm run db:seed
npm run dev
```

Перед запуском необходимо настроить переменные окружения в файле `.env`.

Приложение доступно по адресу [http://localhost:3000](http://localhost:3000).
