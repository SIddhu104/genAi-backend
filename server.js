import dns from "node:dns";
import 'dotenv/config'
import app from './src/app.js'
import dbConnect from './src/config/db.js'

dns.setServers(["8.8.8.8", "8.8.4.4"]);

const port = process.env.PORT || 5000
let dbConnection;

const connectDatabase = () => {
    if (!dbConnection) {
        dbConnection = dbConnect().catch(error => {
            dbConnection = undefined;
            throw error;
        });
    }
    return dbConnection;
};

const handler = async (req, res) => {
    await connectDatabase();
    return app(req, res);
};

export default handler;

if (process.env.VERCEL !== '1') {
    connectDatabase().catch(error => {
        console.error("Database connection failed at startup:", error);
    });

    app.listen(port, () => {
        console.log(`http://localhost:${port}/`);
    });
}