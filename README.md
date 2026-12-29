# Clinic Management Backend API

A RESTful backend API for a clinic where patients can manage their health profile, request doctor appointments, and upload medical reports, while doctors can manage appointment requests and access patient information **only** when they have an `ACCEPTED` or `COMPLETED` appointment.

Built with **Node.js 20+**, **Express.js**, **MySQL 8.0+**, and **Multer**.

---

## Features

- **Authentication & Authorization**: Register as `PATIENT` or `DOCTOR` (doctors must provide a `specialization`), login with `bcryptjs` password hashing and JWT Bearer tokens.
- **Doctors Directory**: Search doctors by `specialization` (case-insensitive partial match) with pagination.
- **Patient Health Profiles**: Patients view/update their `date_of_birth`, `blood_group`, and `allergies`. Doctors can view a patient's profile **only** if they have an `ACCEPTED` or `COMPLETED` appointment with that patient.
- **Appointments Workflow**:
  - Patients request appointments with a future `appointment_date` and `reason` (initial status: `REQUESTED`).
  - Authenticated users list their own appointments (with optional `status` filter and pagination).
  - Only the assigned doctor can transition statuses:
    - `REQUESTED` → `ACCEPTED` or `REJECTED`
    - `ACCEPTED` → `COMPLETED` (**requires at least one doctor note**)
  - Patients cannot update appointment statuses.
- **Resilient Email Notifications**:
  - Sends email via Nodemailer when a new appointment is requested (to doctor), accepted (to patient), or rejected (to patient).
  - Email failures never roll back or fail a successful appointment creation or status update.
  - When `SMTP_HOST` is empty, emails are logged to the console for convenient local development.
- **Medical Reports (Multer)**:
  - Upload **one report at a time** with a required `title`.
  - Strictly accepts **PDF, JPG/JPEG, and PNG** only; maximum **5 MB**.
  - Stored with randomized UUID filenames and path-traversal protection.
  - List, download (owner patient or authorized doctor), and delete (owner patient only, removes both DB record and file from disk).
- **Doctor Notes**:
  - Only the assigned doctor can add notes to `ACCEPTED` or `COMPLETED` appointments.
  - Both the patient and assigned doctor can read notes.
  - Patients cannot edit or delete doctor notes.
  - Appointments can only be marked `COMPLETED` once at least one doctor note exists.
- **Documentation & Tooling**:
  - Interactive Swagger UI at `/api-docs` powered by `swagger.yaml`.
  - Ready-to-import `postman_collection.json` (auto-saves tokens and IDs).
  - One-click Docker deployment (`Dockerfile` + `docker-compose.yml`).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js 20+ |
| Framework | Express.js |
| Database | MySQL 8.0+ (`mysql2/promise`) |
| File Uploads | Multer |
| Authentication | JWT (`jsonwebtoken`) + `bcryptjs` |
| Validation | Joi |
| Email | Nodemailer |
| Docs | Swagger (`swagger.yaml` + `swagger-ui-express`), Postman v2.1 |
| Security | Helmet, CORS, Express Rate Limit |

---

## Project Structure

```text
├── database/
│   └── schema.sql            # MySQL schema export (tables, FKs, indexes)
├── scripts/
│   └── init-db.js            # Helper script to apply database/schema.sql
├── src/
│   ├── config/
│   │   ├── db.js             # MySQL connection pool
│   │   └── env.js            # Environment config & validation
│   ├── controllers/          # Request handlers (auth, doctor, patient, appointment, report, note)
│   ├── middleware/           # auth, validate, upload (Multer), errorHandler
│   ├── routes/               # Express route modules
│   ├── services/             # access.service.js, email.service.js
│   ├── utils/                # asyncHandler, apiResponse (AppError)
│   ├── validators/           # Joi validation schemas
│   ├── app.js                # Express app setup
│   └── server.js             # Server entry point with graceful shutdown
├── tests/
│   └── api.test.js           # Automated tests (Node built-in test runner)
├── uploads/                  # Uploaded report files (.gitkeep tracked)
├── .env.example              # Environment variable template
├── Dockerfile                # Production container image
├── docker-compose.yml        # One-click API + MySQL deployment
├── postman_collection.json   # Postman v2.1 collection
├── swagger.yaml              # OpenAPI 3.0.3 specification
└── README.md
```

---

## Prerequisites

- **Node.js** `>= 20.0.0`
- **MySQL** `8.0+` (or **Docker Desktop** for one-click deployment)

