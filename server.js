
require("dotenv").config();

const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const db = require("./db");

const app = express();
const PORT = process.env.PORT || 8000;

// ========================================
// 1. CHECK ENVIRONMENT VARIABLES
// ========================================

if (!process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET is missing from .env");
}

// ========================================
// 2. SECURITY CONFIGURATION
// ========================================

app.disable("x-powered-by");

if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}

app.use(helmet({
    contentSecurityPolicy: false
}));

// ========================================
// 3. REQUEST BODY CONFIGURATION
// ========================================

app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: false }));

// ========================================
// 4. SESSION CONFIGURATION
// ========================================

app.use(session({
    name: "kigali.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 30 * 60 * 1000
    }
}));

// ========================================
// 5. FRONTEND FILES
// ========================================

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use(express.static(path.join(__dirname, "public")));

app.get("/admin", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "admin.html"));
});

// ========================================
// 6. RATE LIMITING
// ========================================

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        message: "Too many login attempts. Try again later."
    }
});

// ========================================
// 7. AUTHENTICATION MIDDLEWARE
// ========================================

function requireAdmin(req, res, next) {
    if (!req.session.admin) {
        return res.status(401).json({
            message: "Administrator login required."
        });
    }

    next();
}

function requireUser(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    next();
}

// ========================================
// 8. VALIDATION FUNCTIONS
// ========================================

function validateLeader(data) {
    const { names, email, responsibility } = data;

    if (
        typeof names !== "string" ||
        typeof email !== "string" ||
        typeof responsibility !== "string" ||
        !names.trim() ||
        !email.trim() ||
        !responsibility.trim()
    ) {
        return "All fields are required.";
    }

    if (
        names.trim().length > 150 ||
        email.trim().length > 150 ||
        responsibility.trim().length > 150
    ) {
        return "One or more fields are too long.";
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email.trim())) {
        return "Invalid email address.";
    }

    return null;
}

// ========================================
// 9. SERVER STATUS
// ========================================

app.get("/api/status", async (req, res) => {
    try {
        await db.query("SELECT 1");

        res.json({
            server: "running",
            database: "connected",
            message: "Kigali Innovation is running successfully."
        });

    } catch (error) {
        console.error("Status error:", error.message);

        res.status(500).json({
            server: "running",
            database: "disconnected",
            message: "Database connection failed."
        });
    }
});

// ========================================
// 10. ADMINISTRATOR SIGNUP
// ========================================

app.post("/api/signup", async (req, res) => {
    try {
        const {
            fullName,
            username,
            email,
            password,
            signupKey
        } = req.body || {};

        if (
            typeof fullName !== "string" ||
            typeof username !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string" ||
            typeof signupKey !== "string" ||
            !fullName.trim() ||
            !username.trim() ||
            !email.trim() ||
            !password ||
            !signupKey
        ) {
            return res.status(400).json({
                message: "Please fill in all fields."
            });
        }

        if (!process.env.SIGNUP_KEY ||
            signupKey !== process.env.SIGNUP_KEY) {
            return res.status(403).json({
                message: "Invalid registration key."
            });
        }

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailPattern.test(email.trim())) {
            return res.status(400).json({
                message: "Invalid email address."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters."
            });
        }

        const [existing] = await db.execute(
            "SELECT id FROM admins WHERE username = ? OR email = ?",
            [username.trim(), email.trim().toLowerCase()]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                message: "Username or email already exists."
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        await db.execute(
            `INSERT INTO admins
            (full_name, username, email, password)
            VALUES (?, ?, ?, ?)`,
            [
                fullName.trim(),
                username.trim(),
                email.trim().toLowerCase(),
                hashedPassword
            ]
        );

        res.status(201).json({
            message: "Administrator account created successfully."
        });

    } catch (error) {
        console.error("Admin signup error:", error);

        res.status(500).json({
            message: "Administrator registration failed."
        });
    }
});

// ========================================
// 11. ADMINISTRATOR LOGIN
// ========================================

