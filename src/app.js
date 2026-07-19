import express  from "express";
import authRouter from "./routes/auth.routes.js";
import cookieParser from "cookie-parser";
import cors from 'cors'
import interviewRouter from "./routes/interview.routes.js";

const app =express()

app.use(express.json())
app.use(cookieParser())
const allowedOrigins = [
  "http://localhost:5173",
  process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
    origin: function (origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
            return callback(null, true);
        }
        return callback(null, false);
    },
    credentials: true
}));


app.get('/',(req,res)=>{
    res.send('hello')
})

app.use('/api/auth',authRouter)
app.use('/api/interview',interviewRouter)

// Global error handling middleware
app.use((err, req, res, next) => {
    console.error("Unhandled Error:", err);
    res.status(500).json({
        success: false,
        message: "Internal Server Error",
        error: err.message,
        stack: err.stack
    });
});

export default app;