---

## Setup & Installation (Local)

### 1. Clone and install dependencies

```bash
git clone <your-repo-url>
cd clinic-management-api
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and update the values:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Required settings in `.env`:

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=clinic_management
JWT_SECRET=your_strong_random_secret_at_least_32_chars
```

Generate a strong `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Initialize the MySQL database

Option A — Using the helper script:

```bash
npm run db:init
```

Option B — Using the MySQL CLI directly:

```bash
mysql -u root -p < database/schema.sql
```

### 4. Run the server

```bash
# Development (auto-reloads with Node --watch)
npm run dev

# Production
npm start
```

The API will be available at:
- Base URL: `http://localhost:3000`
- Health Check: `http://localhost:3000/health`
- Swagger UI: `http://localhost:3000/api-docs`

---

## One-Click Deployment with Docker (Optional Extra)

Start both MySQL 8.0 and the Node.js API (schema is imported automatically on first run):

```bash
docker compose up --build -d
```

Check health:

```bash
curl http://localhost:3000/health
```

Stop and clean up:

```bash
docker compose down
```

---

## Running Tests

```bash
npm test
```

The test suite uses Node.js 20's built-in test runner (`node:test`) to verify authentication, role-based access control, appointment transitions, doctor-note completion rules, email-failure resilience, and Multer file upload validation.

---

## API Endpoints Overview

### Health
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | API health check |

### Authentication
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register as `PATIENT` or `DOCTOR` (`specialization` required for doctors) |
| `POST` | `/api/auth/login` | Public | Login and receive JWT token |
| `GET` | `/api/auth/me` | Authenticated | Retrieve current user details |

### Doctors
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/doctors?specialization=...` | Authenticated | Search doctors by specialization (paginated) |

### Patients
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/patients/me` | `PATIENT` | View own health profile |
| `PUT` / `PATCH` | `/api/patients/me` | `PATIENT` | Update `date_of_birth`, `blood_group`, `allergies` |
| `GET` | `/api/patients/:patientId` | `DOCTOR` | View patient profile (only with `ACCEPTED`/`COMPLETED` appointment) |

### Appointments
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/appointments` | `PATIENT` | Request appointment (triggers doctor email notification) |
| `GET` | `/api/appointments` | Authenticated | List own appointments (`?status=...&page=1&limit=20`) |
| `GET` | `/api/appointments/:id` | Owner / Assigned Doctor | Get single appointment details |
| `PATCH` | `/api/appointments/:id/status` | Assigned `DOCTOR` | Update status (`ACCEPTED`, `REJECTED`, `COMPLETED`) |

### Doctor Notes
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/appointments/:appointmentId/notes` | Assigned `DOCTOR` | Add note to `ACCEPTED` or `COMPLETED` appointment |
| `GET` | `/api/appointments/:appointmentId/notes` | Patient / Assigned Doctor | Read notes for an appointment |

### Medical Reports
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/reports` | `PATIENT` | Upload single report (`file` + `title`; PDF/JPG/PNG, max 5 MB) |
| `GET` | `/api/reports` | `PATIENT` | List own reports |
| `GET` | `/api/reports/patient/:patientId` | `DOCTOR` | List patient reports (only with `ACCEPTED`/`COMPLETED` appointment) |
| `GET` | `/api/reports/:id/download` | Owner / Authorized Doctor | Download report file |
| `DELETE` | `/api/reports/:id` | Owner `PATIENT` | Delete report record and stored file |

---

## API Documentation

- **OpenAPI Spec**: [`swagger.yaml`](./swagger.yaml) (also served interactively at `http://localhost:3000/api-docs`)
- **Postman Collection**: Import [`postman_collection.json`](./postman_collection.json) into Postman. Collection variables automatically capture `doctorToken`, `patientToken`, `doctorId`, `patientId`, `appointmentId`, and `reportId` as you run requests.

---

## Security Highlights

- Passwords hashed with `bcryptjs` (10 salt rounds).
- Parameterized SQL queries across all MySQL operations (SQL injection protection).
- JWT authentication and strict role/ownership authorization middleware on every protected route.
- Rate limiting on `/api/auth/register` and `/api/auth/login`.
- Helmet security headers and configurable CORS.
- File upload hardening: MIME type **and** extension allowlist (PDF, JPG/JPEG, PNG), 5 MB size cap, single file only, randomized UUID filenames, path traversal checks.
- Global error handler suppresses internal stack traces in production.