app.post("/api/admin/login", loginLimiter, async (req, res) => {
    try {
        const { username, password } = req.body || {};

        if (
            typeof username !== "string" ||
            typeof password !== "string" ||
            !username.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Enter your username and password."
            });
        }

        const [admins] = await db.execute(
            `SELECT id, full_name, username, email, password
             FROM admins
             WHERE username = ? OR email = ?
             LIMIT 1`,
            [
                username.trim(),
                username.trim().toLowerCase()
            ]
        );

        if (admins.length === 0) {
            return res.status(401).json({
                message: "Invalid username or password."
            });
        }

        const admin = admins[0];

        const validPassword = await bcrypt.compare(
            password,
            admin.password
        );

        if (!validPassword) {
            return res.status(401).json({
                message: "Invalid username or password."
            });
        }

        req.session.regenerate((error) => {
            if (error) {
                console.error("Admin session error:", error);

                return res.status(500).json({
                    message: "Unable to create session."
                });
            }

            req.session.admin = {
                id: admin.id,
                username: admin.username,
                fullName: admin.full_name
            };

            req.session.save((saveError) => {
                if (saveError) {
                    console.error(saveError);

                    return res.status(500).json({
                        message: "Unable to save session."
                    });
                }

                res.json({
                    message: "Administrator login successful.",
                    admin: req.session.admin
                });
            });
        });

    } catch (error) {
        console.error("Admin login error:", error);

        res.status(500).json({
            message: "Administrator login failed."
        });
    }
});

// ========================================
// 12. ADMIN AUTHENTICATION CHECK
// ========================================

app.get("/api/auth", requireAdmin, (req, res) => {
    res.json({
        authenticated: true,
        admin: req.session.admin
    });
});

// ========================================

app.post("/api/register", async (req, res) => {
    try {
        const {
            name,
            full_name,
            email,
            password,
            phone
        } = req.body || {};

        const fullName = full_name || name;

        if (
            typeof fullName !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string" ||
            !fullName.trim() ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Please fill in all required fields."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters."
            });
        }

        const emailAddress = email.trim().toLowerCase();
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailPattern.test(emailAddress)) {
            return res.status(400).json({
                message: "Please enter a valid email."
            });
        }

        if (fullName.trim().length > 150) {
            return res.status(400).json({
                message: "Full name is too long."
            });
        }

        const [existing] = await db.execute(
            "SELECT user_id FROM users WHERE email = ?",
            [emailAddress]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                message: "This email is already registered."
            });
        }

        // Find the Student role
        const [roles] = await db.execute(
            "SELECT role_id FROM roles WHERE role_name = ? LIMIT 1",
            ["Student"]
        );

        if (roles.length === 0) {
            return res.status(500).json({
                message: "Student role was not found in the database."
            });
        }

        const roleId = roles[0].role_id;

        // Encrypt password
        const hashedPassword = await bcrypt.hash(password, 12);

        // Save user in MySQL
        const [result] = await db.execute(
            `INSERT INTO users
            (role_id, full_name, email, password, phone)
            VALUES (?, ?, ?, ?, ?)`,
            [
                roleId,
                fullName.trim(),
                emailAddress,
                hashedPassword,
                typeof phone === "string" && phone.trim()
                    ? phone.trim()
                    : null
            ]
        );

        console.log("New user registered:", result.insertId);

        return res.status(201).json({
            success: true,
            message: "Registration successful!",
            userId: result.insertId
        });

    } catch (error) {
        console.error("Registration error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "This email is already registered."
            });
        }

        return res.status(500).json({
            message: "Registration failed. Please try again."
        });
    }
});

// ========================================

app.post("/api/login", loginLimiter, async (req, res) => {
    try {
        const { email, password } = req.body || {};

        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Enter your email and password."
            });
        }

        const [users] = await db.execute(
            `SELECT user_id, full_name, email, password
             FROM users
             WHERE email = ?
             LIMIT 1`,
            [email.trim().toLowerCase()]
        );

        if (users.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const user = users[0];

        const validPassword = await bcrypt.compare(
            password,
            user.password
        );

        if (!validPassword) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        req.session.regenerate((error) => {
            if (error) {
                return res.status(500).json({
                    message: "Unable to create session."
                });
            }

            req.session.user = {
                id: user.user_id,
                name: user.full_name,
                email: user.email
            };

            req.session.save((saveError) => {
                if (saveError) {
                    return res.status(500).json({
                        message: "Unable to save session."
                    });
                }

                res.json({
                    success: true,
                    message: "Login successful.",
                    user: req.session.user
                });
            });
        });

    } catch (error) {
        console.error("User login error:", error);

        res.status(500).json({
            message: "Login failed."
        });
    }
});


