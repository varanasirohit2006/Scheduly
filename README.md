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

- 🤖 **AI Post Generation** — Generate professional social media content using Google Gemini AI with customizable tones
- 📆 **Smart Scheduling** — Schedule posts to publish at the perfect time across multiple platforms
- 🔗 **Multi-Platform Publishing** — Connect and publish to LinkedIn, Instagram, X (Twitter), and Facebook
- 📊 **Dashboard Analytics** — Track your posts, connected accounts, and recent activity at a glance
- 🔐 **Secure Authentication** — JWT-based auth with social login support
- ☁️ **Media Uploads** — Attach images and videos to your posts via Cloudinary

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
│   │   │   └── Home/        # Landing page sections
│   │   ├── context/         # Auth context provider
│   │   ├── pages/           # Route pages
│   │   ├── utils/           # API helper utilities
│   │   ├── App.tsx          # Root app with routing
│   │   ├── main.tsx         # Entry point
│   │   └── index.css        # Global styles
│   ├── package.json
│   └── vite.config.ts
│
├── server/                  # Express Backend
│   ├── config/              # DB, Cloudinary, Multer, Zernio config
│   ├── controllers/         # Route handlers
│   ├── middleware/           # Auth middleware
│   ├── models/              # Mongoose schemas
│   ├── routes/              # API route definitions
│   ├── server.ts            # Entry point
│   └── package.json
│
└── .gitignore
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** v18+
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
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
ZERNIO_API_KEY=your_zernio_api_key
GEMINI_API_KEY=your_gemini_api_key
```

Start the server:

```bash
npm run server
```

### 3. Setup the Client

```bash
cd client
npm install
npm run dev
```

The app will be available at `http://localhost:5173`

---

## 📡 API Routes

| Method | Route | Description |
|---|---|---|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Login user |
| GET | `/api/accounts` | Get connected social accounts |
| POST | `/api/accounts/connect` | Connect a social platform |
| GET | `/api/posts` | Get all scheduled posts |
| POST | `/api/posts/create` | Create & schedule a post |
| POST | `/api/posts/generate` | AI-generate post content |

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

---

<p align="center">
  Made with ❤️ by <a href="https://github.com/varanasirohit2006">Rohit Varanasi</a>
</p>
