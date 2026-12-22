# FindIt — Campus Lost & Found Portal

A full-stack Campus Lost & Found Management System built with **HTML, CSS, Vanilla JavaScript**, **Node.js + Express.js**, and **MySQL (`mysql2`)**.

## Project Structure

```
FindIt/
├── public/                 # Frontend HTML, CSS, and Vanilla JS
│   ├── index.html          # Dashboard & live statistics
│   ├── browse.html         # Search & filter lost/found items
│   ├── report.html         # Report a lost or found item
│   ├── claims.html         # Submit & track ownership claims
│   ├── admin.html          # Admin verification, item status & audit trail
│   ├── login.html          # User sign in
│   ├── register.html       # Student registration
│   ├── style.css           # Editorial campus design system
│   └── script.js           # Shared API client, auth state & UI utilities
├── routes/
│   ├── auth.js             # /api/auth/*
│   ├── items.js            # /api/items/*
│   ├── claims.js           # /api/claims/*
│   └── admin.js            # /api/admin/*
├── middleware/
│   └── authMiddleware.js   # JWT verification & admin role guard
├── scripts/
│   └── createAdmin.js      # One-time CLI admin setup script
├── db.js                   # MySQL2 connection pool
├── server.js               # Express entry point
├── seed.sql                # Optional demonstration data
├── .env.example            # Environment variable template
└── package.json
```

## Setup Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and set your MySQL credentials for `findit_db`:
   ```env
   PORT=5000
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=your_mysql_password
   DB_NAME=findit_db
   DB_PORT=3306
   JWT_SECRET=your_secret_key
   ```

3. **Create an initial Admin account (recommended):**
   ```bash
   npm run create-admin
   ```

4. **(Optional) Load sample demonstration data:**
   Open `seed.sql` in **MySQL Workbench** and execute it against `findit_db`, or run:
   ```bash
   mysql -u root -p findit_db < seed.sql
   ```
   Demo accounts included in `seed.sql`:
   - **Admin:** `admin@campus.edu` / `Admin@123`
   - **Students:** `aarav.sharma@campus.edu`, `priya.nair@campus.edu`, `rohan.verma@campus.edu` / `Student@123`

5. **Start the server:**
   ```bash
   npm start
   ```
   Open [http://localhost:5000](http://localhost:5000) in your browser.
