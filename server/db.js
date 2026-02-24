const { Pool, types } = require('pg');
const config = require('./config.json');

types.setTypeParser(20, (val) => parseInt(val, 10));

const pool = new Pool({
  host: config.rds_host,
  user: config.rds_user,
  password: config.rds_password,
  port: config.rds_port,
  database: config.rds_db,
  ssl: {
    rejectUnauthorized: false,
  },
});
pool.connect((err, client, release) => {
    if (err) {
      console.error('Error connecting to DB:', err);
    } else {
      console.log('Connected to Postgres RDS');
      release();
    }
  });
module.exports = pool;