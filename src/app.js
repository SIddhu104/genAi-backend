import express  from "express";
import authRouter from "./routes/auth.routes.js";
import cookieParser from "cookie-parser";
import cors from 'cors'
import interviewRouter from "./routes/interview.routes.js";
import { platformRouter, adminRouter } from "./routes/platform.routes.js";
import { stripeWebhook } from "./controller/billing.controller.js";
import notificationRouter from "./routes/notification.routes.js";

const app =express()

app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), stripeWebhook)
app.use(express.json())
app.use(cookieParser())
const allowedOrigins = [
    process.env.FRONTEND_URL,
  "http://localhost:5173"
].filter(Boolean);

app.use(cors({
    origin: function (origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin) || (process.env.ALLOW_VERCEL_PREVIEWS === "true" && origin.endsWith(".vercel.app"))) {
            return callback(null, true);
        }
        return callback(new Error("Origin is not allowed by CORS"));
    },
    credentials: true
}));


app.get('/',(req,res)=>{
    res.send('hello')
})

app.use('/api/auth',authRouter)
app.use('/api/interview',interviewRouter)
app.use('/api/platform',platformRouter)
app.use('/api/admin',adminRouter)
app.use('/api/notifications',notificationRouter)

// Global error handling middleware (avoid leaking stack traces or secrets).
app.use((err, req, res, next) => {
    console.error("Unhandled Error:", err.message);
    const status = err.message?.includes("Origin is not allowed by CORS") ? 403 : 500;
    res.status(status).json({
        success: false,
        message: status === 403 ? "This frontend origin is not allowed." : "Internal Server Error"
    });
});

export default app;
