# 🚀 CodeXa - Full-Stack Competitive Programming & Interview Practice Platform

A full-stack, enterprise-grade coding practice platform built based on the provided MySQL database schema and page designs.


---

## 💻 Tech Stack

### Backend
- **Framework**: Spring Boot 4.x / Spring 6 (Java 25)
- **Security**: Spring Security 6 with stateless JWT Bearer token authentication & role-based access control (`ADMIN`, `STUDENT`)
- **Database / ORM**: Spring Data JPA & Hibernate with MySQL compatibility mode and full DDL matching the schema:
  - `users`
  - `problems`
  - `test_cases`
  - `submissions`
  - `submission_results`
  - `leaderboard_entries`
  - `contests`
  - `contest_problems`
  - `contest_participants`
- **Judge Engine**: Multi-language real-time code evaluation engine (executing JavaScript via Node.js 24, Java via JDK 25, Python, and C++) with input redirection, execution timing, memory measurement, output normalization, and hidden judge test case evaluation.

### Frontend
- **Framework**: React 18 + Vite
- **Styling**: Tailwind CSS + Custom Dark Theme 
- **Icons**: Lucide React
- **Routing**: React Router DOM v6 with protected Student and Admin routes
- **Networking**: Axios with JWT request interceptors and auto-token management

---

## 📱 Implemented Pages & Features

### 1. Public Pages
- **Home Page (`/`)**
- **Login Page (`/login`)**
- **Register Page (`/register`)**
 

### 2. Student Experience
- **User Dashboard (`/dashboard`)**
 - **Problem Catalog (`/problems`)**
 - **Problem Detail & Interactive IDE (`/problems/:id`)**
- **My Submissions (`/submissions`)**
- **Global Leaderboard (`/leaderboard`)**
  

### 4. Competitive Coding Contests System
- **Contest Catalog (`/contests`)**:
- **Contest Arena (`/contests/:id`)**:
 - **Contest Problem Workspace (`/problems/:id?)**
- **Admin Contest Management (`/admin/contests`)**
- **Admin Dashboard (`/admin`)**
- **Manage Problems (`/admin/problems`)**
 - **Create / Update Problem (`/admin/problems/new`, `/admin/problems/edit/:id`)**
- **Manage Test Cases (`/admin/problems/:id/test-cases`)**

---

## 🛠 Running the Project

### Start Backend
```bash
cd backend
./mvnw.cmd spring-boot:run
```

### Start Frontend
```bash
cd frontend
npm.cmd run dev
```

### Switching to MySQL (Optional)
To use a local MySQL 8.0 server:
1. Ensure MySQL is running on `localhost:3306` with database `codepractice`.
2. Activate the `mysql` profile:
```bash
./mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=mysql
```
