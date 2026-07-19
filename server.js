import dns from 'dns'
dns.setServers(
    ['8.8.8.8','8.8.4.4']
)
import dotenv  from 'dotenv'
import app from './src/app.js'
import dbConnect from './src/config/db.js'


dotenv.config()
const port = process.env.PORT || 3000


app.listen(port, ()=>{
    console.log(`http://localhost:${port}/`)
   try {
    dbConnect();
} catch (error) {
    console.error("Database connection failed instantly:", error);
}
})