const fs = require('fs');
const path = require('path');
const envFile = fs.readFileSync('/root/.openclaw/workspace/JDV_Labs/Presenz/website/.env.local', 'utf8');
const env = {};
envFile.split('\n').forEach(line => {
  const match = line.match(/^([^#=]+)=["']?(.+?)["']?$/);
  if (match) env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, '');
});

module.exports = {
  apps: [{
    name: 'presenz',
    script: '/root/.openclaw/workspace/JDV_Labs/Presenz/website/.next/standalone/server.js',
    cwd: '/root/.openclaw/workspace/JDV_Labs/Presenz/website',
    env: {
      ...env,
      NODE_ENV: 'production',
      PORT: 3002,
      HOSTNAME: '0.0.0.0',
    }
  }]
};
