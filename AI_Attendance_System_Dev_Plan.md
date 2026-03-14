# 🧠 AI-Based Smart Attendance System — Development Plan

> **Project**: AI-Based Smart Attendance System  
> **Stack**: HTML5 + CSS3 + Tailwind CSS + Vanilla JS (Frontend) | Node.js + Express.js + MongoDB (Backend) | face-api.js + Geolocation API (AI Module)  
> **Architecture**: Client-Server | REST API | JWT Auth | MongoDB

---

## 📁 Project Folder Structure

```
AI-ATTENDANCE SYSTEM PROJECT/
│
├── frontend/
│   ├── index.html                  ← Landing page
│   ├── login.html                  ← Login page
│   ├── register.html               ← Registration page
│   │
│   ├── student/
│   │   ├── dashboard.html          ← Student home
│   │   ├── mark-attendance.html    ← Face capture + GPS verification
│   │   ├── history.html            ← Past attendance records
│   │   └── reports.html            ← Attendance percentage reports
│   │
│   ├── teacher/
│   │   ├── dashboard.html          ← Teacher home
│   │   ├── manage-classes.html     ← Create/edit/delete classes
│   │   └── live-attendance.html    ← Real-time attendance monitor
│   │
│   ├── admin/
│   │   ├── dashboard.html          ← Admin overview
│   │   ├── users.html              ← Manage all users
│   │   └── settings.html           ← AI threshold, geofence config
│   │
│   ├── js/
│   │   ├── auth.js                 ← Login/register/JWT logic
│   │   ├── student.js              ← Face capture + attendance flow
│   │   ├── teacher.js              ← Class/attendance management
│   │   ├── admin.js                ← Admin panel logic
│   │   └── utils.js                ← Shared helpers (API calls, alerts)
│   │
│   └── css/
│       └── style.css               ← Global styles (Tailwind + custom)
│
├── backend/
│   ├── server.js                   ← Entry point (Express app)
│   ├── config/
│   │   └── db.js                   ← MongoDB connection
│   ├── models/
│   │   ├── User.js                 ← User schema (student/teacher/admin)
│   │   ├── Class.js                ← Class schema
│   │   ├── Attendance.js           ← Attendance records schema
│   │   └── FaceEmbedding.js        ← Encrypted face vector schema
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── studentRoutes.js
│   │   ├── teacherRoutes.js
│   │   └── adminRoutes.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── studentController.js
│   │   ├── teacherController.js
│   │   └── adminController.js
│   ├── middleware/
│   │   ├── authMiddleware.js       ← JWT verification
│   │   └── roleMiddleware.js       ← Role-based access guard
│   └── utils/
│       ├── jwtHelper.js
│       └── encryptionHelper.js     ← Face embedding encryption
│
├── requirement.txt
├── frontend-structure.txt
├── backend-structure.txt
└── ReadMe.md
```

---

## 🗂️ Development Phases

---

### ✅ Phase 1 — Project Setup & Foundation
**Goal**: Set up both frontend and backend skeletons.

| Task | Details |
|------|---------|
| Initialize backend | `npm init`, install Express, Mongoose, bcrypt, jsonwebtoken, cors, dotenv |
| Set up MongoDB | Create Atlas cluster or local DB, add `config/db.js` |
| Create `server.js` | Express app with CORS, JSON middleware, route mounts |
| Set up frontend base | Import Tailwind CSS via CDN, create `style.css` base tokens |
| Create `utils.js` | Reusable API fetch wrapper, token storage helpers |

---

### 🔐 Phase 2 — Authentication System
**Goal**: Register, Login, JWT, and Role-Based Access.

#### Frontend Pages
| Page | Features |
|------|---------|
| `index.html` | Landing page — hero section, CTA buttons to Login/Register |
| `login.html` | Email + Password form, role selector, JWT token saved to localStorage |
| `register.html` | Name, email, password, role selection (student/teacher/admin) |

#### Backend (Auth Module)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/auth/register` | POST | Hash password with bcrypt, save user |
| `/api/auth/login` | POST | Validate credentials, return JWT |

#### `auth.js` Flow
```
Register → POST /api/auth/register → Store JWT → Redirect to dashboard
Login    → POST /api/auth/login    → Store JWT → Redirect by role
```

> [!IMPORTANT]
> JWT must include role (`student`/`teacher`/`admin`) in payload.  
> All protected routes must verify JWT via `authMiddleware.js`.

