# 🚀 SmartAI: Biometric Face-Recognition & GPS-Geofenced Smart Attendance System

[![Node.js Version](https://img.shields.io/badge/Node.js-v16%2B-green.svg)](https://nodejs.org)
[![Python Version](https://img.shields.io/badge/Python-3.8%2B-blue.svg)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.95%2B-009688.svg?logo=fastapi)](https://fastapi.tiangolo.com)
[![DeepFace](https://img.shields.io/badge/DeepFace-Facenet-orange.svg)](https://github.com/serengil/deepface)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248.svg?logo=mongodb)](https://mongodb.com)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS%203.4-38B2AC.svg?logo=tailwind-css)](https://tailwindcss.com)
[![License](https://img.shields.io/badge/License-ISC-blue.svg)](https://opensource.org/licenses/ISC)

---

![AI Attendance Banner](docs/images/banner.png)

## 🌟 Introduction

**SmartAI** is a state-of-the-art, dual-layered attendance verification system designed for modern academic and corporate environments. By pairing **HTML5 Geolocation API (Geofencing)** with an **AI-powered Face Recognition Microservice**, SmartAI ensures that attendance cannot be falsified, shared, or automated. 

The application utilizes a Node.js Express server to handle business logic, Mongoose/MongoDB for state persistence, and a highly efficient Python FastAPI microservice utilizing **DeepFace (Facenet + RetinaFace)** for state-of-the-art biometric authentication.

---

## 🎯 Real-World Problem Statement

Traditional attendance methods are highly vulnerable to manipulation:
- **Paper Sheets**: Prone to signature forgery and manual entry errors.
- **RFID Cards / QR Codes**: Easily shared among peers, facilitating proxy attendance ("buddy punching").
- **Standalone GPS Check-ins**: Subject to GPS spoofing software and lack of physical identity verification.
- **Client-Side Face Recognition (e.g., Face-API.js)**: Resource-heavy on student devices, highly vulnerable to static image injections, and lacks centralized biometric template security.

### 🛡️ The SmartAI Solution: Dual-Factor Verification
SmartAI introduces a robust **Anti-Proxy / Anti-Fake Attendance** architecture by coupling location verification with centralized face recognition:
1. **Geographic Check (GPS Geofencing)**: Ensures the student's device is physically within the designated classroom radius (e.g., 45 meters) using the Haversine formula.
2. **Biometric Validation (AI Face Recognition)**: A real-time camera capture is verified against a secure, server-side biometric template (128-d vector embedding) using deep neural networks.

**Why this combination works:**
- It is mathematically and physically impossible to mark attendance from home or on behalf of a friend.
- If a student spoofs their GPS coordinates, their face must still match the student's unique template in real-time.
- If a student tries to show a photo of a friend, the Python service utilizes face detection alignment, and optional liveness detection flags can be configured, ensuring only physical, live users are present.

---

## ✨ Key Features

### 👨‍🎓 Student Module
- **Biometric Face Enrollment**: Registers the student's face securely to extract a 128-dimensional embedding vector.
- **Geofenced Check-in**: Checks location against the active classroom coordinates in real-time.
- **Smart Camera Verification**: Simple, modal-based face scan triggered only when inside the geofence.
- **Dynamic Stats & Analytics**: Interactive charts showing attendance percentages, monthly trends, and subject-wise distributions.
- **Historical Logs**: Complete filterable log history showing date, time, subject, and validation method.

### 👩‍🏫 Teacher Module
- **Dynamic Session Control**: Start attendance windows with specific subject details, GPS coordinates, allowed radius, and expiry duration.
- **Classroom Geolocation Calibration**: Instantly set the classroom coordinates using the teacher's current GPS location.
- **Live Attendance Monitoring**: Monitor students joining the session in real-time.
- **Manual Overrides**: Capability to manually mark a student as present/absent for edge cases.
- **Subject & Student Analytics**: Track average class attendance rates and inspect individual student profiles with full analytics.
- **Automated Reports**: Generate and download printable/PDF attendance sheets (via HTML2PDF).

### 👑 Admin Module
- **Comprehensive Dashboard**: View system-wide analytics, active sessions, and overall attendance statistics.
- **User Management**: Complete CRUD operations for Students and Teachers, including password resets and face ID resets.
- **Academic Management**: Structure the institution by managing Departments and Subjects.
- **Attendance & Session Management**: Review, override, and delete attendance logs or force-close active sessions.
- **System Configurations**: Dynamically update global settings like geofence radius, AI face match thresholds, and session durations.
- **Announcements**: Broadcast email announcements to specific roles, departments, or semesters.
- **Audit Logging**: Track administrative actions for security and compliance.

### 🔒 Security & System Integrity
- **Secure Password Recovery**: OTP-based (One-Time Password) forgot password flow sent via email for secure account recovery.
- **Stateless Session Authentication**: Secure JWT implementation for API protection.
- **Password Encryption**: Bcrypt.js hashing for database user credentials.
- **Centralized Biometric Data**: Student face features are stored as mathematical arrays (128-d vectors) rather than raw images, protecting user privacy and preventing image scraping.
- **GPS Distance Validation**: Haversine distance validation performed strictly server-side with a strict 5-meter tolerance threshold.

---

## 📐 System Architecture

SmartAI operates on a split microservices architecture. Below is the interaction showing how the Node.js backend handles business logic while offloading heavy AI processing to a Python FastAPI microservice.

### System Diagram
```mermaid
graph TD
    subgraph Client Tier [Client Tier - Web Interface]
        TeacherUI["Teacher Dashboard (HTML/CSS/JS)"]
        StudentUI["Student Dashboard (HTML/CSS/JS)"]
    end

    subgraph Application Tier [Application & API Tier]
        ExpressServer["Node.js Express Server (Port 5000)"]
        AuthMiddleware["JWT & Role Authorization"]
        GeofenceEngine["Haversine Geofencing Engine"]
        FastAPIService["Python FastAPI Service (Port 8000)"]
    end

    subgraph AI Tier [AI & Biometric Processing]
        DeepFaceEngine["DeepFace Engine"]
        FaceNet["FaceNet Model (128-d Embeddings)"]
        RetinaFace["RetinaFace (Face Detector)"]
    end

    subgraph Data Tier [Persistence Tier]
        MongoDB[("MongoDB Database (Atlas)")]
    end

    %% Interactions
    StudentUI -->|JWT Auth & GPS Check| ExpressServer
    TeacherUI -->|Create Session & Export Logs| ExpressServer
    ExpressServer -->|Role-Based Guard| AuthMiddleware
    ExpressServer -->|Check Distance| GeofenceEngine
    ExpressServer -->|Forward Verification Request| FastAPIService
    FastAPIService -->|DeepFace.represent| DeepFaceEngine
    DeepFaceEngine -->|Face Detection| RetinaFace
    DeepFaceEngine -->|Biometric Extraction| FaceNet
    ExpressServer -->|Mongoose CRUD| MongoDB
```

---

## 🔄 Attendance Verification Workflow

The verification process follows a strict sequential gate design:

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant Browser as Student Web Browser
    participant Express as Node.js Express API
    participant DB as MongoDB (Mongoose)
    participant FastAPI as Python AI FastAPI Service

    Student->>Browser: Selects Class & Triggers Check
    Browser->>Browser: Get GPS Coordinates (HTML5 Geolocation)
    Browser->>Express: POST /api/attendance/validate-location {lat, lng, sessionId}
    Express->>DB: Query Session coordinates
    DB-->>Express: Return Session lat, lng, radius
    Express->>Express: Calculate Haversine distance
    Express-->>Browser: Return validation (success/failure, distance)
    
    Note over Browser, Student: If Location Verified: Scan Face is Enabled

    Student->>Browser: Capture Face Image
    Browser->>Express: POST /api/attendance/mark {sessionId, lat, lng, imageBase64}
    Express->>DB: Fetch Student stored faceData encoding
    DB-->>Express: Return 128-d vector
    Express->>FastAPI: POST /verify {image: imageBase64, stored_encoding: faceData}
    FastAPI->>FastAPI: Run DeepFace represent (Facenet + RetinaFace)
    FastAPI->>FastAPI: Calculate Cosine Distance
    FastAPI-->>Express: Return {match: true/false, distance, confidence}
    
    Express->>Express: Validate match & save log
    Express->>DB: Create Attendance log (Present)
    DB-->>Express: Confirmed
    Express-->>Browser: Attendance Marked Successfully!
    Browser-->>Student: Display Success UI Checkmark
```

---

## 🛠️ Tech Stack

### Frontend (Client Portal)
- **HTML5 & CSS3**: Core application structure and styling.
- **Tailwind CSS (v3.4)**: Modern, responsive UI layout with a beautiful indigo/emerald theme.
- **Chart.js**: Rich interactive analytics dashboard rendering bar, doughnut, and line charts.
- **Lucide Icons**: Clean vector iconography.
- **HTML2PDF.js**: Client-side document parser for exporting PDF reports.

### Primary Backend Core
- **Node.js & Express**: High-speed REST API routing and session orchestration.
- **Mongoose & MongoDB**: Object Document Mapper (ODM) querying user data and logs.
- **JSON Web Tokens (JWT)**: Secure user session validation.
- **BcryptJS**: Security hashing for stored passwords.
- **Nodemailer**: Automated transactional emails (welcome notifications).

### Biometric AI Microservice
- **FastAPI**: Ultra-fast python framework for high-throughput AI inference.
- **Uvicorn**: Asynchronous Web Server Gateway Interface (ASGI) hosting.
- **DeepFace**: Biometric python library wrapper.
- **Facenet**: Neural network model mapping faces into a 128-dimensional vector space.
- **RetinaFace**: Sub-pixel accurate face detection and alignment.
- **OpenCV & NumPy**: Image preprocessing and Euclidean/Cosine similarity matrices calculations.

---

## 📂 Folder Structure

```text
AI-ATTENDANCE SYSTEM PROJECT/
├── backend/
│   ├── controllers/
│   │   ├── admin.js             # Admin dashboard, CRUD for users/academics, system settings
│   │   ├── attendance.js        # Geofence checks & proxy requests to FastAPI
│   │   ├── auth.js              # Authentication, login/register, OTP password recovery
│   │   ├── student.js           # Student profiles and analytics history queries
│   │   └── teacher.js           # Session orchestration, reports, & manual marks
│   ├── middleware/
│   │   └── auth.js              # Route protection guards and face enrollment middleware
│   ├── models/
│   │   ├── Admin.js             # Admin schema
│   │   ├── Attendance.js        # Attendance schema (GPS details, confidence level)
│   │   ├── AttendanceSession.js # Active class coordinates and allowed radius
│   │   ├── Otp.js               # One-Time Password schema for recovery
│   │   └── User.js              # Base user account containing 128-d face embedding
│   ├── routes/
│   │   ├── admin.js             # Admin routes for dashboard, configurations, and audits
│   │   ├── attendance.js        # Attendance verification endpoints
│   │   ├── auth.js              # Auth endpoints (Register, Login, Enroll Face)
│   │   ├── student.js           # Student stats and profiles
│   │   └── teacher.js           # Classroom logs and teacher configurations
│   ├── python_service/
│   │   ├── api.py               # FastAPI server verifying live frames vs database vector
│   │   └── requirements.txt     # Python neural network dependencies
│   ├── .env                     # Node backend environment configurations
│   └── server.js                # Express main server entry point
├── frontend/
│   ├── css/
│   │   ├── input.css            # Tailwind base input
│   │   └── style.css            # Compiled CSS build
│   ├── student/
│   │   ├── js/
│   │   │   └── dashboard.js     # Student UI logic, geolocation, webcam, and Chart.js stats
│   │   └── dashboard.html       # Student client workspace view
│   ├── teacher/
│   │   ├── js/
│   │   │   └── dashboard.js     # Teacher session logic, map controls, chart integrations
│   │   └── dashboard.html       # Teacher control panel view
│   ├── admin/
│   │   ├── js/
│   │   │   └── dashboard.js     # Admin control panel logic and analytics
│   │   └── dashboard.html       # Admin workspace view
│   ├── index.html               # General portal landing page
│   ├── login.html               # Student/Teacher login page
│   ├── admin-login.html         # Dedicated Admin login portal
│   ├── forgot-password.html     # Initiate OTP based password recovery
│   ├── verify-otp.html          # Validate OTP step
│   ├── reset-password.html      # Create new password step
│   └── tailwind.config.js       # Tailwind configuration file
└── docs/
    └── images/
        └── banner.png           # Banner asset image
```

---

## 🔗 API Overview

### 🔐 Authentication & Profile Endpoints (`/api/auth`)
| Method | Endpoint | Access | Description | Payload Example |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/register` | Public | Registers student/teacher credentials | `{ "fullName": "Jane Doe", "email": "jane@school.edu", "password": "secure123", "role": "student" }` |
| `POST` | `/login` | Public | Authenticates credentials, returns JWT token | `{ "email": "jane@school.edu", "password": "secure123", "role": "student" }` |
| `POST` | `/enroll-face` | Student | Sends face photo to AI microservice to save 128-d vector | `{ "image": "data:image/jpeg;base64,..." }` |
| `POST` | `/forgot-password` | Public | Generates and sends OTP to email | `{ "email": "jane@school.edu" }` |
| `POST` | `/verify-otp` | Public | Validates the OTP for password recovery | `{ "email": "jane@school.edu", "otp": "123456" }` |
| `POST` | `/reset-password` | Public | Resets password after OTP verification | `{ "email": "jane@school.edu", "otp": "123456", "newPassword": "new123" }` |

### 👑 Admin Endpoints (`/api/admin`)
| Method | Endpoint | Access | Description | Payload Example |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/login` | Public | Admin login | `{ "email": "admin@school.edu", "password": "admin" }` |
| `GET` | `/analytics` | Admin | Fetch system-wide statistics | `N/A` |
| `POST` | `/students` | Admin | Create a new student | `{ "fullName": "John Doe", "email": "john@school.edu", "password": "pass", "department": "CS" }` |
| `POST` | `/announcements` | Admin | Send email broadcasts | `{ "target": "students", "type": "Alert", "title": "Holiday", "message": "..." }` |
| `PUT` | `/settings` | Admin | Update system configurations | `{ "defaultGeofenceRadius": 50 }` |

### 🛰️ Attendance Routing (`/api/attendance`)
| Method | Endpoint | Access | Description | Payload Example |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/validate-location` | Student | Performs initial GPS validation check against target session | `{ "latitude": 21.1458, "longitude": 79.0882, "sessionId": "60a4f5..." }` |
| `POST` | `/mark` | Student | Verifies face photo and marks attendance if coordinates match | `{ "sessionId": "60a4f5...", "latitude": 21.1458, "longitude": 79.0882, "image": "data:image/jpeg;base64,..." }` |

### 👩‍🏫 Teacher Operations (`/api/teacher`)
| Method | Endpoint | Access | Description | Payload Example |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/start-session` | Teacher | Spawns a geofenced attendance session | `{ "subject": "Calculus II", "latitude": 21.1458, "longitude": 79.0882, "radius": 45, "duration": 60 }` |
| `POST` | `/end-session` | Teacher | Instantly expires active session | `N/A` |
| `POST` | `/manual-mark` | Teacher | Explicit override to mark student present | `{ "studentId": "60b8c...", "sessionId": "60a4f5...", "subject": "Calculus II" }` |

### 🤖 Python AI Microservice Endpoints (Port `8000`)
*No authorization wrapper (Internal network proxy validation only)*
- `POST /register`: Accepts Base64 image payload $\rightarrow$ outputs `{"success": true, "encoding": [...]}` (128-d float array).
- `POST /verify`: Accepts base64 image and a `stored_encoding` array $\rightarrow$ calculates Cosine Distance $\rightarrow$ outputs `{"success": true, "match": true/false, "distance": float, "confidence": float}`.

---

## 📊 Database Schema Overview

```mermaid
erDiagram
    USER {
        ObjectId id PK
        String fullName
        String email
        String password
        String role
        Array_Float faceData
        String phone
        String department
        String semester
        String profileImage
    }
    ATTENDANCE_SESSION {
        ObjectId id PK
        ObjectId teacher FK
        String subject
        Float latitude
        Float longitude
        Int radius
        Date startTime
        Date endTime
        Boolean isActive
    }
    ATTENDANCE {
        ObjectId id PK
        ObjectId user FK
        ObjectId session FK
        String subject
        String status
        String method
        Float location_lat
        Float location_lng
        Float confidenceScore
    }
    USER ||--o{ ATTENDANCE_SESSION : "starts"
    USER ||--o{ ATTENDANCE : "has"
    ATTENDANCE_SESSION ||--o{ ATTENDANCE : "contains"
```

---

## 🚀 Installation & Setup Guide

### Prerequisites
- **Node.js** (v16.0.0 or higher)
- **MongoDB** (Local Community Edition or Atlas cluster link)
- **Python** (v3.8.0 up to v3.11.0, recommended 3.9/3.10)
- **Git**
- **Webcam** (for client testing)

---

### Step 1: Clone the Repository
```bash
git clone https://github.com/saquib-17/smart-ai.git
cd smart-ai
```

---

### Step 2: Set Up Python AI Microservice
Create a virtual environment inside the Python service directory to avoid package version conflicts:
```bash
cd backend/python_service
python -m venv .venv

# Activate Virtual Environment
# For Windows (PowerShell):
.venv\Scripts\Activate.ps1
# For macOS/Linux:
source .venv/bin/activate

# Install Dependencies
pip install -r requirements.txt

# Start the FastAPI Server
python api.py
```
*Note: On its first run, DeepFace will automatically download the Facenet weight models (around 90MB) and Retinaface detection weights to your local computer directory (`~/.deepface/weights/`). Ensure you have an active internet connection.*

---

### Step 3: Set Up the Node.js Backend
Open a new terminal window:
```bash
cd backend
npm install
```

Create a `.env` file in the root of the `backend/` directory:
```env
PORT=5000
NODE_ENV=development

# MongoDB Connection String
MONGO_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/smartAi?retryWrites=true&w=majority

# Secret Token configurations
JWT_SECRET=your_super_complex_jwt_secret_token_phrase
JWT_EXPIRE=30d

# Mail Configurations (Optional for welcome notifications)
EMAIL_SERVICE=gmail
EMAIL_USERNAME=your-email@gmail.com
EMAIL_PASSWORD=your-app-specific-passcode
EMAIL_FROM=your-email@gmail.com
```

Start the Node backend using Nodemon:
```bash
npm start
```

---

### Step 4: Setup and Build the Frontend UI
Open a third terminal window:
```bash
cd frontend
npm install

# Rebuild Tailwind CSS styles
npm run build:css

# (Optional) For live tailwind class monitoring and auto-compilation during development:
npm run watch:css
```
You can serve the static frontend using `lite-server` or simply open the client in your browser. Note that since Express serves the files statically, you can view the system running directly at `http://localhost:5000`.

---

## 🧪 Project Demo & Testing Flow

To test the biometric + geofencing workflow locally:

1. **User Enrollment**:
   - Access `http://localhost:5000/login.html` and register as a **Student** (e.g., Alice).
   - Log in. Navigate to **Profile Settings**.
   - Under *Face Enrollment*, turn on your web camera and click **Register Face**. The system will send the frame to the FastAPI server and save the 128-d FaceNet features in MongoDB. The badge will change to **Enrolled ✔**.

2. **Teacher Class Start**:
   - Register and login as a **Teacher** (e.g., Prof. Smith).
   - Go to the Dashboard. Tap **Calibrate Coordinates** to save your laptop's current GPS location, or enter custom mock coordinates.
   - Enter a subject name, e.g., "AI Systems", choose the radius (e.g., 40 meters), duration, and click **Start Attendance Session**.

3. **Student Check-In (Location Verification)**:
   - Return to Alice’s Student Portal. Select "AI Systems (Live)" from the active sessions list.
   - Click **Verify Geofence**. The system calculates the distance between Alice's GPS coordinate and the teacher's location.
   - If Alice is within the allowed bounds, the location card flashes green: **Verified inside classroom**. The *Scan Face* button becomes enabled.

4. **Biometric Verification**:
   - Click **Scan Face**. The system activates the webcam modal.
   - Click **Analyze Face**.
   - The camera sends the image Base64 to `/api/attendance/mark`. The server pulls Alice's stored FaceNet vector from MongoDB and sends it along with the live frame to Python FastAPI.
   - FastAPI compares both, confirms the match (distance <= 0.40), and returns success.
   - Alice’s attendance is registered instantly in MongoDB, updating her dashboard counts.

---

## 🎨 Screenshots Section

| Dashboard View | Biometric Enrollment |
| :---: | :---: |
| ![Student Dashboard](https://raw.githubusercontent.com/saquib-17/smart-ai/main/docs/images/readme_placeholders/student_dash.png) *Real-time analytics graphs, charts, and check-in panels.* | ![Face Enrollment](https://raw.githubusercontent.com/saquib-17/smart-ai/main/docs/images/readme_placeholders/face_enroll.png) *Secure live camera feed capture mapping face vectors.* |

| Teacher Controls | Geofencing Status |
| :---: | :---: |
| ![Teacher Dashboard](https://raw.githubusercontent.com/saquib-17/smart-ai/main/docs/images/readme_placeholders/teacher_dash.png) *Calibrate GPS coordinates, track live arrivals, and override attendance.* | ![GPS Check](https://raw.githubusercontent.com/saquib-17/smart-ai/main/docs/images/readme_placeholders/gps_check.png) *Real-time location proximity calculations with validation status.* |

*(Note: Create a `docs/images/readme_placeholders/` directory and place your actual system screenshots there to link them directly in your repository).*

---

## 🛠️ Challenges Faced & Solutions

1. **GPS Indoor Inaccuracies**:
   - *Challenge*: Web-based geolocation signals are occasionally inaccurate indoors, showing a drift error of 10-25 meters.
   - *Solution*: Implemented a customizable geofence radius input parameter for teachers (ranging from 10m to 150m) and introduced a soft 5-meter boundary tolerance in backend checks to accommodate signal variance.

2. **Base64 Payload Size Restrictions**:
   - *Challenge*: High-resolution camera frames converted to Base64 strings exceeded Express's default JSON payload parser limit of 1MB, raising `PayloadTooLargeError`.
   - *Solution*: Expanded Express JSON limits in `server.js` using `express.json({ limit: '10mb' })` and `express.urlencoded({ extended: true, limit: '10mb' })`.

3. **C++ Compiler Dependency on Windows**:
   - *Challenge*: Installing OpenCV and DeepFace on Windows environments often raises compilation errors related to CMake or Visual Studio C++ build tools.
   - *Solution*: Provided detailed instructions specifying pre-compiled binary requirements (`opencv-python` wheel packages) and setup within isolated Python virtual environments.

---

## 📈 Learning Outcomes

- **Microservice Integration**: Gained hands-on experience routing data between Node.js (REST server) and Python (high-performance FastAPI AI engine) via REST proxies.
- **Biometric Processing**: Developed deep understanding of Face Embedding spaces, cosine similarity math, face alignment, and model constraints.
- **Geographic Calculations**: Implemented client-side HTML5 Geolocation API, understood location precision limits, and coded spherical geometry math (Haversine formula).
- **Relational Representation in NoSQL**: Designed inter-linked schemas in MongoDB to manage live sessions, historical logs, and student security variables efficiently.

---

## 🚀 Future Enhancements

- [ ] **Liveness Detection**: Add anti-spoofing algorithms (checking eye-blinking or head movement vectors) to prevent students from holding up photos to bypass verification.
- [ ] **Hardware Bluetooth Beacons**: Integrate physical BLE Beacons in classrooms for micro-positioning accuracy, complementing GPS signals.
- [ ] **Parent Alert Email Integrations**: Set up cron jobs to automatically email attendance warnings or summaries to parents/guardians.
- [ ] **Native Mobile Application**: Build a lightweight React Native application to handle background GPS tracking and device-level secure face scans.

---

## 📄 License

Distributed under the ISC License. See `LICENSE` inside the repository for details.

---

**Built with 💻 and ❤️ by the Smart AI Team.**
