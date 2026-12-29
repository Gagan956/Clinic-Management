const env = require('./config/env');
const { pool, testConnection } = require('./config/db');
const app = require('./app');

async function startServer() {
  env.validateEnv();

  try {
    await testConnection();
    console.log(`Connected to MySQL database "${env.db.name}" at ${env.db.host}:${env.db.port}.`);
  } catch (err) {
    console.error('Unable to connect to MySQL database:', err.message);
    process.exit(1);
  }

  const server = app.listen(env.port, () => {
    console.log(`Clinic Management API listening on http://localhost:${env.port}`);
    console.log(`Swagger UI available at http://localhost:${env.port}/api-docs`);
  });

  const shutdown = (signal) => {
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      try {
        await pool.end();
        console.log('MySQL connection pool closed.');
        process.exit(0);
      } catch (err) {
        console.error('Error closing MySQL pool:', err.message);
        process.exit(1);
      }
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