---

### 🎓 Phase 3 — Student Module
**Goal**: Face registration + GPS-verified attendance marking.

#### Frontend Pages
| Page | Features |
|------|---------|
| `student/dashboard.html` | Welcome card, attendance %, quick mark button |
| `student/mark-attendance.html` | Webcam feed, face detection overlay, GPS check, submit |
| `student/history.html` | Table of past attendance (date, class, status, confidence score) |
| `student/reports.html` | Charts showing attendance % per class |

#### Face Registration Flow (First Login)
```
1. Student logs in for the first time
2. Webcam opens via face-api.js
3. Face descriptor extracted (128-dim vector)
4. Vector encrypted and sent to POST /api/student/register-face
5. Stored in FaceEmbedding collection (NOT as raw image)
```

#### Attendance Marking Flow
```
1. Student opens mark-attendance.html
2. Browser requests GPS → verified against geofence radius
3. Webcam captures face → face-api.js extracts descriptor
4. Frontend POSTs { faceDescriptor, location } to /api/student/mark-attendance
5. Backend compares with stored embedding (Euclidean distance)
6. If confidence > threshold AND inside geofence → PRESENT recorded
7. Else → REJECTED with reason
```

#### Backend Endpoints (Student)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/student/register-face` | POST | Store encrypted face embedding |
| `/api/student/mark-attendance` | POST | Verify face + GPS, record attendance |
| `/api/student/history` | GET | Return attendance history for logged-in student |
| `/api/student/report` | GET | Return attendance % per class |

---

### 👨‍🏫 Phase 4 — Teacher Module
**Goal**: Class management and real-time attendance monitoring.