// ========================================
// 15. USER AUTHENTICATION CHECK
// ========================================

app.get("/api/user/auth", requireUser, (req, res) => {
    res.json({
        authenticated: true,
        user: req.session.user
    });
});

// ========================================
// 16. LOGOUT
// ========================================

app.post("/api/logout", (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            console.error("Logout error:", error);

            return res.status(500).json({
                message: "Unable to log out."
            });
        }

        res.clearCookie("kigali.sid");

        res.json({
            message: "Logged out successfully."
        });
    });
});

// ========================================
// 17. GET ALL LEADERS
// ========================================

app.get("/api/leaders", requireAdmin, async (req, res) => {
    try {
        const [leaders] = await db.query(
            `SELECT id, names, email, responsibility
             FROM leaders
             ORDER BY id DESC`
        );

        res.json(leaders);

    } catch (error) {
        console.error("Get leaders error:", error);

        res.status(500).json({
            message: "Unable to retrieve leaders."
        });
    }
});

// ========================================
// 18. ADD LEADER
// ========================================

app.post("/api/leaders", requireAdmin, async (req, res) => {
    try {
        const validationError = validateLeader(req.body || {});

        if (validationError) {
            return res.status(400).json({
                message: validationError
            });
        }

        const { names, email, responsibility } = req.body;

        const [result] = await db.execute(
            `INSERT INTO leaders
            (names, email, responsibility)
            VALUES (?, ?, ?)`,
            [
                names.trim(),
                email.trim().toLowerCase(),
                responsibility.trim()
            ]
        );

        res.status(201).json({
            message: "Leader added successfully.",
            id: result.insertId
        });

    } catch (error) {
        console.error("Add leader error:", error);

        res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
            message: error.code === "ER_DUP_ENTRY"
                ? "This email already exists."
                : "Unable to add leader."
        });
    }
});

// ========================================
// 19. UPDATE LEADER
// ========================================

app.put("/api/leaders/:id", requireAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                message: "Invalid leader ID."
            });
        }

        const validationError = validateLeader(req.body || {});

        if (validationError) {
            return res.status(400).json({
                message: validationError
            });
        }

        const { names, email, responsibility } = req.body;

        const [result] = await db.execute(
            `UPDATE leaders
             SET names = ?, email = ?, responsibility = ?
             WHERE id = ?`,
            [
                names.trim(),
                email.trim().toLowerCase(),
                responsibility.trim(),
                id
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Leader not found."
            });
        }

        res.json({
            message: "Leader updated successfully."
        });

    } catch (error) {
        console.error("Update leader error:", error);

        res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
            message: error.code === "ER_DUP_ENTRY"
                ? "Email already exists."
                : "Unable to update leader."
        });
    }
});

// ========================================
// 20. DELETE LEADER
// ========================================

app.delete("/api/leaders/:id", requireAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                message: "Invalid leader ID."
            });
        }

        const [result] = await db.execute(
            "DELETE FROM leaders WHERE id = ?",
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Leader not found."
            });
        }

        res.json({
            message: "Leader deleted successfully."
        });

    } catch (error) {
        console.error("Delete leader error:", error);

        res.status(500).json({
            message: "Unable to delete leader."
        });
    }
});

// ========================================
// 21. API NOT FOUND
// ========================================

app.use("/api", (req, res) => {
    res.status(404).json({
        message: "API endpoint not found."
    });
});

// ========================================
// 22. GENERAL ERROR HANDLER
// ========================================

app.use((error, req, res, next) => {
    console.error("Server error:", error);

    if (res.headersSent) {
        return next(error);
    }

    res.status(error.status || 500).json({
        message: "An unexpected server error occurred."
    });
});

// ========================================
// 23. START SERVER
// ========================================

async function startServer() {
    try {
        await db.query("SELECT 1");

        app.listen(PORT, () => {
            console.log("------------------------------------");
            console.log("KIGALI INNOVATION");
            console.log("Server: RUNNING");
            console.log("Database: CONNECTED");
            console.log(`Website: http://localhost:${PORT}`);
            console.log(`API: http://localhost:${PORT}/api/status`);
            console.log("------------------------------------");
        });

    } catch (error) {
        console.error("Database connection failed:");
        console.error(error.message);

        process.exit(1);
    }
}

startServer();
