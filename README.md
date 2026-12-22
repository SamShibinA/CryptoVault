# CryptoVault

**Multi-Layer Cloud Data Protection Using Encryption and Access Policies**

## Tech Stack
- **Frontend:** React, Vite, Material UI (MUI), MUI Icons, React Router
- **Backend:** Node.js, Express.js
- **Database:** MongoDB Atlas (planned)
- **Cloud Storage:** Cloudinary (planned)
- **Authentication:** JWT, bcrypt, Google Sign-In (planned)
- **Encryption:** AES-256-GCM (planned)

## Project Structure
```
CryptoVault/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── layouts/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── theme/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── server/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── utils/
│   ├── .env.example
│   ├── app.js
│   ├── server.js
│   └── package.json
└── README.md
```

## Getting Started

### Run the Backend
```bash
cd server
npm install
npm run dev
```
Health check: `GET http://localhost:5000/api/health`

### Run the Frontend
```bash
cd client
npm install
npm run dev
```
Open: `http://localhost:5173`