#### Frontend Pages
| Page | Features |
|------|---------|
| `teacher/dashboard.html` | Summary cards (total classes, today's attendance), quick links |
| `teacher/manage-classes.html` | Create class (name, subject, schedule, geofence coords), list/edit/delete |
| `teacher/live-attendance.html` | Real-time list of students who marked attendance in active session |

#### Backend Endpoints (Teacher)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/teacher/classes` | GET | List classes created by this teacher |
| `/api/teacher/classes` | POST | Create new class |
| `/api/teacher/classes/:id` | PUT | Edit class details |
| `/api/teacher/classes/:id` | DELETE | Delete class |
| `/api/teacher/attendance/live/:classId` | GET | Real-time attendance list |
| `/api/teacher/attendance/report/:classId` | GET | Full attendance report for a class |

---

### 🛡️ Phase 5 — Admin Module
**Goal**: Full system oversight, user management, and AI configuration.

#### Frontend Pages
| Page | Features |
|------|---------|
| `admin/dashboard.html` | System stats (users, attendance today, AI accuracy), charts |
| `admin/users.html` | List all users, search/filter, activate/deactivate, delete |
| `admin/settings.html` | Set AI confidence threshold, geofence radius, system toggles |

#### Backend Endpoints (Admin)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/admin/users` | GET | List all users |
| `/api/admin/users/:id` | DELETE | Remove user |
| `/api/admin/users/:id/status` | PATCH | Activate/deactivate user |
| `/api/admin/settings` | GET | Fetch current system settings |
| `/api/admin/settings` | PUT | Update threshold, geofence, etc. |
| `/api/admin/stats` | GET | AI performance stats, attendance summary |

---

### 📊 Phase 6 — Reports & Analytics
**Goal**: Visual reports for students, teachers, and admin.

| Feature | Description |
|---------|-------------|
| Attendance % per student | Calculated from attendance records |
| Per-class attendance report | For teacher view |
| AI confidence score tracking | Average, min, max per class |
| Absent streak alerts | Students with > N consecutive absences |
| Charts | Use Chart.js for visual graphs on dashboards |

---

### 🤖 Phase 7 — AI & Geolocation Integration

#### face-api.js Setup
```javascript
// Load models (in student.js)
await faceapi.nets.ssdMobilenetv1.loadFromUri('/models')
await faceapi.nets.faceLandmark68Net.loadFromUri('/models')
await faceapi.nets.faceRecognitionNet.loadFromUri('/models')

// Extract descriptor
const detection = await faceapi.detectSingleFace(videoEl)
  .withFaceLandmarks()
  .withFaceDescriptor()
const descriptor = detection.descriptor // Float32Array (128 values)
```

#### Geolocation Verification
```javascript
// In student.js
navigator.geolocation.getCurrentPosition((pos) => {
  const { latitude, longitude } = pos.coords
  // Send to backend with face descriptor
})
```

#### Backend Comparison (studentController.js)
```javascript
// Euclidean distance between two face descriptors
function faceDistance(d1, d2) {
  return Math.sqrt(d1.reduce((sum, v, i) => sum + (v - d2[i]) ** 2, 0))
}
// distance < threshold (e.g., 0.6) → MATCH
```

> [!TIP]
> Load face-api.js models from a `/models` folder in frontend or CDN. Recommended models: `ssd_mobilenetv1`, `face_landmark_68`, `face_recognition`.

---

## 🗃️ MongoDB Schemas

### User Schema
```javascript
{
  name: String,
  email: { type: String, unique: true },
  password: String,         // bcrypt hashed
  role: { type: String, enum: ['student', 'teacher', 'admin'] },
  isActive: { type: Boolean, default: true },
  createdAt: Date
}
```

### FaceEmbedding Schema
```javascript
{
  userId: ObjectId,         // ref: User
  descriptor: [Number],     // 128-dim encrypted vector
  createdAt: Date
}
```

### Class Schema
```javascript
{
  name: String,
  subject: String,
  teacherId: ObjectId,      // ref: User
  students: [ObjectId],     // enrolled student IDs
  schedule: String,
  geofence: {
    latitude: Number,
    longitude: Number,
    radius: Number           // meters
  },
  createdAt: Date
}
```

### Attendance Schema
```javascript
{
  studentId: ObjectId,      // ref: User
  classId: ObjectId,        // ref: Class
  date: Date,
  status: { type: String, enum: ['present', 'absent', 'rejected'] },
  confidenceScore: Number,  // AI face match score
  location: { latitude: Number, longitude: Number },
  createdAt: Date
}
```

---

## 🔒 Security Implementation

| Feature | Implementation |
|---------|---------------|
| Password Hashing | `bcrypt.hash(password, 10)` |
| JWT Token | Signed with secret, expires in 24h |
| Role Guard | `roleMiddleware.js` checks `req.user.role` |
| Face Data | Descriptor vectors encrypted before storing |
| No raw images | face-api.js extracts embeddings only, images never saved |

---

## 🎨 UI / UX Design Guidelines

- **Design Style**: Clean SaaS UI — dark sidebar + white content area
- **Color Palette**: Deep navy (`#0f172a`) + Electric blue (`#3b82f6`) + Accent green (`#22c55e`)
- **Typography**: `Inter` from Google Fonts
- **Icons**: Use [Heroicons](https://heroicons.com/) or [Lucide](https://lucide.dev/)
- **Charts**: [Chart.js](https://www.chartjs.org/) for attendance analytics
- **Responsive**: Mobile-first using Tailwind CSS breakpoints
- **Animations**: Subtle CSS transitions on cards, buttons, sidebar toggles

---

## 🗓️ Phase Timeline

| Phase | What to Build | Priority |
|-------|--------------|----------|
| **Phase 1** | Project setup, folder structure, DB connection | 🔴 Critical |
| **Phase 2** | Auth system (register, login, JWT, roles) | 🔴 Critical |
| **Phase 3** | Student module (face reg + attendance + history) | 🔴 Critical |
| **Phase 4** | Teacher module (classes + live attendance) | 🟠 High |
| **Phase 5** | Admin module (users + settings) | 🟠 High |
| **Phase 6** | Reports & Analytics (charts, % calc) | 🟡 Medium |
| **Phase 7** | AI fine-tuning, geofence polish, performance opt | 🟡 Medium |

---

## 🚀 Recommended Build Order (Page by Page)

1. `index.html` — Landing page
2. `login.html` + `register.html` + `auth.js` + Auth backend
3. `student/dashboard.html` + `student/mark-attendance.html` + face-api.js integration
4. `student/history.html` + `student/reports.html`
5. `teacher/dashboard.html` + `teacher/manage-classes.html`
6. `teacher/live-attendance.html`
7. `admin/dashboard.html` + `admin/users.html` + `admin/settings.html`
8. Final polish: charts, animations, responsiveness

---

> [!NOTE]
> **Starting Point**: Begin with Phase 1 (setup) → Phase 2 (auth). The auth system is the backbone everything else depends on. Once login/register works with JWT, all other modules can be built and tested independently.
