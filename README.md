# 📅 Scheduly

**Smart scheduling, smarter content.** Generate AI-crafted posts in seconds and schedule them across LinkedIn, Instagram, X, and Facebook. Scheduly takes the hassle out of social media — so you can focus on growing.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-4-06B6D4?logo=tailwindcss&logoColor=white)

---

## ✨ Features

- 🤖 **AI Post Generation** — Generate social media posts with Google Gemini AI and optional visuals via Pollinations.ai
- 🎯 **Per-Platform AI Adaptation** — Tailor a single draft into platform-optimized captions for LinkedIn, Instagram, X (Twitter), and Facebook
- 🗓️ **AI Campaign Planner & Bulk Scheduling** — Turn one topic into a multi-day content plan and bulk-schedule every post from `/campaigns`
- 🧠 **AI Hook & Engagement Coach** — Score drafts on hook, clarity, CTA, and hashtags with actionable tips and one-click rewrites
- ⏱️ **Smart Best Slots** — Discover conflict-free optimal posting times over the next 7 days based on your existing queue
- 📆 **Interactive Calendar & Post Lifecycle** — Switch between Queue and Calendar views with drag-and-drop rescheduling, inline editing, deletion, and failed-post retries
- 👀 **Live Multi-Platform Preview** — Preview how your post and media render on X, LinkedIn, Instagram, and Facebook before publishing
- 🔗 **Multi-Platform Publishing** — Connect and publish to LinkedIn, Instagram, X (Twitter), and Facebook via Zernio
- 📊 **Dashboard Analytics** — Track your posts, connected accounts, and recent activity at a glance
- 🔐 **Secure Authentication & Media Uploads** — JWT-based auth with social login support and Cloudinary media uploads (images & videos)

---

## 🛠️ Tech Stack

### Frontend
| Technology | Purpose |
|---|---|
| React 19 | UI Library |
| TypeScript | Type Safety |
| Vite 8 | Build Tool & Dev Server |
| Tailwind CSS 4 | Styling |
| React Router 7 | Client-side Routing |
| Lucide React | Icons |

### Backend
| Technology | Purpose |
|---|---|
| Node.js + Express 5 | API Server |
| TypeScript | Type Safety |
| MongoDB + Mongoose | Database |
| JWT | Authentication |
| Google Gemini AI | AI Content Generation |
| Cloudinary | Media Storage |
| Zernio | Social Platform Integration |

---

## 📁 Project Structure

```
Scheduly/
├── client/                  # React Frontend
│   ├── public/              # Static assets (favicon, logos)
│   ├── src/
│   │   ├── assets/          # Images & asset exports
│   │   ├── components/      # Reusable UI components
│   │   │   ├── Home/        # Landing page sections
│   │   │   ├── Scheduler/   # Calendar, live preview, AI coach & smart slot picker
│   │   │   ├── BrandIcons.tsx
│   │   │   └── DashboardLayout.tsx
│   │   ├── context/         # Auth context provider
│   │   ├── pages/           # Route pages (Home, Login, Dashboard, Accounts, Scheduler, AIComposer, CampaignPlanner)
│   │   ├── utils/           # API helper utilities (`api.ts`)
│   │   ├── App.tsx          # Root app with routing
│   │   ├── main.tsx         # Entry point
│   │   └── index.css        # Global styles
│   ├── package.json
│   └── vite.config.ts
│
├── server/                  # Express Backend
│   ├── config/              # DB, Cloudinary, Multer, Scheduler, Zernio config
│   ├── controllers/         # Route handlers
│   ├── middleware/          # Auth middleware
│   ├── models/              # Mongoose schemas (User, Account, Post, Generation)
│   ├── routes/              # API route definitions
│   ├── utils/               # Shared helpers (`platforms.ts`, `postHelpers.ts`)
│   ├── server.ts            # Entry point
│   └── package.json
│
└── .gitignore
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** v20.19+ or v22+
- **MongoDB** (local or Atlas)
- **Cloudinary** account
- **Zernio** API key
- **Google Gemini** API key

### 1. Clone the Repository

```bash
git clone https://github.com/varanasirohit2006/Scheduly.git
cd Scheduly
```

### 2. Setup the Server

```bash
cd server
npm install
```

Create a `.env` file in the `server/` directory:

```env
PORT=4000
CLIENT_URL=http://localhost:5173
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
ZERNIO_API_KEY=your_zernio_api_key
GEMINI_API_KEY=your_gemini_api_key
```

> **Note**: Both `MONGODB_URI` and `MONGO_URI` are supported. `JWT_SECRET` and a MongoDB URI are required on startup.

Start the server:

```bash
npm run server
```

For a single non-watching run, use `npm start`.

### 3. Setup the Client

```bash
cd client
npm install
npm run dev
```

Optionally create `client/.env` if your backend is hosted on a different URL:

```env
VITE_API_URL=http://localhost:4000/api
```

The app will be available at `http://localhost:5173`

---

## 📡 API Routes

| Method | Route | Auth | Description |
|---|---|---|---|
| GET | `/` | Public | Health check (`Server is Live!`) |
| POST | `/api/auth/register` | Public | Register a new user |
| POST | `/api/auth/login` | Public | Login user & receive JWT |
| GET | `/api/oauth/:platform/url` | Bearer | Generate Zernio OAuth URL (`linkedin`, `twitter`, `facebook`, `instagram`) |
| GET | `/api/oauth/sync` | Bearer | Sync connected Zernio accounts to MongoDB |
| GET | `/api/accounts` | Bearer | Get user's connected social accounts |
| POST | `/api/accounts` | Bearer | Manually create a social account record |
| DELETE | `/api/accounts/:id` | Bearer | Disconnect & delete a social account |
| GET | `/api/posts` | Bearer | Get all posts for the authenticated user |
| GET | `/api/posts/generations` | Bearer | Get AI content generation history |
| GET | `/api/posts/best-slots` | Bearer | Get conflict-free optimal scheduling slots (`?platforms=&count=`) |
| POST | `/api/posts` | Bearer | Schedule or publish a post (supports `multipart/form-data` up to 50 MB and `platformContents`) |
| POST | `/api/posts/generate` | Bearer | Generate post caption (Gemini) and optional image (Pollinations.ai) |
| POST | `/api/posts/adapt` | Bearer | Adapt a caption into per-platform variants via Gemini AI |
| POST | `/api/posts/campaign` | Bearer | Generate a multi-day AI content campaign (`2–7` days) |
| POST | `/api/posts/bulk` | Bearer | Bulk-schedule or publish multiple posts in one request |
| POST | `/api/posts/coach` | Bearer | Score draft hook, clarity, CTA & hashtags with AI rewrite suggestions |
| PATCH | `/api/posts/:id` | Bearer | Edit content, `platformContents`, platforms, or reschedule a post |
| DELETE | `/api/posts/:id` | Bearer | Delete a post (returns `409` if currently publishing) |
| POST | `/api/posts/:id/retry` | Bearer | Retry immediate publishing for a failed post |

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

---

<p align="center">
  Made with ❤️ by <a href="https://github.com/varanasirohit2006">Rohit Varanasi</a>
</p>
