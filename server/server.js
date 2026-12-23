import 'dotenv/config';
import app from './app.js';
import connectDB from './config/db.js';

const PORT = Number(process.env.PORT) || 5000;
const HOST = '0.0.0.0';

const startServer = async () => {
  await connectDB();

  app.listen(PORT, HOST, () => {
    console.log(
      `CryptoVault server running on http://${HOST}:${PORT} (${process.env.NODE_ENV || 'development'})`
    );
  });
};

startServer();
