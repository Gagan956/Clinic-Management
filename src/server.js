const path = require('path');
const dotenv = require('dotenv');

// Load environment variables before importing other modules
const result = dotenv.config({
  path: path.resolve(__dirname, '../.env'),
});

if (result.error) {
  throw new Error('Unable to load .env file. Check your project root.');
}

// Validate required environment variables
if (!process.env.DB_PASSWORD) {
  throw new Error('DB_PASSWORD is missing from .env');
}

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is missing from .env');
}

// Import modules after loading environment variables
const { db, testConnection } = require('./config/db');
const app = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const DB_NAME = process.env.DB_NAME || 'clinic_management';
const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = Number(process.env.DB_PORT) || 3306;

async function startServer() {
  try {
    await testConnection();

    console.log(
      `Connected to MySQL database "${DB_NAME}" at ${DB_HOST}:${DB_PORT}.`
    );

    const server = app.listen(PORT, () => {
      console.log(`Clinic Management API listening on http://localhost:${PORT}`);
      console.log(`Swagger UI available at http://localhost:${PORT}/api-docs`);
    });

    const shutdown = (signal) => {
      console.log(`\nReceived ${signal}. Shutting down gracefully...`);

      server.close(async () => {
        try {
          await db.end();
          console.log('MySQL connection pool closed.');
          process.exit(0);
        } catch (error) {
          console.error('Error closing MySQL connection:', error.message);
          process.exit(1);
        }
      });
    };

    process.once('SIGINT', () => shutdown('SIGINT'));
    process.once('SIGTERM', () => shutdown('SIGTERM'));

  } catch (error) {
    console.error('Server startup failed:', error.message);
    await db.end().catch(() => {});
    process.exit(1);
  }
}

startServer();
