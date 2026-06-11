module.exports = {
  apps: [
    {
      name: 'expert-backend',
      script: 'dist/src/main.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        NODE_OPTIONS: '--max-old-space-size=460',
        UV_THREADPOOL_SIZE: '16',
      },
    },
  ],
};
