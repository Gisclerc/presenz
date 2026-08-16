module.exports = {
  apps: [{
    name: 'presenz-sandbox',
    script: 'node_modules/.bin/next',
    args: 'start -p 3007',
    cwd: '/root/.openclaw/workspace/JDV_Labs/Presenz/presenz-sandbox',
    instances: 1,
    exec_mode: 'fork',
    watch: false,
    max_memory_restart: '200M',
    node_args: '--max-old-space-size=180',
    env: {
      NODE_ENV: 'production',
      PORT: 3007,
    }
  }]
};
