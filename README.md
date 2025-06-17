# EduGate Server Side

This is the backend (server-side) application for the EduGate online learning platform. It provides RESTful APIs for course management, enrollments, authentication, and more.

## 🌐 Live URL
[https://edugate-server-side.vercel.app](https://edugate-server-side.vercel.app)

## 🚀 Purpose
- Serve as the backend for EduGate, handling business logic, authentication, and database operations.
- Securely manage user data, courses, and enrollments.

## ✨ Key Features
- RESTful API for courses, enrollments, and jobs
- JWT and Firebase authentication
- MongoDB database integration
- CORS and secure header management
- Instructor and student role support
- Real-time course and enrollment management

## 🛠️ Main NPM Packages Used
- **express**: Web server framework
- **mongodb**: Database driver
- **firebase-admin**: Firebase authentication
- **jsonwebtoken**: JWT authentication
- **dotenv**: Environment variable management
- **cors**: CORS middleware
- **cookie-parser**: Cookie handling
- **axios**: HTTP requests (internal)

## 📦 Getting Started
1. Clone the repository
2. Run `npm install`
3. Create a `.env` file with your MongoDB, JWT, and Firebase credentials
4. Run `nodemon index.js` for development.

---

For frontend/client setup, see the [client-side README](../edugate-client-side/README.md).
